// =============================================================
// Namaz Vakti - hesap yardımcıları (ekrandan bağımsız, testte de çalışır)
// Vakitler Diyanet'in ilçe vakitlerinden gelir (ezanvakti.emushaf.net).
// =============================================================

const VAKITLER = [
  { k: 'imsak', ad: 'İmsak' },
  { k: 'gunes', ad: 'Güneş' },
  { k: 'ogle', ad: 'Öğle' },
  { k: 'ikindi', ad: 'İkindi' },
  { k: 'aksam', ad: 'Akşam' },
  { k: 'yatsi', ad: 'Yatsı' },
];

// Kıldım tablosu ve kaza sayacındaki namazlar (Hanefî'de vitir vaciptir, kazası gerekir)
const NAMAZLAR = [
  { k: 'sabah', ad: 'Sabah', bas: 'imsak', bit: 'gunes' },
  { k: 'ogle', ad: 'Öğle', bas: 'ogle', bit: 'ikindi' },
  { k: 'ikindi', ad: 'İkindi', bas: 'ikindi', bit: 'aksam' },
  { k: 'aksam', ad: 'Akşam', bas: 'aksam', bit: 'yatsi' },
  { k: 'yatsi', ad: 'Yatsı', bas: 'yatsi', bit: null },
  { k: 'vitir', ad: 'Vitir', bas: 'yatsi', bit: null },
];

const KABE = { lat: 21.422487, lon: 39.826206 };

const HICRI_AYLAR = ['Muharrem', 'Safer', 'Rebiülevvel', 'Rebiülâhir', 'Cemaziyelevvel', 'Cemaziyelâhir',
  'Recep', 'Şaban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];
const MILADI_AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const iki = n => String(n).padStart(2, '0');
const gunAnahtar = d => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
const anahtardanGun = a => { const [y, m, g] = a.split('-').map(Number); return new Date(y, m - 1, g, 12); };
const gunEkle = (d, n) => { const y = new Date(d); y.setDate(y.getDate() + n); return y; };
const dakika = s => { const [s1, d1] = String(s).split(':').map(Number); return s1 * 60 + d1; };
const saatYaz = dk => { dk = ((Math.round(dk) % 1440) + 1440) % 1440; return `${iki(Math.floor(dk / 60))}:${iki(dk % 60)}`; };

// --- İsim eşleştirme (Diyanet listeleri büyük harf, kimi Türkçe harfsiz) ---
function normal(s) {
  return String(s || '').toLocaleUpperCase('tr')
    .replace(/İ/g, 'I').replace(/I/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/Î/g, 'I').replace(/Û/g, 'U')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}
// İki ismin benzerliği (0-1, harf çiftleri yöntemi)
function benzerlik(a, b) {
  a = normal(a); b = normal(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ciftler = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const c = s.slice(i, i + 2); m.set(c, (m.get(c) || 0) + 1); } return m; };
  const A = ciftler(a), B = ciftler(b);
  let ortak = 0;
  for (const [c, n] of A) ortak += Math.min(n, B.get(c) || 0);
  return (2 * ortak) / Math.max(1, a.length - 1 + b.length - 1);
}
// liste: [{id, adlar:[...]}], adaylar: adres parçaları (önemliler önde)
function enIyiEslesme(liste, adaylar, esik = 0.72) {
  let iyi = null, puan = 0;
  adaylar.forEach((aday, sira) => {
    if (!aday) return;
    for (const o of liste) {
      for (const ad of o.adlar) {
        const p = benzerlik(ad, aday) - sira * 0.001;
        if (p > puan) { puan = p; iyi = o; }
      }
    }
  });
  return puan >= esik ? { o: iyi, puan } : null;
}

// --- Diyanet cevabını sadeleştir ---
function diyanetGunleri(json) {
  return (json || []).map(g => {
    const [gg, aa, yy] = g.MiladiTarihKisa.split('.').map(Number);
    const [hg, ha, hy] = String(g.HicriTarihKisa || '').split('.').map(Number);
    return {
      tarih: `${yy}-${iki(aa)}-${iki(gg)}`,
      hicri: hy ? { g: hg, a: ha, y: hy } : null,
      v: { imsak: g.Imsak, gunes: g.Gunes, ogle: g.Ogle, ikindi: g.Ikindi, aksam: g.Aksam, yatsi: g.Yatsi },
      kible: g.KibleSaati || null,
      dogus: g.GunesDogus || null,
      batis: g.GunesBatis || null,
    };
  }).sort((a, b) => a.tarih.localeCompare(b.tarih));
}

const gunBul = (gunler, d) => { const a = gunAnahtar(d); return gunler.find(g => g.tarih === a) || null; };
const vakitTarihi = (gun, k) => { const d = anahtardanGun(gun.tarih); const m = dakika(gun.v[k]); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d; };

// Şu an hangi vakitteyiz, sıradaki hangisi?
function durum(gunler, simdi) {
  const bugun = gunBul(gunler, simdi);
  if (!bugun) return null;
  const dun = gunBul(gunler, gunEkle(simdi, -1));
  const yarin = gunBul(gunler, gunEkle(simdi, 1));
  const liste = [];
  if (dun) liste.push({ k: 'yatsi', zaman: vakitTarihi(dun, 'yatsi') });
  VAKITLER.forEach(v => liste.push({ k: v.k, zaman: vakitTarihi(bugun, v.k) }));
  if (yarin) liste.push({ k: 'imsak', zaman: vakitTarihi(yarin, 'imsak'), yarin: true });
  let simdiki = null, sonraki = null;
  for (const o of liste) {
    if (o.zaman <= simdi) simdiki = o;
    else { sonraki = o; break; }
  }
  return {
    bugun,
    simdiki: simdiki && simdiki.k,
    sonraki: sonraki && sonraki.k,
    sonrakiZaman: sonraki && sonraki.zaman,
    kalanMs: sonraki ? sonraki.zaman - simdi : null,
    oncekiZaman: simdiki && simdiki.zaman,
  };
}

function kalanYazi(ms) {
  const top = Math.max(0, Math.floor(ms / 1000));
  const s = Math.floor(top / 3600), d = Math.floor((top % 3600) / 60), sn = top % 60;
  return { s, d, sn, kisa: s ? `${s} sa ${d} dk` : d ? `${d} dk` : `${sn} sn` };
}

// Hanefî'de namaz kılınması mekruh vakitler (Diyanet'in yaklaşık süreleri)
function kerahatler(gun) {
  const g = dakika(gun.v.gunes), o = dakika(gun.v.ogle), a = dakika(gun.v.aksam);
  return [
    { k: 'dogus', ad: 'Güneş doğarken', bas: g, bit: g + 45, not: 'Güneş doğduktan sonra yaklaşık 45 dakika.' },
    { k: 'istiva', ad: 'Güneş tepedeyken', bas: o - 45, bit: o, not: 'Öğle vaktinden önceki yaklaşık 45 dakika.' },
    { k: 'batis', ad: 'Güneş batarken', bas: a - 45, bit: a, not: 'Akşamdan önceki yaklaşık 45 dakika. O günün ikindisi kılınmadıysa kerahatle de olsa kılınır.' },
  ];
}
function simdikiKerahat(gun, simdi) {
  const dk = simdi.getHours() * 60 + simdi.getMinutes() + simdi.getSeconds() / 60;
  return kerahatler(gun).find(k => dk >= k.bas && dk < k.bit) || null;
}

// --- Hicrî takvim ---
let hicriBicim = null;
function hicriHam(d) {
  try {
    hicriBicim = hicriBicim || new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
    const p = {};
    hicriBicim.formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return { g: +p.day, a: +p.month, y: parseInt(p.year, 10) };
  } catch (e) { return null; }
}
// fark: Diyanet takvimiyle aradaki gün farkı (Diyanet'in tarihine göre ayarlanır)
function hicri(d, fark = 0) { return hicriHam(gunEkle(d, fark)); }
function hicriYazi(h) { return h ? `${h.g} ${HICRI_AYLAR[h.a - 1]} ${h.y}` : ''; }
function hicriSira(h) { return h.y * 400 + h.a * 32 + h.g; }

// Diyanet'in verdiği hicrî tarihe göre gün farkını bul (-2..2).
// Ay başları değişebildiği için listenin EN SON gününe göre bulunur.
function hicriFarkBul(tarih, diyanetHicri) {
  if (!diyanetHicri) return 0;
  const d = anahtardanGun(tarih);
  for (const f of [0, 1, -1, 2, -2]) {
    const h = hicri(d, f);
    if (h && h.g === diyanetHicri.g && h.a === diyanetHicri.a && h.y === diyanetHicri.y) return f;
  }
  return 0;
}

// Diyanet listesindeki hicrî tarihler: "1448-7-1" → "2026-12-10"
function bilinenHicriler(gunler) {
  const m = {};
  (gunler || []).forEach(x => { if (x.hicri) m[`${x.hicri.y}-${x.hicri.a}-${x.hicri.g}`] = x.tarih; });
  return m;
}
// Hicrî tarihin miladî karşılığı (Diyanet listesinde varsa oradan)
function hicridenMiladi(y, a, g, fark = 0, bilinen = null) {
  const b = bilinen && bilinen[`${y}-${a}-${g}`];
  if (b) return anahtardanGun(b);
  const tahmin = new Date(622, 6, 16, 12);
  tahmin.setDate(tahmin.getDate() + Math.round((y - 1) * 354.367 + (a - 1) * 29.5306 + (g - 1)));
  const hedef = y * 400 + a * 32 + g;
  for (let i = -6; i <= 6; i++) {
    const d = gunEkle(tahmin, i);
    const h = hicri(d, fark);
    if (h && hicriSira(h) === hedef) return d;
  }
  return null;
}
// Hicrî ayın son günü (29 ya da 30)
function ayinSonGunu(y, a, fark = 0, bilinen = null) {
  const ilk = hicridenMiladi(y, a, 1, fark, bilinen);
  const sonrakiIlk = a === 12 ? hicridenMiladi(y + 1, 1, 1, fark, bilinen) : hicridenMiladi(y, a + 1, 1, fark, bilinen);
  return ilk && sonrakiIlk ? gunEkle(sonrakiIlk, -1) : null;
}

// Mübarek gün ve geceler. gece:true olanlar o tarihin AKŞAMI başlar.
function mubarekGunler(hicriYil, fark = 0, bilinen = null) {
  const t = (a, g) => hicridenMiladi(hicriYil, a, g, fark, bilinen);
  const l = [];
  const ekle = (ad, d, gece = false, aciklama = '') => { if (d) l.push({ ad, tarih: gunAnahtar(d), gece, aciklama }); };
  ekle('Hicrî Yılbaşı', t(1, 1), false, `${hicriYil} yılının ilk günü`);
  ekle('Aşure Günü', t(1, 10));
  ekle('Mevlid Kandili', t(3, 11), true, 'Peygamber Efendimizin doğum gecesi');
  const recep1 = t(7, 1);
  ekle('Üç Ayların Başlangıcı', recep1);
  if (recep1) {
    let cuma = new Date(recep1);
    while (cuma.getDay() !== 5) cuma = gunEkle(cuma, 1);
    ekle('Regaip Kandili', gunEkle(cuma, -1), true, 'Recep ayının ilk cuma gecesi');
  }
  ekle('Miraç Kandili', t(7, 26), true);
  ekle('Berat Kandili', t(8, 14), true);
  const ramazan1 = t(9, 1);
  ekle('Ramazan Başlangıcı', ramazan1, false, 'İlk oruç; ilk teravih bir önceki akşam');
  ekle('Kadir Gecesi', t(9, 26), true);
  const bayram1 = t(10, 1);
  if (bayram1) {
    ekle('Ramazan Bayramı Arifesi', gunEkle(bayram1, -1));
    for (let i = 0; i < 3; i++) ekle(`Ramazan Bayramı ${i + 1}. Gün`, gunEkle(bayram1, i));
  }
  ekle('Kurban Bayramı Arifesi', t(12, 9));
  for (let i = 0; i < 4; i++) ekle(`Kurban Bayramı ${i + 1}. Gün`, t(12, 10 + i));
  return l.sort((a, b) => a.tarih.localeCompare(b.tarih));
}

// --- Kıble ---
function kibleAcisi(lat, lon) {
  const r = Math.PI / 180;
  const f1 = lat * r, f2 = KABE.lat * r, dl = (KABE.lon - lon) * r;
  const y = Math.sin(dl);
  const x = Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function mesafeKm(a, b) {
  const r = Math.PI / 180, R = 6371;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Haftanın pazartesisi
function haftaBasi(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); const g = (x.getDay() + 6) % 7; return gunEkle(x, -g); }

if (typeof module !== 'undefined') {
  module.exports = {
    VAKITLER, NAMAZLAR, KABE, HICRI_AYLAR, MILADI_AYLAR, GUNLER,
    gunAnahtar, anahtardanGun, gunEkle, dakika, saatYaz, normal, benzerlik, enIyiEslesme,
    diyanetGunleri, gunBul, vakitTarihi, durum, kalanYazi, kerahatler, simdikiKerahat,
    hicri, hicriYazi, hicriFarkBul, bilinenHicriler, hicridenMiladi, ayinSonGunu, mubarekGunler, kibleAcisi, mesafeKm, haftaBasi,
  };
}
