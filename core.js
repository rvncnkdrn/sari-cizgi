/* Sarı Çizgi: oyun kuralları, çözücü ve bölüm üretici.
   Ekrandan bağımsızdır; tarayıcıda window.Core, Node'da require ile kullanılır. */
(function (root) {
  'use strict';

  const BENCH = 5; // sarı çizgideki başlangıç yer sayısı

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
     w : "uyan varsa ona bas, yoksa rastgele seç" diyen oyuncunun kazanma olasılığı */
  function solve(s, cap = s.cap, limit = 60000) {
    const cols = s.cols.map((c) => c.map((p) => p.c));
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
      if (bi >= s.buses.length) return { ok: true, w: 1 };
      let key = 0;
      for (const p of pos) key = key * base + p;
      const hit = memo.get(key);
      if (hit) return hit;
      if (++nodes > limit) return { ok: false, w: 0, cut: true };
      const need = s.buses[bi].c;
      let ok = false, mSum = 0, mN = 0, aSum = 0, aN = 0;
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
      }
      const out = { ok, w: mN ? mSum / mN : aN ? aSum / aN : 0 };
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
    return { ok: res.ok, w: res.w, nodes, cut: nodes > limit, kids };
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

  // Yıldız: sarı çizgide aynı anda en çok 3 kişi beklettiysen 3, 4 kişi 2, daha fazlası 1.
  const stars = (peak) => (peak <= 3 ? 3 : peak === 4 ? 2 : 1);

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

  // Bölüm numarasına göre zorluk eğrisi. Her 5. bölüm biraz terletir, ardından rahatlatır.
  function params(n) {
    const step = [
      { colors: 2, cols: 3, buses: 4, w: 1 },
      { colors: 3, cols: 3, buses: 5, w: 0.95 },
      { colors: 3, cols: 4, buses: 6, w: 0.9 },
      { colors: 4, cols: 4, buses: 7, w: 0.85 },
    ];
    if (n < step.length) return { ...step[n], hidden: 0, big: 0 };
    const hard = n % 5 === 4;
    const easy = n % 5 === 0;
    const ramp = Math.min(1, (n - 4) / 36);
    return {
      colors: n < 9 ? 4 : n < 18 ? 5 : n < 32 ? 6 : 7,
      cols: n < 8 ? 4 : 5,
      buses: Math.min(14, 8 + Math.floor(n / 6)) + (hard ? 1 : 0),
      w: Math.max(0.12, (hard ? 0.45 : easy ? 0.9 : 0.72) - ramp * 0.3),
      hidden: n >= 10 && n % 3 === 1 ? 0.22 : 0,
      big: n >= 6 && n % 2 === 0 ? 0.3 : 0,
    };
  }

  function deal(p, rand) {
    const palette = shuffle(Array.from({ length: p.colors }, (_, i) => i), rand);
    const buses = [];
    for (let i = 0; i < p.buses; i++) {
      let c = i < palette.length ? palette[i] : Math.floor(rand() * p.colors);
      if (i && c === buses[i - 1].c) c = (c + 1) % p.colors;
      buses.push({ c, n: rand() < p.big ? 4 : 3 });
    }
    // Yolcular araç sırasına göre dizilir, sonra "spread" kadar karıştırılır.
    const spread = 2 + rand() * 14;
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

  function generate(seed, p) {
    const rand = rng(seed);
    let best = null, diff = 9;
    for (let k = 0; k < 400 && !(best && k >= 40); k++) {
      const s = deal(p, rand);
      const r = solve(s, BENCH, 20000);
      if (!r.ok) continue;
      const d = Math.abs(r.w - p.w);
      if (d < diff) { diff = d; best = s; best.ease = r.w; }
      if (d < 0.04) break;
    }
    if (!best) return generate(seed + 7919, p);
    return best;
  }

  const level = (n) => generate(n + 1, params(n));

  // Günün seferi: tarihten üretilir, internet gerekmez.
  function daily(y, m, d) {
    const seed = y * 10000 + m * 100 + d;
    return generate(seed, { colors: 6, cols: 5, buses: 12, w: 0.4, hidden: 0.15, big: 0.25 });
  }

  const api = { BENCH, rng, clone, status, move, solve, hint, stars, reshuffle, params, generate, level, daily };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
