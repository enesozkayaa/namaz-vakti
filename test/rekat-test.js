// Rekat sayacı - sahte sensör verisiyle deneme: node test/rekat-test.js
const R = require('../rekat.js');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return u - 3; };
// Duruşlarda telefonun eğimi (derece). Pantolon cebinde secde kıyama yakın: zor durum.
const CEP = {
  'pantolon (secde 30°)': { K: 4, R: 9, S: 30, O: 92 },
  'pantolon (secde 22°)': { K: 4, R: 8, S: 22, O: 90 },
  'göğüs cebi': { K: 2, R: 85, S: 125, O: 8 },
};
function uret(aciTab, plan, { sallanma = 2.5, kayma = 0 } = {}) {
  let t = 0, out = '#namaz|test|0|0\n', onceki = plan[0][0];
  const toplam = plan.reduce((a, p) => a + p[1], 0) * 10;
  const yaz = (th, hareket, a) => {
    const yaw = 0.12 + (kayma * Math.PI / 180) * (t / toplam);   // telefon cepte yavaşça döner
    const r = (th + gauss() * (hareket ? 8 : sallanma)) * Math.PI / 180;
    const v = [Math.sin(yaw) * Math.cos(r), -Math.cos(yaw) * Math.cos(r), Math.sin(r)];
    const g = 9.81 + (hareket ? gauss() * 2 : gauss() * 0.08);
    out += `${t},${(v[0] * g).toFixed(3)},${(v[1] * g).toFixed(3)},${(v[2] * g).toFixed(3)},1,${a}\n`; t++;
  };
  for (let i = 0; i < 30; i++) yaz(rnd() * 90, true, -1);
  plan.forEach(([d, sn, a = -1], idx) => {
    const a0 = aciTab[onceki], a1 = aciTab[d], gec = 8 + Math.floor(rnd() * 8);
    if (idx) for (let i = 0; i < gec; i++) yaz(a0 + (a1 - a0) * i / gec, true, a);
    for (let i = 0; i < sn * 10; i++) yaz(a1, false, a);
    onceki = d;
  });
  for (let i = 0; i < 30; i++) yaz(rnd() * 90, true, -1);
  return out;
}
const ogretPlan = R.OGRET_ADIM.map((d, i) => [d || 'K', [9, 5, 5.5, 4.5, 6.5, 5.5, 6.5, 6, 5.5][i] - (i ? 1 : 0), i]);
function namaz(rekat, { ilk = true, celse = 1.2, secde = 2.5, ruku = 2.5 } = {}) {
  const p = [];
  for (let r = 1; r <= rekat; r++) {
    p.push(['K', r === 1 ? 30 : 22], ['R', ruku], ['K', 1.2], ['S', secde], ['O', celse], ['S', secde]);
    if (r === 2 && rekat > 2 && ilk) p.push(['O', 14]);
  }
  p.push(['O', 30]);
  return p;
}
let hata = 0, top = 0;
for (const cep of Object.keys(CEP)) {
  const og = R.ogren(uret(CEP[cep], ogretPlan));
  if (og.hata) { console.log(cep, 'ÖĞRETME HATA', og.hata); hata++; continue; }
  console.log(`\n== ${cep}`, og.ayrim);
  const durum = [
    [2, {}, 2], [2, { celse: 0.5, secde: 1.5 }, 2], [3, {}, 3], [4, {}, 4], [3, {}, 4], [4, { ilk: false }, 4],
    [4, { celse: 0.5, secde: 1.5, ruku: 1.5 }, 4], [1, {}, 2], [5, {}, 4],
  ];
  for (const [r, sec, bek] of durum) for (const opt of [{}, { sallanma: 4, kayma: 15 }]) {
    const s = R.incele(uret(CEP[cep], namaz(r, sec), opt), og.profil, bek);
    const ok = !s.hata && s.rekat === r && (sec.ilk === false ? s.ilkOturus !== true : true);
    top++; if (!ok) hata++;
    console.log(`${ok ? '✓' : '✗'} kıldı ${r} ${JSON.stringify(sec)} ${opt.kayma ? '(sallantılı)' : ''} → ${s.hata || `sayım ${s.rekat} güven ${s.guven}/${s.ara} 2.aday ${s.ikinciRekat} (eski ${s.sezgisel}) ilkOt ${s.ilkOturus}`}`);
  }
}
console.log(`\n${top - hata}/${top} doğru`);
