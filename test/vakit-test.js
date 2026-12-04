// node test/vakit-test.js
const H = require('../vakit-hesap.js');
const ham = require('./ornek-istanbul.json');
let hata = 0;
const esit = (a, b, ad) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { hata++; console.log('✘', ad, 'beklenen', b, 'gelen', a); } else console.log('✔', ad); };

const gunler = H.diyanetGunleri(ham);
esit(gunler[0].tarih, '2026-11-29', 'ilk gün');
esit(gunler[0].v.ogle, '12:57', 'öğle');

// 29 Kasım 13:30 → şimdiki öğle, sıradaki ikindi
let d = H.durum(gunler, new Date(2026, 10, 29, 13, 30));
esit([d.simdiki, d.sonraki], ['ogle', 'ikindi'], 'öğleden sonra');
esit(Math.round(d.kalanMs / 60000), 113, 'ikindiye kalan dk');
// gece yarısından sonra: şimdiki yatsı (dünden), sıradaki imsak
d = H.durum(gunler, new Date(2026, 10, 30, 2, 0));
esit([d.simdiki, d.sonraki], ['yatsi', 'imsak'], 'gece 02:00');
// yatsıdan sonra: sıradaki yarının imsakı
d = H.durum(gunler, new Date(2026, 10, 29, 22, 0));
esit([d.simdiki, d.sonraki], ['yatsi', 'imsak'], 'gece 22:00');
esit(d.sonrakiZaman.getDate(), 30, 'yarının imsakı');

// kerahat
const k = H.simdikiKerahat(gunler[0], new Date(2026, 10, 29, 8, 20));
esit(k && k.k, 'dogus', 'doğuş kerahati');
esit(H.simdikiKerahat(gunler[0], new Date(2026, 10, 29, 10, 0)), null, '10:00 kerahat yok');
esit(H.simdikiKerahat(gunler[0], new Date(2026, 10, 29, 17, 20)).k, 'batis', 'batış kerahati');

// hicrî fark: Diyanet 20.6.1448, Intl 19.6.1448 → +1
esit(H.hicriFarkBul(gunler[0].tarih, gunler[0].hicri), 1, 'hicrî fark (ilk gün)');
const son = gunler[gunler.length - 1];
const fark = H.hicriFarkBul(son.tarih, son.hicri);
esit(fark, 0, 'hicrî fark (son gün, yeni ay)');
const bilinen = H.bilinenHicriler(gunler);
esit(H.gunAnahtar(H.hicridenMiladi(1448, 6, 20, fark, bilinen)), '2026-11-29', 'hicrîden miladîye (listeden)');
esit(H.gunAnahtar(H.hicridenMiladi(1448, 7, 1, fark, bilinen)), '2026-12-10', '1 Recep Diyanet');
let tutmayan = gunler.filter(g => g.hicri.a === 7).filter(g => { const h = H.hicri(H.anahtardanGun(g.tarih), fark); return h.g !== g.hicri.g; }).length;
esit(tutmayan, 0, 'Recep günleri tutuyor');
const mg = H.mubarekGunler(1448, fark, bilinen);
console.log(mg.map(x => `${x.tarih} ${x.ad}${x.gece ? ' (gece)' : ''}`).join('\n'));
esit(new Date(mg.find(x => x.ad === 'Regaip Kandili').tarih).getDay(), 4, 'regaip perşembe akşamı');

// eşleştirme
esit(H.normal('Kadıköy'), 'KADIKOY', 'normal');
const ilceler = [{ id: 1, adlar: ['ARNAVUTKOY'] }, { id: 2, adlar: ['İSTANBUL'] }, { id: 3, adlar: ['KÜÇÜKÇEKMECE'] }];
esit(H.enIyiEslesme(ilceler, ['Küçükçekmece', 'Istanbul']).o.id, 3, 'ilçe eşleşme');
esit(H.enIyiEslesme(ilceler, ['Kadıköy']), null, 'Kadıköy listede yok');
const eyalet = [{ id: 859, adlar: ['NORDRHEIN-WESTFALEN', 'NORTH RHEIN WESTPHALIA'] }, { id: 851, adlar: ['BAYERN', 'BAVARIA'] }];
esit(H.enIyiEslesme(eyalet, ['North Rhine-Westphalia']).o.id, 859, 'eyalet benzerlik');

// kıble İstanbul ≈ 151.6°
esit(Math.round(H.kibleAcisi(41.0082, 28.9784)), 152, 'kıble açısı');
esit(H.gunAnahtar(H.haftaBasi(new Date(2026, 11, 4))), '2026-11-30', 'hafta başı');

console.log(hata ? `\n${hata} HATA` : '\nHepsi tamam ✔');
process.exit(hata ? 1 : 0);
