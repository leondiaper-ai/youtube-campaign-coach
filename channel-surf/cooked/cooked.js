/* chat, am i cooked? One daft screen at a time. Channel figures, titles and comments are real and come from /api/streamers. The chat, mum and dave are made up. */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const rand = n => Math.floor(Math.random() * n), pick = a => a[rand(a.length)];
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const full = n => Math.round(n).toLocaleString('en-GB');
  const short = n => { for (const [v, u] of [[1e9, ' billion'], [1e6, ' million'], [1e3, 'k']]) if (n >= v * .9995) { const x = n / v; return (x >= 99.95 ? Math.round(x) : x.toFixed(x < 10 ? 2 : 1).replace(/\.?0+$/, '')) + u; } return full(n); };
  const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const root = document.documentElement, stage = $('#stage');
  const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, watch = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

  /* ---------- the people ---------- */
  // What we call them, and what your mum makes of them. Her lines are ours, and none of them is a quote.
  const WHO = {
    mrbeast: ['MrBeast', 'is this the one who gives away houses? does he need a cleaner?'],
    pewdiepie: ['PewDiePie', 'he moved to japan and had a baby. good for him.'],
    markrober: ['Mark Rober', 'now THIS is educational. he worked at nasa you know.'],
    ishowspeed: ['IShowSpeed', 'why is he barking. is he ok. has he eaten.'],
    dudeperfect: ['Dude Perfect', 'all that to put a ball in a bin. lovely boys though.'],
    markiplier: ['Markiplier', 'why is he sat in the dark. tell him to put the big light on.'],
    jacksepticeye: ['jacksepticeye', 'lovely accent. what’s wrong with his eye?'],
    dantdm: ['DanTDM', 'he’s been on since you were tiny. i’m not crying.'],
    sidemen: ['Sidemen', 'how many of them ARE there. who’s driving.'],
    ksi: ['KSI', 'is he the drink one, the boxing one or the singing one?'],
    caseoh_: ['CaseOh', 'turn it down. no. DOWN down.'],
    kaicenat: ['Kai Cenat', 'he was live for a MONTH? when did he do his washing?'],
    jynxzi: ['Jynxzi', 'what’s he shouting at? there’s nobody there.'],
    ludwig: ['Ludwig', 'chess! see. chess is good. he’s winning. is he winning?'],
    pokimane: ['Pokimane', 'she seems sensible. why can’t you have a nice desk like that.'],
    valkyrae: ['Valkyrae', 'who’s the impostor? is it her? i bet it’s her.'],
    angryginge13: ['Angry Ginge', 'oh i LOVE him. i voted for him in the jungle.'],
    benazelart: ['Ben Azelart', 'he’s put a swimming pool in his bedroom. do NOT get ideas.'],
    stokestwins: ['Stokes Twins', 'a secret mcdonald’s. in the wall. who’s cleaning that.'],
    unspeakable: ['Unspeakable', 'a house full of packing peanuts. and who’s hoovering?'],
    aphmau: ['Aphmau', 'who is aphmau and why do we own the cushion.'],
    alanchikinchow: ['Alan’s Universe', 'it’s just eastenders with nicer hair.'],
    jordanmatter: ['Jordan Matter & Salish', 'a dad who joins in. yours is asleep.'],
    likenastyaofficial: ['Like Nastya', 'this one again. i know her dad better than i know my own neighbours.'],
    vladandniki: ['Vlad and Niki', 'two brothers sharing nicely. watch and LEARN.'],
    kidsdianashow: ['Kids Diana Show', 'how many princess carriages does one family need.'],
    ryansworld: ['Ryan’s World', 'you do not need another giant egg.'],
    blippi: ['Blippi', 'is that a grown man in a ball pit? ...fair enough.'],
    msrachel: ['Ms Rachel', 'i know every word. you’re fifteen now. i still put it on.'],
    cocomelon: ['CoComelon', 'if i hear that bus ONE more time.'],
  };
  const nm = c => WHO[c.key]?.[0] || c.name;
  const face = (c, more = '') => `<img class="face ${more}" src="${esc(c.avatar)}" alt="${esc(nm(c))}">`;
  let D = {}, L = [], role = 'kid', me = {};

  const load = () => fetch('/api/streamers').then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { L = j.list.filter(c => c.avatar); D = Object.fromEntries(L.map(c => [c.key, c])); if (L.length < 8) throw 0; });
  let loading = load(); loading.catch(() => {});

  /* ---------- the sounds every edit uses, all made from scratch here ---------- */
  let ac, out, wet, loud = true, nb;
  const wake = () => {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* older phones */ }
      ac = new A(); out = ac.createGain(); out.gain.value = .8;
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .1;
      out.connect(lim).connect(ac.destination);
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // A cheap concrete stairwell, for the booms.
      const n = ac.sampleRate * 1.6, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
      wet = ac.createConvolver(); wet.buffer = ir; const wg = ac.createGain(); wg.gain.value = .5; wet.connect(wg).connect(out);
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  };
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach(e => addEventListener(e, wake, true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) ac?.suspend?.(); else ac?.resume?.().catch(() => {}); });
  const ok = () => loud && ac && !document.hidden;
  const tone = (f, len = .15, o = {}) => {
    if (!ok()) return; const { type = 'square', vol = .2, at = 0, to, big, vib } = o, t = ac.currentTime + at, x = ac.createOscillator(), g = ac.createGain();
    x.type = type; x.frequency.setValueAtTime(f, t); if (to) x.frequency.exponentialRampToValueAtTime(to, t + len);
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(x.frequency); l.start(t); l.stop(t + len); }
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); if (o.hold) g.gain.setValueAtTime(vol, t + len * o.hold); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    x.connect(g); g.connect(out); if (big) g.connect(wet); x.start(t); x.stop(t + len + .03);
  };
  const hiss = (len = .12, o = {}) => {
    if (!ok()) return; const { f = 3000, to, vol = .25, at = 0, type = 'bandpass', q = 1, big, rise } = o, t = ac.currentTime + at, n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = nb; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
    if (rise) { g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * .8); g.gain.linearRampToValueAtTime(.0001, t + len); } else { g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); }
    n.connect(b).connect(g); g.connect(out); if (big) g.connect(wet); n.start(t, Math.random() * .5); n.stop(t + len + .03);
  };
  const S = {
    boom: () => { tone(105, 1.1, { type: 'sine', vol: 1, to: 34, big: 1 }); tone(62, .5, { type: 'triangle', vol: .7, to: 30 }); hiss(.09, { f: 500, vol: .7, big: 1 }); },
    ding: () => { [1568, 3136, 4710].forEach((f, i) => tone(f, .9 - i * .2, { type: 'sine', vol: .26 / (i + 1) })); },
    whoosh: () => hiss(.28, { f: 500, to: 5200, vol: .5, rise: 1, q: .8 }),
    pop: () => tone(300, .08, { type: 'sine', vol: .5, to: 950 }),
    tick: () => tone(1900, .025, { vol: .06 }),
    nope: () => { tone(150, .42, { type: 'sawtooth', vol: .28, hold: .8 }); tone(156, .42, { vol: .16, hold: .8 }); },
    horn: () => [0, .17, .3, .43].forEach((at, i) => [466, 587, 698].forEach((f, k) => tone(f * (1 + k * .004), i === 3 ? .75 : .12, { type: 'sawtooth', vol: .15, at, hold: .85, to: i === 3 ? f * .97 : undefined }))),
    scratch: () => { hiss(.11, { f: 700, to: 3600, vol: .6, q: 4 }); hiss(.2, { f: 3800, to: 260, vol: .6, q: 4, at: .11 }); },
    womp: () => [311, 294, 277, 247].forEach((f, i) => tone(f, i === 3 ? 1 : .3, { type: 'sawtooth', vol: .2, at: i * .32, hold: .7, vib: i === 3 ? [6, 9] : undefined })),
    till: () => { hiss(.06, { f: 5000, vol: .4 }); tone(2093, .5, { type: 'sine', vol: .3, at: .1 }); tone(2637, .8, { type: 'sine', vol: .3, at: .17 }); },
    goat: () => { tone(430, .85, { type: 'sawtooth', vol: .26, to: 350, vib: [13, 62], hold: .75 }); tone(870, .8, { vol: .07, to: 700, vib: [13, 110], hold: .7 }); },
    pipe: () => [[523, 2.6], [1187, 2], [1874, 1.6], [2791, 1.1], [4011, .7]].forEach(([f, l], i) => { tone(f, l, { type: 'sine', vol: .3 / (1 + i * .3), big: 1 }); tone(f * 1.006, l * .7, { type: 'sine', vol: .14, at: .19 }); }),
    snap: () => { hiss(.04, { f: 4200, vol: .8 }); hiss(.06, { f: 2200, vol: .6, at: .08 }); },
    roll: () => { for (let i = 0; i < 26; i++) hiss(.05, { f: 330, vol: .16 + i * .012, at: i * .042, type: 'lowpass' }); },
    crickets: () => [0, .5, 1].forEach(a => [0, .06, .12].forEach(b => tone(4300, .04, { type: 'sine', vol: .12, at: a + b }))),
    cheer: () => { hiss(1.5, { f: 1300, vol: .4, rise: 1, q: .5 }); hiss(1.2, { f: 2600, vol: .2, at: .2, q: .5 }); },
    rustle: () => hiss(.09, { f: 5200 + rand(2500), vol: .17, q: .7 }),
    knock: () => [0, .17, .34].forEach(at => { tone(130, .1, { type: 'sine', vol: 1, to: 65, at }); hiss(.04, { f: 900, vol: .5, at }); }),
    msg: () => { tone(880, .09, { type: 'sine', vol: .28 }); tone(1318, .2, { type: 'sine', vol: .28, at: .09 }); },
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, { vol: .12, at: i * .06 })),
    riser: () => { tone(110, 1, { type: 'sawtooth', vol: .1, to: 880 }); hiss(1, { f: 400, to: 7000, vol: .3, rise: 1 }); },
  };

  /* ---------- how cooked you are ---------- */
  let heat = 4, began = 0, secs = 0;
  $('#pan').innerHTML = `<svg viewBox="0 0 84 46"><path d="M52 27L81 17" stroke="#111" stroke-width="9" stroke-linecap="round"/><path d="M52 27L80 17.4" stroke="#555" stroke-width="4" stroke-linecap="round"/><path d="M4 22Q6 42 29 42T54 22Z" fill="#111" stroke="#fff" stroke-width="2.5"/><g fill="#ff9ec4" stroke="#8a1f4d" stroke-width="2.2"><path d="M13 24q-6-9 3-12q2-8 11-6q9-5 14 2q9 2 6 9q2 5-3 8Z"/><path d="M29 7q-4 6 1 9q-5 3 0 8M19 13q5 0 5 5M39 11q-4 2-3 6q5 0 7 4" fill="none"/></g></svg>`;
  const cook = n => {
    heat = clamp(heat + n, 1, 99); const h = Math.round(heat);
    root.style.setProperty('--h', h / 100); $('.heat').classList.toggle('far', h > 58); $('#pct').textContent = `${h}% cooked`; $('.heat').setAttribute('aria-valuenow', h);
    const p = $('#pan'); p.classList.remove('toss'); void p.offsetWidth; p.classList.add('toss');
  };
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  setInterval(() => { if (!began || document.hidden) return; secs++; $('#clock').textContent = clock(secs); if (secs % 25 === 0) cook(1); }, 1000);

  /* ---------- chat ---------- */
  const NAMES = ['toastlord', 'gary_from_work', 'nanswifi', 'beans_4_tea', 'notabot3000', 'sirhonksalot', 'wetsock', 'big_kev', 'mildcheddar', 'yourgeographyteacher', 'ohio_council', 'left_shoe'];
  const INKS = ['#ff7ac0', '#ffe500', '#46f08a', '#6fc3ff', '#ff9a4d', '#c9a2ff'];
  const line = (t, who) => { who ||= pick(NAMES); return `<b style="color:${INKS[[...who].reduce((a, c) => a + c.charCodeAt(0), 0) % INKS.length]}">${esc(who)}</b>${esc(t)}`; };
  let chatAt;
  const say = (t, who) => { clearTimeout(chatAt); const c = $('#chat'); c.innerHTML = `<span>${line(Array.isArray(t) ? pick(t) : t, who)}</span>`; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); };
  const later = (ms, t, who) => { clearTimeout(chatAt); chatAt = setTimeout(() => say(t, who), ms); };

  /* ---------- bits flying about ---------- */
  const bits = $('#bits'), bx = bits.getContext('2d'); let flying = [], raf;
  const fly = () => {
    bx.clearRect(0, 0, bits.width, bits.height); flying = flying.filter(p => p.y < innerHeight + 60 && p.life-- > 0);
    for (const p of flying) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.r += p.s; bx.save(); bx.translate(p.x, p.y); bx.rotate(p.r); bx.font = `${p.z}px sans-serif`; bx.textAlign = 'center'; bx.fillText(p.e, 0, p.z / 3); bx.restore(); }
    raf = flying.length ? requestAnimationFrame(fly) : 0;
  };
  const burst = (set, n = 22, x = innerWidth / 2, y = innerHeight * .45) => {
    if (calm) return; if (bits.width !== innerWidth || bits.height !== innerHeight) { bits.width = innerWidth; bits.height = innerHeight; }
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 5 + Math.random() * 11; flying.push({ e: pick(set), x, y, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v - 7, g: .42, r: a, s: (Math.random() - .5) * .3, z: 22 + rand(24), life: 150 }); }
    raf ||= requestAnimationFrame(fly);
  };
  const boom = () => { S.boom(); const s = $('.s'); if (s && !calm) { s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); } navigator.vibrate?.(45); };

  /* ---------- the drawings ---------- */
  const DAVE = `<svg viewBox="0 0 300 262" role="img" aria-label="dave, a very large security guard with a very small head">
    <g stroke="#fff" stroke-width="13" stroke-linejoin="round" fill="#fff"><path d="M96 124Q26 132 12 206L6 262H294L288 206Q274 132 204 124L186 104H114Z"/><rect x="115" y="38" width="70" height="88" rx="30"/></g>
    <g class="head"><path d="M112 78q-9-1-8 9t11 9M188 78q9-1 8 9t-11 9" fill="#c98962" stroke="#111" stroke-width="4"/><path d="M116 70Q116 40 150 40T184 70L186 98Q184 128 150 128T114 98Z" fill="#d99b74" stroke="#111" stroke-width="4.5"/>
      <path d="M121 58Q132 45 150 45" stroke="#f0c3a4" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path d="M124 74L144 79M176 74L156 79" stroke="#111" stroke-width="7" stroke-linecap="round"/><g fill="#111"><circle cx="136" cy="87" r="3.6"/><circle cx="164" cy="87" r="3.6"/></g><path class="lids" d="M130 87H142M158 87H170" stroke="#d99b74" stroke-width="9"/>
      <path d="M150 86q-6 10 1 11" fill="none" stroke="#111" stroke-width="3.5" stroke-linecap="round"/><path d="M121 100Q124 126 150 126T179 100Q166 106 150 104T121 100Z" fill="#6b3f2a"/><rect class="mouth" x="139" y="109" width="22" height="8" rx="4" fill="#111"/>
      <path d="M190 92q12 6 5 18t4 22t-6 16" fill="none" stroke="#111" stroke-width="7"/><path d="M190 92q12 6 5 18t4 22t-6 16" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 4"/></g>
    <path d="M96 128Q32 136 18 206L12 262H288L282 206Q268 136 204 128L176 122Q150 146 124 122Z" fill="#17171b" stroke="#111" stroke-width="5" stroke-linejoin="round"/>
    <path d="M124 122Q150 146 176 122L168 154L150 142L132 154Z" fill="#fff" stroke="#111" stroke-width="4" stroke-linejoin="round"/><path d="M144 143H156L159 176L150 186L141 176Z" fill="#111"/>
    <g transform="translate(0 -27) rotate(-2 150 196)"><rect x="66" y="188" width="168" height="34" rx="4" fill="#d8ff1f" stroke="#111" stroke-width="4"/><text x="150" y="214" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="25" textLength="146" lengthAdjust="spacingAndGlyphs" fill="#111">SECURITY</text></g>
    <g transform="translate(-6 -24)"><rect x="196" y="152" width="46" height="23" rx="3" fill="#fff" stroke="#111" stroke-width="3" transform="rotate(5 219 163)"/><text x="219" y="169" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="800" font-size="14" transform="rotate(5 219 163)">dave</text></g>
    <path d="M18 218Q60 262 118 240T176 236" fill="none" stroke="#111" stroke-width="42" stroke-linecap="round"/><path d="M282 218Q240 262 182 244T120 238" fill="none" stroke="#111" stroke-width="42" stroke-linecap="round"/><path d="M282 218Q240 262 182 244T120 238" fill="none" stroke="#26262c" stroke-width="33" stroke-linecap="round"/>
    <path d="M118 222q-22-6-26 9t10 24t28-4Z" fill="#d99b74" stroke="#111" stroke-width="4.5"/><path d="M98 236q8 2 14-2M99 246q8 3 15 0" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
  const HORNS = '<svg class="horns" viewBox="0 0 300 130" aria-hidden="true"><g stroke="#fff" stroke-width="20" stroke-linejoin="round" fill="none"><path id="h" d="M118 128Q104 58 40 34Q8 26 10 60Q32 50 48 72Q74 98 82 128Z"/><path d="M182 128Q196 58 260 34Q292 26 290 60Q268 50 252 72Q226 98 218 128Z"/></g><g fill="#d9c08c" stroke="#111" stroke-width="6" stroke-linejoin="round"><path d="M118 128Q104 58 40 34Q8 26 10 60Q32 50 48 72Q74 98 82 128Z"/><path d="M182 128Q196 58 260 34Q292 26 290 60Q268 50 252 72Q226 98 218 128Z"/></g><path d="M46 38L38 62M68 50L56 78M88 70L70 94M102 96L79 112M254 38L262 62M232 50L244 78M212 70L230 94M198 96L221 112" stroke="#111" stroke-width="5" stroke-linecap="round"/></svg>';
  const BEARD = '<svg class="beard" viewBox="0 0 100 90" aria-hidden="true"><path d="M6 6Q50 26 94 6Q92 48 66 58Q62 78 48 86Q46 70 34 60Q8 46 6 6Z" fill="#fff" stroke="#111" stroke-width="6" stroke-linejoin="round"/><path d="M34 26q2 18 10 26M64 26q-2 16-10 24" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
  const RING = '<svg class="ring" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M52 3C18 1 3 14 3 31S22 58 51 57S98 46 97 29S74 1 40 5" stroke-width="3.4"/></svg>';

  /* ---------- share this bit ----------
     Every screen can become a picture. Only channel pictures and our own drawings go on it: YouTube's thumbnails can't be copied onto one, so those share the link instead. */
  const HERE = `${location.host.includes('vercel.app') && !location.host.startsWith('channel-surf.') ? 'channel-surf.vercel.app' : location.host}/cooked`, shareB = $('#share');
  let moment = null;
  const START = { top: 'dave wants a word', big: 'chat, am i cooked?', line: 'a brain rot test about the biggest people on youtube.', dave: 1, bg: '#0fd850', text: 'a brain rot test. dave on the door is judging everyone.' };
  const share = m => { moment = m; shareB.classList.add('new'); shareB.classList.remove('wig'); void shareB.offsetWidth; shareB.classList.add('wig'); };
  const pic = src => new Promise(y => { const i = new Image(); i.onload = () => y(i); i.onerror = () => y(null); i.src = src; });
  const svgPic = s => pic('data:image/svg+xml,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/<svg([^>]*)viewBox="0 0 (\d+) (\d+)"/, '<svg$1viewBox="0 0 $2 $3" width="$2" height="$3"')));
  const wrap = (c, t, max) => { const o = ['']; for (const w of t.split(/\s+/)) { const l = o[o.length - 1], n = l ? l + ' ' + w : w; if (c.measureText(n).width > max && l) o.push(w); else o[o.length - 1] = n; } return o; };
  const poster = async m => {
    await Promise.all(['80px Anton', '700 40px "DM Sans"'].map(f => document.fonts?.load?.(f).catch(() => {})));
    const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1350, X = W / 2; cv.width = W; cv.height = H;
    c.fillStyle = m.bg || '#0fd850'; c.fillRect(0, 0, W, H); c.save(); c.translate(X, 560); for (let i = 0; i < 24; i += 2) { c.rotate(Math.PI / 12); c.fillStyle = '#ffffff1c'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 1300, 0, Math.PI / 24); c.fill(); } c.restore();
    c.textAlign = 'center'; c.lineJoin = 'round'; words(c, m.top.toUpperCase(), X, 128, 72, 940, '#fff', -.02, 'center'); let y = 175;
    const box = m.cv ? 510 : m.face || m.dave ? 470 : 60;
    if (m.cv) { c.fillStyle = '#fff'; c.fillRect(64, y, 952, 545); c.drawImage(m.cv, 78, y + 14, 924, 520); }
    if (m.face) { const f = await pic(m.face), R = m.goat ? 175 : 215, cy = y + (m.goat ? 285 : 232); c.save(); c.beginPath(); c.arc(X, cy, R + 14, 0, 7); c.fillStyle = '#fff'; c.shadowColor = '#0006'; c.shadowBlur = 30; c.fill(); c.restore(); c.save(); c.beginPath(); c.arc(X, cy, R, 0, 7); c.clip(); if (f) c.drawImage(f, X - R, cy - R, R * 2, R * 2); c.restore(); if (m.goat) { const [h, b] = await Promise.all([svgPic(HORNS), svgPic(BEARD)]); if (h) c.drawImage(h, X - 230, cy - R - 165, 460, 199); if (b) c.drawImage(b, X - 62, cy + R - 38, 124, 112); } }
    if (m.dave) { const d = await svgPic(DAVE); if (d) c.drawImage(d, X - 265, y, 530, 463); }
    y += box + (m.cv ? 60 : 30); const room = (m.line ? 1015 : 1180) - y; let z = 210, l; do { c.font = `${z}px Anton, Impact, sans-serif`; l = wrap(c, m.big.toUpperCase(), 930); z -= 6; } while ((l.length * z * 1.16 > room || l.some(t => c.measureText(t).width > 940)) && z > 40);
    y += (room - l.length * z * 1.16) / 2 + z; l.forEach((t, i) => { words(c, t, X, y + i * z * 1.16, z, 960, '#ffe500', -.015, 'center'); });
    if (m.line) { let k = 42, q; do { c.font = `700 ${k}px "DM Sans", sans-serif`; q = wrap(c, m.line, 860); k -= 2; } while (q.length * k * 1.3 > 178 && k > 24); const h = q.length * k * 1.3 + 56, t = 1212 - h; c.fillStyle = '#fff'; c.beginPath(); c.roundRect ? c.roundRect(64, t, W - 128, h, 26) : c.rect(64, t, W - 128, h); c.fill(); c.fillStyle = '#0b0b0c'; q.forEach((x, i) => c.fillText(x, X, t + 28 + k + i * k * 1.3)); }
    c.fillStyle = '#0b0b0c'; c.fillRect(0, 1246, W, 104); c.fillStyle = '#ffe500'; c.font = '46px Anton, Impact, sans-serif'; c.textAlign = 'left'; c.fillText('CHAT, AM I COOKED?', 64, 1316); c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '700 33px "DM Sans", sans-serif'; c.fillText(HERE, W - 64, 1312); return cv;
  };
  // The link remembers a score or a goat, from fixed lists, so whoever opens it gets heckled about it.
  const link = m => `https://${HERE}${m.q ? '?' + m.q : ''}`;
  const send = async m => { S.snap(); say(['send it to your mum', 'group chat’s about to be busy', 'post it post it post it']); if (await give(m.card || await poster(m), 'am-i-cooked.png', `${m.text} ${link(m)}`) === 'saved') { try { await navigator.clipboard.writeText(link(m)); say('picture saved, link copied. go go go', 'dave_security'); } catch { say('picture saved. stick it everywhere', 'dave_security'); } } };
  shareB.onclick = () => send(moment || START);

  /* ---------- the show ---------- */
  let at = -1, leave = null, nextTo = null; const nextB = $('#next');
  const ready = (t = 'next') => { nextB.textContent = t; nextB.classList.add('ready'); };
  const go = async i => {
    leave?.(); leave = null; nextTo = null; clearTimeout(chatAt);
    moment = null; shareB.classList.remove('new', 'wig'); at = i; const [cls, bg, moves, make] = SHOW[i]; const el = document.createElement('section');
    el.className = `s ${cls} ${calm ? '' : moves}`; if (bg) el.style.setProperty('--bg', bg);
    nextB.textContent = 'next'; nextB.classList.remove('ready'); nextB.hidden = false;
    const old = $('.s'); make(el); stage.append(el); fit(el); el.after_?.(); S.whoosh(); if (moves === 'punch') setTimeout(S.boom, 90);
    if (i) { cook(3); if (OPEN[i]) later(700, OPEN[i]); $('#hud').classList.toggle('dk', cls.includes('dark')); $('#bar').classList.toggle('dk', cls.includes('dark')); } setTimeout(() => old?.remove(), calm ? 0 : 320); if (!old) return;
  };
  const next = () => { if (nextTo) return nextTo(); if (at < SHOW.length - 1) go(at + 1); };
  nextB.onclick = next;
  // Long words shrink rather than spill.
  const fit = el => {
    if (!el?.isConnected) return; el.classList.remove('tight', 'tighter');
    const titles = () => $$('.t', el).forEach(t => { t.style.fontSize = ''; let s = parseFloat(getComputedStyle(t).fontSize); while (t.scrollWidth > t.clientWidth + 1 && s > 20) t.style.fontSize = (s -= 2) + 'px'; });
    // And when a screen is too tall for the phone, everything on it squashes up a bit.
    const tall = () => { const c = getComputedStyle(el), k = [...el.children].filter(x => x.offsetHeight && getComputedStyle(x).position !== 'absolute'); return k.reduce((a, x) => a + x.offsetHeight + parseFloat(getComputedStyle(x).marginTop) + parseFloat(getComputedStyle(x).marginBottom), 0) + (k.length - 1) * parseFloat(c.rowGap || 0) > el.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) + 2; };
    titles(); for (const k of ['tight', 'tighter']) if (tall()) { el.classList.add(k); titles(); }
  };
  addEventListener('resize', () => { const s = $('.s'); if (s) fit(s); });
  let y0 = null, x0 = 0;
  addEventListener('pointerdown', e => { y0 = e.target.closest('[data-hold],input,button,a') ? null : e.clientY; x0 = e.clientX; });
  addEventListener('pointerup', e => { if (y0 !== null && at > 0 && y0 - e.clientY > 70 && Math.abs(e.clientX - x0) < 90 && !nextB.hidden) next(); y0 = null; });
  addEventListener('keydown', e => { if (at > 0 && !nextB.hidden && ['ArrowDown', 'ArrowRight'].includes(e.key) && !/INPUT/.test(e.target.tagName)) next(); });
  $('#cc').onclick = e => { const on = root.classList.toggle('subs'); e.currentTarget.setAttribute('aria-pressed', on); S.pop(); fit($('.s:last-child')); if (on) say('welcome mum', 'dave_security'); };
  $('#snd').onclick = e => { loud = !loud; e.currentTarget.setAttribute('aria-pressed', loud); if (loud) S.ding(); };
  const T = (t, cc, sm) => `<h2 class="t ${sm ? 'sm' : ''}">${t}</h2><p class="cc">${cc}</p>`;

  // Dave talks in very low blips, a few letters at a time.
  let talking = 0;
  const talk = async (el, t) => {
    const b = $('.bub', el), d = $('.dave', el), mine = ++talking; d.classList.add('talk'); b.innerHTML = '<span></span><span style="opacity:0"></span>'; const [a, z] = b.children;
    for (let i = 0; i <= t.length; i += 2) { if (mine !== talking || !b.isConnected && i > 2) return; a.textContent = t.slice(0, i); z.textContent = t.slice(i); if (i % 4 === 0 && /\w/.test(t[i] || '')) tone(82 + rand(34), .07, { type: 'sawtooth', vol: .16 }); await wait(calm ? 0 : 27); }
    a.textContent = t; z.textContent = ''; d.classList.remove('talk');
  };

  /* 1 dave on the door */
  const door = el => {
    const q = new URLSearchParams(location.search), beat = +q.get('beat'), rival = WHO[q.get('goat')]?.[0];
    const hello = beat > 0 && beat < 100 ? `your mate got ${Math.round(beat)}% cooked. let’s see what’s wrong with you, then. who are you?` : rival ? `your mate says ${rival} is the goat. bold. who are you, then?` : 'hold up. who’s this then?';
    el.innerHTML = `<h1 class="t">chat, am i <em>cooked?</em></h1><p class="bub">${hello}</p><div class="dave">${DAVE}</div>
      <div class="btns col"><button class="btn w" data-r="kid">i’m a kid</button><button class="btn w" data-r="parent">i’m somebody’s parent</button><button class="btn w" data-r="old">i’m 34 and i watch minecraft</button></div>
      <p class="fine">the numbers are real. the chat, your mum and dave aren’t.<br>made by leon diaper. <a href="/privacy.html">privacy</a></p>
      <a class="ytd" href="https://www.youtube.com/" target="_blank" rel="noopener"><img src="https://developers.google.com/static/youtube/images/developed-with-youtube-lowercase-light.png" alt="developed with YouTube"></a>`;
    nextB.hidden = true;
    $$('[data-r]', el).forEach(b => b.onclick = async () => {
      if (began) return; began = Date.now(); wake(); role = b.dataset.r; b.classList.add('y'); boom(); $$('[data-r]', el).forEach(x => { if (x !== b) x.style.opacity = .3; });
      const line = { kid: 'homework done? ...thought not. in you go.', parent: 'evening. we’ve got subtitles for you, top of the screen.', old: 'no judgement. bit of judgement. in you go.' }[role];
      if (role === 'parent') { root.classList.add('subs'); $('#cc').setAttribute('aria-pressed', true); }
      await Promise.all([talk(el, line), wait(1700)]);
      const slow = setTimeout(() => talk(el, 'bear with me. just finding your name on the list.'), 700);
      const list = () => loading.then(() => { clearTimeout(slow); $('#hud').hidden = $('#bar').hidden = false; cook(0); go(1); }).catch(() => {
        clearTimeout(slow); talk(el, 'computer’s down. have you tried going outside?');
        $('.btns', el).innerHTML = '<button class="btn y">try the list again</button>'; $('.btns .btn', el).onclick = () => { loading = load(); talk(el, 'checking.'); list(); };
      });
      list();
    });
  };

  /* 2 who's bigger */
  const biggest = el => {
    const PAIRS = [['msrachel', 'ksi'], ['ishowspeed', 'dudeperfect'], ['sidemen', 'msrachel'], ['pewdiepie', 'alanchikinchow'], ['kidsdianashow', 'likenastyaofficial'], ['dantdm', 'blippi'], ['jordanmatter', 'ryansworld'], ['benazelart', 'ishowspeed'], ['stokestwins', 'pewdiepie'], ['kaicenat', 'caseoh_'], ['aphmau', 'sidemen'], ['markrober', 'vladandniki'], ['unspeakable', 'dantdm'], ['ludwig', 'jynxzi']];
    const fair = PAIRS.filter(p => p.every(k => D[k]) && D[p[0]].subs !== D[p[1]].subs), seen = new Set(), rounds = [];
    for (const p of mix(fair)) if (rounds.length < 3 && !p.some(k => seen.has(k))) { p.forEach(k => seen.add(k)); rounds.push(mix(p).map(k => ({ n: nm(D[k]), pic: face(D[k]), v: D[k].subs }))); }
    // About 450 million people live in the EU (Eurostat).
    if (D.mrbeast) rounds.push([{ n: nm(D.mrbeast), pic: face(D.mrbeast), v: D.mrbeast.subs }, { n: 'the entire EU', pic: '<span class="flag">🇪🇺</span>', v: 450e6, u: 'actual people' }]);
    let r = 0, got = 0, busy; const res = [];
    el.innerHTML = `${T('who’s <em>bigger?</em>', 'translation: subscribers are people who tapped a button once and will now defend this person in the playground.')}<div class="duel"></div><div class="dots"></div>`;
    const dots = () => { $('.dots', el).innerHTML = rounds.map((_, i) => `<i class="${res[i] ?? ''}"></i>`).join(''); };
    const show = () => {
      busy = false; dots(); $('.duel', el).innerHTML = rounds[r].map((x, i) => `<button type="button" class="pop" style="animation-delay:${i * .07}s">${x.pic}<div><strong>${esc(x.n)}</strong><span>tap if it’s them</span></div></button>`).join('');
      $$('.duel button', el).forEach((b, i) => b.onclick = async () => {
        if (busy) return; busy = true; const [a, z] = rounds[r], win = a.v > z.v ? 0 : 1, right = i === win; res[r] = right ? 'y' : 'n'; got += right; me.duel = got;
        $$('.duel button', el).forEach((x, j) => { x.classList.add(j === win ? 'yes' : 'no'); $('div', x).innerHTML = `<strong>${esc(rounds[r][j].n)}</strong><u>${full(rounds[r][j].v)}</u><span>${rounds[r][j].u || 'subscribers'}</span>`; });
        right ? (S.ding(), burst(['🔥', '✨', '👏'], 12)) : S.nope(); cook(right ? 3 : 0); dots();
        say(right ? ['knows ball', 'ok that was too easy for you', 'W', 'you’ve done this before'] : ['L', 'chat is this real', 'not even close', 'my nan got that one']);
        const mine = el; await wait(1900); if (!mine.isConnected || at !== 1) return;
        if (++r < rounds.length) return show();
        $('.duel', el).innerHTML = `<div class="fact pop" style="font-size:22px">${got} out of ${rounds.length}. ${['you have a healthy life. disgusting.', 'you’ve seen a phone before, then.', 'not bad. not good for you, but not bad.', 'you know these people better than your cousins.', 'please go outside. we’ll wait.'][got] || ''}</div>`;
        boom(); ready(); share({ top: 'who’s bigger?', big: `${got} out of ${rounds.length}`, line: ['i have a healthy life. disgusting.', 'i’ve seen a phone before.', 'not bad. not good for me, but not bad.', 'i know these people better than my cousins.', 'i’ve been told to go outside.'][got], dave: 1, bg: '#0a5cff', text: `i got ${got} out of ${rounds.length} on youtube’s biggest. bet you can’t.` });
      });
    };
    show(); later(900, 'first one’s free. it’s not free');
  };

  /* 3 numbers that don't fit */
  const numbers = el => {
    const order = ['mrbeast', 'cocomelon', 'kidsdianashow', 'vladandniki', 'likenastyaofficial', 'ishowspeed', 'markrober', 'benazelart', 'jordanmatter', 'pewdiepie', 'markiplier', 'ryansworld', 'msrachel', 'sidemen'];
    const list = [...order.map(k => D[k]).filter(Boolean), ...L.filter(c => !order.includes(c.key)).sort((a, b) => b.views - a.views)];
    // Our own sums on their real figures. World: 8.3 billion (UN). UK: 69 million (ONS). Wembley: 90,000 seats.
    const facts = c => {
      const f = [], each = c.views / 8.3e9, y = c.big ? c.big.views * c.big.dur / 31557600 : 0, t = c.big?.title;
      if (c.key === 'cocomelon' && c.big.views > 8.3e9) f.push(`their biggest video has ${short(c.big.views)} views. there are only 8.3 billion people. some of you have seen that bus TWICE.`);
      if (c.key === 'markiplier' && t === 'MEOW') f.push(`${full(c.uploads)} videos. the biggest one is ${c.big.dur} seconds of him going “meow”. ${short(c.big.views)} views.`);
      if (c.key === 'markrober' && /SUBSCRIBER/i.test(c.shorts[0]?.title || '')) f.push(`he made a short saying he needed one more subscriber. ${short(c.shorts[0].views)} views. he’s fine now.`);
      if (c.key === 'jordanmatter') f.push(`${full(c.uploads)} videos of a dad saying yes. yours won’t even stop at the services.`);
      if (c.key === 'benazelart') f.push(`${full(c.uploads)} videos and somehow every room in his house has another room in it.`);
      if (each >= 1.5) f.push(`that’s ${full(each)} views for every human alive. including babies. including your nan.`);
      else f.push(`share them out and everyone in the uk gets ${full(Math.max(1, c.views / 69e6))}. even the ones who said “who?”`);
      f.push(`${full(c.subs)} subscribers would fill wembley ${full(c.subs / 9e4)} times. imagine the queue for the toilet.`);
      if (y > 50) f.push(`if everyone watched ${t && t.length < 46 ? `“${t}”` : 'the biggest video'} to the end, that’s ${full(y)} years of telly. somebody tell mum.`);
      if (c.shorts[0] && c.shorts[0].views > 5e8 && f.length < 5) f.push(`the top short has ${short(c.shorts[0].views)} views. at least nine of those were you, in bed.`);
      f.push(`${full(c.uploads)} uploads since ${c.since}. you still haven’t done the bins.`);
      return f;
    };
    let c, f, n = 0, tm;
    el.innerHTML = `${T('too big <em>numbers</em>', 'translation: these are views. one number each. we ran out of screen.', 1)}<div class="strip" data-hold>${list.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="false" aria-label="${esc(nm(x))}">${face(x)}</button>`).join('')}</div><p class="lab"></p><div class="huge" role="img"></div><button class="fact" type="button"></button>`;
    const say1 = () => { share({ top: nm(c), big: `${full(c.views)} views`, line: f[n % f.length], face: c.avatar, bg: '#0a5cff', text: `${nm(c)} has been watched ${full(c.views)} times. somebody help.` }); const b = $('.fact', el); b.textContent = f[n % f.length]; fit(el); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
    const show = i => {
      c = list[i]; f = facts(c); n = 0; $$('.strip button', el).forEach((b, j) => b.setAttribute('aria-pressed', i === j));
      $('.lab', el).innerHTML = `<b>${esc(nm(c))}</b> has been watched this many times:`; const h = $('.huge', el), bits = full(c.views).split(','); h.setAttribute('aria-label', `${full(c.views)} views`); h.dataset.n = bits.length;
      clearInterval(tm); let k = 0; const draw = () => { const done = Math.floor(k / 5); h.innerHTML = bits.map((b, j) => `<span>${j <= done - 1 || calm ? b : [...b].map(() => rand(10)).join('')}${j < bits.length - 1 ? ',' : ''}</span>`).join(''); };
      draw(); tm = setInterval(() => { k++; draw(); S.tick(); if (k >= bits.length * 5 || calm) { clearInterval(tm); S.boom(); } }, 45); say1();
    };
    $$('.strip button', el).forEach(b => b.onclick = () => { S.pop(); show(+b.dataset.i); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); say(['do the next one', 'that can’t be right', 'my calculator just cried', 'who is watching ALL this']); ready(); });
    $('.fact', el).onclick = () => { n++; S.pop(); say1(); cook(1); ready(); };
    show(0); leave = () => clearInterval(tm); later(1200, 'tap the white box. it gets worse');
  };

  /* 4 the goat */
  const goat = el => {
    const grid = () => {
      el.className = 's set'; el.innerHTML = `${T('who’s the <em>goat?</em>', 'translation: greatest of all time. it’s a compliment. there is no farm.')}<div class="grid">${mix(L).map(c => `<button type="button" data-k="${esc(c.key)}" aria-label="${esc(nm(c))}">${face(c)}</button>`).join('')}</div>
        <form class="add"><input maxlength="60" placeholder="not here? type their @" aria-label="another youtube channel" autocapitalize="none" autocorrect="off" spellcheck="false"><button class="btn">add</button></form><p class="fine" role="status"></p>`;
      fit(el); $$('[data-k]', el).forEach(b => b.onclick = () => crown(D[b.dataset.k]));
      $('form', el).onsubmit = async e => {
        e.preventDefault(); const v = $('input', el).value.trim().replace(/^@?/, '@').replace(/\s+/g, ''), s = $('[role=status]', el); if (v.length < 3) return; $('input', el).blur(); s.textContent = 'dave’s checking the list…';
        try { const d = await fetch(`/api/surf?c=${encodeURIComponent(v)}`).then(r => { if (!r.ok) throw 0; return r.json(); }); crown({ key: '_' + d.channel.id, id: d.channel.id, name: d.channel.name, avatar: d.channel.avatar, subs: d.channel.subs || 0, views: d.channel.views, uploads: d.channel.uploads }); }
        catch { S.nope(); s.textContent = 'not on the list. check the @ on their channel.'; }
      };
    };
    const crown = c => {
      me.goat = c; el.className = 's rays'; el.style.setProperty('--r1', '#ffe500'); el.style.setProperty('--r2', '#ff9d00');
      el.innerHTML = `<div class="goat pop">${face(c)}${HORNS}${BEARD}</div><h2 class="t">${esc(nm(c))}</h2><p class="fact">${pick([`${full(c.subs)} subscribers. one goat. it’s official.`, `everyone who voted agrees. (it was you. just you.)`, `${full(c.uploads)} videos. zero skips. don’t check.`])}</p><button class="btn" type="button">hang on, i’ve changed my mind</button>`;
      fit(el); S.horn(); setTimeout(S.goat, 950); burst(['🐐', '🏆', '👑'], 26); cook(4); say([`${nm(c)} fans rise up`, 'correct answer', 'wrong but go on', 'my mum said the same']); $('.btn', el).onclick = () => { S.scratch(); grid(); }; ready(); share({ top: 'the goat. official.', big: nm(c), line: `${full(c.subs)} subscribers. i don’t make the rules.`, face: c.avatar, goat: 1, bg: '#ff9d00', q: WHO[c.key] ? `goat=${c.key}` : '', text: `${nm(c)} is the goat 🐐 argue with dave.` });
    };
    grid(); later(1500, 'if you don’t pick yours i’m telling them');
  };

  /* 5 the mum test */
  const mum = el => {
    const parent = role === 'parent', must = mix(['ishowspeed', 'caseoh_', 'jynxzi', 'cocomelon', 'benazelart']).slice(0, 2), list = mix([...must, ...mix(L.map(c => c.key).filter(k => WHO[k] && !must.includes(k))).slice(0, 4)]).filter(k => D[k]).map(k => D[k]);
    let i = 0, yes = 0, busy;
    el.innerHTML = `${T(parent ? 'big telly <em>or no?</em>' : 'would your mum <em>allow it?</em>', 'translation: you walk in. this is on the big telly. what do you do?', 1)}<div class="phone" data-hold><div class="card"></div><div class="txts"></div></div><div class="btns"><button class="btn r">turn it OFF</button><button class="btn w">ooh, leave it on</button></div>`;
    const txts = $('.txts', el), text = (t, who) => { const p = document.createElement('p'); p.className = who; p.textContent = t; txts.append(p); who === 'mum' ? S.msg() : S.pop(); };
    const show = () => { const c = list[i]; busy = false; $('.card', el).innerHTML = `${face(c, 'pop')}<div><strong>${esc(nm(c))}</strong><span>${full(c.subs)} subscribers. ${i + 1} of ${list.length}</span></div>`; };
    const vote = async on => {
      if (busy || i >= list.length) return; busy = true; const c = list[i]; yes += on; text(on ? 'she likes them' : 'she said off', 'me'); if (!on) S.scratch(); cook(on ? 1 : 2); await wait(420); text(WHO[c.key][1], 'mum'); await wait(1150);
      if (!el.isConnected || at !== 4) return; if (++i < list.length) return show();
      $('.card', el).innerHTML = `<div style="grid-column:1/-1"><strong>${parent ? 'you' : 'mum'} allowed ${yes} of ${list.length}</strong><span>${yes > 3 ? 'she’s subscribed. she’s in the comments.' : yes ? 'the rest are for when she’s at the shops.' : 'the wifi password has been changed.'}</span></div>`; text('dinner in 10', 'mum'); text('are you even reading these', 'mum'); say('mum’s typing…', 'mum'); ready(); me.mum = yes; share({ top: `${parent ? 'on the big telly' : 'would my mum allow it?'}`, big: `${yes} out of ${list.length} allowed`, line: `mum on ${nm(c)}: “${WHO[c.key][1]}”`, face: c.avatar, bg: '#ff7a1a', text: `mum on ${nm(c)}: “${WHO[c.key][1]}”` });
    };
    const [no, ok2] = $$('.btns .btn', el); no.onclick = () => vote(0); ok2.onclick = () => vote(1);
    let sx = null; const ph = $('.phone', el); ph.onpointerdown = e => { sx = e.clientX; }; ph.onpointerup = e => { if (sx !== null && Math.abs(e.clientX - sx) > 60) vote(e.clientX > sx ? 1 : 0); sx = null; };
    show(); text(parent ? 'what is this' : 'what are you watching', 'mum');
  };

  /* 6 the weirdest thumbnail */
  const all = () => L.filter(c => !c.young).flatMap(c => [...c.top].map(v => ({ ...v, c })));
  // Looked at one by one, because kids play this: no weapons, and nobody's looks are the joke.
  const WEIRD = ['DPZzrlFCD_I', 'GGBO7rsdllA', 'kD8f0ixy4u4', 'ndsaoMFz9J4', 'MujRLvZ61jE', 'I4Q3YDezqcM', 'BYVZh5kqaFg', '41tkMAUJr8k', 'lSSWH4NOdgE', 'hFZFjoX2cGg', 'UtsfUAHkyWQ', 'MVKOkHGZjoo', 'v3mTRLpA2Rk', 'lxw3C5HJ2XU', 'Y3sj_v62dpc', 'Jg9mQl81EDs', 'DTvS9lvRxZ8', 'OetqlKApkvo', '-sdJ2JdtlGY', 'zdsdEVngg7Y', 'ggR_SPwP6cw', '_BTO5-Tehgc'];
  const weird = el => {
    const a = all(); let pool = mix(WEIRD.map(id => a.find(v => v.id === id)).filter(Boolean)); if (pool.length < 4) pool = mix(a);
    let k = 0;
    el.innerHTML = `${T('tap the <em>weirdest</em> one', 'translation: a thumbnail is the picture that makes you click. yes, they’re all shouting. it works.', 1)}<div class="four"></div><p class="what">no titles. just vibes.</p><button class="btn" type="button">show me worse</button>`;
    const show = () => {
      if (k + 4 > pool.length) { pool = mix(pool); k = 0; } const set = pool.slice(k, k += 4); $('.what', el).textContent = 'no titles. just vibes.';
      $('.four', el).innerHTML = set.map((v, i) => `<button class="th pop" type="button" style="animation-delay:${i * .05}s" aria-label="thumbnail ${i + 1}"><img src="${thumb(v.id)}" alt=""></button>`).join('');
      $$('.th', el).forEach((b, i) => b.onclick = () => {
        const v = set[i]; $$('.th', el).forEach(x => { x.classList.toggle('lost', x !== b); $('.ring', x)?.remove(); }); b.insertAdjacentHTML('beforeend', RING); boom(); cook(2); me.weird = v;
        $('.what', el).innerHTML = `that’s “${esc(v.title)}”. ${short(v.views)} people went “yeah, go on then”. <a href="${watch(v.id)}" target="_blank" rel="noopener">watch it</a>`; fit(el); say(['WHY is there a red circle', 'i clicked it', 'the arrow was right to point at that', 'art']); ready(); share({ top: 'weirdest video on youtube', big: clip(v.title, 60), line: `${short(v.views)} people went “yeah, go on then”.`, face: v.c.avatar, bg: '#ff4b2e', text: `the weirdest video on youtube? ${watch(v.id)} pick yours:` });
      });
    };
    $('.btn', el).onclick = () => { S.whoosh(); show(); }; show();
  };

  /* 7 if you know, you know */
  const lore = el => {
    const Q = [['mrbeast', 'counted to 100,000. out loud. on camera. nobody stopped him.'], ['markrober', 'used to work at nasa. now loses fights with squirrels.'], ['markiplier', 'made a channel, posted every day for a year, then deleted the whole thing on purpose.'],
      ['dantdm', 'best mate: a minecraft villager called dr trayaurus.'], ['jacksepticeye', 'everyone calls him jack. his name’s seán. he sells coffee.'], ['kaicenat', 'went live for a month. slept on camera. a million people paid to watch.'], ['ishowspeed', 'barks.'],
      ['pewdiepie', 'commanded an army of nine year olds. brofist.'], ['pokimane', 'one of the first uploads is just how to say the name.'], ['ludwig', 'buried $100,000 in the ground. then told everyone.'], ['dudeperfect', 'one of them is a panda. nobody talks about it.'],
      ['benazelart', 'built a swimming pool in a bedroom. in secret. with water.'], ['angryginge13', 'ate things in the jungle, won, went home to salford.'], ['cocomelon', 'the wheels on the bus. they went round. nearly ten billion times.'], ['ryansworld', 'very large eggs.'], ['jordanmatter', '24 hours. a waterpark. a dad with no plan.'], ['vladandniki', 'two brothers, one mum, every toy ever made.'], ['aphmau', 'minecraft, but it’s a soap opera, and there are cats.'], ['ksi', 'his whole job is trying not to laugh. he has never once managed it.']];
    const qs = mix(Q.filter(q => D[q[0]])).slice(0, 5); let i = 0, got = 0, busy; const res = [];
    el.innerHTML = `${T('if you know, <em>you know</em>', 'translation: these are in-jokes. nod. say “classic”. leave the room.', 1)}<p class="clue"></p><div class="picks"></div><div class="dots"></div>`;
    const show = () => {
      busy = false; const [k, clue] = qs[i], c = $('.clue', el); c.textContent = clue; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); $('.dots', el).innerHTML = qs.map((_, j) => `<i class="${res[j] ?? ''}"></i>`).join('');
      const four = mix([k, ...mix(L.map(x => x.key).filter(x => x !== k && WHO[x])).slice(0, 3)]); $('.picks', el).innerHTML = four.map(x => `<button type="button">${face(D[x])}<span>${esc(nm(D[x]))}</span></button>`).join('');
      $$('.picks button', el).forEach((b, j) => b.onclick = async () => {
        if (busy) return; busy = true; const right = four[j] === k; res[i] = right ? 'y' : 'n'; got += right; $$('.picks button', el).forEach((x, n) => x.classList.add(four[n] === k ? 'yes' : 'no')); $$('.dots i', el)[i].className = res[i];
        right ? S.ding() : S.nope(); cook(right ? 5 : -1); say(right ? ['LORE ACCURATE', 'chronically online detected', 'one of us', '+100 aura'] : ['fake fan', 'dad?', '-100 aura', 'it was obvious']);
        await wait(1350); if (!el.isConnected || at !== 6) return; if (++i < qs.length) return show();
        me.lore = got; $('.picks', el).innerHTML = ''; $('.clue', el).textContent = `${got} out of 5. ${['you must be the parent.', 'you overheard that one on a bus.', 'you’ve got a cousin who watches it.', 'worrying.', 'your screen time report is a novel.', 'you ARE the lore. seek daylight.'][got]}`; got > 3 ? S.horn() : S.womp(); ready(); share({ top: 'if you know, you know', big: `${got} out of 5`, line: ['i must be the parent.', 'i overheard one on a bus.', 'i’ve got a cousin who watches it.', 'worrying.', 'my screen time report is a novel.', 'i AM the lore. i need daylight.'][got], dave: 1, bg: '#8b5cff', text: `i know ${got} out of 5 bits of youtube lore. you?` });
      });
    };
    show();
  };

  /* 8 dave comes back about your screen time */
  const grass = el => {
    el.style.setProperty('--bg', '#58b9ff');
    el.innerHTML = `<p class="bub"></p><div class="dave">${DAVE}</div><p class="say" style="opacity:0">rub the grass. go on. it’s outside, but on your phone.</p><p class="cc">translation: “touch grass” means go outside. dave is on your side here.</p><div class="lawn" data-hold><canvas></canvas></div>`;
    nextB.hidden = true; const cv = $('canvas', el), c = cv.getContext('2d'); let blades = [], raf2, rubbed = 0, lx = null, done, H = 0, W = 0;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); blades = Array.from({ length: Math.round(W / 2.1) }, () => ({ x: Math.random() * W, b: Math.random(), h: 40 + Math.random() * 58, l: 0, w: 5 + Math.random() * 6, c: `hsl(${112 + rand(26)} 78% ${27 + rand(20)}%)` })).sort((a, b) => a.b - b.b); };
    const draw = t => { c.clearRect(0, 0, W, H); c.fillStyle = '#0c8a35'; c.fillRect(0, 66, W, H); for (const g of blades) { g.l *= .94; const y = 78 + g.b * (H - 60), a = Math.sin(t / 700 + g.x / 40) * 5 + g.l; c.fillStyle = g.c; c.beginPath(); c.moveTo(g.x - g.w / 2, y); c.quadraticCurveTo(g.x + a * .3, y - g.h * .6, g.x + a, y - g.h + Math.abs(a) * .4); c.quadraticCurveTo(g.x + g.w / 2 + a * .3, y - g.h * .5, g.x + g.w / 2, y); c.fill(); } raf2 = requestAnimationFrame(draw); };
    el.after_ = () => { size(); raf2 = requestAnimationFrame(draw); };
    const mins = secs, shorts = Math.max(1, Math.floor(secs / 15));
    talk(el, `oi. you’ve been on this for ${mins < 60 ? `${mins} seconds` : `${Math.floor(mins / 60)} minute${mins < 120 ? '' : 's'} ${mins % 60}`}. that’s ${shorts} short${shorts === 1 ? '' : 's'}. you need to touch some grass.`).then(() => { const p = $('.say', el); if (p) p.style.opacity = 1; });
    const lawn = $('.lawn', el); let last = 0;
    lawn.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && !e.buttons) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, d = lx === null ? 0 : x - lx; lx = x; for (const g of blades) if (Math.abs(g.x - x) < 46) g.l = clamp(g.l + d * 1.4, -46, 46);
      rubbed += Math.abs(d); if (performance.now() - last > 75 && Math.abs(d) > 2) { last = performance.now(); S.rustle(); if (Math.random() < .2) cook(-1); }
      if (rubbed > 1100 && !done) finish('there we go. feel that? that’s vitamin d. right, back in you go.');
    }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => lawn.addEventListener(n, () => { lx = null; }));
    const finish = t => { done = true; me.grass = rubbed > 1100; cook(rubbed > 1100 ? -9 : 0); S.good(); if (rubbed > 1100) burst(['🌱', '🦋', '☀️', '🐛'], 20, innerWidth / 2, innerHeight * .8); talk(el, t); nextB.hidden = false; ready('back in'); share({ top: 'dave made me', big: rubbed > 1100 ? 'i touched grass' : 'i refused to touch grass', line: 'on my phone. it still counts.', dave: 1, bg: '#58b9ff', text: rubbed > 1100 ? 'i touched grass today. on my phone. it counts.' : 'dave told me to touch grass. i said no.' }); };
    const bored = setTimeout(() => { if (!done && el.isConnected) finish('...fine. go on. but i’m telling your nan.'); }, 14000);
    leave = () => { cancelAnimationFrame(raf2); clearTimeout(bored); talking++; }; say('not dave', 'nanswifi');
  };

  /* 9 real comments up top, something shiny underneath */
  const comments = el => {
    const list = mix(L.flatMap(c => c.comments.map(x => ({ ...x, c })))).sort((a, b) => b.likes - a.likes).slice(0, 26), run = [list[0], ...mix(list.slice(1))].filter(Boolean); let i = 0;
    el.innerHTML = `${T('the <em>comments</em>', 'translation: the comments are the best bit. the ball underneath is so they don’t look away.', 1)}<div class="said"></div><div class="sludge" data-hold><canvas></canvas></div>`;
    const HUES = ['#1de9b6', '#ffe500', '#ff7ac0', '#6fc3ff', '#ff9a4d'];
    const show = () => { const x = run[i % run.length]; share({ top: `on ${nm(x.c)}’s channel`, big: clip(x.text.replace(/\s+/g, ' ').trim(), 120), line: `${full(x.likes)} people agreed.`, face: x.c.avatar, bg: '#16b8a0', text: `“${clip(x.text.replace(/\s+/g, ' ').trim(), 120)}” ${full(x.likes)} likes. correct.` }); $('.said', el).innerHTML = `<button class="sup pop" type="button" style="--c:${HUES[i % HUES.length]}"><header><span>on ${esc(nm(x.c))}’s channel</span><span>${full(x.likes)} likes</span></header><p>${esc(x.text.replace(/\n{2,}/g, '\n').trim())}</p></button><p class="say">real people wrote these. tap for another.</p>`; $('.sup', el).onclick = () => { i++; S.msg(); cook(1); show(); if (i > 1) ready(); }; };
    const cv = $('canvas', el), c = cv.getContext('2d'); let raf2, W, H, ring = 0, b, rings;
    // Ball, spinning gap, repeat until the end of time.
    const reset = () => { b = { x: W / 2, y: (H - 70) / 2, vx: 1.7 + Math.random(), vy: -1.4 }; const R = (H - 70) * .5; rings = Array.from({ length: 6 }, (_, k) => ({ r: R * (.34 + k * .132), a: Math.random() * 6.3, s: (k % 2 ? -1 : 1) * (.013 + k * .002), hue: k * 55 })); };
    const step = () => {
      c.fillStyle = '#0007'; c.fillRect(0, 0, W, H); b.vy += .045; b.x += b.vx; b.y += b.vy; const cx = W / 2, cy = (H - 70) / 2; let dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), g = rings[0];
      if (g && d > g.r - 8) { const an = (Math.atan2(dy, dx) - g.a + 12.566) % 6.283; if (an < .95) { rings.shift(); tone(420 + (6 - rings.length) * 90, .12, { type: 'sine', vol: .1 }); } else { const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny; if (v > 0) { b.vx -= 2 * v * nx; b.vy -= 2 * v * ny; const sp = Math.hypot(b.vx, b.vy), k = clamp(sp, 2.6, 4.6) / sp; b.vx *= k; b.vy *= k; } b.x = cx + nx * (g.r - 8.5); b.y = cy + ny * (g.r - 8.5); } }
      if (!rings.length && d > H) reset();
      rings.forEach(r => { r.a += r.s; c.beginPath(); c.arc(cx, cy, r.r, r.a + .95, r.a + 6.283); c.strokeStyle = `hsl(${(r.hue + ring) % 360} 100% 60%)`; c.lineWidth = 5; c.stroke(); }); ring += 1.2;
      c.beginPath(); c.arc(b.x, b.y, 8, 0, 6.3); c.fillStyle = '#fff'; c.fill(); raf2 = requestAnimationFrame(step);
    };
    el.after_ = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); reset(); raf2 = requestAnimationFrame(step); };
    leave = () => cancelAnimationFrame(raf2); if (run.length) show(); later(1500, 'i’m only here for the ball');
  };

  /* 10 streamer crush. A mate match: kids get "bestie", nobody gets romance, and only grown-up creators are in it. */
  const crush = el => {
    const P = { mrbeast: ['big build', 'he’d pay for the pizza. then the pizza shop. then the street.'], ishowspeed: ['loud sport away', 'you two are banned from the big sainsbury’s.'], markrober: ['clever build', 'he’d bring a laser. you’d bring crisps.'], markiplier: ['spooky funny', 'he’d narrate the whole evening in that voice.'], jacksepticeye: ['cosy funny', 'so much coffee. so, so much coffee.'], dantdm: ['cosy game', 'a lovely long walk. in minecraft.'],
      ksi: ['sport funny', 'you’d try not to laugh. in a library. for hours.'], caseoh_: ['loud game', 'you’d play one quick game. it’s now tuesday.'], kaicenat: ['loud big party', 'it’s a 30 day sleepover. bring a toothbrush.'], jynxzi: ['loud game sport', 'one more ranked game. that was six hours ago.'], ludwig: ['clever funny game', 'he’d turn tea into a gameshow. you’d come second.'], pokimane: ['cosy clever game', 'she’d be lovely about your terrible aim.'],
      valkyrae: ['game party away', 'you’d be the impostor. she’d know.'], angryginge13: ['sport funny loud', 'he’s eaten worse than your cooking. on itv.'], pewdiepie: ['cosy clever away', 'a quiet walk in japan. he’s retired. sort of.'], benazelart: ['build away big', 'you’d hang out inside a wall.'], unspeakable: ['build big party', 'everything’s made of lego. mind your feet.'], aphmau: ['cosy game funny', 'you’d never leave minecraft. there are cats in there.'] };
    const Q = [['it’s friday night. you’re…', [['building something stupid', 'build clever'], ['shouting at a game', 'loud game'], ['in bed by nine. bliss', 'cosy cosy'], ['abroad, somehow', 'away big']]], ['your job at the sleepover?', [['snacks', 'cosy game'], ['noise', 'loud party'], ['ghost stories', 'spooky funny'], ['the plan', 'clever build']]], ['the wifi goes down. you…', [['scream', 'loud game'], ['fix it', 'clever build'], ['football in the garden', 'sport away'], ['do a bit about it', 'funny party']]]];
    const word = role === 'kid' ? 'bestie' : 'crush'; let i = 0; const got = [];
    const ask = () => { const [q, o] = Q[i]; el.innerHTML = `${T(`who’s your streamer <em>${word}?</em>`, 'translation: they don’t know who you are. this is normal. you had a poster of someone too.', 1)}<p class="say" style="font-size:21px">${q}</p><div class="opts">${o.map(([t], j) => `<button class="btn pop" style="animation-delay:${j * .05}s">${t}</button>`).join('')}</div>`; fit(el); $$('.opts .btn', el).forEach((b, j) => b.onclick = () => { S.pop(); got.push(...o[j][1].split(' ')); cook(1); if (++i < Q.length) ask(); else reveal(); }); };
    const reveal = async () => {
      const best = mix(Object.keys(P).filter(k => D[k])).map(k => [k, got.reduce((a, t) => a + P[k][0].split(' ').includes(t), 0)]).sort((a, b) => b[1] - a[1])[0][0], c = D[best]; me.crush = c;
      el.innerHTML = '<h2 class="t">it’s…</h2>'; S.roll(); await wait(1200); if (!el.isConnected || at !== 9) return;
      el.innerHTML = `<div class="match">${face(c, 'pop')}<span class="face pop" style="animation-delay:.15s">you</span></div>${T(`<em>${esc(nm(c))}</em>`, 'translation: it’s a matching game. nobody has been contacted.')}<p class="fact">${P[best][1]}</p><p class="say">them: ${full(c.subs)} subscribers.<br>you: free on thursday.</p>`;
      fit(el); S.cheer(); S.ding(); burst(role === 'kid' ? ['🤝', '🎉', '✨'] : ['💘', '💖', '😳'], 26); say(['they have no idea who you are', 'invite me', 'parasocial speedrun any%']); ready(); share({ top: `my streamer ${word}`, big: nm(c), line: P[best][1], face: c.avatar, bg: '#ff4fa3', text: `my streamer ${word} is ${nm(c)}. ${P[best][1]} who’s yours?` });
    };
    ask();
  };

  /* 11 best challenge: winner stays on */
  const BEST = ['zxYjTTXc-J8', 'tnTPaLOaHz8', 'erLbbextvlY', '9RhWXPcKBI8', 'bffDpzeCgAA', '5NxKNrfqUjs', 'M8tZaZPPWL8', 'EyapLNkauTQ', '7hL1o6flHUY', 'Q4prWJOg_9Q', 'a-iReT6fwVI', 'P4gNS0Iiu0Q', 'VO2VFCEv_Fg', 'JEouxrXKJD4', 'Y3sj_v62dpc', 'jxQi7525h4o', '4SNThp0YiU4', 'L3d0zGMym5c'];
  const best = el => {
    const a = all(); let pool = mix(BEST.map(id => a.find(v => v.id === id)).filter(Boolean)); if (pool.length < 5) pool = mix(a.filter(v => /\$|last to|hours|days|vs|challenge/i.test(v.title))); pool = pool.slice(0, 5);
    let n = 2, pair = pool.slice(0, 2), busy;
    el.innerHTML = `${T('best <em>challenge</em> ever?', 'translation: grown adults stand in a circle for money. so it’s “it’s a knockout”.', 1)}<div class="vs"></div><p class="say">winner stays on</p>`;
    const show = (keep = -1) => {
      busy = false; $('.vs', el).innerHTML = pair.map((v, i) => `<button class="th ${i === keep ? '' : 'pop'}" type="button"><img src="${thumb(v.id)}" alt=""><p>${esc(v.title)}</p></button>`).join('');
      $$('.vs .th', el).forEach((b, i) => b.onclick = async () => {
        if (busy) return; busy = true; S.whoosh(); $$('.vs .th', el)[1 - i].classList.add('out'); cook(1); await wait(300); if (!el.isConnected) return;
        if (n < pool.length) { pair[1 - i] = pool[n++]; S.pop(); say(['nah the other one', 'controversial', 'finally someone with taste']); return show(i); }
        const v = pair[i]; me.best = v; $('.vs', el).innerHTML = `<div class="th pop"><img src="${thumb(v.id)}" alt="">${RING}<p>${esc(v.title)}</p></div>`; $('.say', el).innerHTML = `the champion. ${short(v.views)} views from ${esc(nm(v.c))}. <a href="${watch(v.id)}" target="_blank" rel="noopener" style="color:inherit">watch it</a>`; S.horn(); burst(['🏆', '💰', '🔥'], 24); ready('my turn'); share({ top: 'best challenge ever', big: clip(v.title, 60), line: `by ${nm(v.c)}. ${short(v.views)} views. no further questions.`, face: v.c.avatar, bg: '#1446ff', text: `best youtube challenge ever: ${watch(v.id)} fight me:` });
      });
    };
    show();
  };

  /* 12 make your own */
  const REELS = [['last to leave', ['the big tesco', 'nan’s conservatory', 'the school run', 'ikea', 'the group chat', 'a bouncy castle', 'the downstairs loo', 'the car wash', 'a bath of beans', 'double maths']], ['but', ['there’s one chair', 'the floor is lava', 'you can’t say “bro”', 'dave’s watching', 'everyone’s a horse', 'your mum’s judging', 'no phones', 'it’s all in slow-mo', 'there’s a goose']], ['wins', ['£4.50', 'a meal deal', 'one (1) shoutout', 'half a car', 'a firm handshake', 'dave’s respect', 'the aux cable', 'nothing', 'the last chicken nugget']]];
  const slot = el => {
    el.innerHTML = `${T('your turn. what’s the <em>challenge?</em>', 'translation: every video is this. a place, a rule, a prize.', 1)}<div class="slot">${REELS.map(r => `<div><small>${r[0]}</small><b>?</b></div>`).join('')}</div><button class="btn big" type="button" style="width:auto">spin it</button><p class="fine">it’s pretend. please don’t actually fill the bath with beans.</p>`;
    let busy; const spin = async () => {
      if (busy) return; busy = true; const out2 = REELS.map(r => pick(r[1])), d = $$('.slot div', el); d.forEach(x => x.classList.add('go')); const t = setInterval(() => { d.forEach((x, i) => { if (x.classList.contains('go')) $('b', x).textContent = pick(REELS[i][1]); }); S.tick(); }, 80); leave = () => clearInterval(t);
      for (let i = 0; i < 3; i++) { await wait(calm ? 100 : 620); d[i].classList.remove('go'); $('b', d[i]).textContent = out2[i]; tone(160 + i * 50, .14, { type: 'sine', vol: .8, to: 60 }); }
      clearInterval(t); if (!el.isConnected) return; me.dare = { place: out2[0], rule: out2[1], prize: out2[2] }; boom(); cook(2); busy = false; $('.btn', el).textContent = 'spin again'; say(['i’d watch that', '2 billion views easily', 'my school did this', 'legal said no']); ready('lock it in'); share({ top: 'my next video', big: `last to leave ${out2[0]} wins ${out2[2]}`, line: `but ${out2[1]}.`, dave: 1, bg: '#ff9d00', text: `last to leave ${out2[0]} wins ${out2[2]}. but ${out2[1]}. who’s in?` });
    };
    $('.btn', el).onclick = spin; nextTo = () => { nextTo = null; if (!me.dare) me.dare = { place: 'the big tesco', rule: 'there’s one chair', prize: '£4.50' }; go(at + 1); };
  };

  /* ---------- your face, which never leaves your phone ---------- */
  const FW = 480, FH = 600; let mug = null, shy = false; // the cropped photo, kept in memory only
  const egg = () => { // for anyone who'd rather not
    const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const c = cv.getContext('2d'); c.fillStyle = '#ffc93d'; c.fillRect(0, 0, FW, FH); c.fillStyle = '#ffdd7a'; c.beginPath(); c.ellipse(170, 130, 90, 50, -.5, 0, 7); c.fill();
    for (const x of [168, 312]) { c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 9; c.beginPath(); c.ellipse(x, 252, 52, 60, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(x, 258, 17, 0, 7); c.fill(); }
    c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(120, 160); c.quadraticCurveTo(165, 122, 212, 158); c.moveTo(268, 158); c.quadraticCurveTo(315, 122, 360, 160); c.stroke(); c.beginPath(); c.ellipse(240, 432, 50, 58, 0, 0, 7); c.fillStyle = '#6e0f1f'; c.fill(); c.stroke(); c.fillStyle = '#ff6f86'; c.beginPath(); c.ellipse(240, 466, 32, 18, 0, 0, 7); c.fill(); return cv;
  };
  // Pushes the eyes and mouth out like a cartoon. Works on where the guides told you to put them.
  const warp = (src, e, m, sat) => {
    const a = src.getContext('2d').getImageData(0, 0, FW, FH), cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const c = cv.getContext('2d'), o = c.createImageData(FW, FH), A = new Uint32Array(a.data.buffer), O = new Uint32Array(o.data.buffer);
    const spots = [[FW * .35, FH * .42, 92, e, e], [FW * .65, FH * .42, 92, e, e], [FW * .5, FH * .72, 142, m * .55, m]];
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { let sx = x, sy = y; for (const [cx, cy, R, kx, ky] of spots) { const dx = x - cx, dy = y - cy, d = dx * dx + dy * dy; if (d < R * R) { const f = (1 - d / (R * R)) ** 2; sx -= dx * f * kx; sy -= dy * f * ky; } } O[y * FW + x] = A[(sy < 0 ? 0 : sy >= FH ? FH - 1 : sy | 0) * FW + (sx < 0 ? 0 : sx >= FW ? FW - 1 : sx | 0)]; }
    if (sat > 1) { const p = o.data; for (let i = 0; i < p.length; i += 4) { const g = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; for (let k = 0; k < 3; k++) p[i + k] = (g + (p[i + k] - g) * sat - 128) * 1.12 + 138; } }
    c.putImageData(o, 0, 0); return cv;
  };
  const headPath = (c, x, y, w, h) => { const p = (a, b) => [x + a * w, y + b * h]; c.beginPath(); c.moveTo(...p(.5, .02)); c.bezierCurveTo(...p(.86, .01), ...p(1, .24), ...p(.96, .5)); c.bezierCurveTo(...p(.93, .78), ...p(.74, .99), ...p(.5, .99)); c.bezierCurveTo(...p(.26, .99), ...p(.07, .78), ...p(.04, .5)); c.bezierCurveTo(...p(0, .24), ...p(.14, .01), ...p(.5, .02)); c.closePath(); };
  const cutout = (c, img, cx, cy, h, rot = 0, flip = 1, line = 16) => { const w = h * FW / FH; c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(flip, 1); headPath(c, -w / 2, -h / 2, w, h); c.shadowColor = '#0008'; c.shadowBlur = 30; c.shadowOffsetY = 10; c.lineWidth = line * 2; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.stroke(); c.shadowColor = 'transparent'; c.clip(); c.drawImage(img, -w / 2, -h / 2, w, h); c.restore(); };
  const words = (c, t, x, y, size, max, fill = '#fff', rot = 0, align = 'left') => { c.save(); c.translate(x, y); c.rotate(rot); c.textAlign = align; c.lineJoin = 'round'; do { c.font = `${size}px Anton, Impact, sans-serif`; size -= 3; } while (c.measureText(t).width > max && size > 20); c.lineWidth = size * .24; c.strokeStyle = '#0b0b0c'; c.strokeText(t, 0, 0); c.fillStyle = fill; c.fillText(t, 0, 0); c.restore(); return size; };
  const star = (c, x, y, r, n, inner, fill, line = 0) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, q = i % 2 ? r * inner * (.9 + (i * 7 % 5) / 22) : r * (.86 + (i * 5 % 7) / 24); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = '#0b0b0c'; c.stroke(); } };
  const paint = (cv, lv) => {
    const c = cv.getContext('2d'), W = 1280, H = 720; cv.width = W; cv.height = H; const d = me.dare || { place: 'the big tesco', prize: '£4.50' }, src = mug || egg(), L2 = lv; let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    if (L2 < 1) { c.fillStyle = '#b9b4a8'; c.fillRect(0, 0, W, H); c.fillStyle = '#a49e90'; c.fillRect(0, 520, W, 200); } else { c.fillStyle = '#1446ff'; c.fillRect(0, 0, W, H); for (let i = 0; i < 20; i++) { c.fillStyle = i % 2 ? '#19c8ff' : '#1446ff'; c.beginPath(); c.moveTo(860, 380); c.arc(860, 380, 1300, i * .3142, (i + 1) * .3142); c.fill(); } }
    if (L2 >= 6) { star(c, 840, 380, 560, 16, .66, '#ff3b1f'); star(c, 840, 380, 450, 14, .64, '#ff9d00'); star(c, 840, 380, 330, 13, .62, '#ffe500'); }
    if (L2 >= 5) for (let i = 0; i < 26; i++) { c.save(); c.translate(r() * W, r() * H); c.rotate(r() * 6); c.fillStyle = '#27c34a'; c.strokeStyle = '#0b4d1c'; c.lineWidth = 5; c.fillRect(-54, -28, 108, 56); c.strokeRect(-54, -28, 108, 56); c.fillStyle = '#eaffdf'; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill(); c.fillStyle = '#0b4d1c'; c.font = '32px Anton, Impact, sans-serif'; c.textAlign = 'center'; c.fillText('£', 0, 12); c.restore(); }
    const f = warp(src, L2 >= 7 ? .62 : L2 >= 2 ? .44 : 0, L2 >= 7 ? .66 : L2 >= 4 ? .5 : 0, L2 >= 1 ? 1.35 + L2 * .05 : 1);
    if (L2 >= 6) cutout(c, f, 170, 610, 300, -.35, -1, 11);
    cutout(c, f, L2 >= 4 ? 900 : 930, L2 >= 4 ? 390 : 400, L2 < 1 ? 470 : L2 < 4 ? 610 : 700, L2 >= 7 ? .16 : L2 >= 1 ? .07 : 0, 1, L2 < 1 ? 0.01 : 17);
    if (L2 < 1) { c.fillStyle = '#222'; c.font = '600 44px DM Sans, sans-serif'; c.fillText(`last to leave ${d.place}`, 60, 110); }
    else { const s = words(c, 'LAST TO LEAVE', 50, 170, 150, L2 >= 4 ? 560 : 640, '#fff', -.05); words(c, d.place.toUpperCase(), 50, 170 + Math.max(110, s * 1.12), 170, L2 >= 4 ? 590 : 660, '#ffe500', -.05); words(c, `WINS ${d.prize.toUpperCase()}`, 60, 640, 110, L2 >= 6 ? 480 : 620, '#fff', L2 >= 6 ? -.04 : 0); }
    if (L2 >= 3) { // the arrow and the circle, pointing at nothing as is traditional
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; for (const [col, w] of [['#fff', 50], ['#ff1838', 32]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(470, 470); c.quadraticCurveTo(560, 370, 690, 430); c.moveTo(690, 430); c.lineTo(628, 366); c.moveTo(690, 430); c.lineTo(618, 476); c.stroke(); } for (const [col, w] of [['#fff', 30], ['#ff1838', 18]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(1165, 130, 92, 80, .2, 0, 7); c.stroke(); } c.restore(); words(c, '?!', 1165, 168, 104, 200, '#ffe500', .1, 'center');
    }
    if (L2 >= 7) { c.save(); c.translate(1060, 640); c.rotate(-.1); c.fillStyle = '#ffe500'; c.strokeStyle = '#0b0b0c'; c.lineWidth = 9; c.fillRect(-190, -52, 380, 96); c.strokeRect(-190, -52, 380, 96); c.fillStyle = '#0b0b0c'; c.font = '62px Anton, Impact, sans-serif'; c.textAlign = 'center'; c.fillText('NOT CLICKBAIT', 0, 20, 350); c.restore(); }
    else if (L2 >= 4) words(c, '(GONE WRONG)', 1240, 690, 74, 460, '#fff', 0, 'right');
  };
  const card = document.createElement('canvas'); let level = 0;

  /* 13 the booth */
  const booth = el => {
    let stream; const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; }; leave = stop;
    const GUIDE = `<svg viewBox="0 0 480 600" aria-hidden="true"><path fill-rule="evenodd" fill="#0fd850" fill-opacity=".86" d="M0 0H480V600H0ZM240 12C413 6 480 144 461 300C446 468 355 594 240 594S34 468 19 300C0 144 67 6 240 12Z"/><g fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="12 10" stroke-linecap="round"><circle cx="168" cy="252" r="46"/><circle cx="312" cy="252" r="46"/><ellipse cx="240" cy="432" rx="70" ry="52"/></g></svg>`;
    const start = (note = '') => {
      stop(); nextB.hidden = false; nextB.textContent = 'skip'; nextB.classList.remove('ready'); nextTo = () => { nextTo = null; if (!mug) { mug = egg(); shy = true; } edit(); };
      el.innerHTML = `${T('now we need your <em>face</em>', 'translation: the photo stays on the phone. it isn’t sent, saved or seen by us. we checked.')}<p class="say">it’s for the thumbnail. do the shocked one.</p><div class="btns col"><button class="btn big y" data-a="cam">open the camera</button><button class="btn w" data-a="pic">use a photo</button><button class="btn w" data-a="egg">i’m shy, give me an egg</button></div><input type="file" accept="image/*" hidden><p class="fact" style="font-size:15px;min-height:0">${note || 'your photo never leaves this phone. we can’t see it, and it’s gone when you close the page. under 13? get a grown-up to press the button.'}</p>`;
      fit(el); $('[data-a=cam]', el).onclick = camera; $('[data-a=egg]', el).onclick = () => { mug = egg(); shy = true; S.pop(); edit(); }; const f = $('input', el); $('[data-a=pic]', el).onclick = () => f.click(); f.onchange = () => { if (f.files[0]) place(f.files[0]); };
    };
    const frame = more => { el.innerHTML = `${T('face in the <em>hole</em>', 'translation: eyes in the circles, mouth in the big one.', 1)}<div class="booth" data-hold>${more}${GUIDE}</div>`; fit(el); nextB.hidden = true; nextTo = null; };
    const grab = (img, sx, sy, sw, sh, flip) => { const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const c = cv.getContext('2d', { willReadFrequently: true }); if (flip) { c.translate(FW, 0); c.scale(-1, 1); } c.drawImage(img, sx, sy, sw, sh, 0, 0, FW, FH); mug = cv; shy = false; };
    const camera = async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); } catch { S.nope(); return start('the camera said no. your browser or a grown-up might be blocking it. “use a photo” works too.'); }
      if (!el.isConnected || at !== 12) return stop();
      frame('<video autoplay playsinline muted></video>'); const v = $('video', el); v.srcObject = stream; v.play().catch(() => {});
      el.insertAdjacentHTML('beforeend', '<div class="btns"><button class="btn big y">do the face</button><button class="btn w">back</button></div>'); fit(el); const [shoot, back] = $$('.btns .btn', el); back.onclick = () => start();
      shoot.onclick = async () => {
        shoot.disabled = true; const n = document.createElement('div'); n.className = 'n'; $('.booth', el).append(n); for (const t of ['3', '2', '1']) { n.textContent = t; tone(660, .12, { vol: .2 }); await wait(620); if (!stream) return; } n.remove(); if (!v.videoWidth) return start('the camera went shy. try again?');
        const w = v.videoWidth, h = v.videoHeight, k = Math.min(w / FW, h / FH); grab(v, (w - FW * k) / 2, (h - FH * k) / 2, FW * k, FH * k, true); S.snap(); document.body.insertAdjacentHTML('beforeend', '<div class="flash"></div>'); setTimeout(() => $('.flash')?.remove(), 500); stop(); edit();
      };
    };
    const place = async file => {
      let img; try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { img = await new Promise((y, n) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); y(i); }; i.onerror = n; i.src = u; }).catch(() => null); } if (!img) { S.nope(); return start('couldn’t open that one. try a different photo?'); }
      frame('<canvas></canvas>'); const cv = $('canvas', el), c = cv.getContext('2d'); cv.width = FW; cv.height = FH; const base = Math.max(FW / img.width, FH / img.height); let z = 1, x = 0, y = 0;
      const lim = () => { const w = img.width * base * z, h = img.height * base * z; x = clamp(x, -(w - FW) / 2, (w - FW) / 2); y = clamp(y, -(h - FH) / 2, (h - FH) / 2); return [(FW - w) / 2 + x, (FH - h) / 2 + y, w, h]; }, draw = () => { c.drawImage(img, ...lim()); };
      draw(); el.insertAdjacentHTML('beforeend', '<label class="say">drag it about. bigger or smaller:<input type="range" min="1" max="6" step=".02" value="1"></label><div class="btns"><button class="btn big y">that’s me</button><button class="btn w">back</button></div>'); $('input', el).oninput = e => { const o = z; z = +e.target.value; x *= z / o; y *= z / o; draw(); };
      const b = $('.booth', el); let p; b.onpointerdown = e => { p = [e.clientX, e.clientY]; b.setPointerCapture(e.pointerId); }; b.onpointermove = e => { if (!p) return; const k = FW / b.clientWidth; x += (e.clientX - p[0]) * k; y += (e.clientY - p[1]) * k; p = [e.clientX, e.clientY]; draw(); }; b.onpointerup = b.onpointercancel = () => { p = null; };
      fit(el); const [ok3, back] = $$('.btns .btn', el); back.onclick = () => start(); ok3.onclick = () => { grab(cv, 0, 0, FW, FH); S.snap(); edit(); };
    };
    // One button. It only goes one way.
    const MORE = ['make it worse', 'worse', 'WORSE', 'MORE', 'more than that', 'i said MORE', 'one last thing', 'dave says that’s enough'], CHAT = ['who took this, your dad?', 'ok NOW we’re cooking', 'the eyes. THE EYES', 'what’s the arrow pointing at', 'why is your mouth doing that', 'where did the money come from', 'why are there two of you', 'peak. absolute peak. print it'];
    const edit = async () => {
      stop(); level = 0; nextB.hidden = false; nextB.textContent = 'go live'; nextTo = null; el.innerHTML = `${T('fix this <em>thumbnail</em>', 'translation: this is genuinely how it’s done. the more upset the face, the more people click.', 1)}<canvas class="mine" role="img" aria-label="your thumbnail"></canvas><div class="lvl" aria-hidden="true">${'<i></i>'.repeat(7)}</div><button class="btn big r" type="button" style="width:auto">${MORE[0]}</button><div class="btns"><button class="btn w" data-a="save">just the thumbnail</button><button class="btn w" data-a="redo">different face</button></div>`;
      fit(el); await document.fonts?.load?.('80px Anton').catch(() => {}); const cv = $('.mine', el), draw = () => { paint(card, level); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(card, 0, 0); $$('.lvl i', el).forEach((x, i) => x.classList.toggle('on', i < level)); share({ top: 'my new video', big: `clickbait level ${level}`, line: ['this needs work.', 'getting there.', 'the eyes are doing a lot.', 'what is the arrow pointing at.', 'gone wrong.', 'nobody knows where the money came from.', 'there are two of me now.', 'not clickbait. (it’s clickbait.)'][level], cv: card, bg: '#ff1838', text: 'my new video just dropped. it’s not clickbait. make yours:' }); }; draw(); say(CHAT[0]);
      const b = $('.btn.big', el), hits = [0, S.ding, S.pop, S.scratch, S.goat, S.till, S.pipe, S.horn];
      b.onclick = () => { if (level >= 7) { S.nope(); say('put the mouse down', 'dave_security'); return; } level++; draw(); hits[level](); boom(); cook(1); cv.classList.remove('pop'); void cv.offsetWidth; cv.classList.add('pop'); b.textContent = MORE[level]; say(CHAT[level]); if (level > 2) ready('go live'); if (level === 7) burst(['💥', '💰', '😱'], 26); };
      $('[data-a=save]', el).onclick = () => give(card, 'my-thumbnail.png', 'my extremely normal thumbnail'); $('[data-a=redo]', el).onclick = () => start();
    };
    start(); say(['do it do it do it', 'dave has a photo of himself on the fridge']);
  };
  const give = async (cv, name, text) => {
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) return; const file = new File([blob], name, { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return 'sent'; } catch (e) { if (e.name === 'AbortError') return 'no'; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return 'saved';
  };

  /* 14 you're live */
  const live = el => {
    let n = 1, peak = 1, hits = 0, over; const parent = role === 'parent', timers = [], later2 = (ms, f) => timers.push(setTimeout(() => { if (!over) f(); }, ms));
    if (!mug) mug = egg(); paint(card, Math.max(level, 1));
    el.innerHTML = `<div class="scr"><canvas class="mine" role="img" aria-label="your stream"></canvas></div><p class="n"><i></i><span>1 watching</span></p><p class="cc">translation: the buttons are the sounds from every video. press them all. everyone does.</p><div class="log" aria-hidden="true"></div><div class="pads">${[['boom', 'boom'], ['horn', 'air horn'], ['pipe', 'metal pipe'], ['goat', 'goat'], ['womp', 'sad trombone'], ['scratch', 'record scratch'], ['till', 'cha-ching'], ['crickets', 'crickets']].map(([k, t]) => `<button type="button" data-s="${k}">${t}</button>`).join('')}</div>`;
    const cv = $('.mine', el); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(card, 0, 0); nextB.hidden = true;
    const log = $('.log', el), add = (t, who) => { log.insertAdjacentHTML('beforeend', `<div>${line(t, who)}</div>`); while (log.children.length > 14) log.firstChild.remove(); };
    const seen = v => { n = Math.max(1, v); peak = Math.max(peak, n); $('.n span', el).textContent = `${full(n)} watching`; }, alert = t => { $('.alert', el)?.remove(); const a = document.createElement('div'); a.className = 'alert pop'; a.textContent = t; $('.scr', el).append(a); S.till(); setTimeout(() => a.remove(), 2300); };
    const RE = { boom: ['i felt that', 'the neighbours felt that', 'BOOM'], horn: ['MY EARS', 'headphone users in shambles', 'wedding dj behaviour'], pipe: ['who dropped that', 'every time', 'pipe pipe pipe'], goat: ['GOAT', 'they said the thing', 'who let him in'], womp: ['womp womp', 'unlucky', 'me opening my maths book'], scratch: ['yep that’s me', 'you’re probably wondering how i got here'], till: ['kerching', 'give me £4.50', 'rich behaviour'], crickets: ['awkward', '...', 'say something'] };
    $$('[data-s]', el).forEach(b => b.onclick = () => { if (over) return; hits++; S[b.dataset.s](); b.dataset.s === 'boom' && boom(); burst(['😂', '💀', '🔥', '😭'], 5, innerWidth * (.2 + Math.random() * .6), innerHeight * .5); add(pick(RE[b.dataset.s])); seen(n + 1 + rand(3 + hits)); cook(.6); if (hits === 11) end(); });
    ['first', 'is this thing on', 'who is this'].forEach((t, i) => later2(500 + i * 800, () => add(t))); later2(2600, () => { alert('new subscriber: mum'); seen(n + 1); add('hi love it’s mum', 'mum'); }); later2(4300, () => add('how do i turn the volume down', 'mum')); later2(5600, () => { add(`last to leave ${me.dare?.place || 'the big tesco'} is INSANE`); seen(n + 3); });
    later2(7600, () => { alert('mum’s other phone subscribed'); seen(n + 1); }); later2(9300, () => add('are you wearing a coat', 'mum')); later2(11000, () => { add('no spamming', 'dave_security'); seen(n + 4); }); later2(13000, () => alert('mum donated £2: “for the bus”')); later2(15200, () => add('chat are they cooked')); later2(17500, () => end());
    const end = async () => {
      if (over) return; over = true; S.knock(); await wait(900); if (!el.isConnected) return; S.scratch();
      el.insertAdjacentHTML('beforeend', `<div class="door pop"><h2 class="t">${parent ? 'what are you <em>DOING</em>' : 'dinner’s <em>READY</em>'}</h2><p class="say" style="color:#fff;font-size:20px">${parent ? 'your kid has walked in. they are never telling anyone about this.' : 'your mum has walked in. on stream. in the big dressing gown.'}</p><div class="fact" style="color:#111">stream over. you peaked at ${full(peak)} viewers.<br>three were your mum. one was dave.</div></div>`);
      fit(el); boom(); setTimeout(S.womp, 500); me.peak = peak; share({ top: 'i went live', big: `peaked at ${full(peak)} viewers`, line: parent ? 'my kid walked in. they are never telling anyone.' : 'three were my mum. then dinner was ready.', cv: card, bg: '#ff1838', text: `i went live. peaked at ${full(peak)} viewers. three were my mum.` }); nextB.hidden = false; ready('am i cooked?'); say('that was the best bit', 'toastlord');
    };
    leave = () => { over = true; timers.forEach(clearTimeout); };
  };

  /* 15 the verdict */
  const VERDICT = [[25, 'raw', 'you have hobbies. disgusting.'], [45, 'medium rare', 'one more video won’t hurt. (it will.)'], [65, 'well done', 'you’ve said “chat” out loud to a real person.'], [85, 'deep fried', 'you skip ads in your dreams.'], [100, 'burnt toast', 'open a window. dave’s on his way up.']];
  const verdict = el => {
    const h = Math.round(heat), [, name, why] = VERDICT.find(v => h <= v[0]); el.classList.add('end');
    el.innerHTML = '<h2 class="t">chat, am i…</h2>'; nextB.hidden = true; S.riser();
    setTimeout(async () => {
      if (!el.isConnected) return; await document.fonts?.load?.('80px Anton').catch(() => {});
      const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1250; cv.width = W; cv.height = H; cv.className = 'res pop'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${h}% cooked. ${name}. ${why}`);
      c.fillStyle = '#0fd850'; c.fillRect(0, 0, W, H); c.strokeStyle = '#0a9438'; c.lineWidth = 6; for (let y = 90; y < H; y += 215) for (let x = 90; x < W; x += 225) { c.beginPath(); c.moveTo(x - 15, y); c.lineTo(x + 15, y); c.moveTo(x, y - 15); c.lineTo(x, y + 15); c.stroke(); }
      words(c, `${h}% COOKED`, W / 2, 220, 236, 960, '#ffe500', -.03, 'center'); words(c, name.toUpperCase(), W / 2, 335, 92, 900, '#fff', -.03, 'center');
      if (!mug) mug = egg(); paint(card, Math.max(level, 1)); c.save(); c.translate(W / 2, 640); c.rotate(.02); c.fillStyle = '#fff'; c.shadowColor = '#0006'; c.shadowBlur = 34; c.fillRect(-452, -262, 904, 524); c.shadowColor = 'transparent'; c.drawImage(card, -436, -245.5, 872, 490.5); c.restore();
      const rows = [['time on this instead of outside', clock(secs)], ['the goat', me.goat ? nm(me.goat) : 'couldn’t decide'], [role === 'kid' ? 'streamer bestie' : 'streamer crush', me.crush ? nm(me.crush) : 'none. strong.'], ['peak viewers', `${me.peak || 1} (mostly mum)`]]; c.fillStyle = '#0b0b0c'; c.fillRect(64, 940, W - 128, 236);
      rows.forEach(([a, b], i) => { const y = 990 + i * 51; c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '600 32px DM Sans, sans-serif'; c.fillText(a, 96, y); c.textAlign = 'right'; c.fillStyle = '#ffe500'; c.font = '800 34px DM Sans, sans-serif'; c.fillText(b, W - 96, y, 430); });
      c.textAlign = 'center'; c.fillStyle = '#0b0b0c'; c.font = '800 32px DM Sans, sans-serif'; c.fillText(`chat, am i cooked?  ${HERE}`, W / 2, 1222);
      const g = me.goat; el.innerHTML = `<div></div><p class="say">${why}</p><p class="cc">translation: cooked means beyond help. they mean it nicely.</p><div class="btns"><button class="btn big y" data-a="go">show the chat</button><button class="btn w" data-a="again">go again</button></div>${g ? `<p class="fine"><a href="https://www.youtube.com/channel/${encodeURIComponent(g.id)}" target="_blank" rel="noopener">visit ${esc(nm(g))} on youtube</a>, or go outside. dave recommends outside.</p>` : ''}`;
      el.firstChild.append(cv); fit(el); boom(); S.horn(); burst(['🍳', '🧠', '🔥'], 34); say(['LMAO', 'cooked. fried. battered', 'send this to your mum', 'called it']);
      share({ card: cv, q: `beat=${h}`, text: `i’m ${h}% cooked (${name}). beat that:` }); $('[data-a=go]', el).onclick = () => send(moment); $('[data-a=again]', el).onclick = () => { me = { dare: null }; heat = 4; go(1); };
    }, calm ? 100 : 1150);
  };

  const OPEN = { 4: 'mum’s in the chat. everyone act normal', 5: 'they all look like that', 6: 'no googling', 9: 'pick me pick me', 10: 'if it’s not the squid game one i’m leaving', 11: 'please be ikea', 13: 'press the boom one', 14: 'i can’t look' };
  const SHOW = [['set', '', '', door], ['rays', '', 'whip', biggest], ['dark', '#0b0b0c', 'punch', numbers], ['set', '', 'slide', goat], ['', '#ffb800', 'whip', mum], ['', '#ff4b2e', 'slide', weird], ['', '#8b5cff', 'whip', lore], ['', '#58b9ff', 'punch', grass], ['split dark', '#0b0b0c', 'slide', comments], ['', '#ff7ac0', 'whip', crush], ['lite', '#1446ff', 'slide', best], ['', '#ffd000', 'whip', slot], ['set', '', 'punch', booth], ['stream dark', '#16161a', 'slide', live], ['set', '', 'punch', verdict]];
  // For checking one screen at a time: /cooked?s=5
  const jump = +new URLSearchParams(location.search).get('s'); go(0);
  if (jump > 0 && jump < SHOW.length) loading.then(() => { began = Date.now(); $('#hud').hidden = $('#bar').hidden = false; go(jump); }).catch(() => {});
})();
