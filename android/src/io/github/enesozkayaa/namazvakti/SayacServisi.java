package io.github.enesozkayaa.namazvakti;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/**
 * Bildirim çubuğunda sürekli duran geri sayım:
 *  - Üstteki küçük simge: 1 saatten azsa kare içinde kalan dakika (ör. 59), değilse minik cami.
 *  - Bildirimin kendisi: "Öğle vaktine 2 saat 15 dakika kaldı" + yer + vaktin saati.
 * Ekran açıkken her dakika başında (TIME_TICK) güncellenir; ekran kapalıyken pil harcamaz.
 */
public class SayacServisi extends Service {
    public static final String YENILE = "yenile", DURDUR = "durdur";
    static final String KANAL = "sayac";
    static final int NO = 1;

    private final Handler ana = new Handler(Looper.getMainLooper());
    private final Runnable yedek = new Runnable() {
        @Override public void run() { guncelle(); zamanla(); }
    };
    private final BroadcastReceiver saat = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if (Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) Hatirlatma.kur(c);
            sonAnahtar = "";
            guncelle(); zamanla();
        }
    };
    private boolean dinliyor = false;
    private int sonDakika = -2;
    private String sonAnahtar = "";
    private long sonHedef = 0, sonBakis = 0;  // vakit girdi bildirimi için: önceki hedef ve son güncelleme anı
    private int sonSira = -1;

    /** Sayacı başlat (ya da vakitler değişince yenile). Kapalıysa durdurur. */
    public static void baslat(Context c) {
        Intent i = new Intent(c, SayacServisi.class).setAction(Vakitler.acik(c) ? YENILE : DURDUR);
        try {
            if (Vakitler.acik(c) && Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
        } catch (Exception e) { /* arka plandan başlatma kısıtı: uygulama açılınca başlar */ }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent niyet, int bayrak, int no) {
        kanalKur();
        Notification b = bildirim();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NO, b, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(NO, b);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        if ((niyet != null && DURDUR.equals(niyet.getAction())) || !Vakitler.acik(this)) {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!dinliyor) {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_TIME_TICK);
            f.addAction(Intent.ACTION_TIME_CHANGED);
            f.addAction(Intent.ACTION_TIMEZONE_CHANGED);
            f.addAction(Intent.ACTION_SCREEN_ON);
            f.addAction(Intent.ACTION_USER_PRESENT);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(saat, f, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(saat, f);
            dinliyor = true;
        }
        sonAnahtar = "";
        guncelle();
        zamanla();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        ana.removeCallbacks(yedek);
        if (dinliyor) { try { unregisterReceiver(saat); } catch (Exception e) { /* yok */ } dinliyor = false; }
        super.onDestroy();
    }

    /** TIME_TICK gelmezse diye: bir sonraki dakika başına yedek kur */
    private void zamanla() {
        ana.removeCallbacks(yedek);
        long simdi = System.currentTimeMillis();
        ana.postDelayed(yedek, 60000 - (simdi % 60000) + 300);
    }

    private void kanalKur() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(KANAL) != null) return;
        NotificationChannel k = new NotificationChannel(KANAL, "Vakte kalan süre", NotificationManager.IMPORTANCE_LOW);
        k.setDescription("Bir sonraki namaz vaktine kalan süreyi bildirim çubuğunda gösterir");
        k.setShowBadge(false);
        k.enableVibration(false);
        k.setSound(null, null);
        k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(k);
    }

    private void guncelle() {
        long simdi = System.currentTimeMillis();
        Vakitler.Siradaki s = Vakitler.siradaki(this, simdi);
        // Sıradaki vakit az önce girdiyse ve ekran o sırada açıktıysa üstten bildirim göster.
        // Ekran kapalıyken TIME_TICK gelmez; sonBakis eski kalır, bildirim çıkmaz.
        if (s != null && sonHedef > 0 && s.zaman != sonHedef && simdi >= sonHedef && simdi - sonHedef < 90000
                && sonBakis >= sonHedef - 75000 && VakitGirdi.ekranAcik(this)) {
            VakitGirdi.goster(this, sonSira, sonHedef);
        }
        // "Akşam vaktine 45 dakika kaldı": ayarlanan dakika eşiği tam şimdi geçildiyse ve ekran açıksa
        if (s != null && sonHedef == s.zaman && sonBakis >= simdi - 75000 && VakitGirdi.ekranAcik(this)) {
            int once = VakitGirdi.onceDakika(this), dk = Vakitler.kalanDakika(s.zaman, simdi), onceki = Vakitler.kalanDakika(s.zaman, sonBakis);
            if (once > 0 && onceki >= once && dk < once && once - dk <= 1) VakitGirdi.kalaGoster(this, s.sira, s.zaman, once);
        }
        if (s != null) { sonHedef = s.zaman; sonSira = s.sira; }
        sonBakis = simdi;
        String anahtar = s == null ? "yok" : s.zaman + "/" + Vakitler.kalanDakika(s.zaman, simdi);
        if (anahtar.equals(sonAnahtar)) return;  // dakika değişmedi
        sonAnahtar = anahtar;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        try { nm.notify(NO, bildirim()); } catch (Exception e) { /* izin yok */ }
    }

    private Notification bildirim() {
        long simdi = System.currentTimeMillis();
        Vakitler.Siradaki s = Vakitler.siradaki(this, simdi);
        Intent ac = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, ac, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, KANAL) : new Notification.Builder(this);
        nb.setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setContentIntent(pi)
          .setColor(Color.parseColor("#c9a227")).setVisibility(Notification.VISIBILITY_PUBLIC)
          .setCategory(Notification.CATEGORY_STATUS).setGroup("nv_sayac");
        if (Build.VERSION.SDK_INT < 26) nb.setPriority(Notification.PRIORITY_LOW);
        if (s == null) {
            nb.setContentTitle("Namaz Vakti")
              .setContentText(Vakitler.veriVar(this) ? "Vakitler bitti. Güncellemek için uygulamayı bir kez aç." : "Vakitleri almak için uygulamayı bir kez aç.")
              .setSmallIcon(Icon.createWithBitmap(simge(this, -1)));
            return nb.build();
        }
        int dk = Vakitler.kalanDakika(s.zaman, simdi);
        String baslik = s.ad + " vaktine " + Vakitler.kalanYazi(dk) + " kaldı";
        String yer = s.yer.isEmpty() ? "" : "📍 " + s.yer + " · ";
        String yazi = yer + (s.sira == 1 ? "Güneş doğuşu saat " : s.ad + " ezanı saat ") + s.saat;
        nb.setContentTitle(baslik).setContentText(yazi).setSmallIcon(Icon.createWithBitmap(simge(this, dk)));
        return nb.build();
    }

    /**
     * Durum çubuğu simgesi (Android bunu beyaz gölge olarak çizer):
     * dk < 60 → cami silueti, dakika sayısı gövdeden oyulmuş; aksi halde minik cami.
     */
    static Bitmap camiSimgesi(Context ctx) { return simge(ctx, -1); }

    static Bitmap simge(Context ctx, int dk) {
        float yo = ctx.getResources().getDisplayMetrics().density;
        int n = Math.max(48, Math.round(24 * yo));
        Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        float o = n / 24f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(Color.WHITE);
        if (dk >= 0 && dk < 60) {
            // Cami silueti: üstte kubbe + alem, iki yanda minare, gövdenin içinden dakika oyulmuş
            Path cami = new Path();
            cami.addRect(3.2f * o, 10.5f * o, 20.8f * o, 23.5f * o, Path.Direction.CW);       // gövde
            cami.addArc(new RectF(6 * o, 4.5f * o, 18 * o, 16.5f * o), 180, 180);             // kubbe (yarım daire)
            cami.addRect(6 * o, 10.3f * o, 18 * o, 11 * o, Path.Direction.CW);
            cami.addRect(11.4f * o, 1.8f * o, 12.6f * o, 5 * o, Path.Direction.CW);            // alem
            cami.addRect(0.4f * o, 6.5f * o, 2.6f * o, 23.5f * o, Path.Direction.CW);          // sol minare
            cami.moveTo(0.1f * o, 6.7f * o); cami.lineTo(1.5f * o, 1.5f * o); cami.lineTo(2.9f * o, 6.7f * o); cami.close();
            cami.addRect(21.4f * o, 6.5f * o, 23.6f * o, 23.5f * o, Path.Direction.CW);        // sağ minare
            cami.moveTo(21.1f * o, 6.7f * o); cami.lineTo(22.5f * o, 1.5f * o); cami.lineTo(23.9f * o, 6.7f * o); cami.close();
            cami.setFillType(Path.FillType.WINDING);
            c.drawPath(cami, p);
            Paint y = new Paint(Paint.ANTI_ALIAS_FLAG);
            y.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
            y.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            y.setTextAlign(Paint.Align.CENTER);
            String t = String.valueOf(Math.max(1, dk));
            float boy = 12.5f * o;
            y.setTextSize(boy);
            float gen = y.measureText(t);
            if (gen > 15.5f * o) { boy *= 15.5f * o / gen; y.setTextSize(boy); }
            Paint.FontMetrics fm = y.getFontMetrics();
            c.drawText(t, 12 * o, 17.2f * o - (fm.ascent + fm.descent) / 2, y);
            return b;
        }
        // Minik cami: kubbe + gövde + minare
        Path yol = new Path();
        yol.addRect(3 * o, 13.5f * o, 18.5f * o, 22 * o, Path.Direction.CW);            // gövde
        yol.addCircle(10.75f * o, 14 * o, 5.6f * o, Path.Direction.CW);                 // kubbe
        yol.addRect(10.2f * o, 5.5f * o, 11.3f * o, 9 * o, Path.Direction.CW);           // alem
        yol.addRect(19.6f * o, 8 * o, 22.4f * o, 22 * o, Path.Direction.CW);            // minare
        yol.moveTo(19.2f * o, 8.2f * o); yol.lineTo(21 * o, 2 * o); yol.lineTo(22.8f * o, 8.2f * o); yol.close(); // külah
        yol.setFillType(Path.FillType.WINDING);
        c.drawPath(yol, p);
        Paint kapi = new Paint(Paint.ANTI_ALIAS_FLAG);
        kapi.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        RectF k = new RectF(9 * o, 16.5f * o, 12.5f * o, 22.5f * o);
        c.drawRoundRect(k, 1.75f * o, 1.75f * o, kapi);                                // kapı
        return b;
    }
}
