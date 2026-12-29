/* Ekran, dokunma, ses ve kayıt. Kurallar core.js'te, çizimler art.js'te. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { COLORS } = Art;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // M4 Kadıköy – Sabiha Gökçen Havalimanı. Her durak bir bölüm; hat bitince dönüş başlar.
  const STOPS = ['Kadıköy', 'Ayrılık Çeşmesi', 'Acıbadem', 'Ünalan', 'Göztepe', 'Yenisahra', 'Kozyatağı', 'Bostancı',
    'Küçükyalı', 'Maltepe', 'Huzurevi', 'Gülsuyu', 'Esenkent', 'Hastane–Adliye', 'Soğanlık', 'Kartal',
    'Yakacık–Adnan Kahveci', 'Pendik', 'Tavşantepe', 'Fevzi Çakmak–Hastane', 'Yayalar–Şeyhli', 'Kurtköy',
    'Sabiha Gökçen Havalimanı'];
  const trip = (n) => Math.floor(n / STOPS.length);
  const stopName = (n) => {
    const i = n % STOPS.length;
    return STOPS[trip(n) % 2 ? STOPS.length - 1 - i : i];
  };

  const PRAISE = {
    3: ['Bunu en baştan planlamıştın.', 'Üç hamle önden gördün.', 'Satranç oynasan da olurdu.', 'Peronun beyni sensin.', 'Kapılar bile şaşırdı.'],
    2: ['Hesap tuttu.', 'Gayet soğukkanlı.', 'Risk aldın, değdi.'],
    1: ['Kıl payı, ama plan plandır.', 'Çizgi doldu, sen dolmadın.', 'Son saniye ustalığı.'],
  };
  const CHAIN = ['Zincir!', 'Üst üste! Bunu gördün mü?', 'Dâhice!', 'Durdurulamıyor!'];
  const TOOL_NAME = { undo: 'Geri al', mix: 'Karıştır', hint: 'İpucu' };
  // Ödül durakları: her 5. durak. Yardım hakları yalnızca buralarda kazanılır.
  const REWARD = 5;
  const isReward = (n) => (n + 1) % REWARD === 0;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  /* ---------- Kayıt ---------- */
  const KEY = 'sari-cizgi-v1';
  // iPhone uygulamasında Swift tarafı window.NativeApp'i verir (ios/SariCizgi/GameViewController.swift).
  const native = window.NativeApp || null;
  const tell = (type, value) => { try { window.webkit.messageHandlers.native.postMessage({ type, value }); } catch (e) { /* köprü yoksa yok say */ } };
  const fresh = { n: 0, stars: {}, tools: { undo: 0, mix: 0, hint: 0 }, gifts: 0, sound: true, daily: { last: '', streak: 0 }, run: null };
  let save = fresh, had = {};
  try { had = JSON.parse((native ? native.saved : localStorage.getItem(KEY)) || '{}'); save = Object.assign({}, fresh, had); } catch (e) { /* kayıt yoksa sıfırdan */ }
  // Eski kuralla (3 koltuklu tren) yarım kalan durak yeni kuralla baştan başlar.
  try { if (save.run && save.run.state.buses.some((b) => b.n !== Core.SEATS)) save.run = null; } catch (e) { save.run = null; }
  // Ödül duraklarından önceki kayıt: haklar bir kez sıfırlanır, geçilmiş ödül durakları sayılmış olur.
  if (had.n !== undefined && had.gifts === undefined) { save.tools = { undo: 0, mix: 0, hint: 0 }; save.gifts = Math.floor(save.n / REWARD); }
  function store() {
    if (native) { tell('save', JSON.stringify(save)); return; }
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* kayıtsız da oynanır */ }
  }

  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => dayKey(new Date());
  function yesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
  const streak = () => (save.daily.last === today() || save.daily.last === yesterday() ? save.daily.streak : 0);

  /* ---------- Ses ve titreşim ---------- */
  let ac = null;
  // Metroda müzik dinleyenin müziğini kesme, sessiz anahtarına uy.
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* desteklenmiyor */ }
  function note(freq, at = 0, len = 0.16, type = 'triangle', vol = 0.16) {
    if (!save.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ac.destination);
      o.start(t); o.stop(t + len + 0.02);
    } catch (e) { /* ses yoksa sessiz devam */ }
  }
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
  const sfx = {
    board: (i) => note(SCALE[Math.min(i, 8)]),
    bench: () => note(196, 0, 0.12, 'sine', 0.22),
    no: () => { note(140, 0, 0.1, 'square', 0.06); note(120, 0.09, 0.12, 'square', 0.06); },
    go: (k) => { note(784 + k * 60, 0, 0.22, 'sine'); note(1047 + k * 80, 0.1, 0.3, 'sine'); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.09, 0.35)),
    lose: () => [392, 330, 262].forEach((f, i) => note(f, i * 0.16, 0.3)),
  };
  function buzz(kind) {
    if (native) { tell('haptic', kind); return; }
    const ms = { tap: 8, go: 20, no: 40, win: [20, 40, 20, 40, 60], lose: [60, 60, 120] }[kind];
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* yok say */ }
  }

  /* ---------- Oyun durumu ---------- */
  let run = null;       // {mode: 'line'|'daily', n, day, state, hist, extra}
  let gen = 0;          // ekran baştan çizilince eski animasyonları geçersiz kılar
  let queue = [], busy = false;
  let els = new Map();  // yolcu kimliği -> öğe
  let vBench = [];      // ekranda sarı çizgide duranlar
  let veh = null, over = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
  const tf = (p) => `translate(${p.x}px,${p.y}px) scale(${p.s})`;

  function go(el, to, dur, arc = 0) {
    const from = el.pos || to;
    el.pos = to;
    el.style.transform = tf(to);
    if (el.anim) el.anim.cancel();
    if (!dur || reduced || !el.animate) return;
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - arc, s: (from.s + to.s) / 2 };
    const frames = arc
      ? [{ transform: tf(from), easing: 'ease-out' }, { transform: tf(mid), easing: 'ease-in' }, { transform: tf(to) }]
      : [{ transform: tf(from) }, { transform: tf(to) }];
    el.anim = el.animate(frames, { duration: dur, easing: arc ? 'linear' : 'ease-out' });
  }

  function box(el) {
    const a = $('game').getBoundingClientRect(), b = el.getBoundingClientRect();
    return { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
  }

  function makePax(p) {
    const el = document.createElement('div');
    el.className = 'pax';
    el.innerHTML = p.h ? Art.mystery : Art.pax(p.c);
    $('stage').append(el);
    els.set(p.id, el);
    return el;
  }

  function layoutCols(dur) {
    const s = run.state;
    [...$('floor').children].forEach((colEl, ci) => {
      const col = s.cols[ci], b = box(colEl);
      const w = Math.min(b.w * 0.92, 74), sc = w / 64, h = 80 * sc;
      const rows = Math.max(...run.first);
      const gap = Math.max(31, Math.min(h * 1.02, (b.h - h - 14) / Math.max(1, rows - 1)));
      const fit = Math.max(1, Math.floor((b.h - h - 14) / gap + 1.01));
      col.forEach((p, i) => {
        const el = els.get(p.id) || makePax(p);
        if (i === 0 && p.h) { p.h = 0; el.innerHTML = Art.pax(p.c); }
        el.classList.toggle('front', i === 0);
        el.style.zIndex = 10 + i;
        el.style.visibility = i < fit ? '' : 'hidden';
        go(el, { x: b.x + (b.w - w) / 2, y: b.y + 7 + i * gap, s: sc }, dur);
      });
      const more = colEl.querySelector('.more');
      more.hidden = col.length <= fit;
      more.textContent = '+' + (col.length - fit);
      colEl.classList.toggle('empty', !col.length);
      colEl.classList.remove('hint');
      colEl.setAttribute('aria-label', col.length ? `${ci + 1}. sıra, önde ${COLORS[col[0].c].name}, ${col.length} yolcu` : `${ci + 1}. sıra boş`);
    });
  }

  function slotPos(i) {
    const b = box($('line').children[i]);
    const w = Math.min(b.w - 4, 50), s = w / 64;
    return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - 80 * s) / 2 - 3, s };
  }
  function layoutBench(dur) {
    vBench.forEach((id, i) => { const el = els.get(id); el.style.zIndex = 5; go(el, slotPos(i), dur); });
    $('line').classList.toggle('full', vBench.length >= run.state.cap - 1);
  }

  function drawSlots() {
    const cap = run.state.cap, w = $('app').clientWidth;
    $('line').style.setProperty('--slot', Math.min(60, (w - 20 - (cap - 1) * 6) / cap) + 'px');
    $('line').innerHTML = '<div class="slot"></div>'.repeat(cap);
  }

  function makeVeh(b) {
    const k = COLORS[b.c], el = document.createElement('div');
    el.className = 'veh';
    el.style.setProperty('--c', k.c);
    el.style.setProperty('--d', k.d);
    const w = Math.min(58, ($('app').clientWidth - 76) / b.n - 6);
    el.innerHTML = `<div class="seat" style="width:${w}px">${Art.pax(b.c)}</div>`.repeat(b.n);
    el.seatW = w;
    el.style.transform = 'translateX(-50%)';
    return el;
  }
  function slideVeh(el, inward, dur) {
    if (reduced || !el.animate) return;
    const off = 'translateX(110vw)', on = 'translateX(-50%)', out = 'translateX(-130vw)';
    el.animate(inward ? [{ transform: off }, { transform: on }] : [{ transform: on }, { transform: out }],
      { duration: dur, easing: inward ? 'cubic-bezier(.2,1.15,.4,1)' : 'ease-in', fill: 'forwards' });
  }
  function seatIn(el, seat) {
    const s = veh.seatW / 64;
    if (el.anim) el.anim.cancel();
    el.pos = null;
    el.classList.remove('front');
    el.style.transform = `translate(0,${Math.max(0, (veh.children[seat].clientHeight - 80 * s) / 2)}px) scale(${s})`;
    veh.children[seat].append(el);
  }
  function seatPos(seat) {
    const b = box(veh.children[seat]), s = veh.seatW / 64;
    return { x: b.x, y: b.y + Math.max(0, (b.h - 80 * s) / 2), s };
  }

  function drawNext(bi) {
    const s = run.state, left = s.buses.length - bi;
    $('next').innerHTML = s.buses.slice(bi + 1, bi + 4).map((b) =>
      `<div class="chip" role="img" aria-label="Sıradaki tren ${COLORS[b.c].name}" style="--c:${COLORS[b.c].d}">${Art.pax(b.c)}</div>`).join('');
    $('stopSub').textContent = left > 1 ? `${left} tren kaldı` : left === 1 ? 'Son tren' : 'Tamam';
  }

  function drawTools() {
    document.querySelectorAll('.tool[data-tool]').forEach((b) => {
      const t = b.dataset.tool;
      b.querySelector('i').textContent = save.tools[t];
      b.setAttribute('aria-disabled', String(!save.tools[t] || (t === 'undo' && !run.hist.length)));
    });
  }

  // Ekranı durumdan baştan kurar (bölüm başı, geri alma, kaldığı yerden devam, ekran dönmesi).
  function render() {
    gen++; queue = []; busy = false;
    const s = run.state;
    els = new Map();
    $('stage').innerHTML = '';
    $('track').innerHTML = '';
    $('badge').innerHTML = run.mode === 'line' && isReward(run.n) ? Art.gift : 'M4';
    $('badge').classList.toggle('reward', run.mode === 'line' && isReward(run.n));
    $('stopName').textContent = run.mode === 'daily' ? 'Günün seferi' : stopName(run.n);
    $('floor').innerHTML = s.cols.map((_, i) => `<button class="col" data-col="${i}"><span class="more" hidden></span></button>`).join('');
    drawSlots();
    drawNext(s.bi);
    drawTools();
    layoutCols(0);
    vBench = s.bench.map((p) => { makePax(p); return p.id; });
    layoutBench(0);
    veh = null;
    if (s.bi < s.buses.length) {
      veh = makeVeh(s.buses[s.bi]);
      $('track').append(veh);
      for (let i = 0; i < s.filled; i++) seatIn(makePax({ id: 'seat' + i, c: s.buses[s.bi].c }), i);
    }
    coach();
  }

  function persist() {
    save.run = over ? null : { mode: run.mode, n: run.n, day: run.day, state: run.state, hist: run.hist.slice(-12), extra: run.extra, first: run.first };
    store();
  }

  /* ---------- Hamle ---------- */
  function tap(ci) {
    if (!run || over || !$('sheet').hidden) return;
    const s = run.state, front = s.cols[ci] && s.cols[ci][0];
    if (!front) return;
    const before = Core.clone(s);
    const ev = Core.move(s, ci);
    const el = els.get(front.id);
    if (!ev) {
      sfx.no(); buzz('no');
      el.classList.remove('no'); void el.offsetWidth; el.classList.add('no');
      return;
    }
    run.hist.push(before);
    if (run.hist.length > 12) run.hist.shift();
    over = Core.status(s) !== 'play';
    el.classList.remove('front');
    el.style.zIndex = 60;
    buzz('tap');
    layoutCols(140);
    drawTools();
    persist();
    queue.push(...ev);
    if (!busy) play();
  }

  async function play() {
    busy = true;
    const g = gen;
    while (queue.length) {
      const e = queue.shift();
      const k = queue.length > 4 ? 0.6 : 1; // hızlı oynayanı bekletme
      if (e.t === 'bench') {
        vBench.push(e.p.id);
        const el = els.get(e.p.id);
        go(el, slotPos(vBench.length - 1), 190 * k, 26);
        sfx.bench();
        $('line').classList.toggle('full', vBench.length >= run.state.cap - 1);
        await sleep(70 * k);
        setTimeout(() => { if (g === gen) el.style.zIndex = 5; }, 200);
      } else if (e.t === 'board') {
        const el = els.get(e.p.id), v = veh;
        if (e.fromBench) { vBench = vBench.filter((id) => id !== e.p.id); layoutBench(150); }
        el.style.zIndex = 60;
        go(el, seatPos(e.seat), 210 * k, 34);
        sfx.board(e.seat + (e.fromBench ? 3 : 0));
        const last = !queue.length || queue[0].t !== 'board';
        const land = sleep(210 * k).then(() => { if (g === gen && veh === v) seatIn(el, e.seat); });
        await (last ? land : sleep(80 * k));
      } else if (e.t === 'depart') {
        const old = veh;
        sfx.go(e.chain); buzz('go');
        if (e.chain > 1) toast(CHAIN[Math.min(e.chain - 2, CHAIN.length - 1)]);
        await sleep(90 * k);
        if (g !== gen) return;
        slideVeh(old, false, 330 * k);
        drawNext(e.bi + 1);
        setTimeout(() => old.remove(), reduced ? 0 : 330 * k);
        await sleep(130 * k);
      } else if (e.t === 'arrive') {
        veh = makeVeh(run.state.buses[e.bi]);
        $('track').append(veh);
        slideVeh(veh, true, 300 * k);
        await sleep(300 * k);
      }
      if (g !== gen) return;
    }
    busy = false;
    coach();
    if (over) finish();
  }

  /* ---------- Öğretici ---------- */
  function coach() {
    const c = $('coach');
    c.hidden = true;
    if (!run || over || run.mode !== 'line') return;
    const s = run.state, taps = run.first.reduce((a, b) => a + b, 0) - s.cols.flat().length;
    const need = COLORS[s.buses[s.bi].c].name;
    let text = '';
    if (run.n === 0) {
      const h = Core.hint(s);
      if (h >= 0 && taps < 7) {
        $('floor').children[h].classList.add('hint');
        text = s.cols[h][0].c === s.buses[s.bi].c
          ? `Tren ${need}. Öndeki ${need} yolcuya dokun.`
          : `Önde ${need} yok. Bu yolcu sarı çizgide beklesin.`;
      }
    } else if (run.n === 1 && taps < 5) text = `Sarı çizgide ${Core.BENCH} yer var. Dolarsa oyun biter.`;
    else if (run.n === 2 && taps < 4) text = 'Sağ üstte sıradaki trenleri görürsün.';
    else if (run.n === 4 && taps < 4) text = 'Ödül durağı! Bitirince her yardımdan bir hak kazanırsın.';
    else if (run.n === 10 && taps < 4) text = 'Soru işaretli yolcunun rengi öne gelince belli olur.';
    if (text) { c.textContent = text; c.hidden = false; }
  }

  let toastT = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 1100);
  }

  /* ---------- Yardımcılar ---------- */
  function useTool(t) {
    if (over || busy) return;
    if (!save.tools[t]) { toast(`Hakkın yok. ${stopName(save.n - save.n % REWARD + REWARD - 1)} durağında kazanırsın.`); return; }
    if (t === 'undo') {
      if (!run.hist.length) return;
      run.state = run.hist.pop();
      render();
    } else if (t === 'mix') {
      if (run.state.cols.flat().length < 2) return;
      run.hist.push(Core.clone(run.state));
      run.state = Core.reshuffle(run.state, Math.random);
      layoutCols(320);
      coach();
    } else {
      const h = Core.hint(run.state);
      if (h < 0) { toast('Buradan çıkış yok. Geri al ya da karıştır.'); return; }
      $('floor').children[h].classList.add('hint');
    }
    save.tools[t]--;
    note(880, 0, 0.1); note(1175, 0.07, 0.14);
    drawTools(); persist();
  }

  /* ---------- Pencereler ---------- */
  function openSheet(html, bind) {
    $('sheet').innerHTML = html;
    $('sheet').hidden = $('veil').hidden = false;
    Object.entries(bind).forEach(([id, fn]) => { const b = $(id); if (b) b.onclick = fn; });
    const f = $('sheet').querySelector('.main') || $('sheet').querySelector('button');
    if (f) f.focus({ preventScroll: true });
  }
  function closeSheet() { $('sheet').hidden = $('veil').hidden = true; $('veil').onclick = null; }

  function finish() {
    if (Core.status(run.state) === 'win') win(); else lose();
  }

  function win() {
    const st = Core.stars(run.state.peak), daily = run.mode === 'daily', n = run.n;
    let firstTime;
    if (daily) {
      firstTime = save.daily.last !== run.day;
      if (firstTime) save.daily = { last: run.day, streak: save.daily.last === yesterday() ? save.daily.streak + 1 : 1 };
    } else {
      firstTime = !save.stars[n];
      save.stars[n] = Math.max(st, save.stars[n] || 0);
      save.n = Math.max(save.n, n + 1);
    }
    let gift = '';
    if (!daily && isReward(n) && (n + 1) / REWARD > save.gifts) {
      save.gifts = (n + 1) / REWARD;
      Object.keys(save.tools).forEach((t) => { save.tools[t] = Math.min(9, save.tools[t] + 1); });
      gift = `<div class="gift">${Art.gift}<span><b>Ödül durağı!</b>${Object.values(TOOL_NAME).map((t) => `+1 ${t}`).join(', ')}</span></div>`;
    }
    save.run = null; store();
    sfx.win(); buzz('win'); confetti();
    const end = !daily && (n + 1) % STOPS.length === 0;
    const title = daily ? 'Günün seferi tamam' : end ? 'Hattı bitirdin!' : `${stopName(n)} tamam`;
    const line = daily ? (save.daily.streak > 1 ? `${save.daily.streak} gün üst üste.` : 'Yarın yeni bir sefer var.') : end ? 'Şimdi dönüş yolu, biraz daha kalabalık.' : pick(PRAISE[st]);
    openSheet(`
      <div class="stars" role="img" aria-label="${st} yıldız">${[1, 2, 3].map((i) => Art.star(i <= st)).join('')}</div>
      <h2 id="sheetTitle">${title}</h2>
      <p>${line}${st < 3 ? ` Üç yıldız için çizgide en çok ${Core.BENCH - 1} kişi beklet.` : ''}</p>
      ${gift}
      ${daily ? '' : firstTime ? strip(n, n % REWARD + 1) : strip(save.n, save.n % REWARD)}
      <div class="row"><button class="btn soft" id="shHome"><b>Ana ekran</b></button><button class="btn soft" id="shAgain"><b>Tekrar oyna</b></button></div>
      <button class="btn main big" id="shNext"><b>${daily ? 'Hatta devam et' : 'Sonraki durak'}</b></button>`,
    { shHome: home, shAgain: restart, shNext: () => startLine(daily ? save.n : n + 1) });
  }

  // Sıradaki ödül durağına giden 5 duraklık yol. done: bu yolda geçilen durak sayısı.
  function strip(n, done) {
    const goal = n - n % REWARD + REWARD - 1, left = REWARD - done;
    const text = left ? `Ödüle ${left} durak: ${stopName(goal)}` : `${stopName(goal)} ödülü senin`;
    return `<div class="strip"><div class="dots" aria-hidden="true">${Array.from({ length: REWARD }, (_, i) =>
      `<i class="${i < done ? 'on' : i === done ? 'now' : ''}">${i === REWARD - 1 ? Art.gift : ''}</i>`).join('')}</div><small>${text}</small></div>`;
  }

  function lose() {
    sfx.lose(); buzz('lose');
    const undo = save.tools.undo && run.hist.length;
    openSheet(`
      <h2 id="sheetTitle">Sarı çizgi doldu</h2>
      <p>${run.extra ? 'Öndekilerin hiçbiri bu trene uymuyor.' : 'Bir yer daha açıp kaldığın yerden sürdürebilirsin.'}</p>
      <div class="row">
        ${run.extra ? '<button class="btn soft" id="shHome"><b>Ana ekran</b></button>' : '<button class="btn soft" id="shAgain"><b>Baştan dene</b></button>'}
        ${undo ? `<button class="btn soft" id="shUndo"><b>Geri al</b><small>${save.tools.undo} hakkın var</small></button>` : ''}
      </div>
      ${run.extra ? '<button class="btn main big" id="shAgain"><b>Baştan dene</b></button>' : '<button class="btn main big" id="shExtra"><b>Bir yer daha aç</b><small>Her bölümde bir kez, ücretsiz</small></button>'}`,
    {
      shHome: home, shAgain: restart,
      shUndo: () => { closeSheet(); over = false; useTool('undo'); },
      shExtra: () => {
        closeSheet(); over = false; run.extra = true;
        run.state.cap++;
        // Ek yer tek başına yetmiyorsa sıradakiler de yer değiştirir.
        const mixed = !Core.solve(run.state, run.state.cap, 200000).ok;
        if (mixed) run.state = Core.reshuffle(run.state, Math.random);
        run.hist = [];
        render(); persist();
        toast(mixed ? 'Bir yer açıldı, sıralar karıştı' : 'Bir yer açıldı');
      },
    });
  }

  const soundBtn = () => `<button class="btn soft icon" id="shSound" aria-label="Ses ${save.sound ? 'açık' : 'kapalı'}">${Art.sound(save.sound)}</button>`;
  function toggleSound() { save.sound = !save.sound; store(); note(880); }

  function menu() {
    if (over || !run) return;
    const draw = () => openSheet(`
      <h2 id="sheetTitle">Mola</h2>
      <p>Bölümün kaydedildi, istediğin an dönebilirsin.</p>
      <div class="row"><button class="btn soft" id="shHome"><b>Ana ekran</b></button><button class="btn soft" id="shAgain"><b>Baştan başla</b></button>${soundBtn()}</div>
      <button class="btn main big" id="shBack"><b>Devam et</b></button>`,
    { shHome: home, shAgain: restart, shBack: closeSheet, shSound: () => { toggleSound(); draw(); } });
    draw();
    $('veil').onclick = closeSheet;
  }

  function map() {
    const t = trip(save.n), a = t * STOPS.length;
    const rows = STOPS.map((_, i) => {
      const n = a + i, st = save.stars[n] || 0;
      const cls = n === save.n ? 'now' : n > save.n ? 'lock' : '';
      const right = n === save.n ? '<em>Buradasın</em>' : st ? [1, 2, 3].map((k) => Art.star(k <= st)).join('') : '';
      const mark = isReward(n) ? `<span class="mark">${Art.gift}</span>` : '';
      const name = isReward(n) ? `<span>${stopName(n)}<small>${n < save.n ? 'Ödül alındı' : 'Ödül durağı'}</small></span>` : stopName(n);
      return `<li><button class="${cls}${isReward(n) ? ' reward' : ''}" data-n="${n}" ${n > save.n ? 'disabled' : ''}>${mark}${name}<span class="st" ${st ? `role="img" aria-label="${st} yıldız"` : ''}>${right}</span></button></li>`;
    }).join('');
    openSheet(`<h2 id="sheetTitle">${t % 2 ? 'Kadıköy yönü' : 'Sabiha Gökçen yönü'}</h2><ul class="stops">${rows}</ul><button class="btn main" id="shBack"><b>Kapat</b></button>`, { shBack: closeSheet });
    $('veil').onclick = closeSheet;
    $('sheet').querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => startLine(+b.dataset.n); });
    const now = $('sheet').querySelector('.now');
    if (now) $('sheet').querySelector('.stops').scrollTop = now.parentNode.offsetTop - 160;
  }

  function confetti() {
    if (reduced) return;
    const w = $('app').clientWidth, h = $('app').clientHeight;
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i');
      p.style.background = COLORS[i % 7].c;
      $('confetti').append(p);
      const x = w * (0.2 + Math.random() * 0.6), dx = (Math.random() - 0.5) * w * 1.1;
      p.animate([
        { transform: `translate(${x}px,${h * 0.55}px)`, easing: 'cubic-bezier(.1,.7,.4,1)' },
        { transform: `translate(${x + dx * 0.6}px,${h * (0.02 + Math.random() * 0.25)}px) rotate(${Math.random() * 400}deg)`, easing: 'cubic-bezier(.6,0,.9,.6)' },
        { transform: `translate(${x + dx}px,${h + 30}px) rotate(${Math.random() * 900}deg)` },
      ], { duration: 1500 + Math.random() * 900 });
      setTimeout(() => p.remove(), 2400);
    }
  }

  /* ---------- Akış ---------- */
  function begin(r) {
    run = r; over = false;
    closeSheet();
    $('home').hidden = true; $('game').hidden = false;
    render(); persist();
    if (veh) slideVeh(veh, true, 380);
  }
  const newRun = (mode, n, day, state) => ({ mode, n, day, state, hist: [], extra: false, first: state.cols.map((c) => c.length) });
  function startLine(n) { begin(newRun('line', n, '', Core.level(n))); }
  function startDaily() {
    const d = new Date();
    begin(newRun('daily', -1, today(), Core.daily(d.getFullYear(), d.getMonth() + 1, d.getDate())));
  }
  function restart() { if (run.mode === 'daily') startDaily(); else startLine(run.n); }

  const resumable = (mode) => save.run && save.run.mode === mode && (mode === 'line' || save.run.day === today());

  function home() {
    gen++; queue = []; busy = false; run = null;
    closeSheet();
    $('game').hidden = true; $('home').hidden = false;
    const n = resumable('line') ? save.run.n : save.n;
    $('playBtn').querySelector('b').textContent = resumable('line') ? 'Devam et' : 'Bin';
    $('playInfo').textContent = `${stopName(n)}, ${n % STOPS.length + 1}. durak`;
    $('homeStrip').innerHTML = strip(save.n, save.n % REWARD);
    const done = save.daily.last === today(), k = streak();
    $('dailyInfo').textContent = done ? `Bugün tamam, ${k} gün` : k ? `${k} gün üst üste` : 'Bugün seni bekliyor';
    $('mapInfo').textContent = `${save.n % STOPS.length}/${STOPS.length}`;
    $('homeSound').innerHTML = Art.sound(save.sound);
    $('homeSound').setAttribute('aria-label', save.sound ? 'Ses açık' : 'Ses kapalı');
  }

  /* ---------- Bağlantılar ---------- */
  // pointerdown: sarsıntıda parmak kaysa da dokunuş sayılır. click yalnızca klavye/ekran okuyucu için.
  $('floor').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.col');
    if (b && e.isPrimary && !e.button) tap(+b.dataset.col);
  });
  $('floor').addEventListener('click', (e) => {
    const b = e.target.closest('.col');
    if (b && e.detail === 0) tap(+b.dataset.col);
  });
  addEventListener('keydown', (e) => {
    if (!run || e.repeat) return;
    if (e.key >= '1' && e.key <= '5') tap(+e.key - 1);
    else if (e.key === 'Escape') { if ($('sheet').hidden) menu(); else if ($('shBack')) closeSheet(); }
  });
  document.querySelectorAll('.tool[data-tool]').forEach((b) => { b.onclick = () => useTool(b.dataset.tool); });
  $('menuBtn').onclick = menu;
  $('playBtn').onclick = () => (resumable('line') ? begin(save.run) : startLine(save.n));
  $('dailyBtn').onclick = () => (resumable('daily') ? begin(save.run) : startDaily());
  $('mapBtn').onclick = map;
  $('homeSound').onclick = () => { toggleSound(); home(); };
  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (run && !over) render(); }, 120);
  });

  $('homeCrowd').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(Art.pax).join('');
  const hv = makeVeh({ c: 1, n: 4 });
  hv.querySelectorAll('.seat > svg').forEach((s, i) => { s.style.opacity = i === 2 ? 0.2 : 1; });
  $('homeTrack').append(hv);
  slideVeh(hv, true, 700);
  home();

  // iPhone Safari'de açıldıysa internetsiz oynamanın yolunu göster.
  if (!native && navigator.standalone === false && self === top) {
    document.querySelector('.tag').textContent = 'İnternetsiz oynamak için Paylaş menüsünden Ana Ekrana Ekle.';
  }

  // Çevrimdışı çalışma: ilk açılıştan sonra dosyalar telefonda kalır.
  if (!native && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* desteklenmiyorsa normal sayfa */ }
  }
})();
