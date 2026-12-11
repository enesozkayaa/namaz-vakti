package io.github.enesozkayaa.namazvakti;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Scanner;

/**
 * Rekat sayacı: telefon cepteyken hareket sensörünü (ivmeölçer) kaydeder.
 * Telefonun hangi açıda durduğu (yerçekimi yönü) kıyam, rükû, secde ve oturuşta belirgin şekilde değişir;
 * kaydı sonradan web tarafı (rekat.js) inceleyip rekatları sayar.
 *  - BASLA : namaz kaydı (sessiz). Telefon cepten çıkınca (yakınlık sensörü) kendiliğinden biter.
 *  - OGRET : sesli yönlendirmeli öğretme ("Rükûya eğil" …), her adımın açıları ayrı işaretlenir.
 *  - BITIR : kaydı bitir.
 * Kayıt biçimi (satır başına 0,1 sn): zaman(ds),ax,ay,az,yakın(1/0/-1),adım
 * Kayıt telefondan çıkmaz; sadece uygulamanın kendi klasöründe (rekat.txt) durur.
 */
public class RekatServisi extends Service implements SensorEventListener {
    static final String BASLA = "basla", OGRET = "ogret", BITIR = "bitir";
    static final String KANAL = "rekat";
    static final int NO = 5, NO_SONUC = 6;
    static final long EN_UZUN = 40 * 60000L;  // unutulursa 40 dakikada kendiliğinden biter

    // Durum (web tarafı rekatDurum() ile okur)
    static volatile String durum = "bos";   // bos | kayit | bitti
    static volatile String tur = "";        // namaz | ogret
    static volatile String baslik = "";
    static volatile int adim = -1;
    static volatile long basladi = 0, bitti = 0;
    static volatile boolean otoBitti = false;
    static final StringBuilder veri = new StringBuilder();

    /** Öğretme adımları: söylenecek söz, süre (ms). Web tarafı adım numarasını duruşa çevirir. */
    static final String[] OGRET_SOZ = {
        "Telefonu cebine koy ve kıbleye dön. Birazdan başlıyoruz.",
        "Kıyam. Ayakta dur.",
        "Rükûya eğil.",
        "Doğrul, ayakta dur.",
        "Secdeye git.",
        "Otur.",
        "Tekrar secdeye git.",
        "Otur ve bekle.",
        "Kalk, ayakta dur.",
    };
    static final int[] OGRET_SURE = { 9000, 5000, 5500, 4500, 6500, 5500, 6500, 6000, 5500 };

    private SensorManager sm;
    private PowerManager.WakeLock kilit;
    private TextToSpeech ses;
    private boolean sesHazir = false;
    private final Handler ana = new Handler(Looper.getMainLooper());
    private long t0Nano;
    // 0,1 sn'lik kutu
    private long kutu = -1; private double sx, sy, sz; private int sn;
    private int yakin = -1;          // -1 sensör yok, 1 yakın (cepte), 0 uzak
    private long yakinToplam = 0, uzakBasi = 0, sonYakinAn = 0;

    static void baslat(Context c, String eylem, String ad) {
        Intent i = new Intent(c, RekatServisi.class).setAction(eylem).putExtra("baslik", ad == null ? "" : ad);
        try {
            if (!BITIR.equals(eylem) && Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { /* olmadı */ }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent niyet, int bayrak, int no) {
        String e = niyet == null ? null : niyet.getAction();
        if (BITIR.equals(e) || e == null) { bitir(false); return START_NOT_STICKY; }
        kanalKur();
        tur = OGRET.equals(e) ? "ogret" : "namaz";
        baslik = OGRET.equals(e) ? "Öğretme" : niyet.getStringExtra("baslik");
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NO, bildirim(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NO, bildirim());
        } catch (Exception x) { stopSelf(); return START_NOT_STICKY; }
        basla();
        return START_NOT_STICKY;
    }

    private void basla() {
        sensorleriKapat();
        synchronized (veri) { veri.setLength(0); }
        durum = "kayit"; otoBitti = false; adim = -1; basladi = System.currentTimeMillis(); bitti = 0;
        kutu = -1; sn = 0; yakin = -1; yakinToplam = 0; uzakBasi = 0; sonYakinAn = 0;
        t0Nano = SystemClock.elapsedRealtimeNanos();
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        kilit = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "namazvakti:rekat");
        kilit.acquire(EN_UZUN + 60000);
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        Sensor ivme = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        Sensor yak = sm.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        if (ivme != null) sm.registerListener(this, ivme, 20000);  // ~50 Hz
        if (yak != null) { yakin = 0; sm.registerListener(this, yak, SensorManager.SENSOR_DELAY_NORMAL); }
        ana.postDelayed(zamanAsimi, EN_UZUN);
        if ("ogret".equals(tur)) {
            ses = new TextToSpeech(this, s -> {
                if (s == TextToSpeech.SUCCESS && ses != null) {
                    ses.setLanguage(new Locale("tr", "TR"));
                    sesHazir = true;
                }
                ana.post(() -> ogretAdim(0));
            });
        } else {
            titret(new long[] { 0, 60 });
        }
    }

    private final Runnable zamanAsimi = () -> bitir(true);

    private void ogretAdim(int k) {
        if (!"kayit".equals(durum)) return;
        if (k >= OGRET_SOZ.length) {
            adim = -1;
            konus("Tamam, öğrendim. Telefonu cebinden çıkarabilirsin.");
            titret(new long[] { 0, 120, 120, 120 });
            ana.postDelayed(() -> bitir(true), 3500);
            return;
        }
        adim = k;
        konus(OGRET_SOZ[k]);
        titret(new long[] { 0, k == 0 ? 60 : 180 });
        ana.postDelayed(() -> ogretAdim(k + 1), OGRET_SURE[k]);
    }

    private void konus(String s) {
        if (ses != null && sesHazir) {
            try { ses.speak(s, TextToSpeech.QUEUE_FLUSH, null, "r" + SystemClock.elapsedRealtime()); } catch (Exception e) { /* olmadı */ }
        }
    }

    private void titret(long[] desen) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(desen, -1)); else v.vibrate(desen, -1);
        } catch (Exception e) { /* yok */ }
    }

    @Override public void onSensorChanged(SensorEvent o) {
        if (!"kayit".equals(durum)) return;
        long ms = (o.timestamp > 0 ? o.timestamp : SystemClock.elapsedRealtimeNanos()) / 1000000L - t0Nano / 1000000L;
        if (o.sensor.getType() == Sensor.TYPE_PROXIMITY) {
            boolean y = o.values[0] < Math.min(5f, o.sensor.getMaximumRange());
            long simdi = SystemClock.elapsedRealtime();
            if (yakin == 1 && sonYakinAn > 0) yakinToplam += simdi - sonYakinAn;
            yakin = y ? 1 : 0;
            sonYakinAn = y ? simdi : 0;
            uzakBasi = y ? 0 : simdi;
            // Namazda: telefon en az 30 sn cepte kaldıysa ve 4 sn'dir dışarıdaysa kayıt kendiliğinden biter
            if (!y && "namaz".equals(tur) && yakinToplam > 30000) ana.postDelayed(cepKontrol, 4000);
            return;
        }
        long k = ms / 100;
        if (kutu >= 0 && k != kutu && sn > 0) yaz();
        if (k != kutu) { kutu = k; sx = sy = sz = 0; sn = 0; }
        sx += o.values[0]; sy += o.values[1]; sz += o.values[2]; sn++;
    }

    private final Runnable cepKontrol = () -> {
        if ("kayit".equals(durum) && yakin == 0 && uzakBasi > 0 && SystemClock.elapsedRealtime() - uzakBasi >= 3900) bitir(true);
    };

    private void yaz() {
        String s = kutu + "," + kisa(sx / sn) + "," + kisa(sy / sn) + "," + kisa(sz / sn) + "," + yakin + "," + adim + "\n";
        synchronized (veri) { veri.append(s); }
    }

    private static String kisa(double x) { return String.valueOf(Math.round(x * 1000) / 1000.0); }

    @Override public void onAccuracyChanged(Sensor s, int d) { }

    private void sensorleriKapat() {
        if (sm != null) { try { sm.unregisterListener(this); } catch (Exception e) { /* yok */ } }
        ana.removeCallbacks(zamanAsimi);
        ana.removeCallbacks(cepKontrol);
    }

    /** Kaydı bitir; kendiliğinden bittiyse "sonuç hazır" bildirimi göster */
    private void bitir(boolean kendiliginden) {
        boolean kayittaydi = "kayit".equals(durum);
        sensorleriKapat();
        ana.removeCallbacksAndMessages(null);
        if (kayittaydi) {
            if (sn > 0) yaz();
            durum = "bitti"; bitti = System.currentTimeMillis(); otoBitti = kendiliginden; adim = -1;
            dosyayaYaz(this);
            if (kendiliginden && "namaz".equals(tur)) { titret(new long[] { 0, 90, 110, 90 }); sonucBildir(); }
        }
        if (ses != null) { try { ses.shutdown(); } catch (Exception e) { /* yok */ } ses = null; sesHazir = false; }
        if (kilit != null && kilit.isHeld()) { try { kilit.release(); } catch (Exception e) { /* yok */ } }
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        stopSelf();
    }

    @Override public void onDestroy() {
        if ("kayit".equals(durum)) bitir(true);
        super.onDestroy();
    }

    // ---------- Kaydı sakla (uygulama kapanırsa kaybolmasın) ----------
    static void dosyayaYaz(Context c) {
        try (FileOutputStream f = new FileOutputStream(new File(c.getFilesDir(), "rekat.txt"))) {
            String bas = "#" + tur + "|" + baslik.replace("|", " ") + "|" + basladi + "|" + bitti + "\n";
            synchronized (veri) { f.write((bas + veri).getBytes(StandardCharsets.UTF_8)); }
        } catch (Exception e) { /* yer yok */ }
    }

    /** Son kayıt: önce bellekten, yoksa dosyadan */
    static String kayit(Context c) {
        if (!"bos".equals(durum)) {
            synchronized (veri) { return "#" + tur + "|" + baslik.replace("|", " ") + "|" + basladi + "|" + bitti + "\n" + veri; }
        }
        File f = new File(c.getFilesDir(), "rekat.txt");
        if (!f.exists()) return "";
        try (Scanner s = new Scanner(f, "UTF-8")) { s.useDelimiter("\\A"); return s.hasNext() ? s.next() : ""; } catch (Exception e) { return ""; }
    }

    static void sil(Context c) {
        if ("kayit".equals(durum)) return;
        durum = "bos"; tur = ""; baslik = "";
        synchronized (veri) { veri.setLength(0); }
        try { new File(c.getFilesDir(), "rekat.txt").delete(); } catch (Exception e) { /* yok */ }
        ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).cancel(NO_SONUC);
    }

    static String durumJson(Context c) {
        // Uygulama kapanıp açıldıysa (bellek boş) son kaydın dosyası hâlâ duruyor olabilir
        if ("bos".equals(durum)) {
            String k = kayit(c);
            if (k.startsWith("#")) {
                String[] p = k.substring(1, Math.max(1, k.indexOf('\n'))).split("\\|");
                if (p.length >= 4) return "{\"durum\":\"bitti\",\"tur\":\"" + p[0] + "\",\"adim\":-1,\"sure\":0,\"oto\":true,\"baslik\":\"" + p[1].replace("\"", "'") + "\"}";
            }
        }
        long sure = "kayit".equals(durum) ? System.currentTimeMillis() - basladi : bitti - basladi;
        return "{\"durum\":\"" + durum + "\",\"tur\":\"" + tur + "\",\"adim\":" + adim + ",\"sure\":" + Math.max(0, sure)
            + ",\"oto\":" + otoBitti + ",\"baslik\":\"" + baslik.replace("\"", "'") + "\"}";
    }

    // ---------- Bildirimler ----------
    private void kanalKur() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(KANAL) != null) return;
        NotificationChannel k = new NotificationChannel(KANAL, "Rekat sayacı", NotificationManager.IMPORTANCE_LOW);
        k.setDescription("Rekat sayacı çalışırken ve sonuç hazır olunca gösterilir");
        k.setSound(null, null);
        k.enableVibration(false);
        nm.createNotificationChannel(k);
    }

    private PendingIntent uygulamayiAc() {
        Intent ac = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("rekat", true);
        return PendingIntent.getActivity(this, 5, ac, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification bildirim() {
        PendingIntent dur = PendingIntent.getService(this, 5, new Intent(this, RekatServisi.class).setAction(BITIR), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
        boolean og = "ogret".equals(tur);
        nb.setContentTitle(og ? "🎓 Rekat sayacı öğreniyor" : "📿 Rekat sayılıyor: " + baslik)
          .setContentText(og ? "Telefonun söylediği hareketleri yap" : "Telefonu cebinden çıkarınca kendiliğinden biter")
          .setSmallIcon(Icon.createWithBitmap(SayacServisi.camiSimgesi(this)))
          .setOngoing(true).setContentIntent(uygulamayiAc()).setColor(Color.parseColor("#c9a227"))
          .setUsesChronometer(true).setWhen(System.currentTimeMillis())
          .addAction(new Notification.Action.Builder(null, "⏹ Bitir", dur).build()).setGroup("nv_rekat");
        return nb.build();
    }

    private void sonucBildir() {
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
        nb.setContentTitle("📿 Namaz kaydı bitti")
          .setContentText((baslik.isEmpty() ? "" : baslik + " · ") + "Kaç rekat kıldığını görmek için dokun")
          .setSmallIcon(Icon.createWithBitmap(SayacServisi.camiSimgesi(this)))
          .setAutoCancel(true).setContentIntent(uygulamayiAc()).setColor(Color.parseColor("#c9a227")).setGroup("nv_rekat_sonuc");
        try { ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NO_SONUC, nb.build()); } catch (Exception e) { /* izin yok */ }
    }
}
