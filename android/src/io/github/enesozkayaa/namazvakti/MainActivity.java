package io.github.enesozkayaa.namazvakti;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Ekran: Namaz Vakti web uygulaması (GitHub Pages) bu pencerede açılır; site güncellenince uygulama da güncellenir.
 * Site bir kez açıldıktan sonra internetsiz de çalışır (sitenin kendi çevrimdışı kopyası).
 * Web uygulaması vakitleri "Android" köprüsüyle telefona verir; bildirim çubuğundaki sayaç onları kullanır.
 */
public class MainActivity extends Activity {
    static final String SITE = "https://enesozkayaa.github.io/namaz-vakti/";
    static final int IZIN_KONUM = 1, IZIN_BILDIRIM = 2;

    WebView web;
    final Handler ana = new Handler(Looper.getMainLooper());
    GeolocationPermissions.Callback konumCevap;
    String konumKaynak;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#0b1430"));
            getWindow().setNavigationBarColor(Color.parseColor("#060b1f"));
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#060b1f"));
        WebSettings w = web.getSettings();
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(true);
        w.setDatabaseEnabled(true);
        w.setGeolocationEnabled(true);
        w.setMediaPlaybackRequiresUserGesture(false);
        w.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.addJavascriptInterface(new Kopru(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (u.toString().startsWith(SITE)) return false;
                // Başka siteler (ör. kaynak bağlantıları) telefonun tarayıcısında açılsın
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* tarayıcı yok */ }
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/cevrimdisi.html");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String kaynak, GeolocationPermissions.Callback cevap) {
                if (!kaynak.startsWith("https://enesozkayaa.github.io")) { cevap.invoke(kaynak, false, false); return; }
                if (konumIzni()) { cevap.invoke(kaynak, true, true); return; }
                konumCevap = cevap; konumKaynak = kaynak;
                requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, IZIN_KONUM);
            }
        });
        setContentView(web);
        if (b != null) web.restoreState(b); else web.loadUrl(SITE);
        SayacServisi.baslat(this);
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){var p=[].slice.call(document.querySelectorAll('.perde')).filter(function(x){return !x.hidden&&x.id!=='acilis'});if(p.length){p[p.length-1].hidden=true;return true}return false})()", s -> {
            if (!"true".equals(s)) MainActivity.super.onBackPressed();
        });
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.apkUyandi && apkUyandi()", null);
    }

    @Override public void onRequestPermissionsResult(int k, String[] izinler, int[] sonuc) {
        if (k == IZIN_KONUM && konumCevap != null) {
            konumCevap.invoke(konumKaynak, konumIzni(), true);
            konumCevap = null;
        }
        if (k == IZIN_BILDIRIM) SayacServisi.baslat(this);
        web.evaluateJavascript("window.apkUyandi && apkUyandi()", null);
    }

    boolean konumIzni() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    boolean bildirimIzni() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        return Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled();
    }

    /** JavaScript'ten çağrılanlar (window.Android) */
    class Kopru {
        /** Web uygulaması vakitleri verir: {"yer":"…","gunler":[{"t":"2026-12-05","v":["06:41",…]}]} */
        @JavascriptInterface public void vakitleriKaydet(String json) {
            Vakitler.kaydet(MainActivity.this, json);
            Hatirlatma.kur(MainActivity.this);
            ana.post(() -> SayacServisi.baslat(MainActivity.this));
        }
        @JavascriptInterface public boolean sayacAcik() { return Vakitler.acik(MainActivity.this); }
        @JavascriptInterface public void sayacAyarla(boolean ac) {
            Vakitler.acikYap(MainActivity.this, ac);
            ana.post(() -> SayacServisi.baslat(MainActivity.this));
        }
        @JavascriptInterface public boolean bildirimIzniVar() { return bildirimIzni(); }
        @JavascriptInterface public void bildirimIzniIste() {
            ana.post(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                    && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) && getSharedPreferences("ayar", MODE_PRIVATE).getBoolean("soruldu", false)) {
                    ayarlariAc();   // daha önce "izin verme" denmiş: ayarlardan açılmalı
                } else if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    getSharedPreferences("ayar", MODE_PRIVATE).edit().putBoolean("soruldu", true).apply();
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, IZIN_BILDIRIM);
                } else ayarlariAc();
            });
        }
        @JavascriptInterface public boolean pilSerbest() {
            if (Build.VERSION.SDK_INT < 23) return true;
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            return pm.isIgnoringBatteryOptimizations(getPackageName());
        }
        @JavascriptInterface public void pilAyariAc() {
            ana.post(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
                } catch (Exception e) { ayarlariAc(); }
            });
        }
        // ---- Rekat sayacı ----
        @JavascriptInterface public void rekatBasla(String ad) { RekatServisi.baslat(MainActivity.this, RekatServisi.BASLA, ad); }
        @JavascriptInterface public void rekatOgret() { RekatServisi.baslat(MainActivity.this, RekatServisi.OGRET, "Öğretme"); }
        @JavascriptInterface public void rekatBitir() { RekatServisi.baslat(MainActivity.this, RekatServisi.BITIR, null); }
        @JavascriptInterface public String rekatDurum() { return RekatServisi.durumJson(MainActivity.this); }
        @JavascriptInterface public String rekatKayit() { return RekatServisi.kayit(MainActivity.this); }
        @JavascriptInterface public void rekatSil() { RekatServisi.sil(MainActivity.this); }
        @JavascriptInterface public boolean rekatSensorVar() {
            android.hardware.SensorManager sm = (android.hardware.SensorManager) getSystemService(SENSOR_SERVICE);
            return sm != null && sm.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER) != null;
        }
        /** Telefonun paylaş menüsü (WhatsApp, e-posta…) */
        @JavascriptInterface public void paylas(String konu, String metin) {
            ana.post(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, konu).putExtra(Intent.EXTRA_TEXT, metin);
                    startActivity(Intent.createChooser(i, konu));
                } catch (Exception e) { /* paylaşacak uygulama yok */ }
            });
        }
        @JavascriptInterface public String surum() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
        }
    }

    void ayarlariAc() {
        try {
            Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
            startActivity(i);
        } catch (Exception e) { /* yok */ }
    }
}
