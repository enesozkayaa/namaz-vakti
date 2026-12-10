const R = require('../rekat.js');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return u - 3; };
const CEP = {
  pantolon: { K: 4, R: 12, S: 62, O: 92 },
  gogus: { K: 2, R: 88, S: 128, O: 6 },
};
function uret(aciTab, plan, adimlar, yakin = true) {
  // plan: [[durus, sn]], geçişler 1 sn
  let t = 0, out = '#namaz|test|0|0\n', onceki = plan[0][0];
  const vek = th => { const r = th * Math.PI / 180, yaw = 0.1; return [Math.sin(yaw) * Math.cos(r), -Math.cos(r), Math.sin(r)]; };
  const yazOrnek = (th, hareket, a) => {
    const n = hareket ? 6 : 0.8;
    const v = vek(th + gauss() * n);
    const g = 9.81 + (hareket ? gauss() * 1.5 : gauss() * 0.05);
    out += `${t},${(v[0] * g).toFixed(3)},${(v[1] * g).toFixed(3)},${(v[2] * g).toFixed(3)},${yakin ? 1 : -1},${a}\n`; t++;
  };
  // cebe koyma: 3 sn hareket
  for (let i = 0; i < 30; i++) yazOrnek(rnd() * 90, true, -1);
  plan.forEach(([d, sn, a = -1], idx) => {
    const a0 = aciTab[onceki], a1 = aciTab[d];
    if (idx) for (let i = 0; i < 10; i++) yazOrnek(a0 + (a1 - a0) * i / 10, true, a);
    for (let i = 0; i < sn * 10; i++) yazOrnek(a1, false, a);
    onceki = d;
  });
  for (let i = 0; i < 30; i++) yazOrnek(rnd() * 90, true, -1);
  return out;
}
const ogretPlan = R.OGRET_ADIM.map((d, i) => [d || 'K', [9, 5, 5.5, 4.5, 6.5, 5.5, 6.5, 6, 5.5][i] - (i ? 1 : 0), i]);
function namaz(rekat, ilkOturus = true, celse = 1.5) {
  const p = [];
  for (let r = 1; r <= rekat; r++) {
    p.push(['K', r === 1 ? 25 : 18], ['R', 4], ['K', 2], ['S', 4], ['O', celse], ['S', 4]);
    if (r === 2 && rekat > 2 && ilkOturus) p.push(['O', 15]);
  }
  p.push(['O', 25]);
  return p;
}
for (const cep of Object.keys(CEP)) {
  const og = R.ogren(uret(CEP[cep], ogretPlan));
  if (og.hata) { console.log(cep, 'ÖĞRETME HATA', og.hata); continue; }
  console.log(`\n== ${cep} ayrım`, og.ayrim);
  const durum = [[4, true, 1.5, 4], [3, true, 1.5, 4], [4, false, 1.5, 4], [2, true, 1.5, 2], [3, true, 1.5, 3], [4, true, 0.8, 4]];
  for (const [r, ilk, celse, bek] of durum) {
    const s = R.incele(uret(CEP[cep], namaz(r, ilk, celse)), og.profil, bek);
    console.log(`kıldı ${r}${ilk ? '' : ' (ilk oturuş yok)'} celse ${celse}s → ${s.hata || `sayım ${s.rekat} güven ${s.guven} secde ${s.nS} rükû ${s.rukuyaGore} kalkış ${s.kalkisaGore} ilkOt ${s.ilkOturus} sonOt ${s.sonOturus} ${s.uyari.join(' ')}`}`);
  }
}
