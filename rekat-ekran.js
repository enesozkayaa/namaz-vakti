// =============================================================
// Rekat sayacı - ekran (app.js'ten sonra yüklenir; d, kaydet, $, APK, sayfaAc, serit oradan)
// Sensör kaydını telefon (RekatServisi) yapar; burada namaz/cep seçimi, öğretme ve sonuç var.
// =============================================================

(function () {
  const NAMAZLAR = [
    { g: 'Sabah', id: 'sabah-sunnet', ad: 'Sabah namazının sünneti', r: 2, v: 'imsak' },
    { g: 'Sabah', id: 'sabah-farz', ad: 'Sabah namazının farzı', r: 2, farz: 1, v: 'imsak' },
    { g: 'Öğle', id: 'ogle-ilk', ad: 'Öğlenin ilk sünneti', r: 4, v: 'ogle' },
    { g: 'Öğle', id: 'ogle-farz', ad: 'Öğle namazının farzı', r: 4, farz: 1, v: 'ogle' },
    { g: 'Öğle', id: 'ogle-son', ad: 'Öğlenin son sünneti', r: 2, v: 'ogle' },
    { g: 'Öğle', id: 'cuma-farz', ad: 'Cuma namazının farzı', r: 2, farz: 1, v: 'ogle' },
    { g: 'İkindi', id: 'ikindi-sunnet', ad: 'İkindinin sünneti', r: 4, v: 'ikindi' },
    { g: 'İkindi', id: 'ikindi-farz', ad: 'İkindi namazının farzı', r: 4, farz: 1, v: 'ikindi' },
    { g: 'Akşam', id: 'aksam-farz', ad: 'Akşam namazının farzı', r: 3, farz: 1, v: 'aksam' },
    { g: 'Akşam', id: 'aksam-sunnet', ad: 'Akşamın sünneti', r: 2, v: 'aksam' },
    { g: 'Yatsı', id: 'yatsi-ilk', ad: 'Yatsının ilk sünneti', r: 4, v: 'yatsi' },
    { g: 'Yatsı', id: 'yatsi-farz', ad: 'Yatsı namazının farzı', r: 4, farz: 1, v: 'yatsi' },
    { g: 'Yatsı', id: 'yatsi-son', ad: 'Yatsının son sünneti', r: 2, v: 'yatsi' },
    { g: 'Yatsı', id: 'vitir', ad: 'Vitir namazı (vâcib)', r: 3, farz: 1, v: 'yatsi' },
    { g: 'Diğer', id: 'diger-2', ad: 'Başka bir namaz – 2 rekat', r: 2 },
    { g: 'Diğer', id: 'diger-3', ad: 'Başka bir namaz – 3 rekat', r: 3 },
    { g: 'Diğer', id: 'diger-4', ad: 'Başka bir namaz – 4 rekat', r: 4 },
  ];
  // Ceplerin yeri: ön (önden görünüş) / arka. Önden bakınca kişinin sağı resimde soldadır.
  const CEPLER = [
    { id: 'on-sag', ad: 'Pantolonun sağ ön cebi', yuz: 'on', x: 43, y: 152, iyi: 1 },
    { id: 'on-sol', ad: 'Pantolonun sol ön cebi', yuz: 'on', x: 77, y: 152, iyi: 1 },
    { id: 'gomlek', ad: 'Gömleğin göğüs cebi', yuz: 'on', x: 75, y: 62 },
    { id: 'ic-sag', ad: 'Ceketin sağ iç cebi', yuz: 'on', x: 45, y: 86 },
    { id: 'ic-sol', ad: 'Ceketin sol iç cebi', yuz: 'on', x: 75, y: 88 },
    { id: 'yan-sag', ad: 'Ceketin sağ yan cebi', yuz: 'on', x: 41, y: 120 },
    { id: 'yan-sol', ad: 'Ceketin sol yan cebi', yuz: 'on', x: 79, y: 120 },
    { id: 'arka-sag', ad: 'Pantolonun sağ arka cebi', yuz: 'arka', x: 77, y: 144 },
    { id: 'arka-sol', ad: 'Pantolonun sol arka cebi', yuz: 'arka', x: 43, y: 144 },
  ];
  const OGRET_SOZ = ['Telefonu cebine koy, kıbleye dön…', 'Kıyam: ayakta dur', 'Rükûya eğil', 'Doğrul, ayakta dur', 'Secdeye git', 'Otur', 'Tekrar secdeye git', 'Otur ve bekle', 'Kalk, ayakta dur'];
  const RENK = { K: '#5aa9ff', R: '#6fe3a0', S: '#e9c46a', O: '#c89bff' };
  const DURUS_AD = { K: 'Kıyam', R: 'Rükû', S: 'Secde', O: 'Oturuş' };

  d.rekat = Object.assign({ namaz: 'ogle-farz', cep: 'on-sag', secimAn: 0, profiller: {}, gecmis: [], sonIncelenen: 0 }, d.rekat || {});
  const r = () => d.rekat;
  const AND = APK && typeof window.Android.rekatBasla === 'function';
  let zamanlayici = null;

  const namaz = () => NAMAZLAR.find(n => n.id === r().namaz) || NAMAZLAR[3];
  const cep = () => CEPLER.find(c => c.id === r().cep) || CEPLER[0];
  const profil = () => REKAT.birlestir(r().profiller[r().cep]);
  const durum = () => { try { return JSON.parse(window.Android.rekatDurum()); } catch (e) { return { durum: 'bos' }; } };
  const sureYaz = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------- Namaz listesi ----------
  const sec = $('rkNamaz');
  let grup = null;
  NAMAZLAR.forEach(n => {
    if (!grup || grup.label !== n.g) { grup = document.createElement('optgroup'); grup.label = n.g; sec.append(grup); }
    const o = document.createElement('option');
    o.value = n.id; o.textContent = `${n.ad} (${n.r} rekat)`;
    grup.append(o);
  });
  sec.onchange = () => { r().namaz = sec.value; r().secimAn = Date.now(); kaydet(); };

  // Şu anki vakte göre farzı öner (son 1 saatte elle seçilmediyse)
  function vakteGoreSec() {
    if (Date.now() - r().secimAn < 3600000) return;
    try {
      const simdi = new Date(), bugun = gunBul(gunler(), simdi);
      if (!bugun) return;
      let k = 'yatsi';
      VAKITLER.forEach(v => { if (vakitTarihi(bugun, v.k) <= simdi) k = v.k; });
      if (simdi < vakitTarihi(bugun, 'imsak')) k = 'yatsi';
      if (k === 'gunes') k = 'ogle';  // kerahat sonrası ilk namaz öğle
      const cuma = simdi.getDay() === 5 && k === 'ogle';
      r().namaz = cuma ? 'cuma-farz' : ({ imsak: 'sabah-farz', ogle: 'ogle-farz', ikindi: 'ikindi-farz', aksam: 'aksam-farz', yatsi: 'yatsi-farz' })[k];
    } catch (e) { /* vakit yok */ }
  }

  // ---------- Siluet ----------
  function siluetCiz() {
    const kisi = yuz => `
      <svg viewBox="0 0 120 262" class="rk-kisi" aria-hidden="true">
        <circle cx="60" cy="20" r="15" class="ten"/>
        <rect x="53" y="33" width="14" height="10" class="ten"/>
        <path d="M30 46 Q60 38 90 46 L94 132 L26 132 Z" class="ceket"/>
        ${yuz === 'on' ? '<path d="M60 44 L52 110 L60 132 L68 110 Z" class="gomlek"/><path d="M60 44 L49 70 L57 76 Z M60 44 L71 70 L63 76 Z" class="yaka"/>' : '<path d="M60 46 L60 132" class="dikis"/>'}
        <path d="M30 47 L16 120 L24 124 L37 64 Z M90 47 L104 120 L96 124 L83 64 Z" class="ceket kol"/>
        <path d="M30 132 L90 132 L88 250 L64 250 L60 160 L56 250 L32 250 Z" class="pantolon"/>
        <text x="60" y="260" class="yuz-ad">${yuz === 'on' ? 'Önden' : 'Arkadan'}</text>
      </svg>`;
    const kutu = $('rkSiluet');
    kutu.innerHTML = '';
    ['on', 'arka'].forEach(yuz => {
      const sar = document.createElement('div');
      sar.className = 'rk-yuz';
      sar.innerHTML = kisi(yuz);
      CEPLER.filter(c => c.yuz === yuz).forEach(c => {
        const b = document.createElement('button');
        b.className = 'rk-cep' + (c.id === r().cep ? ' secili' : '') + ((r().profiller[c.id] || []).length ? ' ogrenildi' : '') + (c.iyi ? ' iyi' : '');
        b.style.left = (c.x / 120 * 100) + '%';
        b.style.top = (c.y / 262 * 100) + '%';
        b.title = c.ad;
        b.setAttribute('aria-label', c.ad);
        b.onclick = () => { r().cep = c.id; kaydet(); hazirlikCiz(); };
        sar.append(b);
      });
      kutu.append(sar);
    });
  }

  // ---------- Hazırlık kartı ----------
  function hazirlikCiz() {
    sec.value = r().namaz;
    siluetCiz();
    const c = cep(), liste = r().profiller[c.id] || [];
    $('rkCepAd').innerHTML = `📍 <b>${c.ad}</b>${c.iyi ? ' <span class="rk-rozet">⭐ en güvenilir</span>' : ''}`;
    $('rkOgretCep').textContent = c.ad.toLocaleLowerCase('tr') + 'ne';
    const p = profil();
    if (!p) {
      $('rkCepDurum').innerHTML = '⚠️ Telefon bu cepte henüz hareketlerini tanımıyor. Önce <b>bir kez öğret</b> (1 dakika).';
    } else {
      const a = REKAT.ayrim(p);
      const ne = [];
      ne.push(a.ruku ? 'rükû ✓' : 'rükû ✗ (bu cepte kıyama benziyor, sorun değil)');
      ne.push('secde ✓');
      ne.push(a.oturus ? 'oturuş ✓' : 'oturuş ✗ (bu cepte kıyama benziyor; 2. rekat oturuşu kontrol edilemez)');
      $('rkCepDurum').innerHTML = `✅ Bu cep için ${liste.length} kez öğretildi. Tanıdıkları: ${ne.join(' · ')}`;
    }
    $('rkOgret').textContent = p ? '🎓 Bir kez daha öğret' : '🎓 Bu cep için öğret';
    $('rkOgretSil').hidden = !p;
    $('rkBasla').disabled = !p;
    $('rkBaslaNot').textContent = p
      ? 'Başlatınca telefon kısa titrer. Telefonu kilitle, cebine koy ve namaza başla. Namazdan sonra telefonu cebinden çıkarınca kayıt kendiliğinden biter ve sonuç gelir.'
      : 'Kaydı başlatmak için önce bu cebi öğretmen gerekiyor.';
  }

  $('rkOgretSil').onclick = () => {
    if (!confirm(`${cep().ad} için öğrendikleri silinsin mi?`)) return;
    delete r().profiller[r().cep]; kaydet(); hazirlikCiz();
  };
  $('rkOgret').onclick = () => { $('rkOgretPerde').hidden = false; };
  $('rkOgretBasla').onclick = () => {
    $('rkOgretPerde').hidden = true;
    r().ogretCep = r().cep; kaydet();
    window.Android.rekatOgret();
    setTimeout(kontrol, 400);
  };
  $('rkBasla').onclick = () => {
    const n = namaz();
    r().kayitNamaz = n.id; r().kayitCep = r().cep; kaydet();
    window.Android.rekatBasla(n.ad);
    $('rkSonuc').hidden = true;
    setTimeout(kontrol, 400);
  };
  $('rkTekrar').onclick = () => {
    const kayit = window.Android.rekatKayit() || '';
    if (!kayit.startsWith('#namaz')) { serit('Telefonda yeniden sayılacak bir namaz kaydı yok (son kayıt öğretme olabilir).', 4000); return; }
    const n = NAMAZLAR.find(x => x.id === r().kayitNamaz) || namaz();
    const cepId = r().kayitCep || r().cep, p = REKAT.birlestir(r().profiller[cepId]);
    if (!p) { serit('Bu kaydın cebi için öğretilmiş bilgi yok.', 4000); return; }
    const s = REKAT.incele(kayit, p, n.r);
    const kart = $('rkSonuc');
    kart.hidden = false;
    if (s.hata) kart.innerHTML = `<h2>📿 ${n.ad}</h2><p class="uyari">${s.hata}</p>`;
    else sonucCiz(n, s, { cep: cepId });
    kart.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('rkBitir').onclick = () => { window.Android.rekatBitir(); setTimeout(kontrol, 500); };

  // ---------- Kayıt sürerken / bitince ----------
  function kontrol(sayfayaGit) {
    if (!AND) return;
    const s = durum();
    const kayitta = s.durum === 'kayit';
    $('rkHazirlik').hidden = kayitta;
    $('rkKayit').hidden = !kayitta;
    if (kayitta) {
      const og = s.tur === 'ogret';
      $('rkKayitBaslik').textContent = og ? '🎓 Öğreniyor…' : '📿 Rekat sayılıyor';
      $('rkSure').textContent = sureYaz(s.sure);
      $('rkKayitYazi').innerHTML = og
        ? `Şimdi: <b>${OGRET_SOZ[Math.max(0, s.adim)] || '…'}</b><br><small>Telefonu cebinde tut, sesli komutları takip et.</small>`
        : `<b>${s.baslik}</b><br>Telefonu kilitle, cebine koy ve namaza başla. Namazdan sonra telefonu cebinden çıkarınca kendiliğinden biter.`;
      $('rkBitir').textContent = og ? '⏹ Öğretmeyi durdur' : '⏹ Bitir ve sonucu göster';
      clearTimeout(zamanlayici);
      zamanlayici = setTimeout(kontrol, 1000);
      return;
    }
    clearTimeout(zamanlayici);
    if (s.durum === 'bitti') {
      const kayit = window.Android.rekatKayit();
      const bas = REKAT.coz(kayit.split('\n')[0] + '\n').bas;
      if (bas.basladi && bas.basladi !== r().sonIncelenen) {
        r().sonIncelenen = bas.basladi; kaydet();
        if (sayfayaGit && typeof sayfaAc === 'function' && sayfa !== 'rekat') sayfaAc('rekat');
        if (s.tur === 'ogret') ogretmeBitti(kayit); else namazBitti(kayit);
        setTimeout(() => $('rkSonuc').scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
    }
    hazirlikCiz();
  }

  function ogretmeBitti(kayit) {
    const c = CEPLER.find(x => x.id === r().ogretCep) || cep();
    const s = REKAT.ogren(kayit);
    const kart = $('rkSonuc');
    kart.hidden = false;
    if (s.hata) {
      kart.innerHTML = `<h2>🎓 Öğretme olmadı</h2><p class="uyari">${s.hata}</p>`;
      return;
    }
    const liste = r().profiller[c.id] = (r().profiller[c.id] || []).concat([s.profil]).slice(-3);
    r().cep = c.id; kaydet();
    kart.innerHTML = `<h2>🎓 Öğrendim! (${c.ad})</h2>
      <p>Bu cep için ${liste.length}. öğretme kaydedildi. Artık namaza başlamadan <b>Kaydı başlat</b>'a basıp telefonu bu cebe koyabilirsin.</p>
      <p class="not">${s.ayrim.ruku ? '' : 'Not: bu cepte rükû kıyama çok benziyor; rekatlar secdelerden sayılacak. '}${s.ayrim.oturus ? '' : 'Not: bu cepte oturuş kıyama benziyor; rekatlar rükû ve secdelerden sayılacak, 2. rekat oturuşu kontrol edilemeyecek.'}</p>`;
  }

  function namazBitti(kayit) {
    const n = NAMAZLAR.find(x => x.id === r().kayitNamaz) || namaz();
    const c = CEPLER.find(x => x.id === r().kayitCep) || cep();
    const p = REKAT.birlestir(r().profiller[c.id]);
    const kart = $('rkSonuc');
    kart.hidden = false;
    if (!p) { kart.innerHTML = '<p class="uyari">Bu cep için öğretilmiş bilgi bulunamadı.</p>'; return; }
    const s = REKAT.incele(kayit, p, n.r);
    const kayitObj = { an: r().sonIncelenen || Date.now(), namaz: n.id, ad: n.ad, beklenen: n.r, cep: c.id };
    if (s.hata) {
      kart.innerHTML = `<h2>📿 ${n.ad}</h2><p class="uyari">${s.hata}</p>`;
      r().gecmis.unshift(Object.assign(kayitObj, { hata: 1 }));
    } else {
      Object.assign(kayitObj, { rekat: s.rekat, guven: s.guven, ilk: s.ilkOturus });
      r().gecmis.unshift(kayitObj);
      sonucCiz(n, s, kayitObj);
    }
    r().gecmis = r().gecmis.slice(0, 20);
    kaydet();
    gecmisCiz();
  }

  function sonucCiz(n, s, g) {
    const kart = $('rkSonuc');
    const tamam = s.rekat === n.r;
    let h = `<h2>📿 ${n.ad}</h2>
      <div class="rk-sayi ${tamam ? 'iyi' : 'kotu'}">${tamam ? '✅' : '⚠️'} <b>${s.rekat}</b> rekat</div>`;
    if (tamam) h += `<p>${n.ad} ${n.r} rekattır; ${s.rekat} rekat saydım.</p>`;
    else if (s.rekat < n.r) h += `<p class="uyari"><b>${s.rekat} rekat saydım, ${n.ad.toLocaleLowerCase('tr')} ${n.r} rekattır.</b><br>Selam verdikten sonra eksik kıldığını anladıysan ve namazı bozan bir şey (konuşmak, kıbleden dönmek gibi) yapmadıysan kalkıp eksik rekatı kıl ve sehiv secdesi yap. Namazı bozan bir şey yaptıysan namazı yeniden kıl.</p>`;
    else h += `<p class="uyari"><b>${s.rekat} rekat saydım, ${n.ad.toLocaleLowerCase('tr')} ${n.r} rekattır.</b><br>Fazla rekatın hükmü, son rekatta (${n.r}. rekattan sonra) oturup oturmadığına göre değişir. Emin değilsen bir hocaya danış.</p>`;
    if (s.guven === 'dusuk' && s.ikinciRekat) h += `<p class="not">🤔 Tam emin değilim; ikinci ihtimal <b>${s.ikinciRekat} rekat</b>. Telefon cepte oynamış olabilir.</p>`;
    else if (s.guven === 'orta' && s.ikinciRekat) h += `<p class="not">Büyük ihtimalle ${s.rekat} rekat (daha az ihtimalle ${s.ikinciRekat}).</p>`;
    if (n.r >= 3 && s.ilkOturus === false) h += `<p class="uyari">⚠️ 2. rekattan sonra <b>oturuş görünmedi</b>. İlk oturuş unutulduysa sehiv secdesi gerekir.</p>`;
    else if (n.r >= 3 && s.ilkOturus === true) h += `<p class="not">✓ 2. rekattan sonra oturdun.</p>`;
    if (s.sonOturus === false) h += `<p class="not">Son oturuş net görünmedi (telefonu erken çıkarmış olabilirsin).</p>`;
    s.uyari.forEach(u => { h += `<p class="not">ℹ️ ${u}</p>`; });

    // Zaman şeridi
    const top = s.dilim.reduce((a, x) => Math.max(a, x.bas + x.sure), 1);
    h += '<div class="rk-serit">' + s.dilim.map(x => `<i style="left:${x.bas / top * 100}%;width:${Math.max(0.6, x.sure / top * 100)}%;background:${RENK[x.l]}" title="${DURUS_AD[x.l]} ${x.sure} sn"></i>`).join('') + '</div>';
    h += '<div class="rk-lejant">' + ['K', 'R', 'S', 'O'].filter(k => k !== 'R' || s.ayrim.ruku).filter(k => k !== 'O' || s.ayrim.oturus)
      .map(k => `<span><i style="background:${RENK[k]}"></i>${DURUS_AD[k]}</span>`).join('') + `<span>⏱️ ${Math.floor(s.sure / 60)} dk ${s.sure % 60} sn</span></div>`;
    h += `<div class="dugmeler"><button class="ikinci" data-geri="1">👍 Doğru saydı</button><button class="ikinci" data-geri="0">👎 Yanlış saydı</button></div><p class="not" id="rkGeriYazi"></p>`;
    if (window.Android.paylas) h += `<button class="ikinci tam" id="rkPaylas">📤 Bu kaydı paylaş (yanlış saydıysa düzeltmek için)</button>`;
    kart.innerHTML = h;
    if ($('rkPaylas')) $('rkPaylas').onclick = () => kayitPaylas(n, s, g);
    kart.querySelectorAll('[data-geri]').forEach(b => {
      b.onclick = () => {
        g.dogru = b.dataset.geri === '1'; kaydet(); gecmisCiz();
        $('rkGeriYazi').textContent = g.dogru ? 'Teşekkürler 👍' : 'Kaç rekat kıldığını yazıp aşağıdaki "Bu kaydı paylaş" ile kaydı gönderirsen sayımı senin hareketlerine göre düzeltebilirim. Bu arada bu cep için bir kez daha öğretmek de işe yarar (öğretmeler birleşir).';
      };
    });
  }

  // Ham kaydı (sensör açıları) paylaş: kişisel bilgi yok, sadece telefonun açıları ve zamanları
  function kayitPaylas(n, s, g) {
    const kayit = window.Android.rekatKayit();
    const ust = [
      'Namaz Vakti - rekat sayacı kaydı (hata ayıklama için)',
      `Namaz: ${n.ad} (${n.r} rekat) · Sayım: ${s.rekat} · Güven: ${s.guven}/${s.ara} · 2. aday: ${s.ikinciRekat} · Eski yöntem: ${s.sezgisel}`,
      `Cep: ${g.cep} · Öğretme sayısı: ${(r().profiller[g.cep] || []).length} · Sürüm: ${window.Android.surum ? window.Android.surum() : '?'}`,
      'Profil: ' + JSON.stringify(REKAT.birlestir(r().profiller[g.cep])),
      'Gerçekte kaç rekat kıldım: ?',
      '----',
    ].join('\n');
    window.Android.paylas('Rekat sayacı kaydı', ust + '\n' + kayit);
  }

  function gecmisCiz() {
    const l = r().gecmis;
    $('rkGecmisKart').hidden = !l.length;
    $('rkGecmis').innerHTML = l.slice(0, 10).map(g => {
      const t = new Date(g.an);
      const zaman = `${t.getDate()} ${MILADI_AYLAR[t.getMonth()].slice(0, 3)} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
      const sonuc = g.hata ? '— okunamadı' : `${g.rekat} rekat ${g.rekat === g.beklenen ? '✅' : '⚠️'}${g.dogru === false ? ' (yanlış saymış)' : ''}`;
      return `<li><span>${g.ad}<small>${zaman}</small></span><b>${sonuc}</b></li>`;
    }).join('');
  }

  // ---------- Sayfa ----------
  window.rekatCiz = () => {
    $('rkTarayici').hidden = AND;
    $('rkAna').hidden = !AND;
    if (!AND) {
      if (APK) $('rkTarayiciYazi').innerHTML = 'Rekat sayacı için uygulamanın <b>yeni sürümü</b> gerekiyor. Aşağıdan indirip eskisinin üstüne kur.';
      return;
    }
    if (!window.Android.rekatSensorVar()) {
      $('rkAna').hidden = true; $('rkTarayici').hidden = false;
      $('rkTarayiciYazi').textContent = 'Bu telefonda hareket sensörü bulunamadı; rekat sayacı çalışamaz.';
      return;
    }
    if (durum().durum !== 'kayit') vakteGoreSec();
    hazirlikCiz();
    gecmisCiz();
    kontrol(false);
  };

  // Uygulama öne gelince (ör. "Namaz kaydı bitti" bildirimine dokununca) sonucu göster
  const eskiUyandi = window.apkUyandi;
  window.apkUyandi = () => { if (eskiUyandi) eskiUyandi(); if (AND) kontrol(true); };
  if (AND) setTimeout(() => kontrol(true), 300);
})();
