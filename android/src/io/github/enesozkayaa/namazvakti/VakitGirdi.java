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
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Vakit girdiği an, ekran açıksa (telefon kullanılıyorsa) üstten açılan bildirim:
 * "🕌 İkindi vakti girdi". Çarpıya basınca ya da sağa/sola itince kapanır.
 * Ekran kapalıyken gösterilmez (sayaç servisi ekran kapalıyken çalışmaz).
 */
public class VakitGirdi extends BroadcastReceiver {
    // Kanal ayarları sonradan değişmediği için sesli yeni kanal açıldı (eski "vakit_girdi" sessizdi, silinir)
    static final String KANAL = "vakit_uyari", ESKI_KANAL = "vakit_girdi", KAPAT = "kapat";
    static final String SESSIZ_KANAL = "vakit_girdi_sessiz";  // vakit girince: sessiz, titreşimsiz
    static final int NO = 3, NO_GIRDI = 7;  // "X dakika kaldı" ve "vakit girdi" ayrı kutularda

    static boolean ekranAcik(Context c) {
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isInteractive();
    }

    /** Aynı vakit için "zil" hatırlatması (0 dakika önce) zaten çalacaksa ikinci bildirimi gösterme */
    static boolean zilVar(Context c, int sira) { return zilVar(c, sira, 0); }
    static boolean zilVar(Context c, int sira, int dk) {
        try {
            JSONObject o = new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}"));
            JSONArray h = o.optJSONArray("hatirlat");
            return h != null && h.optBoolean(sira, false) && (dk == 0 || o.optInt("once", 0) == dk);  // zil vakit girince her zaman çalar
        } catch (Exception e) { return false; }
    }

    static boolean ramazanMi(Context c, long vakit) {
        try {
            Calendar cal = Calendar.getInstance(); cal.setTimeInMillis(vakit);
            String gun = String.format("%04d-%02d-%02d", cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
            JSONArray g = new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}")).getJSONArray("gunler");
            for (int i = 0; i < g.length(); i++) if (gun.equals(g.getJSONObject(i).optString("t"))) return g.getJSONObject(i).optInt("r", 0) == 1;
        } catch (Exception e) { /* yok */ }
        return false;
    }

    static void goster(Context c, int sira, long vakit) {
        if (sira < 0 || sira > 5) return;
        SharedPreferences p = c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE);
        if (p.getLong("sonGirdi", 0) == vakit) return;  // bu vakit için zaten gösterildi
        p.edit().putLong("sonGirdi", vakit).apply();
        if (zilVar(c, sira)) return;

        boolean ram = ramazanMi(c, vakit);
        String ad = Vakitler.ADLAR[sira], baslik;
        if (sira == 1) baslik = "Güneş doğdu: sabah namazının vakti çıktı";
        else if (sira == 4 && ram) baslik = "İftar vakti! Akşam vakti girdi";
        else if (sira == 0 && ram) baslik = "İmsak vakti girdi: sahur bitti";
        else baslik = ad + " vakti girdi";
        Calendar cal = Calendar.getInstance(); cal.setTimeInMillis(vakit);
        String saat = String.format("%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE));
        String yer = "";
        try { yer = new JSONObject(p.getString("veri", "{}")).optString("yer", ""); } catch (Exception e) { /* yok */ }

        gonder(c, NO_GIRDI, "🕌 " + baslik, (yer.isEmpty() ? "" : "📍 " + yer + " · ") + (sira == 1 ? "Güneş " : ad + " ") + saat, System.currentTimeMillis());
    }

    /** Ayarlanan dakika (web ayarından "uyari"); yoksa 45 */
    static int onceDakika(Context c) {
        try { return new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}")).optInt("uyari", 45); }
        catch (Exception e) { return 45; }
    }

    /** "Akşam vaktine 45 dakika kaldı" */
    static void kalaGoster(Context c, int sira, long vakit, int dk) {
        if (sira < 0 || sira > 5) return;
        SharedPreferences p = c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE);
        String anahtar = vakit + "/" + dk;
        if (anahtar.equals(p.getString("sonKala", ""))) return;
        p.edit().putString("sonKala", anahtar).apply();
        if (zilVar(c, sira, dk)) return;  // aynı anda sesli hatırlatma zaten geliyor
        boolean ram = ramazanMi(c, vakit);
        String ad = Vakitler.ADLAR[sira], sure = Vakitler.kalanYazi(dk), baslik;
        if (sira == 1) baslik = "Güneşin doğmasına " + sure + " kaldı";
        else if (sira == 4 && ram) baslik = "İftara " + sure + " kaldı";
        else if (sira == 0 && ram) baslik = "Sahurun bitmesine " + sure + " kaldı";
        else baslik = ad + " vaktine " + sure + " kaldı";
        Calendar cal = Calendar.getInstance(); cal.setTimeInMillis(vakit);
        String saat = String.format("%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE));
        String yer = "";
        try { yer = new JSONObject(p.getString("veri", "{}")).optString("yer", ""); } catch (Exception e) { /* yok */ }
        gonder(c, NO, "⏳ " + baslik, (yer.isEmpty() ? "" : "📍 " + yer + " · ") + (sira == 1 ? "Güneş " : ad + " ") + saat, System.currentTimeMillis());
    }

    static void gonder(Context c, int no, String baslik, String yazi, long zaman) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) {
            try { nm.deleteNotificationChannel(ESKI_KANAL); } catch (Exception e) { /* yok */ }
            // Üstten açılsın; telefonun sesi açıksa bildirim sesi çalsın (sessiz/titreşim modunda çalmaz)
            NotificationChannel k = new NotificationChannel(KANAL, "Vakit uyarısı (telefonu kullanırken)", NotificationManager.IMPORTANCE_HIGH);
            k.setDescription("Telefonu kullanırken vakit girince ya da vakte az kalınca ekranın üstünde bildirim gösterir");
            k.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION),
                new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            k.enableVibration(true);
            k.setVibrationPattern(new long[] { 0, 250 });
            k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(k);
        }
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(SESSIZ_KANAL) != null) {
            try { nm.deleteNotificationChannel(SESSIZ_KANAL); } catch (Exception e) { /* yok */ }  // 1.9'daki sessiz kanal artık yok
        }
        Intent ac = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 3, ac, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent kapat = PendingIntent.getBroadcast(c, no, new Intent(c, VakitGirdi.class).setAction(KAPAT).putExtra("no", no), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String kanal = KANAL;  // hem "kaldı" hem "girdi": telefonun moduna göre sesli / titreşimli / sessiz
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, kanal) : new Notification.Builder(c);
        nb.setContentTitle(baslik)
          .setContentText(yazi)
          .setSmallIcon(Icon.createWithBitmap(SayacServisi.camiSimgesi(c)))
          .setAutoCancel(true).setContentIntent(pi).setWhen(zaman).setShowWhen(true)
          .setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PUBLIC)
          .setColor(Color.parseColor("#c9a227")).setGroup("nv_uyari_" + no)
          .addAction(new Notification.Action.Builder(null, "✕ Kapat", kapat).build());
        if (Build.VERSION.SDK_INT >= 26) nb.setTimeoutAfter(30 * 60000L);  // yarım saat sonra kendiliğinden kalksın
        if (Build.VERSION.SDK_INT < 26) nb.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_SOUND).setVibrate(new long[] { 0, 250 });
        try { nm.notify(no, nb.build()); } catch (Exception e) { /* izin yok */ }
    }

    static final String CAL = "cal";

    /**
     * Bir sonraki "vakit girdi" ya da "X dakika kaldı" anına alarm kurar.
     * Sayacın dakika güncellemesine güvenmek yetmedi (bazı telefonlar arka planı uyutuyor);
     * alarm o an kesin uyandırır, ekran açıksa bildirim çıkar, kapalıysa sessizce geçer.
     */
    static void kur(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        Intent i = new Intent(c, VakitGirdi.class).setAction(CAL);
        PendingIntent pi = PendingIntent.getBroadcast(c, 4, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        long simdi = System.currentTimeMillis(), once = onceDakika(c) * 60000L;
        long enYakin = 0, vakit = 0; int sira = -1, dk = 0;
        try {
            JSONArray g = new JSONObject(c.getSharedPreferences(Vakitler.DEPO, Context.MODE_PRIVATE).getString("veri", "{}")).getJSONArray("gunler");
            for (int a = 0; a < g.length() && enYakin == 0; a++) {
                String[] t = g.getJSONObject(a).getString("t").split("-");
                JSONArray v = g.getJSONObject(a).getJSONArray("v");
                for (int k = 0; k < 6 && k < v.length(); k++) {
                    String[] s = v.getString(k).trim().split(":");
                    Calendar cal = Calendar.getInstance(); cal.clear();
                    cal.set(Integer.parseInt(t[0]), Integer.parseInt(t[1]) - 1, Integer.parseInt(t[2]), Integer.parseInt(s[0]), Integer.parseInt(s[1]), 0);
                    long z = cal.getTimeInMillis();
                    // önce "kaldı" anı, sonra vaktin kendisi
                    if (once > 0 && z - once > simdi + 1000) { enYakin = z - once; vakit = z; sira = k; dk = (int) (once / 60000); break; }
                    if (z > simdi + 1000) { enYakin = z; vakit = z; sira = k; dk = 0; break; }
                }
            }
        } catch (Exception e) { return; }
        if (enYakin == 0) return;
        i.putExtra("an", enYakin).putExtra("vakit", vakit).putExtra("sira", sira).putExtra("dk", dk);
        pi = PendingIntent.getBroadcast(c, 4, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            boolean tam = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (tam && Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, enYakin, pi);
            else if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, enYakin, pi);
            else am.setExact(AlarmManager.RTC_WAKEUP, enYakin, pi);
        } catch (Exception e) {
            try { am.set(AlarmManager.RTC_WAKEUP, enYakin, pi); } catch (Exception e2) { /* olmadı */ }
        }
    }

    /** Vakit girdi kanalı: üstten görünür ama ses ve titreşim yok */
    static void sessizKanal(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(SESSIZ_KANAL) != null) return;
        NotificationChannel k = new NotificationChannel(SESSIZ_KANAL, "Vakit girdi (sessiz)", NotificationManager.IMPORTANCE_HIGH);
        k.setDescription("Vakit girince sessiz ve titreşimsiz bildirim");
        k.setSound(null, null);
        k.enableVibration(false);
        k.setVibrationPattern(new long[] { 0 });
        k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(k);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (KAPAT.equals(i.getAction())) { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(i.getIntExtra("no", NO)); return; }
        if (CAL.equals(i.getAction())) {
            long an = i.getLongExtra("an", 0), vakit = i.getLongExtra("vakit", 0), simdi = System.currentTimeMillis();
            int sira = i.getIntExtra("sira", -1), dk = i.getIntExtra("dk", 0);
            // Ekran açıksa ve alarm geç kalmadıysa (2 dakikadan fazla) göster
            if (ekranAcik(c) && simdi - an < 120000) {
                if (dk > 0) kalaGoster(c, sira, vakit, dk); else goster(c, sira, vakit);
            }
            kur(c);
        }
    }
}
