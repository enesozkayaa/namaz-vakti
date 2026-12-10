package io.github.enesozkayaa.namazvakti;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Web uygulamasının telefona verdiği Diyanet vakitlerini saklar ve
 * "sıradaki vakit hangisi, ne kadar kaldı" hesabını yapar.
 * Kayıt biçimi: {"yer":"Kadıköy, İstanbul","gunler":[{"t":"2026-12-05","v":["06:41","08:12",...]}]}
 */
public final class Vakitler {
    static final String[] ADLAR = { "İmsak", "Güneş", "Öğle", "İkindi", "Akşam", "Yatsı" };
    static final String DEPO = "vakit";

    /** Sıradaki vakit bilgisi */
    public static final class Siradaki {
        public String ad, saat, yer;
        public long zaman;     // vaktin girdiği an (ms)
        public int sira;       // 0 imsak … 5 yatsı
    }

    public static void kaydet(Context c, String json) {
        c.getSharedPreferences(DEPO, Context.MODE_PRIVATE).edit().putString("veri", json).apply();
    }

    public static boolean veriVar(Context c) {
        return c.getSharedPreferences(DEPO, Context.MODE_PRIVATE).getString("veri", null) != null;
    }

    public static boolean acik(Context c) {
        return c.getSharedPreferences(DEPO, Context.MODE_PRIVATE).getBoolean("sayac", true);
    }

    public static void acikYap(Context c, boolean ac) {
        c.getSharedPreferences(DEPO, Context.MODE_PRIVATE).edit().putBoolean("sayac", ac).apply();
    }

    /** simdi'den sonraki ilk vakit; veri yetmiyorsa null */
    public static Siradaki siradaki(Context c, long simdi) {
        SharedPreferences p = c.getSharedPreferences(DEPO, Context.MODE_PRIVATE);
        String ham = p.getString("veri", null);
        if (ham == null) return null;
        try {
            JSONObject o = new JSONObject(ham);
            JSONArray gunler = o.getJSONArray("gunler");
            for (int i = 0; i < gunler.length(); i++) {
                JSONObject g = gunler.getJSONObject(i);
                String[] t = g.getString("t").split("-");
                JSONArray v = g.getJSONArray("v");
                for (int k = 0; k < 6 && k < v.length(); k++) {
                    String[] s = v.getString(k).trim().split(":");
                    Calendar cal = Calendar.getInstance();
                    cal.clear();
                    cal.set(Integer.parseInt(t[0]), Integer.parseInt(t[1]) - 1, Integer.parseInt(t[2]),
                        Integer.parseInt(s[0]), Integer.parseInt(s[1]), 0);
                    long z = cal.getTimeInMillis();
                    if (z > simdi) {
                        Siradaki r = new Siradaki();
                        r.ad = ADLAR[k]; r.sira = k; r.zaman = z;
                        r.saat = String.format("%02d:%02d", Integer.parseInt(s[0]), Integer.parseInt(s[1]));
                        r.yer = o.optString("yer", "");
                        return r;
                    }
                }
            }
        } catch (Exception e) { /* bozuk kayıt */ }
        return null;
    }

    /** Kalan dakika (aşağı yuvarlanmış: 1:08:48 → 68, saat gibi) */
    public static int kalanDakika(long zaman, long simdi) {
        return (int) Math.max(0, (zaman - simdi) / 60000);
    }

    /** "2 saat 15 dakika" / "59 dakika" / "1 saat" */
    public static String kalanYazi(int dk) {
        int s = dk / 60, d = dk % 60;
        if (s == 0) return d == 0 ? "1 dakikadan az" : d + " dakika";
        if (d == 0) return s + " saat";
        return s + " saat " + d + " dakika";
    }
}
