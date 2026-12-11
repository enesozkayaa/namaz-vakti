// =============================================================
// Namaz Vakti - ekran ve davranışlar
// Vakitler: Diyanet ilçe vakitleri (ezanvakti.emushaf.net)
// Konumdan ilçe: OpenStreetMap Nominatim. Diğer her şey sadece bu telefonda.
// =============================================================

const $ = id => document.getElementById(id);
const API = 'https://ezanvakti.emushaf.net';
const KAYIT = 'namazVakti';
const LISTE_ONEK = 'namazVakti-liste-';

// Telefon titreyebiliyor mu? (iPhone'da Safari titreşime izin vermez)
const TITRESIM_VAR = typeof navigator.vibrate === 'function' && !/iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- Kayıt ----------
function varsayilan() {
  return {
    ayar: {
      otoKonum: true,
      hatirlat: { imsak: false, gunes: false, ogle: true, ikindi: true, aksam: true, yatsi: true },
      once: 0,
      ekranOnce: 45,             // APK: ekran açıkken vakitten kaç dakika önce üstten haber versin (0 = sadece vakit girince)
      baslangicAn: Date.now(),   // bundan önce vakti girenler kırmızı görünmez
    },
    yer: null,          // {ulke:{id,ad}, sehir:{id,ad}, ilce:{id,ad}, yaklasik, konumAni:{lat,lon}}
    sonKonum: null,     // son GPS {lat, lon}
    veri: null,         // {ilceId, alindi, gunler:[...]}
    kildim: {},         // {'2026-12-04': {sabah:1, ...}}
    kazaEk: {},         // kaza borcuna eklenmiş kılınmayanlar
    kaza: { sabah: 0, ogle: 0, ikindi: 0, aksam: 0, yatsi: 0, vitir: 0 },
    // Geri bildirim seçenekleri: her basışta / hedefte, ses / titreşim (titreşimi olmayan telefonda ses açık başlar)
    zikir: { ad: 'Sübhânallah', sayi: 0, hedef: 33, tur: 0, sesTik: !TITRESIM_VAR, sesHedef: !TITRESIM_VAR, titTik: TITRESIM_VAR, titHedef: TITRESIM_VAR },
    calindi: {},        // bugün çalınan hatırlatmalar
  };
}
function yukle() {
  const v = varsayilan();
  try {
    const k = JSON.parse(localStorage.getItem(KAYIT) || 'null');
    if (k) {
      Object.assign(v, k);
      v.ayar = Object.assign(varsayilan().ayar, k.ayar);
      v.ayar.hatirlat = Object.assign(varsayilan().ayar.hatirlat, k.ayar && k.ayar.hatirlat);
      v.kaza = Object.assign(varsayilan().kaza, k.kaza);
      v.zikir = Object.assign(varsayilan().zikir, k.zikir);
      if (k.zikir && typeof k.zikir.ses === 'boolean' && k.zikir.sesTik === undefined) { v.zikir.sesTik = v.zikir.sesHedef = k.zikir.ses; delete v.zikir.ses; }
    }
  } catch (e) { /* bozuk kayıt: baştan */ }
  return v;
}
let d = yukle();
const kaydet = () => { try { localStorage.setItem(KAYIT, JSON.stringify(d)); } catch (e) { /* yer yok */ } };

// ---------- Küçük yardımcılar ----------
const yaz = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const tarihUzun = t => { const x = typeof t === 'string' ? anahtardanGun(t) : t; return `${x.getDate()} ${MILADI_AYLAR[x.getMonth()]} ${x.getFullYear()} ${GUNLER[x.getDay()]}`; };
const tarihKisa = t => { const x = typeof t === 'string' ? anahtardanGun(t) : t; return `${x.getDate()} ${MILADI_AYLAR[x.getMonth()].slice(0, 3)} ${KISA_GUN[x.getDay()]}`; };
const KISA_GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const vakitAdi = k => (VAKITLER.find(v => v.k === k) || {}).ad || k;
const gunFarki = (a, b) => Math.round((anahtardanGun(b) - anahtardanGun(a)) / 86400000);

let seritZaman = null;
function serit(yazi, sure = 6000) {
  $('uyariYazi').textContent = yazi;
  $('uyariSerit').hidden = false;
  clearTimeout(seritZaman);
  if (sure) seritZaman = setTimeout(() => { $('uyariSerit').hidden = true; }, sure);
}
$('btnUyariKapat').onclick = () => { $('uyariSerit').hidden = true; };

// ---------- Diyanet listeleri ----------
async function getir(yol) {
  const r = await fetch(API + yol);
  if (!r.ok) throw new Error('Sunucu cevap vermedi');
  return r.json();
}
async function liste(tur, id = '') {
  const anahtar = LISTE_ONEK + tur + id;
  try {
    const k = JSON.parse(localStorage.getItem(anahtar) || 'null');
    if (k && Date.now() - k.t < 30 * 86400000) return k.l;
  } catch (e) { /* yok say */ }
  const j = await getir(`/${tur}${id ? '/' + id : ''}`);
  const l = j.map(x => {
    if (tur === 'ulkeler') return { id: x.UlkeID, ad: x.UlkeAdi, adlar: [x.UlkeAdi, x.UlkeAdiEn] };
    if (tur === 'sehirler') return { id: x.SehirID, ad: x.SehirAdi, adlar: [x.SehirAdi, x.SehirAdiEn] };
    return { id: x.IlceID, ad: x.IlceAdi, adlar: [x.IlceAdi, x.IlceAdiEn] };
  });
  try { localStorage.setItem(anahtar, JSON.stringify({ t: Date.now(), l })); } catch (e) { /* yer yok */ }
  return l;
}
const guzelAd = s => String(s || '').toLocaleLowerCase('tr').replace(/(^|[\s\-/(])(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr'));
const yerAdi = y => {
  if (!y) return 'Konum seçilmedi';
  const ilce = guzelAd(y.ilce.ad), sehir = guzelAd(y.sehir.ad);
  return normal(ilce) === normal(sehir) ? ilce : `${ilce}, ${sehir}`;
};

// ---------- Konum ----------
function konumAl() {
  return new Promise((ok, red) => {
    if (!navigator.geolocation) { red(new Error('Bu telefon konum vermiyor')); return; }
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      e => red(new Error(e.code === 1 ? 'Konum izni verilmedi' : 'Konum bulunamadı')),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60000 },
    );
  });
}
async function konumdanIlce(k) {
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${k.lat.toFixed(4)}&lon=${k.lon.toFixed(4)}&zoom=10&accept-language=en`);
  if (!r.ok) throw new Error('Yer adı bulunamadı');
  const j = await r.json();
  const a = j.address || {};
  const ulkeler = await liste('ulkeler');
  let ulke = a.country_code === 'tr' ? ulkeler.find(u => u.id === '2') : null;
  if (!ulke) { const e = enIyiEslesme(ulkeler, [a.country]); ulke = e && e.o; }
  if (!ulke) throw new Error('Ülke Diyanet listesinde bulunamadı');
  const sehirler = await liste('sehirler', ulke.id);
  const sAday = [a.province, a.state, a.city, a.county, a.state_district, a.region, a.town, a.municipality];
  let sehirE = enIyiEslesme(sehirler, sAday);
  if (!sehirE && sehirler.length === 1) sehirE = { o: sehirler[0] };
  if (!sehirE) { const h = new Error('Şehir bulunamadı'); h.ulke = ulke; throw h; }
  const sehir = sehirE.o;
  const ilceler = await liste('ilceler', sehir.id);
  const iAday = [a.town, a.city_district, a.district, a.county, a.city, a.municipality, a.village, a.suburb];
  const ilceE = enIyiEslesme(ilceler, iAday, 0.8);
  let ilce = ilceE && ilceE.o, yaklasik = false;
  if (!ilce) {
    ilce = ilceler.find(i => normal(i.ad) === normal(sehir.ad)) || ilceler.find(i => normal(i.ad).includes('MERKEZ')) || ilceler[0];
    yaklasik = true;
  }
  const sade = o => ({ id: o.id, ad: o.ad });
  return { ulke: sade(ulke), sehir: sade(sehir), ilce: sade(ilce), yaklasik, konumAni: { lat: k.lat, lon: k.lon } };
}

// Açılışta / düğmeyle konumdan ilçe bul. zorla: kullanıcı kendisi istedi
async function konumuGuncelle(zorla = false) {
  const k = await konumAl();
  d.sonKonum = k;
  kaydet();
  kibleCiz();
  // Elle seçilmiş ve henüz konumu bilinmiyorsa: bu konumu o seçimin yeri say
  if (!zorla && d.yer && !d.yer.konumAni) { d.yer.konumAni = k; kaydet(); return false; }
  if (!zorla && d.yer && d.yer.konumAni && mesafeKm(k, d.yer.konumAni) < 5) return false;
  const y = await konumdanIlce(k);
  const degisti = !d.yer || d.yer.ilce.id !== y.ilce.id;
  d.yer = y;
  kaydet();
  if (degisti) {
    yaz($('yerAd'), yerAdi(d.yer));
    await vakitleriGetir(true);
    if (!zorla) serit(`📍 Konumun değişti: ${yerAdi(d.yer)}`);
  }
  return degisti;
}

// ---------- Vakitler ----------
function veriYeterli() {
  if (!d.veri || !d.yer || d.veri.ilceId !== d.yer.ilce.id) return false;
  const son = d.veri.gunler[d.veri.gunler.length - 1];
  return son && gunFarki(gunAnahtar(new Date()), son.tarih) >= 10;
}
async function vakitleriGetir(zorla = false) {
  if (!d.yer) return;
  if (!zorla && veriYeterli()) return;
  try {
    $('veriDurum').textContent = 'Vakitler alınıyor…';
    const j = await getir('/vakitler/' + d.yer.ilce.id);
    const gunler = diyanetGunleri(j);
    if (!gunler.length) throw new Error('Boş liste');
    d.veri = { ilceId: d.yer.ilce.id, alindi: Date.now(), gunler };
    kaydet();
  } catch (e) {
    console.warn(e);
  }
  hepsiniCiz();
}
const gunler = () => (d.veri && d.yer && d.veri.ilceId === d.yer.ilce.id ? d.veri.gunler : []);
function hicriBilgi() {
  const g = gunler();
  const son = g[g.length - 1];
  return { fark: son ? hicriFarkBul(son.tarih, son.hicri) : 0, bilinen: bilinenHicriler(g) };
}
const ramazanMi = gun => !!(gun && gun.hicri && gun.hicri.a === 9);

// ---------- Sayfalar ----------
let sayfa = 'vakitler';
document.querySelectorAll('#altMenu button').forEach(b => {
  b.onclick = () => sayfaAc(b.dataset.sayfa);
});
function sayfaAc(s) {
  sayfa = s;
  document.querySelectorAll('#altMenu button').forEach(b => b.classList.toggle('secili', b.dataset.sayfa === s));
  document.querySelectorAll('.sayfa').forEach(el => { el.hidden = el.id !== 's-' + s; });
  window.scrollTo(0, 0);
  if (s === 'takvim') takvimCiz();
  if (s === 'kildim') kildimCiz();
  if (s === 'kible') kibleCiz();
  if (s === 'rekat' && window.rekatCiz) rekatCiz();
  if (s === 'zikir') { zikirCiz(); ekranAcik(true); } else ekranAcik(false);
}

// ---------- Vakitler sayfası ----------
function vakitlerCiz() {
  const simdi = new Date();
  const g = gunler();
  const bugun = gunBul(g, simdi);
  yaz($('miladi'), tarihUzun(simdi));
  yaz($('hicriBugun'), bugun && bugun.hicri ? hicriYazi(bugun.hicri) : hicriYazi(hicri(simdi, hicriBilgi().fark)));
  const ul = $('vakitListe');
  ul.replaceChildren();
  if (bugun) {
    VAKITLER.forEach(v => {
      const li = document.createElement('li');
      li.dataset.k = v.k;
      const ad = document.createElement('span'); ad.className = 'ad';
      ad.textContent = ramazanMi(bugun) && v.k === 'imsak' ? 'İmsak (sahur sonu)' : ramazanMi(bugun) && v.k === 'aksam' ? 'Akşam (iftar)' : v.ad;
      const saat = document.createElement('span'); saat.className = 'saat'; saat.textContent = bugun.v[v.k];
      const zil = document.createElement('button');
      zil.className = 'zil' + (d.ayar.hatirlat[v.k] ? ' acik' : '');
      zil.textContent = d.ayar.hatirlat[v.k] ? '🔔' : '🔕';
      zil.setAttribute('aria-label', `${v.ad} hatırlatması`);
      zil.onclick = () => {
        d.ayar.hatirlat[v.k] = !d.ayar.hatirlat[v.k];
        kaydet(); sesHazirla(); vakitlerCiz();
        serit(d.ayar.hatirlat[v.k] ? `🔔 ${v.ad} vaktinde uyarılacaksın ${APK ? '' : ' (uygulama açıkken)'}` : `🔕 ${v.ad} hatırlatması kapandı`, 3000);
      };
      li.append(ad, saat, zil);
      ul.append(li);
    });
    // Kerahat
    const kl = $('kerahatListe');
    kl.replaceChildren();
    kerahatler(bugun).forEach(k => {
      const li = document.createElement('li');
      li.dataset.k = k.k;
      li.innerHTML = `<span></span><b>${saatYaz(k.bas)} – ${saatYaz(k.bit)}</b>`;
      li.firstChild.textContent = k.ad;
      kl.append(li);
    });
  }
  $('kerahatKart').hidden = !bugun;
  // veri durumu
  if (!d.yer) $('veriDurum').textContent = '';
  else if (!g.length) $('veriDurum').textContent = '⚠️ Vakitler alınamadı. İnternete bağlanınca kendiliğinden gelecek.';
  else {
    const son = g[g.length - 1];
    $('veriDurum').textContent = `Diyanet ilçe vakitleri • ${tarihKisa(son.tarih).replace(/ \S+$/, '')} tarihine kadar telefona kayıtlı, internetsiz de çalışır.`;
  }
  sayacCiz();
  apkVakitGonder();
}

function sayacCiz() {
  const simdi = new Date();
  const g = gunler();
  const dr = g.length ? durum(g, simdi) : null;
  if (!dr || !dr.sonraki) {
    yaz($('sayacUst'), d.yer ? 'Vakitler bekleniyor' : 'Önce konumunu seç');
    yaz($('sayacVakit'), '–'); yaz($('sayacKalan'), '–'); yaz($('sayacSaat'), '');
    document.title = 'Namaz Vakti';
    return;
  }
  const ram = ramazanMi(dr.bugun);
  let ad = vakitAdi(dr.sonraki);
  if (ram && dr.sonraki === 'aksam') ad = 'İftar';
  if (ram && dr.sonraki === 'imsak') ad = 'İmsak (sahur sonu)';
  const k = kalanYazi(dr.kalanMs);
  yaz($('sayacUst'), dr.sonraki === 'gunes' ? 'Güneşin doğmasına' : `${ad} vaktine`);
  yaz($('sayacVakit'), ad);
  yaz($('sayacKalan'), k.s ? `${k.s}:${String(k.d).padStart(2, '0')}:${String(k.sn).padStart(2, '0')}` : `${k.d}:${String(k.sn).padStart(2, '0')}`);
  const sonSaat = `${String(dr.sonrakiZaman.getHours()).padStart(2, '0')}:${String(dr.sonrakiZaman.getMinutes()).padStart(2, '0')}`;
  const simdikiYazi = dr.simdiki === 'gunes' ? 'şu an kuşluk vakti' : dr.simdiki ? `şu an ${vakitAdi(dr.simdiki).toLocaleLowerCase('tr')} vakti` : '';
  yaz($('sayacSaat'), `${vakitAdi(dr.sonraki)} ${sonSaat}${simdikiYazi ? ' • ' + simdikiYazi : ''}`);
  if (dr.oncekiZaman) {
    const oran = (simdi - dr.oncekiZaman) / (dr.sonrakiZaman - dr.oncekiZaman);
    $('ilerleme').firstChild.style.width = `${Math.max(0, Math.min(1, oran)) * 100}%`;
  }
  document.title = `${ad} ${k.kisa} • Namaz Vakti`;
  // ana ekran simgesinde dakika (destekleyen telefonlarda)
  if ('setAppBadge' in navigator) {
    const dk = Math.ceil(dr.kalanMs / 60000);
    if (dk <= 99) navigator.setAppBadge(dk).catch(() => {}); else navigator.clearAppBadge().catch(() => {});
  }
  // listede şimdiki / sıradaki
  document.querySelectorAll('#vakitListe li').forEach(li => {
    const z = vakitTarihi(dr.bugun, li.dataset.k);
    li.classList.toggle('simdi', li.dataset.k === dr.simdiki && dr.simdiki !== 'gunes' && !(dr.simdiki === 'yatsi' && z > simdi));
    li.classList.toggle('sonraki', li.dataset.k === dr.sonraki && dr.sonrakiZaman.getDate() === simdi.getDate());
    li.classList.toggle('gecti', z <= simdi && li.dataset.k !== dr.simdiki);
  });
  // kerahat
  const ker = simdikiKerahat(dr.bugun, simdi);
  $('kerahatSimdi').hidden = !ker;
  if (ker) yaz($('kerahatSimdi'), `Şu an kerahat vakti (${ker.ad.toLocaleLowerCase('tr')}), ${saatYaz(ker.bit)}'e kadar. ${ker.not}`);
  document.querySelectorAll('#kerahatListe li').forEach(li => li.classList.toggle('simdi', !!ker && li.dataset.k === ker.k));
}

// ---------- Hatırlatma ----------
let ac = null;
function sesHazirla() {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch (e) { /* ses yok */ }
}
document.addEventListener('pointerdown', sesHazirla, { once: true });
function zil() {
  sesHazirla();
  if (!ac) return;
  const t0 = ac.currentTime + 0.05;
  // yumuşak "ding-dong", üç kez
  [[0, 784], [0.55, 622.25], [1.6, 784], [2.15, 622.25], [3.2, 784], [3.75, 622.25]].forEach(([s, f]) => {
    [1, 2.01].forEach((kat, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * kat;
      const t = t0 + s, guc = i ? 0.05 : 0.22;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(guc, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g).connect(ac.destination);
      o.start(t); o.stop(t + 1.7);
    });
  });
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}
// Zikir sesi: titreşimi olmayan telefonlarda (iPhone) her dokunuşta küçük bir "tık", tur bitince hafif çift ton
function zikirSes(tur) {
  sesHazirla();
  if (!ac) return;
  const t0 = ac.currentTime + 0.01;
  const ton = (f, bas, sure, guc, tip = 'sine') => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = tip; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0 + bas);
    g.gain.linearRampToValueAtTime(guc, t0 + bas + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + bas + sure);
    o.connect(g).connect(ac.destination);
    o.start(t0 + bas); o.stop(t0 + bas + sure + 0.02);
  };
  if (tur) { ton(880, 0, 0.35, 0.18); ton(1318.5, 0.16, 0.5, 0.16); }
  else ton(1500, 0, 0.045, 0.12, 'triangle');
}
async function bildir(baslik, govde) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const sec = { body: govde, icon: 'ikonlar/ikon-192.png', badge: 'ikonlar/ikon-192.png', tag: 'namaz-vakti', renotify: true };
  try {
    const kayit = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (kayit) await kayit.showNotification(baslik, sec); else new Notification(baslik, sec);
  } catch (e) { try { new Notification(baslik, sec); } catch (e2) { /* olmadı */ } }
}
function hatirlatmaKontrol() {
  const simdi = new Date();
  const bugun = gunBul(gunler(), simdi);
  if (!bugun) return;
  const once = +d.ayar.once || 0;
  // eski kayıtları temizle
  Object.keys(d.calindi).forEach(a => { if (!a.startsWith(bugun.tarih)) delete d.calindi[a]; });
  // "X dakika önce" seçiliyse önce o an, vakit girince de bir kez daha
  VAKITLER.forEach(v => (once ? [once, 0] : [0]).forEach(once => {
    if (!d.ayar.hatirlat[v.k]) return;
    const hedef = new Date(vakitTarihi(bugun, v.k) - once * 60000);
    const anahtar = `${bugun.tarih}-${v.k}-${once}`;
    const gecen = simdi - hedef;
    if (gecen >= 0 && gecen < 10 * 60000 && !d.calindi[anahtar]) {
      d.calindi[anahtar] = 1; kaydet();
      const ram = ramazanMi(bugun);
      let yazi;
      if (once) yazi = `${v.k === 'gunes' ? 'Güneşin doğmasına' : v.ad + ' vaktine'} ${once} dakika kaldı (${bugun.v[v.k]})`;
      else if (v.k === 'imsak') yazi = ram ? 'İmsak vakti: sahur bitti, sabah namazı vakti girdi' : 'İmsak: sabah namazı vakti girdi';
      else if (v.k === 'gunes') yazi = 'Güneş doğdu: sabah namazının vakti çıktı';
      else if (v.k === 'aksam' && ram) yazi = 'İftar vakti! Akşam namazı vakti girdi';
      else yazi = `${v.ad} namazı vakti girdi`;
      serit(`🕌 ${yazi}`, 0);
      if (APK) return; // Android uygulamasında sesli bildirimi telefon kendisi verir (çift çalmasın)
      zil();
      bildir('Namaz Vakti', `${yazi} • ${yerAdi(d.yer)}`);
    }
  }));
}

// ---------- Takvim ----------
function takvimCiz() {
  const g = gunler();
  const bugunA = gunAnahtar(new Date());
  const bugun = g.find(x => x.tarih === bugunA);
  const ram = ramazanMi(bugun);
  $('tabloBaslik').textContent = ram ? `🌙 İmsakiye (Ramazan ${bugun.hicri.y})` : '🗓️ Aylık vakitler';
  const tb = $('aylikTablo').tBodies[0];
  tb.replaceChildren();
  g.filter(x => x.tarih >= bugunA).forEach(x => {
    const tr = document.createElement('tr');
    if (x.tarih === bugunA) tr.className = 'bugun';
    if (anahtardanGun(x.tarih).getDay() === 5) tr.classList.add('cuma');
    const r = ramazanMi(x);
    const hucre = (s, vurgu) => { const td = document.createElement('td'); td.textContent = s; if (vurgu) td.className = 'vurgu'; tr.append(td); };
    hucre(tarihKisa(x.tarih) + (r ? ` (${x.hicri.g})` : ''));
    VAKITLER.forEach(v => hucre(x.v[v.k], r && (v.k === 'imsak' || v.k === 'aksam')));
    tb.append(tr);
  });
  $('tabloNot').textContent = g.length
    ? `${yerAdi(d.yer)} için Diyanet'in yayınladığı günler. Yeni günler internete bağlandıkça kendiliğinden eklenir.${ram ? ' Kalın yazılanlar imsak (sahur sonu) ve iftar.' : ''}`
    : 'Vakitler henüz alınamadı.';

  // Mübarek gün ve geceler
  const { fark, bilinen } = hicriBilgi();
  const h = (bugun && bugun.hicri) || hicri(new Date(), fark);
  const liste = [...mubarekGunler(h.y, fark, bilinen), ...mubarekGunler(h.y + 1, fark, bilinen)]
    .filter(m => m.tarih >= bugunA && gunFarki(bugunA, m.tarih) <= 380);
  const ul = $('mubarekListe');
  ul.replaceChildren();
  liste.forEach(m => {
    const li = document.createElement('li');
    const fk = gunFarki(bugunA, m.tarih);
    if (fk === 0) li.className = 'bugun';
    const sol = document.createElement('div');
    const b = document.createElement('b'); b.textContent = (m.gece ? '🕯️ ' : '🌙 ') + m.ad;
    const s = document.createElement('small'); s.textContent = tarihUzun(m.tarih) + (m.gece ? ' akşamı' : '') + (m.aciklama ? ` • ${m.aciklama}` : '');
    sol.append(b, s);
    const sag = document.createElement('span'); sag.className = 'kalan';
    sag.textContent = fk === 0 ? (m.gece ? 'Bu akşam' : 'Bugün') : fk === 1 ? (m.gece ? 'Yarın akşam' : 'Yarın') : `${fk} gün`;
    li.append(sol, sag);
    ul.append(li);
  });
}

// ---------- Kıldım tablosu ----------
let haftaKaydir = 0;
$('btnHaftaGeri').onclick = () => { haftaKaydir--; kildimCiz(); };
$('btnHaftaIleri').onclick = () => { if (haftaKaydir < 0) { haftaKaydir++; kildimCiz(); } };

// Bir namazın vakti girdi mi / çıktı mı
function namazZamani(tarih, n, ne) {
  const gun = gunBul(gunler(), anahtardanGun(tarih));
  const kk = ne === 'bas' ? n.bas : n.bit;
  if (kk === null) {
    // yatsı ve vitir sabaha (ertesi günün imsakına) kadar
    const ertesi = gunAnahtar(gunEkle(anahtardanGun(tarih), 1));
    const eg = gunBul(gunler(), anahtardanGun(ertesi));
    if (eg) return vakitTarihi(eg, 'imsak');
    const x = anahtardanGun(ertesi); x.setHours(5, 0, 0, 0); return x;
  }
  if (gun) return vakitTarihi(gun, kk);
  const x = anahtardanGun(tarih); x.setHours(ne === 'bas' ? 0 : 23, 59, 0, 0); return x;
}
function hucreDurumu(tarih, n) {
  if (d.kildim[tarih] && d.kildim[tarih][n.k]) return 'kildi';
  if (d.kazaEk[tarih] && d.kazaEk[tarih][n.k]) return 'kazada';
  const simdi = new Date();
  if (namazZamani(tarih, n, 'bas') > simdi) return 'gelmedi';
  if (namazZamani(tarih, n, 'bit') <= simdi && namazZamani(tarih, n, 'bas') >= d.ayar.baslangicAn) return 'kacti';
  return 'bos';
}
function kildimCiz() {
  const bas = gunEkle(haftaBasi(new Date()), haftaKaydir * 7);
  const son = gunEkle(bas, 6);
  const ayni = bas.getMonth() === son.getMonth();
  $('haftaAd').textContent = `${bas.getDate()}${ayni ? '' : ' ' + MILADI_AYLAR[bas.getMonth()]} – ${son.getDate()} ${MILADI_AYLAR[son.getMonth()]}` + (haftaKaydir === 0 ? ' (bu hafta)' : '');
  $('btnHaftaIleri').disabled = haftaKaydir >= 0;
  $('btnHaftaIleri').style.opacity = haftaKaydir >= 0 ? 0.35 : 1;
  const t = $('kildimTablo');
  t.tHead.innerHTML = '<tr><th></th>' + NAMAZLAR.map(n => `<th>${n.ad}</th>`).join('') + '</tr>';
  const tb = t.tBodies[0];
  tb.replaceChildren();
  const bugunA = gunAnahtar(new Date());
  const kacan = [];
  for (let i = 0; i < 7; i++) {
    const tarih = gunAnahtar(gunEkle(bas, i));
    const tr = document.createElement('tr');
    if (tarih === bugunA) tr.className = 'bugun';
    const td0 = document.createElement('td'); td0.className = 'gun';
    const g = anahtardanGun(tarih);
    td0.textContent = `${KISA_GUN[g.getDay()]} ${g.getDate()}`;
    tr.append(td0);
    NAMAZLAR.forEach(n => {
      const td = document.createElement('td');
      const b = document.createElement('button');
      const dr = hucreDurumu(tarih, n);
      b.className = 'hucre ' + dr;
      b.textContent = dr === 'kildi' ? '✔' : dr === 'kazada' ? 'kaza' : '';
      b.disabled = dr === 'gelmedi';
      b.setAttribute('aria-label', `${tarihKisa(tarih)} ${n.ad}`);
      if (dr === 'kacti') kacan.push({ tarih, n });
      b.onclick = () => hucreTikla(tarih, n);
      td.append(b);
      tr.append(td);
    });
    tb.append(tr);
  }
  // Özet
  const oz = $('haftaOzet');
  oz.replaceChildren();
  let kildiSay = 0, kazaSay = 0;
  for (let i = 0; i < 7; i++) {
    const tarih = gunAnahtar(gunEkle(bas, i));
    NAMAZLAR.forEach(n => { if (d.kildim[tarih] && d.kildim[tarih][n.k]) kildiSay++; if (d.kazaEk[tarih] && d.kazaEk[tarih][n.k]) kazaSay++; });
  }
  const p = document.createElement('div');
  if (kacan.length) {
    const say = {};
    kacan.forEach(x => { say[x.n.ad] = (say[x.n.ad] || 0) + 1; });
    p.innerHTML = `<span class="kirmizi">Bu hafta işaretlenmemiş ${kacan.length} namaz var:</span> `;
    p.append(Object.entries(say).map(([a, s]) => `${a} ${s}`).join(', ') + '. ');
    p.append(document.createElement('br'));
    p.append('Kılmadıysan kaza borcuna ekle; kıldıysan kutusuna dokun.');
    const btn = document.createElement('button');
    btn.className = 'ana-kucuk';
    btn.textContent = `➕ ${kacan.length} namazı kaza borcuma ekle`;
    btn.onclick = () => {
      kacan.forEach(x => {
        (d.kazaEk[x.tarih] = d.kazaEk[x.tarih] || {})[x.n.k] = 1;
        d.kaza[x.n.k] = (d.kaza[x.n.k] || 0) + 1;
      });
      kaydet(); kildimCiz();
      serit(`📿 ${kacan.length} namaz kaza borcuna eklendi`, 3000);
    };
    oz.append(p, btn);
  } else {
    p.textContent = `✔ Bu hafta ${kildiSay} namaz işaretlendi${kazaSay ? `, ${kazaSay} namaz kaza borcuna eklendi` : ''}.`;
    oz.append(p);
  }
  kazaCiz();
}
function hucreTikla(tarih, n) {
  const dr = hucreDurumu(tarih, n);
  const k = d.kildim[tarih] = d.kildim[tarih] || {};
  if (dr === 'kildi') {
    delete k[n.k];
  } else {
    k[n.k] = 1;
    // kazaya eklenmişti: artık kılındı, borçtan düş
    if (d.kazaEk[tarih] && d.kazaEk[tarih][n.k]) {
      delete d.kazaEk[tarih][n.k];
      d.kaza[n.k] = Math.max(0, (d.kaza[n.k] || 0) - 1);
    }
    if (navigator.vibrate) navigator.vibrate(20);
  }
  if (!Object.keys(k).length) delete d.kildim[tarih];
  kaydet(); kildimCiz();
}

function kazaCiz() {
  const kutu = $('kazaListe');
  kutu.replaceChildren();
  NAMAZLAR.forEach(n => {
    const s = document.createElement('div'); s.className = 'kaza-satir';
    const ad = document.createElement('span'); ad.className = 'ad'; ad.textContent = n.ad;
    const eksi = document.createElement('button'); eksi.className = 'kucuk-dugme'; eksi.textContent = '−'; eksi.setAttribute('aria-label', `${n.ad} kaza kıldım`);
    const gir = document.createElement('input'); gir.type = 'number'; gir.min = 0; gir.inputMode = 'numeric'; gir.value = d.kaza[n.k] || 0;
    const arti = document.createElement('button'); arti.className = 'kucuk-dugme'; arti.textContent = '+'; arti.setAttribute('aria-label', `${n.ad} kaza borcu ekle`);
    eksi.onclick = () => { d.kaza[n.k] = Math.max(0, (d.kaza[n.k] || 0) - 1); kaydet(); kazaCiz(); if (navigator.vibrate) navigator.vibrate(20); };
    arti.onclick = () => { d.kaza[n.k] = (d.kaza[n.k] || 0) + 1; kaydet(); kazaCiz(); };
    gir.onchange = () => { d.kaza[n.k] = Math.max(0, Math.floor(+gir.value || 0)); kaydet(); kazaCiz(); };
    s.append(ad, eksi, gir, arti);
    kutu.append(s);
  });
  const top = NAMAZLAR.reduce((t, n) => t + (d.kaza[n.k] || 0), 0);
  $('kazaToplam').textContent = top ? `Toplam kaza borcu: ${top} namaz` : 'Kaza borcun yok ✔';
}

// ---------- Kıble ----------
let pusulaAcik = false, yon = null, tamamTitredi = false;
function kibleCiz() {
  const bugun = gunBul(gunler(), new Date());
  $('kibleSaati').textContent = bugun && bugun.kible
    ? `☀️ Bugün saat ${bugun.kible}'da güneş tam kıble yönündedir. O saatte güneşe dönen kıbleye dönmüş olur.`
    : '';
  const k = d.sonKonum;
  if (!k) {
    $('kibleYazi').textContent = 'Kıble yönü için konum gerekli';
    $('kibleDurum').textContent = 'Üstteki 📍 düğmesinden "Konumumu bul"a dokun.';
    $('btnPusula').hidden = true;
    return;
  }
  $('btnPusula').hidden = pusulaAcik;
  const aci = kibleAcisi(k.lat, k.lon);
  $('kibleYazi').textContent = `Kıble: kuzeyden saat yönünde ${Math.round(aci)}°`;
  pusulaDondur();
}
function pusulaDondur() {
  if (!d.sonKonum) return;
  const aci = kibleAcisi(d.sonKonum.lat, d.sonKonum.lon);
  const bas = yon === null ? 0 : yon;
  $('kadran').style.transform = `rotate(${-bas}deg)`;
  $('kibleOk').style.transform = `rotate(${aci + 180}deg)`;
  if (yon === null) {
    if (!pusulaAcik) $('kibleDurum').textContent = 'Pusulayı başlatınca ok kıbleyi gösterir. Başlatmazsan: K harfini kuzeye çevir, ok kıbledir.';
    return;
  }
  const fark = ((aci - bas + 540) % 360) - 180;
  const tamam = Math.abs(fark) < 5;
  $('pusula').classList.toggle('tamam', tamam);
  $('kibleDurum').textContent = tamam ? '✔ Kıbleye dönüksün' : fark > 0 ? `Sağa dön (${Math.round(fark)}°)` : `Sola dön (${Math.round(-fark)}°)`;
  if (tamam && !tamamTitredi && navigator.vibrate) { navigator.vibrate(80); tamamTitredi = true; }
  if (!tamam) tamamTitredi = false;
}
function yonAl(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
  else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
  if (h === null) return;
  const ekran = (screen.orientation && screen.orientation.angle) || 0;
  yon = (h + ekran + 360) % 360;
  pusulaDondur();
}
$('btnPusula').onclick = async () => {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const izin = await DeviceOrientationEvent.requestPermission();
      if (izin !== 'granted') throw new Error('izin yok');
    }
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', yonAl);
    else window.addEventListener('deviceorientation', yonAl);
    pusulaAcik = true;
    $('btnPusula').hidden = true;
    $('kibleDurum').textContent = 'Pusula bekleniyor… Telefonu düz tut.';
    setTimeout(() => { if (yon === null) $('kibleDurum').textContent = 'Bu telefonda pusula bulunamadı. K harfini kuzeye çevirirsen ok kıbleyi gösterir.'; }, 3000);
  } catch (e) {
    $('kibleDurum').textContent = 'Pusula izni verilmedi.';
  }
};

// ---------- Zikirmatik ----------
let kilit = null;
async function ekranAcik(ac2) {
  try {
    if (ac2 && 'wakeLock' in navigator && !kilit) { kilit = await navigator.wakeLock.request('screen'); kilit.addEventListener('release', () => { kilit = null; }); }
    if (!ac2 && kilit) { await kilit.release(); kilit = null; }
  } catch (e) { /* desteklenmiyor */ }
}
function zikirCiz() {
  const z = d.zikir;
  $('zikirAd').value = z.ad;
  $('zikirHedef').value = String(z.hedef);
  ['sesTik', 'sesHedef', 'titTik', 'titHedef'].forEach(k => { $('zk-' + k).checked = !!z[k]; });
  $('zikirSayi').textContent = z.sayi;
  $('zikirHedefYazi').textContent = z.hedef ? `/ ${z.hedef}` : 'dokun';
  $('zikirTur').textContent = z.tur ? `${z.tur} tur tamamlandı (${z.tur * z.hedef + z.sayi} toplam)` : '';
}
$('zikirDugme').onclick = () => {
  const z = d.zikir;
  z.sayi++;
  if (z.hedef && z.sayi >= z.hedef) {
    z.tur++; z.sayi = 0;
    if (d.zikir.titHedef && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (d.zikir.sesHedef) zikirSes(true);
    $('zikirDugme').classList.add('tamam');
    setTimeout(() => $('zikirDugme').classList.remove('tamam'), 700);
  } else {
    if (d.zikir.titTik && navigator.vibrate) navigator.vibrate(12);
    if (d.zikir.sesTik) zikirSes(false);
  }
  kaydet(); zikirCiz();
};
$('btnZikirGeri').onclick = () => {
  const z = d.zikir;
  if (z.sayi > 0) z.sayi--;
  else if (z.tur > 0 && z.hedef) { z.tur--; z.sayi = z.hedef - 1; }
  kaydet(); zikirCiz();
};
$('btnZikirSifir').onclick = () => {
  if (!d.zikir.sayi && !d.zikir.tur) return;
  if (!confirm('Sayaç sıfırlansın mı?')) return;
  d.zikir.sayi = 0; d.zikir.tur = 0; kaydet(); zikirCiz();
};
$('zikirAd').onchange = () => { d.zikir.ad = $('zikirAd').value; d.zikir.sayi = 0; d.zikir.tur = 0; kaydet(); zikirCiz(); };
['sesTik', 'sesHedef', 'titTik', 'titHedef'].forEach(k => {
  $('zk-' + k).onchange = e => {
    d.zikir[k] = e.target.checked; kaydet();
    if (!e.target.checked) return;   // açınca nasıl olduğunu hemen duyur / hissettir
    if (k === 'sesTik') zikirSes(false); else if (k === 'sesHedef') zikirSes(true);
    else if (navigator.vibrate) navigator.vibrate(k === 'titTik' ? 12 : [200, 100, 200]);
  };
});
if (!TITRESIM_VAR) document.querySelectorAll('.zk-tit').forEach(el => { el.querySelector('input').disabled = true; el.classList.add('pasif'); });
if (!TITRESIM_VAR) $('zkTitNot').hidden = false;
$('zikirHedef').onchange = () => { d.zikir.hedef = +$('zikirHedef').value; d.zikir.tur = 0; kaydet(); zikirCiz(); };

// ---------- Yer seçimi penceresi ----------
async function selectDoldur(sel, l, secili) {
  sel.replaceChildren();
  l.forEach(o => { const op = document.createElement('option'); op.value = o.id; op.textContent = guzelAd(o.ad); sel.append(op); });
  if (secili && l.some(o => o.id === secili)) sel.value = secili;
}
let yerListeleri = { ulkeler: [], sehirler: [], ilceler: [] };
async function yerPenceresi(mesaj = '') {
  $('yerPerde').hidden = false;
  $('konumDurum').textContent = mesaj;
  try {
    yerListeleri.ulkeler = (await liste('ulkeler')).slice().sort((a, b) => (a.id === '2' ? -1 : b.id === '2' ? 1 : a.ad.localeCompare(b.ad, 'tr')));
    await selectDoldur($('secUlke'), yerListeleri.ulkeler, (d.yer && d.yer.ulke.id) || '2');
    await sehirleriYukle(d.yer && d.yer.sehir.id);
    await ilceleriYukle(d.yer && d.yer.ilce.id);
  } catch (e) {
    $('konumDurum').textContent = '⚠️ Liste alınamadı. İnternet bağlantını kontrol et.';
  }
}
async function sehirleriYukle(secili) {
  yerListeleri.sehirler = (await liste('sehirler', $('secUlke').value)).slice().sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  await selectDoldur($('secSehir'), yerListeleri.sehirler, secili);
}
async function ilceleriYukle(secili) {
  yerListeleri.ilceler = (await liste('ilceler', $('secSehir').value)).slice().sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  const sehirAd = (yerListeleri.sehirler.find(s => s.id === $('secSehir').value) || {}).ad;
  const merkez = yerListeleri.ilceler.find(i => normal(i.ad) === normal(sehirAd));
  await selectDoldur($('secIlce'), yerListeleri.ilceler, secili || (merkez && merkez.id));
}
$('secUlke').onchange = async () => { await sehirleriYukle(); await ilceleriYukle(); };
$('secSehir').onchange = () => ilceleriYukle();
$('btnYerKaydet').onclick = async () => {
  const bul = (l, id) => { const o = l.find(x => x.id === id); return o && { id: o.id, ad: o.ad }; };
  const ulke = bul(yerListeleri.ulkeler, $('secUlke').value), sehir = bul(yerListeleri.sehirler, $('secSehir').value), ilce = bul(yerListeleri.ilceler, $('secIlce').value);
  if (!ulke || !sehir || !ilce) return;
  d.yer = { ulke, sehir, ilce, yaklasik: false, konumAni: d.sonKonum || null, elle: true };
  kaydet();
  $('yerPerde').hidden = true;
  $('acilis').hidden = true;
  yaz($('yerAd'), yerAdi(d.yer));
  await vakitleriGetir(true);
};
$('btnKonumBul').onclick = async () => {
  const b = $('btnKonumBul');
  b.disabled = true;
  $('konumDurum').textContent = '📍 Konum bulunuyor…';
  try {
    await konumuGuncelle(true);
    $('yerPerde').hidden = true;
    $('acilis').hidden = true;
    serit(`📍 ${yerAdi(d.yer)}${d.yer.yaklasik ? ' (en yakın Diyanet ilçesi)' : ''}`, 4000);
  } catch (e) {
    $('konumDurum').textContent = `⚠️ ${e.message}. Aşağıdan kendin seçebilirsin.`;
    if (e.ulke) { $('secUlke').value = e.ulke.id; await sehirleriYukle(); await ilceleriYukle(); }
  } finally { b.disabled = false; }
};
$('btnYer').onclick = () => yerPenceresi();

// ---------- Ayarlar ----------
function ayarlariCiz() {
  $('ayarOtoKonum').checked = !!d.ayar.otoKonum;
  $('ayarOnce').value = String(d.ayar.once || 0);
  $('ayarBaslangic').value = gunAnahtar(new Date(d.ayar.baslangicAn));
  const kutu = $('ayarHatirlat');
  kutu.className = 'hatirlat-izgara';
  kutu.replaceChildren();
  VAKITLER.forEach(v => {
    const l = document.createElement('label'); l.className = 'secenek';
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!d.ayar.hatirlat[v.k];
    c.onchange = () => { d.ayar.hatirlat[v.k] = c.checked; kaydet(); vakitlerCiz(); };
    const s = document.createElement('span'); s.textContent = v.ad;
    l.append(c, s); kutu.append(l);
  });
  bildirimDurumYaz();
  apkAyarCiz();
}
// ---------- Android uygulaması (APK) ----------
// APK'nın içinde açıldıysak window.Android vardır: vakitleri telefona veririz, bildirim çubuğundaki sayaç onları kullanır.
const APK = typeof window.Android !== 'undefined' && !!window.Android.vakitleriKaydet;
let apkSon = '';
function apkVakitGonder() {
  if (!APK || !d.yer) return;
  const dun = gunAnahtar(gunEkle(new Date(), -1));
  const l = gunler().filter(g => g.tarih >= dun).slice(0, 45).map(g => ({ t: g.tarih, v: VAKITLER.map(v => g.v[v.k]), r: ramazanMi(g) ? 1 : 0 }));
  if (!l.length) return;
  // hatirlat: hangi vakitlerde sesli bildirim, once: kaç dakika önce (uygulama kapalıyken de telefon çalar)
  const j = JSON.stringify({ yer: yerAdi(d.yer), gunler: l, hatirlat: VAKITLER.map(v => !!d.ayar.hatirlat[v.k]), once: +d.ayar.once || 0, uyari: d.ayar.ekranOnce ?? 45 });
  if (j === apkSon) return;
  apkSon = j;
  try { Android.vakitleriKaydet(j); } catch (e) { console.warn(e); }
  // İlk seferde bildirim iznini bir kez iste (Android 13+ izinsiz sayaç görünmez)
  if (!localStorage.getItem('namazVakti-apkIzin') && !Android.bildirimIzniVar()) {
    localStorage.setItem('namazVakti-apkIzin', '1');
    Android.bildirimIzniIste();
  }
}
function apkAyarCiz() {
  $('apkIndir').hidden = APK || !/Android/i.test(navigator.userAgent);
  $('apkAyar').hidden = !APK;
  if (!APK) return;
  $('hatirlatNot').textContent = 'Seçtiğin vakitler girince telefon sesli bildirim verir; uygulama kapalıyken de çalışır.';
  const acik = Android.sayacAcik(), izin = Android.bildirimIzniVar(), pil = Android.pilSerbest();
  $('ayarSayac').checked = acik;
  $('ayarEkranOnce').value = String(d.ayar.ekranOnce ?? 45);
  $('btnApkBildirim').hidden = !acik || izin;
  $('btnApkPil').hidden = !acik || pil;
  $('apkDurum').textContent = !acik ? 'Kapalı.'
    : !izin ? '⚠️ Bildirim izni yok, sayaç görünmez. "Bildirime izin ver"e bas.'
    : !pil ? '✔ Açık. Bazı telefonlar pili korumak için sayacı durdurabilir; durursa "Pil kısıtlamasını kaldır"a bas.'
    : '✔ Açık. Bildirim çubuğuna bak.';
}
window.apkUyandi = () => { tik(); apkVakitGonder(); if (!$('ayarPerde').hidden) apkAyarCiz(); };
if (APK) {
  $('ayarSayac').onchange = () => { Android.sayacAyarla($('ayarSayac').checked); setTimeout(apkAyarCiz, 300); };
  $('btnApkBildirim').onclick = () => Android.bildirimIzniIste();
  $('btnApkPil').onclick = () => Android.pilAyariAc();
  $('ayarEkranOnce').onchange = () => { d.ayar.ekranOnce = +$('ayarEkranOnce').value; kaydet(); apkVakitGonder(); };
}
function bildirimDurumYaz() {
  const el = $('bildirimDurum');
  if (APK) { el.textContent = 'Uygulama açıkken vakit girince zil çalar. Kalan süre bildirim çubuğunda görünür (aşağıda).'; $('btnBildirimIzni').hidden = true; return; }
  if (!('Notification' in window)) { el.textContent = 'Bu tarayıcı bildirim desteklemiyor; sadece ses ve ekranda uyarı olur.'; $('btnBildirimIzni').hidden = true; return; }
  const p = Notification.permission;
  $('btnBildirimIzni').hidden = p === 'granted';
  el.textContent = p === 'granted' ? '✔ Bildirim izni var.' : p === 'denied' ? 'Bildirim izni kapalı. Açmak için tarayıcı ayarlarından bu siteye izin ver.' : '';
}
$('btnAyarlar').onclick = () => { ayarlariCiz(); $('ayarPerde').hidden = false; };
$('ayarOtoKonum').onchange = () => { d.ayar.otoKonum = $('ayarOtoKonum').checked; kaydet(); };
$('ayarOnce').onchange = () => { d.ayar.once = +$('ayarOnce').value; kaydet(); apkVakitGonder(); };
$('ayarBaslangic').onchange = () => {
  const v = $('ayarBaslangic').value;
  if (!v) return;
  const t = anahtardanGun(v); t.setHours(0, 0, 0, 0);
  d.ayar.baslangicAn = Math.min(t.getTime(), Date.now());
  kaydet();
};
$('btnSesDene').onclick = () => zil();
$('btnSesAc').onclick = () => zil();
$('btnBildirimIzni').onclick = async () => {
  try { await Notification.requestPermission(); } catch (e) { /* eski tarayıcı */ }
  bildirimDurumYaz();
  if (Notification.permission === 'granted') bildir('Namaz Vakti', 'Bildirimler açıldı. Uygulama açıkken vakit girince haber vereceğim.');
};
$('btnHepsiniSil').onclick = () => {
  if (!confirm('Kıldım tablosu, kaza borcu, zikir sayacı ve ayarların hepsi silinsin mi? Bu geri alınamaz.')) return;
  localStorage.removeItem(KAYIT);
  Object.keys(localStorage).filter(a => a.startsWith(LISTE_ONEK)).forEach(a => localStorage.removeItem(a));
  location.reload();
};
document.querySelectorAll('.perde .kapat').forEach(b => { b.onclick = () => { b.closest('.perde').hidden = true; }; });

// ---------- Açılış ----------
$('btnBasla').onclick = async () => {
  const b = $('btnBasla');
  b.disabled = true; b.textContent = '📍 Konum bulunuyor…';
  try {
    await konumuGuncelle(true);
    $('acilis').hidden = true;
    serit(`📍 ${yerAdi(d.yer)}${d.yer.yaklasik ? ' (en yakın Diyanet ilçesi)' : ''}`, 4000);
  } catch (e) {
    $('acilis').hidden = true;
    yerPenceresi(`⚠️ ${e.message}. Aşağıdan kendin seçebilirsin.`);
  } finally { b.disabled = false; b.textContent = '📍 Konumumu bul ve başla'; }
};
$('btnElleSec').onclick = () => { $('acilis').hidden = true; yerPenceresi(); };

// ---------- Gökyüzü ----------
function yildizlariCiz() {
  const c = $('yildizlar'), g = c.getContext('2d');
  const o = window.devicePixelRatio || 1;
  c.width = innerWidth * o; c.height = innerHeight * o;
  g.scale(o, o);
  let tohum = 7;
  const rast = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
  const sayi = Math.round(innerWidth * innerHeight / 3500);
  for (let i = 0; i < sayi; i++) {
    const x = rast() * innerWidth, y = rast() * innerHeight * 0.9, r = rast() * 1.3 + 0.2;
    g.globalAlpha = 0.25 + rast() * 0.6 * (1 - y / innerHeight);
    g.fillStyle = rast() < 0.15 ? '#ffe9b0' : '#ffffff';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
addEventListener('resize', yildizlariCiz);

// ---------- Ana döngü ----------
let sonGun = gunAnahtar(new Date());
function hepsiniCiz() {
  yaz($('yerAd'), d.yer ? yerAdi(d.yer) + (d.yer.yaklasik ? ' ≈' : '') : 'Konum seç');
  vakitlerCiz();
  if (sayfa === 'takvim') takvimCiz();
  if (sayfa === 'kildim') kildimCiz();
  if (sayfa === 'kible') kibleCiz();
  apkVakitGonder();
}
function tik() {
  const bugunA = gunAnahtar(new Date());
  if (bugunA !== sonGun) { sonGun = bugunA; hepsiniCiz(); vakitleriGetir(); }
  else if (sayfa === 'vakitler') sayacCiz();
  hatirlatmaKontrol();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  tik();
  if (sayfa === 'kildim') kildimCiz();
});

async function basla() {
  yildizlariCiz();
  hepsiniCiz();
  zikirCiz();
  setInterval(tik, 1000);
  if (!d.yer) { $('acilis').hidden = false; return; }
  await vakitleriGetir();
  if (d.ayar.otoKonum) konumuGuncelle(false).catch(e => console.warn('Konum:', e.message));
}
basla();

// Sürüm: altta ve ayarlarda yazar. Telefon uygulamasında kurulu sürüm eskiyse yenisini haber verir.
(async function surumYaz() {
  let son = null;
  try { son = (await (await fetch('surum.json', { cache: 'no-store' })).json()).surum; } catch (e) { /* çevrimdışı */ }
  let yazi;
  if (APK) {
    let kurulu = '?';
    try { kurulu = Android.surum(); } catch (e) { /* eski uygulama */ }
    yazi = `Namaz Vakti · uygulama sürümü ${kurulu}`;
    if (son && kurulu !== '?' && son.localeCompare(kurulu, undefined, { numeric: true }) > 0) yazi += ` · yeni sürüm ${son} var, siteden indirip üstüne kurabilirsin`;
  } else yazi = `Namaz Vakti · sürüm ${son || '?'}`;
  document.querySelectorAll('.surum-yazi').forEach(p => { p.textContent = yazi; });
})();
