/* Yolcu çizimleri. Her rengin kendi aksesuarı var: renkleri ayırt edemeyenler
   şapkadan, kulaklıktan ya da kulaklardan tanıyabilir. */
(function () {
  'use strict';
  const INK = '#2b0a3d';
  const COLORS = [
    { name: 'kırmızı', c: '#ff2d46', d: '#c30f2b' },
    { name: 'mavi', c: '#1e78ff', d: '#0c4cc0' },
    { name: 'yeşil', c: '#12c256', d: '#078539' },
    { name: 'mor', c: '#9a3dff', d: '#6a19c4' },
    { name: 'turuncu', c: '#ff8a00', d: '#cb5f00' },
    { name: 'pembe', c: '#ff7fd0', d: '#dd3f9f' },
    { name: 'turkuaz', c: '#00cfe6', d: '#008fa6' },
  ];

  const L = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
  const eyes = (dx = 0, dy = 0) =>
    [24, 40].map((x) => `<circle cx="${x}" cy="45" r="6.5" fill="#fff"/><circle cx="${x + dx}" cy="${45 + dy}" r="3.3" fill="${INK}"/>`).join('');
  const smile = `<path d="M27 57q5 5 10 0" fill="none" ${L}/>`;

  const extras = [
    // kırmızı: ponponlu bere
    (k) => ({ top: `<path d="M12 36q0-20 20-20t20 20Z" fill="#fff" ${L}/><rect x="9" y="30" width="46" height="9" rx="4.5" fill="#ffd60a" ${L}/><circle cx="32" cy="11" r="7" fill="${k.c}" ${L}/>`, face: eyes(0, 1) + smile }),
    // mavi: kulaklık
    () => ({ top: `<path d="M9 45V40a23 23 0 0 1 46 0v5" fill="none" stroke="${INK}" stroke-width="6"/><rect x="3" y="39" width="12" height="19" rx="6" fill="#ffd60a" ${L}/><rect x="49" y="39" width="12" height="19" rx="6" fill="#ffd60a" ${L}/>`, face: `<path d="M19 46q5-5 10 0M35 46q5-5 10 0" fill="none" ${L}/>` + smile }),
    // yeşil: filiz
    () => ({ back: `<path d="M32 26V13" ${L}/><path d="M32 14Q16 16 14 3q16-2 18 11ZM32 14q0-13 17-12 0 14-17 12Z" fill="#c8f53c" ${L}/>`, face: eyes(1, -1) + `<circle cx="32" cy="58" r="3.5" fill="${INK}"/>` }),
    // mor: topuz ve gözlük
    (k) => ({ back: `<circle cx="32" cy="14" r="10" fill="${k.d}" ${L}/>`, face: `<circle cx="22" cy="45" r="9" fill="#fff" ${L}/><circle cx="42" cy="45" r="9" fill="#fff" ${L}/><path d="M31 44h2" ${L}/><circle cx="23" cy="45" r="3.3" fill="${INK}"/><circle cx="41" cy="45" r="3.3" fill="${INK}"/><path d="M28 60h8" ${L}/>` }),
    // turuncu: kedi kulağı
    (k) => ({ back: `<path d="M12 40 11 10l17 13ZM52 40l1-30-17 13Z" fill="${k.c}" ${L}/><path d="m16 25-1-8 7 6ZM48 25l1-8-7 6Z" fill="#fff"/>`, face: eyes() + `<path d="M29 54h6l-3 4Z" fill="${INK}"/><path d="M6 53l10 2M6 61l10-2M58 53l-10 2M58 61l-10-2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` }),
    // pembe: fiyonk
    () => ({ top: `<path d="M32 19 13 8v22ZM32 19 51 8v22Z" fill="#fff" ${L}/><circle cx="32" cy="19" r="5.5" fill="#ffd60a" ${L}/>`, face: eyes() + `<path d="m16 38-4-3M48 38l4-3" ${L}/>` + smile }),
    // turkuaz: kasket ve bıyık
    () => ({ top: `<path d="M9 31Q10 13 33 13q21 0 21 16Z" fill="${INK}"/><path d="M6 32q14-8 34-3l-1 6Q20 31 7 38Z" fill="#ffd60a" ${L}/>`, face: eyes(-1, 0) + `<path d="M32 55q-7-5-14 3 8 4 14-1 6 5 14 1-7-8-14-3Z" fill="${INK}"/>` }),
  ];

  const body = (c, d) =>
    `<path d="M11 75V43a21 21 0 0 1 42 0v32q0 3-3 3H14q-3 0-3-3Z" fill="${c}"/><path d="M11 66h42v9q0 3-3 3H14q-3 0-3-3Z" fill="${d}"/><path d="M11 75V43a21 21 0 0 1 42 0v32q0 3-3 3H14q-3 0-3-3Z" fill="none" ${L}/>`;

  function pax(ci) {
    const k = COLORS[ci];
    const e = extras[ci](k);
    return `<svg viewBox="0 0 64 80">${e.back || ''}${body(k.c, k.d)}${e.face}${e.top || ''}</svg>`;
  }
  const mystery = `<svg viewBox="0 0 64 80">${body('#6d5a78', '#4b3a57')}<path d="M24 41q0-9 8.5-9t8.5 8q0 6-8.500 9v4" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32.5" cy="62" r="3.8" fill="#fff"/></svg>`;
  const star = (on) => `<svg viewBox="0 0 24 24"><path d="m12 2.500 2.900 6.100 6.600.900-4.800 4.600 1.200 6.700L12 17.600l-5.900 3.200 1.200-6.700L2.500 9.500l6.600-.900Z" fill="${on ? '#ffd60a' : '#e9dcef'}" stroke="${on ? INK : '#cdb9d6'}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const sound = (on) => `<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500Z"/>${on ? '<path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>' : '<path d="m16 9.500 5 5M21 9.500l-5 5"/>'}</svg>`;

  const gift = `<svg viewBox="0 0 24 24"><path d="M12 7.500C9 7.500 6 6.500 6 4.500S9.500 1.800 12 7.500c2.500-5.700 6-5 6-3s-3 3-6 3Z" fill="#fff" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/><path d="M4 12h16v8.500q0 1.500-1.500 1.500h-13Q4 22 4 20.500Z" fill="#ff3b4e" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/><rect x="2.500" y="7.500" width="19" height="5" rx="1.500" fill="#ff3b4e" stroke="${INK}" stroke-width="1.800"/><path d="M10 7.500h4V22h-4Z" fill="#ffd60a" stroke="${INK}" stroke-width="1.800" stroke-linejoin="round"/></svg>`;

  self.Art = { COLORS, pax, mystery, star, sound, gift };
})();
