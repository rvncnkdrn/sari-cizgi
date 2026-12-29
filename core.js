/* Sarı Çizgi: oyun kuralları, çözücü ve bölüm üretici.
   Ekrandan bağımsızdır; tarayıcıda window.Core, Node'da require ile kullanılır. */
(function (root) {
  'use strict';

  const BENCH = 3; // sarı çizgideki başlangıç yer sayısı
  const SEATS = 4; // her trenin koltuk sayısı

  // Aynı tohum her telefonda aynı bölümü üretir.
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rand) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* Durum (düz JSON, olduğu gibi kaydedilebilir):
     cap    sarı çizgideki yer sayısı
     buses  [{c: renk, n: koltuk}]
     bi     duran aracın sırası, filled: dolu koltuk sayısı
     bench  [{id, c}]
     cols   sütunlar; her sütunda 0. eleman en öndeki yolcu {id, c, h}
     peak   sarı çizgide aynı anda en çok kaç kişi bekledi */
  const clone = (s) => JSON.parse(JSON.stringify(s));

  function status(s) {
    if (s.bi >= s.buses.length) return 'win';
    if (s.bench.length < s.cap) return 'play';
    const c = s.buses[s.bi].c;
    return s.cols.some((col) => col.length && col[0].c === c) ? 'play' : 'lose';
  }

  // Hamleyi uygular ve ekranın canlandıracağı olayları döndürür. Geçersizse null.
  function move(s, ci) {
    const col = s.cols[ci];
    if (!col || !col.length || s.bi >= s.buses.length) return null;
    const p = col[0];
    const match = p.c === s.buses[s.bi].c;
    if (!match && s.bench.length >= s.cap) return null;
    col.shift();
    const ev = [];
    if (!match) {
      s.bench.push({ id: p.id, c: p.c });
      s.peak = Math.max(s.peak, s.bench.length);
      ev.push({ t: 'bench', p, slot: s.bench.length - 1 });
      return ev;
    }
    ev.push({ t: 'board', p, seat: s.filled++ });
    let chain = 0;
    while (s.filled === s.buses[s.bi].n) {
      chain++;
      ev.push({ t: 'depart', bi: s.bi, chain });
      s.bi++;
      s.filled = 0;
      if (s.bi >= s.buses.length) break;
      ev.push({ t: 'arrive', bi: s.bi });
      const { c, n } = s.buses[s.bi];
      for (let i = 0; i < s.bench.length && s.filled < n; ) {
        if (s.bench[i].c === c) {
          const [b] = s.bench.splice(i, 1);
          ev.push({ t: 'board', p: b, seat: s.filled++, fromBench: true });
        } else i++;
      }
    }
    return ev;
  }

  /* Çözücü. Bir durum, sütunlardan kaç kişinin alındığıyla tamamen belirlenir;
     bu yüzden konum anahtarıyla bellekleme yeter.
     ok: bu durumdan kazanılabilir mi
     w : "uyan varsa ona bas, yoksa rastgele seç" diyen oyuncunun kazanma olasılığı
     c : dikkatli oyuncununki; uyan yoksa gereken rengin öne en yakın olduğu sütunu açar */
  function solve(s, cap = s.cap, limit = 60000) {
    const cols = s.cols.map((c) => c.map((p) => p.c));
    const hid = s.cols.map((c) => c.map((p) => p.h));
    const base = Math.max(...cols.map((c) => c.length), 1) + 1;
    const memo = new Map();
    let nodes = 0;
    const bench0 = new Array(10).fill(0);
    s.bench.forEach((b) => bench0[b.c]++);

    function next(pos, bi, filled, bench, total, i) {
      const c = cols[i][pos[i]];
      if (c !== s.buses[bi].c) {
        if (total >= cap) return null;
        const b = bench.slice();
        b[c]++;
        return [bi, filled, b, total + 1];
      }
      filled++;
      let b = bench;
      while (bi < s.buses.length && filled === s.buses[bi].n) {
        bi++;
        filled = 0;
        if (bi < s.buses.length) {
          const k = Math.min(bench[s.buses[bi].c], s.buses[bi].n);
          if (k) {
            if (b === bench) b = bench.slice();
            b[s.buses[bi].c] -= k;
            total -= k;
            filled = k;
            bench = b;
          }
        }
      }
      return [bi, filled, b, total];
    }

    function rec(pos, bi, filled, bench, total) {
      if (bi >= s.buses.length) return { ok: true, w: 1, c: 1 };
      let key = 0;
      for (const p of pos) key = key * base + p;
      const hit = memo.get(key);
      if (hit) return hit;
      if (++nodes > limit) return { ok: false, w: 0, c: 0, cut: true };
      const need = s.buses[bi].c;
      let ok = false, mSum = 0, mN = 0, aSum = 0, aN = 0, near = 99, cSum = 0, cN = 0;
      for (let i = 0; i < cols.length; i++) {
        if (pos[i] >= cols[i].length) continue;
        const nx = next(pos, bi, filled, bench, total, i);
        if (!nx) continue;
        pos[i]++;
        const r = rec(pos, nx[0], nx[1], nx[2], nx[3]);
        pos[i]--;
        if (r.ok) ok = true;
        aSum += r.w; aN++;
        if (cols[i][pos[i]] === need) { mSum += r.w; mN++; }
        let d = 0; // gereken renk bu sütunda kaç kişi arkada görünüyor
        while (pos[i] + d < cols[i].length && (cols[i][pos[i] + d] !== need || (d && hid[i][pos[i] + d]))) d++;
        if (pos[i] + d >= cols[i].length) d = 50;
        if (d < near) { near = d; cSum = 0; cN = 0; }
        if (d === near) { cSum += r.c; cN++; }
      }
      const out = { ok, w: mN ? mSum / mN : aN ? aSum / aN : 0, c: cN ? cSum / cN : 0 };
      memo.set(key, out);
      return out;
    }

    const pos = cols.map(() => 0);
    const res = rec(pos, s.bi, s.filled, bench0, s.bench.length);
    // İlk hamlelerin tek tek sonucu (ipucu için); hepsi bellekte hazır.
    const kids = s.bi >= s.buses.length ? [] : cols.map((col, i) => {
      const nx = col.length ? next(pos, s.bi, s.filled, bench0, s.bench.length, i) : null;
      if (!nx) return null;
      pos[i]++;
      const r = rec(pos, nx[0], nx[1], nx[2], nx[3]);
      pos[i]--;
      return r;
    });
    return { ok: res.ok, w: res.w, c: res.c, nodes, cut: nodes > limit, kids };
  }

  // En iyi hamle: kazanılabilir kalan ve en rahat devam eden sütun. Yoksa -1.
  function hint(s) {
    let best = -1, score = -1;
    solve(s, s.cap, 200000).kids.forEach((r, i) => {
      if (!r || !r.ok) return;
      const v = r.w + (s.cols[i][0].c === s.buses[s.bi].c ? 1 : 0);
      if (v > score) { score = v; best = i; }
    });
    return best;
  }

  // Yıldız: sarı çizgide aynı anda en çok 2 kişi beklettiysen 3, çizgi dolduysa 2, ek yer kullandıysan 1.
  const stars = (peak) => (peak < BENCH ? 3 : peak === BENCH ? 2 : 1);

  // Kalan yolcuları yeniden dizer; mümkünse kazanılabilir bir dizilim seçer.
  function reshuffle(s, rand) {
    let last = s;
    for (let k = 0; k < 60; k++) {
      const t = clone(s);
      const all = shuffle(t.cols.flat(), rand);
      t.cols = t.cols.map((c) => all.splice(0, c.length));
      last = t;
      if (status(t) === 'play' && solve(t).ok) return t;
    }
    return last;
  }

  /* Bölüm numarasına göre zorluk eğrisi. Her 5. bölüm terletir, ardından biraz rahatlatır.
     win: dikkatli oyuncunun yardım almadan kazanma olasılığı (solve'daki c)
     slack: rastgele oynayanın en az kazanma olasılığı; hataya pay bırakır
     mix: yolcular araç sırasından ne kadar sapsın */
  function params(n) {
    const step = [
      { colors: 2, cols: 3, buses: 3, mix: 6, win: 1, slack: 0.9 },
      { colors: 3, cols: 3, buses: 4, mix: 11, win: 0.9, slack: 0.4 },
      { colors: 3, cols: 3, buses: 5, mix: 13, win: 0.8, slack: 0.3 },
      { colors: 4, cols: 3, buses: 5, mix: 12, win: 0.7, slack: 0.2 },
    ];
    if (n < step.length) return { ...step[n], hidden: 0 };
    const hard = n % 5 === 4;
    const easy = n % 5 === 0;
    const ramp = Math.min(1, (n - 4) / 36);
    return {
      colors: n < 7 ? 4 : n < 14 ? 5 : n < 26 ? 6 : 7,
      cols: n < 10 ? 4 : 5,
      buses: Math.min(11, 6 + Math.floor(n / 6)) + (hard ? 1 : 0),
      mix: 11 + ramp * 2 + (hard ? 1 : 0),
      win: (hard ? 0.4 : easy ? 0.85 : 0.65) - ramp * 0.2,
      slack: (hard ? 0.08 : 0.15) - ramp * 0.06,
      hidden: n >= 10 && n % 3 === 1 ? 0.22 : 0,
    };
  }

  function deal(p, rand) {
    const palette = shuffle(Array.from({ length: p.colors }, (_, i) => i), rand);
    const buses = [];
    for (let i = 0; i < p.buses; i++) {
      let c = i < palette.length ? palette[i] : Math.floor(rand() * p.colors);
      if (i && c === buses[i - 1].c) c = (c + 1) % p.colors;
      buses.push({ c, n: SEATS });
    }
    // Yolcular araç sırasına göre dizilir, sonra "spread" kadar karıştırılır.
    const spread = p.mix * (0.6 + rand() * 0.8);
    const line = [];
    buses.forEach((b) => { for (let k = 0; k < b.n; k++) line.push(b.c); });
    const mixed = line
      .map((c, i) => ({ c, k: i + rand() * spread }))
      .sort((a, b) => a.k - b.k);
    const cols = Array.from({ length: p.cols }, () => []);
    const max = Math.ceil(mixed.length / p.cols);
    mixed.forEach((m, id) => {
      const free = cols.filter((c) => c.length < max);
      const h = rand() < p.hidden ? 1 : 0;
      free[Math.floor(rand() * free.length)].push({ id, c: m.c, h });
    });
    cols.forEach((c) => { c[0].h = 0; });
    return { cap: BENCH, buses, bi: 0, filled: 0, bench: [], cols, peak: 0 };
  }

  // Dizilim istenen zorluktan ne kadar uzak; 9: kullanılamaz.
  function miss(s, p, best = 9) {
    const r = solve(s);
    if (!r.ok || r.cut) return 9; // yarıda kesilen hesap zorluğu yanlış gösterir
    const d = Math.abs(r.c - p.win) + 2 * Math.max(0, p.slack - r.w);
    return d < best && solve(s, 2).ok ? d : 9; // her bölüm 3 yıldızla bitirilebilsin
  }

  function generate(seed, p) {
    const rand = rng(seed);
    let best = null, diff = 9;
    for (let k = 0; k < 400 && !(best && k >= 100); k++) {
      const s = deal(p, rand);
      const d = miss(s, p, diff);
      if (d >= diff) continue;
      diff = d;
      best = s;
      if (d < 0.04) break;
    }
    return best || generate(seed + 7919, p);
  }

  // İlk 92 bölümün (dört sefer) seçilmiş tohumları. tools/build-levels.js yazar.
  const SEEDS = [
    10000, 20004, 30546, 40379, 50946, 60035, 70709, 80716, 90865, 100432, 110226, 120986,
    130836, 140095, 150180, 160109, 170141, 180210, 190723, 200030, 210029, 220054, 230183, 240222,
    250422, 260236, 270809, 280854, 290067, 300873, 310660, 320062, 330490, 340228, 350218, 360678,
    370073, 380132, 390187, 400472, 410227, 420094, 430824, 440034, 450582, 460909, 470244, 480872,
    490728, 500773, 510112, 520160, 530131, 540341, 550644, 560164, 570662, 580611, 590046, 600646,
    610321, 620582, 630064, 640076, 650334, 660392, 670862, 680164, 690035, 700424, 710997, 720110,
    730506, 740002, 750322, 760846, 770466, 780651, 790905, 800150, 810320, 820249, 830573, 840703,
    850318, 860664, 870798, 880852, 890010, 900569, 910174, 920455,
  ];

  const level = (n) => (n < SEEDS.length ? deal(params(n), rng(SEEDS[n])) : generate(n + 1, params(n)));

  // Günün seferi: tarihten üretilir, internet gerekmez.
  function daily(y, m, d) {
    const seed = y * 10000 + m * 100 + d;
    return generate(seed, { colors: 6, cols: 5, buses: 9, mix: 11, win: 0.45, slack: 0.08, hidden: 0.15 });
  }

  const api = { BENCH, SEATS, rng, clone, status, move, solve, hint, stars, reshuffle, params, deal, miss, generate, level, daily };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
