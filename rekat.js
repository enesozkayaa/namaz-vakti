// =============================================================
// Rekat sayacı - hesap kısmı (ekrandan bağımsız, sadece sayılarla çalışır)
// Telefon cepteyken her 0,1 saniyede yerçekiminin telefona göre yönünü kaydeder (RekatServisi.java).
// Kıyam, rükû, secde ve oturuşta telefon farklı açıda durur. Öğretme sırasında her duruşun
// açısı öğrenilir; namaz kaydında her an en yakın duruşa benzetilir ve sıralamadan rekat sayılır:
//   her rekatta 1 rükû + 2 secde, secdeler arasında kısa oturuş (celse).
// =============================================================

const REKAT = (() => {
  const DURUS = { K: 'Kıyam', R: 'Rükû', S: 'Secde', O: 'Oturuş' };
  // Öğretme adımı → duruş (RekatServisi.OGRET_SOZ sırası)
  const OGRET_ADIM = [null, 'K', 'R', 'K', 'S', 'O', 'S', 'O', 'K'];
  const YAKIN_ACI = 14;   // iki duruş bu kadar dereceden yakınsa telefon onları ayıramaz
  const KABUL_ACI = 28;   // bir an, en yakın duruşa en fazla bu kadar uzaksa o duruş sayılır

  const aci = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;
  const ort = vs => {
    let x = 0, y = 0, z = 0;
    vs.forEach(v => { x += v[0]; y += v[1]; z += v[2]; });
    const m = Math.hypot(x, y, z) || 1;
    return [x / m, y / m, z / m];
  };

  /** Kayıt metnini çöz: "#tur|başlık|başladı|bitti" + satırlar "ds,ax,ay,az,yakın,adım" */
  function coz(metin) {
    const bas = {}, ornek = [];
    (metin || '').split('\n').forEach(s => {
      if (!s) return;
      if (s[0] === '#') {
        const p = s.slice(1).split('|');
        Object.assign(bas, { tur: p[0], baslik: p[1], basladi: +p[2], bitti: +p[3] });
        return;
      }
      const p = s.split(',');
      if (p.length < 6) return;
      const x = +p[1], y = +p[2], z = +p[3], m = Math.hypot(x, y, z);
      if (!m || !isFinite(m)) return;
      ornek.push({ t: +p[0] / 10, v: [x / m, y / m, z / m], m, p: +p[4], a: +p[5] });
    });
    // Telefon hareketsizse (yaklaşık 0,7 sn boyunca açı 7°'den az oynuyorsa) "sabit" say
    const n = ornek.length;
    for (let i = 0; i < n; i++) {
      let ok = Math.abs(ornek[i].m - 9.81) < 2.5;
      for (let j = Math.max(0, i - 3); ok && j <= Math.min(n - 1, i + 3); j++) if (aci(ornek[i].v, ornek[j].v) > 7) ok = false;
      ornek[i].s = ok;
    }
    return { bas, ornek };
  }

  /** Öğretme kaydından duruş açılarını çıkar → {profil:{K,R,S,O}} ya da {hata} */
  function ogren(metin) {
    const { ornek } = coz(metin);
    if (ornek.length < 50) return { hata: 'Kayıt çok kısa kaldı. Öğretme bitene kadar telefonu cebinde tut.' };
    const adimBas = {};
    ornek.forEach(o => { if (o.a >= 0 && adimBas[o.a] == null) adimBas[o.a] = o.t; });
    const top = { K: [], R: [], S: [], O: [] };
    ornek.forEach(o => {
      const d = OGRET_ADIM[o.a];
      // her adımın ilk 2 saniyesi geçiş (eğilme, kalkma) sayılır, sonrası duruşun kendisi
      if (d && o.s && o.t - adimBas[o.a] >= 2) top[d].push(o.v);
    });
    const eksik = Object.keys(top).filter(k => top[k].length < 5);
    if (eksik.length) return { hata: `${eksik.map(k => DURUS[k]).join(', ')} sırasında telefon sabit durmadı. Telefon cepte oynamasın; sesli komutu duyunca harekete geç ve tekrar dene.` };
    const profil = {};
    Object.keys(top).forEach(k => { profil[k] = ort(top[k]); });
    if (aci(profil.S, profil.K) < 12) return { hata: 'Bu cep yerinde secde ile kıyam ayırt edilemedi. Telefonu pantolonunun ön cebine koyup tekrar dene.' };
    return { profil, ayrim: ayrim(profil) };
  }

  /** Birden çok öğretmenin ortalaması */
  function birlestir(liste) {
    if (!liste || !liste.length) return null;
    const p = {};
    ['K', 'R', 'S', 'O'].forEach(k => { p[k] = ort(liste.map(x => x[k])); });
    return p;
  }

  /** Bu cep yerinde hangi duruşlar birbirinden ayrılabiliyor */
  function ayrim(p) {
    return {
      ruku: aci(p.R, p.K) >= YAKIN_ACI,       // pantolon cebinde rükû çoğu zaman kıyama benzer
      oturus: aci(p.O, p.K) >= YAKIN_ACI,     // göğüs cebinde oturuş kıyama benzer
      secde: aci(p.S, p.O) >= YAKIN_ACI && aci(p.S, p.K) >= YAKIN_ACI,
    };
  }

  /**
   * Namaz kaydını incele.
   * beklenen: kaç rekat olmalı (2/3/4), farzMi: ilk oturuş vâcib mi uyarısı için
   */
  function sezgisel(metin, profil, beklenen) {
    const { bas, ornek: hepsi } = coz(metin);
    const ay = ayrim(profil);
    // Grup: ayrılamayan duruşlar birleşir (ör. pantolon cebinde rükû = kıyam)
    const grup = { K: 'K', R: ay.ruku ? 'R' : 'K', S: 'S', O: ay.oturus ? 'O' : 'K' };

    // Telefon cepteyken (yakınlık sensörü) olan kısmı al; sensör yoksa baştan ve sondan 3 sn kes
    let ornek = hepsi;
    const yakinVar = hepsi.some(o => o.p === 1);
    if (yakinVar) {
      const i = hepsi.findIndex(o => o.p === 1);
      let j = hepsi.length - 1;
      while (j > i && hepsi[j].p !== 1) j--;
      ornek = hepsi.slice(i, j + 1);
    }
    if (ornek.length) {
      const kes = yakinVar ? 1 : 3, t0 = ornek[0].t, t1 = ornek[ornek.length - 1].t;
      ornek = ornek.filter(o => o.t >= t0 + kes && o.t <= t1 - kes);
    }
    const sure = ornek.length ? ornek[ornek.length - 1].t - ornek[0].t : 0;
    if (sure < 15) return { hata: 'Kayıt çok kısa. Namaza başlamadan önce kaydı başlatıp telefonu cebine koymalısın.' };

    // Her sabit anı en yakın duruşa benzet
    let sabit = 0;
    const etiket = ornek.map(o => {
      if (!o.s) return null;
      sabit++;
      let en = null, enA = 999;
      ['K', 'R', 'S', 'O'].forEach(k => { const a = aci(o.v, profil[k]); if (a < enA) { enA = a; en = k; } });
      return enA <= KABUL_ACI ? grup[en] : null;
    });

    // Ardışık aynı duruşları birleştir (arada kısa kararsız anlar olabilir)
    let dilim = [];
    ornek.forEach((o, i) => {
      const l = etiket[i];
      if (!l) return;
      const son = dilim[dilim.length - 1];
      if (son && son.l === l && o.t - son.son <= 2.5) son.son = o.t;
      else dilim.push({ l, bas: o.t, son: o.t });
    });
    // Çok kısa (0,4 sn'den az) dilimler gürültü: at, yeniden birleştir
    const birlestirDilim = ds => {
      const r = [];
      ds.forEach(x => {
        const son = r[r.length - 1];
        if (son && son.l === x.l) son.son = x.son; else r.push({ ...x });
      });
      return r;
    };
    dilim = birlestirDilim(dilim.filter(x => x.son - x.bas >= 0.35));
    dilim.forEach(x => { x.sure = Math.round((x.son - x.bas + 0.1) * 10) / 10; });

    const seq = dilim.map(x => x.l);
    const nS = seq.filter(l => l === 'S').length;
    if (!nS) return { hata: 'Hiç secde bulunamadı. Telefon cepte çok oynamış ya da öğretirken başka bir cepteymiş olabilir. Bu cep için yeniden öğret.', dilim, sure };

    // Üç ayrı sayım
    const secdeyeGore = nS / 2;
    const rukuyaGore = ay.ruku ? seq.filter(l => l === 'R').length : null;
    let kalkisaGore = null;
    if (ay.oturus) {
      // secdeden önceki her ayakta duruş (kıyam ya da rükû) bir rekatın başı
      kalkisaGore = 0;
      let ayakta = false;
      seq.forEach(l => {
        if (l === 'K' || l === 'R') ayakta = true;
        else if (l === 'S' && ayakta) { kalkisaGore++; ayakta = false; }
      });
    }

    // Karar: en çok tutan sayı. Rükû en güvenilir sayım (iki secde, arası çok kısa oturulursa tek görünebilir)
    const oy = {};
    const ekle = (r, a) => { if (r != null && r > 0) oy[r] = (oy[r] || 0) + a; };
    if (nS % 2 === 0) ekle(secdeyeGore, 2); else { ekle(Math.ceil(secdeyeGore), 1); ekle(Math.floor(secdeyeGore), 1); }
    ekle(rukuyaGore, 2.5);
    ekle(kalkisaGore, 2);
    const sirali = Object.keys(oy).map(Number).sort((a, b) => oy[b] - oy[a] || Math.abs(a - beklenen) - Math.abs(b - beklenen));
    const rekat = sirali[0] || Math.round(secdeyeGore);
    const sayimlar = [nS % 2 === 0 ? secdeyeGore : null, rukuyaGore, kalkisaGore].filter(x => x != null);
    const hepsiAyni = sayimlar.length >= 2 && sayimlar.every(x => x === rekat);
    const guven = nS % 2 === 1 ? 'dusuk' : hepsiAyni ? 'yuksek' : sayimlar.every(x => x === rekat) ? 'orta' : 'dusuk';

    // Oturuşlar (sadece oturuş kıyamdan ayrılabiliyorsa)
    let ilkOturus = null, sonOturus = null;
    if (ay.oturus) {
      const secdeYeri = []; seq.forEach((l, i) => { if (l === 'S') secdeYeri.push(i); });
      if (beklenen >= 3 && secdeYeri.length >= 5) {
        const sonra = dilim[secdeYeri[3] + 1];
        ilkOturus = !!(sonra && sonra.l === 'O' && sonra.sure >= 2.5);
      }
      const son = dilim[secdeYeri[secdeYeri.length - 1] + 1];
      sonOturus = !!(son && son.l === 'O' && son.sure >= 2.5);
    }

    const uyari = [];
    if (sabit / Math.max(1, ornek.length) < 0.45) uyari.push('Telefon cepte çok hareket etti; sonuç yanılabilir.');
    if (nS % 2 === 1) uyari.push(`${nS} secde saydım (tek sayı). Bir secde gözden kaçmış ya da fazladan sayılmış olabilir.`);

    return {
      rekat, guven, nS, rukuyaGore, kalkisaGore, ilkOturus, sonOturus, uyari, ayrim: ay,
      dilim: dilim.map(x => ({ l: x.l, bas: Math.round((x.bas - ornek[0].t) * 10) / 10, sure: x.sure })),
      sure: Math.round(sure), baslik: bas.baslik || '', zaman: bas.basladi || 0,
    };
  }

  // ---------------------------------------------------------------
  // Sıraya göre hizalama (asıl sayım):
  // n rekatlık namazın duruş sırası bellidir: her rekat kıyam → rükû → kıyam → secde → otur → secde,
  // (3-4 rekatlıda 2. rekattan sonra oturuş), en sonda oturuş. Kayıt 1, 2, 3… rekatlık sıralarla
  // tek tek karşılaştırılır (her an sıradaki bir duruşa atanır, sıra bozulmaz, her duruşun en kısa
  // süresi vardır); kayda en iyi uyan rekat sayısı seçilir. Tek tek anları tanımaktan çok daha sağlamdır:
  // secde kıyama biraz benzese bile sıranın tamamı tutmazsa o rekat sayısı seçilmez.
  // ---------------------------------------------------------------
  function sablon(n, ilkOturus, adim) {
    const s = (l, sn) => ({ l, m: Math.max(1, Math.round(sn * 10 / adim)) });
    const r = [s('X', 0.1)];
    for (let k = 1; k <= n; k++) {
      // en kısa süreler (sn): kıyam 2 (Fatiha), rükû 0,8, doğrulma 0,3, secde 1,2, iki secde arası 0,3
      r.push(s('K', 2), s('R', 0.8), s('K', 0.3), s('S', 1.2), s('O', 0.3), s('S', 1.2));
      if (k === 2 && ilkOturus && n >= 3) r.push(s('O', 2.5));
    }
    r.push(s('O', 2), s('X', 0.1));
    return r;
  }

  function hizala(mal, sab) {
    const pos = [];
    sab.forEach(x => { for (let i = 0; i < x.m; i++) pos.push({ l: x.l, son: i === x.m - 1 }); });
    const P = pos.length, N = mal.length, INF = 1e18;
    if (N < P) return { maliyet: INF, yol: [] };
    let once = new Float64Array(P).fill(INF), simdi = new Float64Array(P);
    const geri = new Uint8Array(N * P);
    once[0] = mal[0][pos[0].l];
    for (let t = 1; t < N; t++) {
      const c = mal[t];
      for (let p = 0; p < P; p++) {
        const kal = pos[p].son ? once[p] : INF;
        const ilerle = p > 0 ? once[p - 1] : INF;
        if (kal <= ilerle) { simdi[p] = kal + c[pos[p].l]; geri[t * P + p] = 0; }
        else { simdi[p] = ilerle + c[pos[p].l]; geri[t * P + p] = 1; }
      }
      const g = once; once = simdi; simdi = g;
    }
    const yol = new Array(N);
    let p = P - 1;
    for (let t = N - 1; t >= 0; t--) { yol[t] = pos[p].l; if (t > 0 && geri[t * P + p] === 1) p--; }
    return { maliyet: once[P - 1], yol };
  }

  function incele(metin, profil, beklenen) {
    const es = sezgisel(metin, profil, beklenen);   // eski sayım: kayıt kısa mı, uyarılar, karşılaştırma için
    if (es.hata && !es.dilim) return es;
    const { ornek: hepsi } = coz(metin);
    const ay = ayrim(profil);
    // Cepteki kısım (sezgisel ile aynı kesim)
    let ornek = hepsi;
    const yakinVar = hepsi.some(o => o.p === 1);
    if (yakinVar) {
      const i = hepsi.findIndex(o => o.p === 1);
      let j = hepsi.length - 1;
      while (j > i && hepsi[j].p !== 1) j--;
      ornek = hepsi.slice(i, j + 1);
    }
    if (ornek.length) {
      const kes = yakinVar ? 1 : 3, t0 = ornek[0].t, t1 = ornek[ornek.length - 1].t;
      ornek = ornek.filter(o => o.t >= t0 + kes && o.t <= t1 - kes);
    }
    // Uzun kayıtlar seyreltilir (hız için en fazla ~4000 an)
    const adim = Math.max(1, Math.ceil(ornek.length / 4000));
    if (adim > 1) ornek = ornek.filter((o, i) => i % adim === 0);
    // Her anın her duruşa uzaklığı (derece). Hareket anlarında az ağırlık; X = tanımsız (cebe koyma/çıkarma)
    const mal = ornek.map(o => {
      const w = o.s ? 1 : 0.35, r = {};
      ['K', 'R', 'S', 'O'].forEach(l => { r[l] = Math.min(aci(o.v, profil[l]), 50) * w; });
      r.X = 16 * w;
      return r;
    });
    const enCok = Math.max(beklenen + 2, 5);
    const sonuc = [];
    for (let n = 1; n <= enCok; n++) {
      const a = hizala(mal, sablon(n, true, adim));
      const b = n >= 3 ? hizala(mal, sablon(n, false, adim)) : a;
      sonuc.push({ n, maliyet: Math.min(a.maliyet, b.maliyet), ilk: n >= 3 ? a.maliyet <= b.maliyet : null, fark: Math.abs(a.maliyet - b.maliyet), yol: a.maliyet <= b.maliyet ? a.yol : b.yol });
    }
    sonuc.sort((x, y) => x.maliyet - y.maliyet);
    const en = sonuc[0], ikinci = sonuc[1];
    // Fark "derece × saniye" cinsinden: bir rekatlık secdeler kaçırılırsa ~100'ün üstünde olur
    const ara = ikinci ? (ikinci.maliyet - en.maliyet) * adim / 10 : 999;
    let guven = ara > 25 ? 'yuksek' : ara > 9 ? 'orta' : 'dusuk';

    // Zaman şeridi: hizalamanın yolu
    const dilim = [];
    en.yol.forEach((l, i) => {
      if (l === 'X') return;
      const ll = l === 'R' && !ay.ruku ? 'K' : l === 'O' && !ay.oturus ? 'K' : l;
      const t = (ornek[i].t - ornek[0].t);
      const son = dilim[dilim.length - 1];
      if (son && son.l === ll && t - son.bitis <= 0.3 * adim + 0.05) son.bitis = t;
      else dilim.push({ l: ll, bas: t, bitis: t });
    });
    dilim.forEach(x => { x.sure = Math.round((x.bitis - x.bas + 0.1 * adim) * 10) / 10; x.bas = Math.round(x.bas * 10) / 10; delete x.bitis; });

    const ilkOturus = en.n >= 3 && ay.oturus && en.fark * adim / 10 > 15 ? en.ilk : null;
    const uyari = (es.uyari || []).filter(u => !/secde saydım/.test(u));
    if (es.rekat && es.rekat !== en.n) guven = guven === 'yuksek' ? 'orta' : guven;
    return {
      rekat: en.n, guven, ara: Math.round(ara), ikinciRekat: ikinci ? ikinci.n : null,
      nS: es.nS, rukuyaGore: es.rukuyaGore, kalkisaGore: es.kalkisaGore, sezgisel: es.rekat || null,
      ilkOturus, sonOturus: es.sonOturus, uyari, ayrim: ay, dilim,
      sure: es.sure, baslik: es.baslik, zaman: es.zaman,
    };
  }

  return { DURUS, OGRET_ADIM, coz, ogren, birlestir, ayrim, incele, sezgisel };
})();

if (typeof module !== 'undefined') module.exports = REKAT;
