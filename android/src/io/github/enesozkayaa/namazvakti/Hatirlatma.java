package io.github.enesozkayaa.namazvakti;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Uygulama kapalıyken de vakit hatırlatması.
 * Web uygulamasındaki ayarlar (hangi vakitler, kaç dakika önce) telefona gelir;
 * burada sıradaki hatırlatma için tek bir alarm kurulur, çalınca bildirim çıkar ve bir sonraki kurulur.
 */
public class Hatirlatma extends BroadcastReceiver {
    static final String KANAL = "ezan";
    static final int NO = 2, NO_GIRDI = 8;  // "X dakika kaldı" ve "vakit girdi" ayrı kutularda

    /** Sıradaki hatırlatmayı kur (vakitler/ayarlar değişince, açılışta, çaldıktan sonra çağrılır). */
    public static void kur(Context c) {
        VakitGirdi.kur(c);  // ekran açıkken üstten çıkan "vakit girdi / X dakika kaldı" alarmı
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Intent i = new Intent(c, Hatirlatma.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        long[] sonraki = sonraki(c, System.currentTimeMillis());
        if (sonraki == null) return;
        i.putExtra("zaman", sonraki[0]).putExtra("sira", (int) sonraki[1]).putExtra("vakit", sonraki[2]).putExtra("ramazan", sonraki[3] == 1);
        pi = PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            boolean tam = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (tam && Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, sonraki[0], pi);
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, sonraki[0], pi);
            else am.setExact(AlarmManager.RTC_WAKEUP, sonraki[0], pi);
        } catch (Exception e) {
            try { am.set(AlarmManager.RTC_WAKEUP, sonraki[0], pi); } catch (Exception e2) { /* olmadı */ }
        }
    }

    /** [hatırlatma anı, vakit sırası, vaktin kendisi, ramazan mı] — yoksa null */
    static long[] sonraki(Context c, long simdi) {
        SharedPreferences p = c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE);
        String ham = p.getString("veri", null);
        if (ham == null) return null;
        try {
            JSONObject o = new JSONObject(ham);
            JSONArray h = o.optJSONArray("hatirlat");
            if (h == null) return null;
            long once = o.optInt("once", 0) * 60000L;
            JSONArray gunler = o.getJSONArray("gunler");
            for (int i = 0; i < gunler.length(); i++) {
                JSONObject g = gunler.getJSONObject(i);
                String[] t = g.getString("t").split("-");
                JSONArray v = g.getJSONArray("v");
                for (int k = 0; k < 6 && k < v.length(); k++) {
                    if (!h.optBoolean(k, false)) continue;
                    String[] s = v.getString(k).trim().split(":");
                    Calendar cal = Calendar.getInstance();
                    cal.clear();
                    cal.set(Integer.parseInt(t[0]), Integer.parseInt(t[1]) - 1, Integer.parseInt(t[2]),
                        Integer.parseInt(s[0]), Integer.parseInt(s[1]), 0);
                    long vakit = cal.getTimeInMillis(), an = vakit - once;
                    // "X dakika önce" seçiliyse önce o an, sonra vaktin kendisinde de çalar
                    if (once > 0 && an > simdi + 1000) return new long[] { an, k, vakit, g.optInt("r", 0) };
                    if (vakit > simdi + 1000) return new long[] { vakit, k, vakit, g.optInt("r", 0) };
                }
            }
        } catch (Exception e) { /* bozuk kayıt */ }
        return null;
    }

    @Override public void onReceive(Context c, Intent niyet) {
        long vakit = niyet.getLongExtra("vakit", 0), simdi = System.currentTimeMillis();
        int sira = niyet.getIntExtra("sira", -1);
        // Telefon çok geç uyandıysa (10 dakikadan fazla) eski hatırlatmayı çalma
        if (sira >= 0 && simdi - niyet.getLongExtra("zaman", simdi) < 10 * 60000L) bildir(c, sira, vakit, niyet.getBooleanExtra("ramazan", false), simdi);
        kur(c);
        SayacServisi.baslat(c);
    }

    static void bildir(Context c, int sira, long vakit, boolean ramazan, long simdi) {
        String ad = Vakitler.ADLAR[sira];
        Calendar cal = Calendar.getInstance(); cal.setTimeInMillis(vakit);
        String saat = String.format("%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE));
        int kalan = (int) Math.round((vakit - simdi) / 60000.0);
        String yazi;
        if (kalan >= 1) yazi = (sira == 1 ? "Güneşin doğmasına " : ad + " vaktine ") + kalan + " dakika kaldı (" + saat + ")";
        else if (sira == 0) yazi = ramazan ? "İmsak vakti: sahur bitti, sabah namazı vakti girdi" : "İmsak: sabah namazı vakti girdi";
        else if (sira == 1) yazi = "Güneş doğdu: sabah namazının vakti çıktı";
        else if (sira == 4 && ramazan) yazi = "İftar vakti! Akşam namazı vakti girdi";
        else yazi = ad + " namazı vakti girdi";
        String yer = "";
        try { yer = new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}")).optString("yer", ""); } catch (Exception e) { /* yok */ }

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) {
            NotificationChannel k = new NotificationChannel(KANAL, "Vakit hatırlatması", NotificationManager.IMPORTANCE_HIGH);
            k.setDescription("Seçtiğin vakitler girince (ya da birkaç dakika önce) sesli haber verir");
            k.enableVibration(true);
            k.setVibrationPattern(new long[] { 0, 400, 200, 400 });
            k.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(k);
        }
        Intent ac = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 1, ac, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // "X dakika önce" seçiliyse sesli uyarı o an verildi; vakit girince sadece sessiz bildirim
        int once = 0;
        try { once = new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}")).optInt("once", 0); } catch (Exception e) { /* yok */ }
        boolean sessiz = kalan < 1 && once > 0;
        if (sessiz) VakitGirdi.sessizKanal(c);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, sessiz ? VakitGirdi.SESSIZ_KANAL : KANAL) : new Notification.Builder(c);
        nb.setContentTitle("🕌 " + yazi).setContentText(yer.isEmpty() ? "Namaz Vakti" : "📍 " + yer)
          .setSmallIcon(android.graphics.drawable.Icon.createWithBitmap(SayacServisi.camiSimgesi(c)))
          .setAutoCancel(true).setContentIntent(pi).setWhen(simdi).setShowWhen(true)
          .setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PUBLIC)
          .setColor(android.graphics.Color.parseColor("#c9a227")).setGroup(kalan >= 1 ? "nv_zil_kala" : "nv_zil_girdi");
        if (Build.VERSION.SDK_INT < 26) { nb.setPriority(Notification.PRIORITY_HIGH); if (!sessiz) nb.setDefaults(Notification.DEFAULT_ALL); }
        try { nm.notify(kalan >= 1 ? NO : NO_GIRDI, nb.build()); } catch (Exception e) { /* izin yok */ }
    }
}
