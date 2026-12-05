package io.github.enesozkayaa.namazvakti;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Telefon açılınca ya da uygulama güncellenince bildirim çubuğundaki sayacı yeniden başlatır. */
public class Acilis extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Hatirlatma.kur(c);
        if (Vakitler.acik(c) && Vakitler.veriVar(c)) SayacServisi.baslat(c);
    }
}
