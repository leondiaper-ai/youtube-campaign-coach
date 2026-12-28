/* brain cook. One thing to hit per page. The videos, thumbnails and numbers are YouTube's own, from /api/streamers and YouTube's player. Mum, chat and the punchlines are ours. */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const rand = n => Math.floor(Math.random() * n), pick = a => a[rand(a.length)];
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const full = n => Math.round(n).toLocaleString('en-GB');
  const short = n => { for (const [v, u] of [[1e9, ' billion'], [1e6, ' million'], [1e3, 'k']]) if (n >= v * .9995) { const x = n / v; return (x >= 99.95 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, '')) + u; } return full(n); };
  const clip = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  let at = -1;
  const root = document.documentElement, stage = $('#stage');
  const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`, watch = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

  /* ---------- the people ---------- */
  // What we call them, and what your mum makes of them. Her lines are ours.
  const WHO = {
    mrbeast: ['MrBeast', 'does he need a cleaner?'], pewdiepie: ['PewDiePie', 'he had a baby. good for him.'], markrober: ['Mark Rober', 'he worked at NASA you know.'], ishowspeed: ['IShowSpeed', 'why is he barking.'],
    dudeperfect: ['Dude Perfect', 'lovely boys.'], markiplier: ['Markiplier', 'put the big light on.'], jacksepticeye: ['jacksepticeye', 'what’s wrong with his eye?'], dantdm: ['DanTDM', 'you LOVED him. i’m not crying.'],
    sidemen: ['Sidemen', 'how many of them ARE there.'], ksi: ['KSI', 'is he the drink one?'], caseoh_: ['CaseOh', 'turn it DOWN.'], kaicenat: ['Kai Cenat', 'live for a MONTH? who did his washing?'],
    jynxzi: ['Jynxzi', 'what’s he shouting at?'], ludwig: ['Ludwig', 'see. chess. chess is good.'], pokimane: ['Pokimane', 'she’s got a tidy desk.'], valkyrae: ['Valkyrae', 'is she the impostor?'],
    salishmatter: ['Salish', 'her poor dad.'], moriahelizabeth: ['Moriah Elizabeth', 'we have ENOUGH squishies.'], ninja: ['Ninja', 'is that the blue hair one?'], typicalgamer: ['Typical Gamer', 'how is that a job.'], benazelart: ['Ben Azelart', 'do NOT get ideas.'], stokestwins: ['Stokes Twins', 'who’s cleaning that up.'], unspeakable: ['Unspeakable', 'and who’s hoovering?'],
    aphmau: ['Aphmau', 'we own the cushion.'], alanchikinchow: ['Alan’s Universe', 'it’s just eastenders.'], jordanmatter: ['Jordan & Salish', 'a dad who joins in. imagine.'], likenastyaofficial: ['Like Nastya', 'not this one again.'],
    vladandniki: ['Vlad and Niki', 'see? sharing.'], kidsdianashow: ['Kids Diana Show', 'how many carriages does she need.'], ryansworld: ['Ryan’s World', 'you do NOT need another egg.'], blippi: ['Blippi', 'is that a grown man in a ball pit?'],
    msrachel: ['Ms Rachel', 'i know every word.'], cocomelon: ['CoComelon', 'if i hear that bus ONE more time.'],
  };
  const nm = c => WHO[c.key]?.[0] || c.name;
  const face = (c, more = '') => `<img class="face ${more}" src="${esc(c.avatar)}" alt="${esc(nm(c))}">`;
  let D = {}, L = [], me = { t: {} };
  // How you play decides which streamer you are.
  const tag = (...a) => a.forEach(x => { me.t[x] = (me.t[x] || 0) + 1; });
  // Looked at one by one, because kids play this: no weapons, and nobody's looks are the joke.
  const WEIRD = ['DPZzrlFCD_I', 'GGBO7rsdllA', 'ndsaoMFz9J4', 'MujRLvZ61jE', 'I4Q3YDezqcM', 'BYVZh5kqaFg', '41tkMAUJr8k', 'lSSWH4NOdgE', 'hFZFjoX2cGg', 'MVKOkHGZjoo', 'v3mTRLpA2Rk', 'lxw3C5HJ2XU', 'Y3sj_v62dpc', 'Jg9mQl81EDs', 'DTvS9lvRxZ8', 'OetqlKApkvo', '-sdJ2JdtlGY', 'zdsdEVngg7Y'];
  // One clean picture and video for everybody, each looked at by a person: kids play this. Never fall back to "their biggest" without looking.
  const FACE = { mrbeast: 'zxYjTTXc-J8', pewdiepie: 'DYlesHOaPkY', markrober: 'DPZzrlFCD_I', ishowspeed: 'Fiq9XMRr4jg', dudeperfect: 'P4gNS0Iiu0Q', markiplier: 'ndsaoMFz9J4', jacksepticeye: 'BJPc49z57bU', dantdm: '_BTO5-Tehgc', sidemen: '5NxKNrfqUjs', ksi: 'a-iReT6fwVI', caseoh_: 'EU54uFdJUhg', kaicenat: 'VO2VFCEv_Fg', jynxzi: 'lbkzsFyT7gA',
    ludwig: 'bffDpzeCgAA', pokimane: '59kYZH9DPhk', salishmatter: 'I1R5ATGbs5o', moriahelizabeth: 'CN1wxrCBnlI', ninja: '4SL8XgDkaX8', typicalgamer: 'H33fk5Wcp20', benazelart: 'jxQi7525h4o', stokestwins: '41tkMAUJr8k', unspeakable: 'Y3sj_v62dpc', jordanmatter: '1MnD8z4n63k', ryansworld: 'jjd-BeTX6U0' };
  const TINY = ['likenastyaofficial', 'vladandniki', 'blippi', 'msrachel', 'cocomelon']; // made for toddlers, so whatever is biggest is fine
  const vid = c => c.top.find(v => v.id === FACE[c.key]) || (TINY.includes(c.key) ? c.top[0] : L.flatMap(x => x.top).find(v => v.id === FACE[c.key])), plays = c => [vid(c)].filter(v => v && v.embed !== false);
  const every = () => L.filter(c => !c.young).flatMap(c => c.top.map(v => ({ ...v, c })));
  const load = () => fetch('/api/streamers').then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { L = j.list.filter(c => c.avatar && c.top.length); L = L.filter(vid); D = Object.fromEntries(L.map(c => [c.key, c])); if (L.length < 8) throw 0; });
  let loading = load(); loading.catch(() => {});

  /* ---------- counting ----------
     How many people play, how far they get and what gets picked. Each thing is counted once a visit, with nothing about who. See api/seen.js. */
  const cameFrom = (() => {
    const ref = document.referrer, ua = navigator.userAgent;
    if (/[?&](beat|goat|am)=/.test(location.search)) return 'friend'; // somebody sent them their result
    if (/LinkedInApp/i.test(ua) || /linkedin\.|lnkd\.in/i.test(ref)) return 'linkedin';
    if (/Twitter/i.test(ua) || /\/\/(t\.co|([\w-]+\.)?(x|twitter)\.com|com\.twitter\.android)(\/|$)/i.test(ref)) return 'x';
    if (/musical_ly|bytedance|tiktok/i.test(ua) || /tiktok\./i.test(ref)) return 'tiktok';
    if (/instagram/i.test(ua) || /instagram\./i.test(ref)) return 'instagram';
    if (/whatsapp/i.test(ref)) return 'whatsapp';
    if (/\/\/([\w-]+\.)*(google|bing|duckduckgo|ecosia)\./i.test(ref)) return 'search';
    return ref && !ref.startsWith(location.origin) ? 'other' : 'none';
  })();
  // Whoever made it can leave their own phone out, by opening /cooked?notme once.
  const mine = (() => { try { if (/[?&]notme\b/.test(location.search)) localStorage.setItem('notme', '1'); return !!localStorage.getItem('notme'); } catch { return false; } })();
  const counted = new Set();
  const tally = what => {
    const kind = what.split(':')[0]; if (mine || counted.has(kind) || navigator.webdriver || /[?&]s=\d/.test(location.search)) return;
    counted.add(kind); fetch('/api/seen', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ site: 'cook', what, from: cameFrom }) }).catch(() => {});
  };
  tally('open'); document.addEventListener('click', e => { if (e.target.closest?.('.sub4,#by')) tally('sub'); });

  /* ---------- who's texting you ----------
     It depends who you said you were. Each text is who it's from, what they say, and what you say back. One with a 1 on the end turns the telly down. */
  const CAST = {
    kid: { by: 'mum', texts: [['mum', 'dinner soon', '2 mins'], ['dad', 'turn it DOWN', 'i AM', 1], ['mum', 'have you done your homework', 'basically'], ['your sister', 'i’m telling mum', 'DON’T'], ['mum', 'DINNER', '2 mins'], ['dad', 'i said DOWN', 'it IS', 1], ['nan', 'what’s a skibidi', 'nan no'], ['mum', 'i’m coming up', 'uh oh']],
      time: ['that’s a whole bath', 'you could have learnt the recorder', 'your eyes have gone square'], more: '5 more mins', pop: ['mum', 'that was TWELVE POUNDS.'], ads: [['🥦', 'broccoli'], ['🧦', 'clean socks'], ['🪥', 'brushing teeth'], ['🚿', 'having a wash']],
      live: ['mum', 'hi love', 'how do i turn it down', 'are you wearing a coat'], end: ['dinner’s <em>ready</em>', 'mum has joined', 'then mum walked in.', 'mum'] },
    zoomer: { by: 'your landlord', texts: [['work', 'are you online?', 'no'], ['your flatmate', 'turn it DOWN', 'you turn it down', 1], ['the group chat', 'bro where ARE you', 'nearly there'], ['your bank', '£9.99. again?', 'worth it'], ['mum', 'are you eating', 'crisps count'], ['your flatmate', 'i can hear it through the WALL', 'it’s off', 1], ['work', 'quick call?', 'my wifi died'], ['the group chat', 'we left without you', 'fair']],
      time: ['you said one video', 'you could have replied to that text', 'your plants are dead'], more: 'one more video', pop: ['your flatmate', 'that was MINE.'], ads: [['💸', 'the rent'], ['🧽', 'cleaning the oven'], ['🗑️', 'bin day']],
      live: ['your boss', 'is this you?', 'you said you were ill', 'see you monday'], end: ['work <em>saw it</em>', 'your boss has joined', 'then my boss joined.', 'my boss'] },
    boomer: { by: 'your kids', texts: [['your kid', 'why are you on this', 'research'], ['your kid', 'turn it DOWN you’re in public', 'which button', 1], ['your sister', 'is this you??', 'no'], ['your kid', 'that’s not how you say rizz', 'it is now'], ['the school', 'pick-up was 10 mins ago', 'OH NO'], ['your kid', 'it’s still LOUD', 'WHAT?', 1], ['your kid', 'please don’t do the dance', 'doing it'], ['your kid', 'i’m blocking you', 'ok love x']],
      time: ['you told THEM two minutes', 'your tea’s gone cold', 'your glasses are on your head'], more: 'how do i close this', pop: ['your kid', 'you owe me TWELVE POUNDS.'], ads: [['📱', 'a new phone'], ['🐶', 'a dog'], ['🍗', 'nuggets. again']],
      live: ['your kid', 'omg', 'turn it OFF', 'my friends can SEE you'], end: ['please <em>STOP</em>', 'your kids have joined', 'then my kids found out.', 'my kids'] },
    streamer: { by: 'your sponsor', texts: [['your mod', 'chat is dead', 'it’s just quiet'], ['your one viewer', 'too LOUD turn it DOWN', 'sorry king', 1], ['a sponsor', 'we can pay you in crisps', 'deal'], ['nan', 'i subscribed. what now', 'ring the bell nan'], ['your mod', 'you’ve been on mute for an hour', 'WHAT'], ['your one viewer', 'still LOUD', 'it’s called energy', 1], ['the algorithm', 'no', 'please'], ['mum', 'get a job', 'this IS the job']],
      time: ['that’s 0 new followers', 'you could have uploaded by now', 'the algorithm forgot you'], more: 'it’s content', pop: ['your mod', 'CLIP IT. CLIP IT.'], ads: [['🥔', 'a potato'], ['🧦', 'one sock'], ['🪑', 'a chair. just a chair']],
      live: ['nan', 'hello dear', 'how do i turn it down', 'are you wearing a coat'], end: ['wifi’s <em>gone</em>', 'mum unplugged it', 'then mum unplugged it.', 'nan'] },
  };
  const cast = () => CAST[me.role] || CAST.kid;

  /* ---------- the sounds every edit uses, all made from scratch here ---------- */
  let ac, out, wet, loud = true, nb;
  const wake = () => {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      session(tv.on || at < 1 ? 'auto' : 'playback'); // 'playback' would stop the video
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
    slime: () => { hiss(.7, { f: 260, to: 900, vol: .8, q: 5, type: 'lowpass' }); [0, .1, .19, .31].forEach((a, i) => tone(190 + i * 40, .16, { type: 'sine', vol: .5, at: a, to: 70, vib: [22, 40] })); },
    zap: () => { hiss(.17, { f: 2400, vol: .3, q: .6 }); tone(1250, .05, { vol: .07, at: .15 }); },
    squeak: (n = 0) => { tone(620 + n * 70, .13, { type: 'sine', vol: .4, to: 1500 + n * 90 }); tone(1500 + n * 90, .12, { type: 'sine', vol: .3, to: 760, at: .12 }); hiss(.1, { f: 900, vol: .25, q: 3 }); },
    boing: () => tone(140, .5, { type: 'triangle', vol: .5, to: 420, vib: [17, 60] }),
    quack: () => [0, .16].forEach(at => tone(330, .12, { type: 'sawtooth', vol: .24, to: 210, at, vib: [40, 60], hold: .7 })),
    riser: () => { tone(110, 1, { type: 'sawtooth', vol: .1, to: 880 }); hiss(1, { f: 400, to: 7000, vol: .3, rise: 1 }); },
  };

  /* ---------- how cooked you are ---------- */
  let heat = 4, began = 0, secs = 0;
  $('#pan').innerHTML = `<svg viewBox="0 0 84 46"><path d="M52 27L81 17" stroke="#111" stroke-width="9" stroke-linecap="round"/><path d="M52 27L80 17.4" stroke="#555" stroke-width="4" stroke-linecap="round"/><path d="M4 22Q6 42 29 42T54 22Z" fill="#111" stroke="#fff" stroke-width="2.5"/><g fill="#ff9ec4" stroke="#8a1f4d" stroke-width="2.2"><path d="M13 24q-6-9 3-12q2-8 11-6q9-5 14 2q9 2 6 9q2 5-3 8Z"/><path d="M29 7q-4 6 1 9q-5 3 0 8M19 13q5 0 5 5M39 11q-4 2-3 6q5 0 7 4" fill="none"/></g></svg>`;
  const cook = n => {
    if (n > 0) n *= .6;
    heat = clamp(heat + n, 1, 99);
  };
  // The pan is dinner. It cooks as the story goes on, and it's ready when mum walks in.
  const dinner = part => {
    const h = Math.round(clamp(part, 0, 1) * 100); root.style.setProperty('--h', h / 100); $('.heat').classList.toggle('far', h > 50); $('#pct').textContent = h > 99 ? '🍝 ready!' : `🍝 ${h}%`; $('.heat').setAttribute('aria-valuenow', h);
    const p = $('#pan'); p.classList.remove('toss'); void p.offsetWidth; p.classList.add('toss');
  };
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  setInterval(() => { if (!began || document.hidden) return; secs++; if (secs % 25 === 0) cook(1); }, 1000);

  /* ---------- bits flying about ---------- */
  const bits = $('#bits'), bx = bits.getContext('2d'); let flying = [], raf;
  const fly = () => {
    bx.clearRect(0, 0, bits.width, bits.height); flying = flying.filter(p => p.y < bits.height + 60 && p.life-- > 0);
    for (const p of flying) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.r += p.s; bx.save(); bx.translate(p.x, p.y); bx.rotate(p.r); bx.font = `${p.z}px sans-serif`; bx.textAlign = 'center'; bx.fillText(p.e, 0, p.z / 3); bx.restore(); }
    raf = flying.length ? requestAnimationFrame(fly) : 0;
  };
  const burst = (set, n = 22, x, y) => {
    if (calm) return; const b = bits.getBoundingClientRect(); if (bits.width !== b.width || bits.height !== b.height) { bits.width = b.width; bits.height = b.height; } x = x === undefined ? b.width / 2 : x - b.left; y = y === undefined ? b.height * .4 : y - b.top;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 5 + Math.random() * 11; flying.push({ e: pick(set), x, y, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v - 7, g: .42, r: a, s: (Math.random() - .5) * .3, z: 22 + rand(24), life: 150 }); }
    raf ||= requestAnimationFrame(fly);
  };
  const boom = () => { S.boom(); const s = $('.s'); if (s && !calm) { s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); } navigator.vibrate?.(45); };

  /* ---------- the drawings ---------- */
  const HORNS = '<svg class="horns" viewBox="0 0 300 130" aria-hidden="true"><g stroke="#fff" stroke-width="20" stroke-linejoin="round" fill="none"><path id="h" d="M118 128Q104 58 40 34Q8 26 10 60Q32 50 48 72Q74 98 82 128Z"/><path d="M182 128Q196 58 260 34Q292 26 290 60Q268 50 252 72Q226 98 218 128Z"/></g><g fill="#d9c08c" stroke="#111" stroke-width="6" stroke-linejoin="round"><path d="M118 128Q104 58 40 34Q8 26 10 60Q32 50 48 72Q74 98 82 128Z"/><path d="M182 128Q196 58 260 34Q292 26 290 60Q268 50 252 72Q226 98 218 128Z"/></g><path d="M46 38L38 62M68 50L56 78M88 70L70 94M102 96L79 112M254 38L262 62M232 50L244 78M212 70L230 94M198 96L221 112" stroke="#111" stroke-width="5" stroke-linecap="round"/></svg>';
  const BEARD = '<svg class="beard" viewBox="0 0 100 90" aria-hidden="true"><path d="M6 6Q50 26 94 6Q92 48 66 58Q62 78 48 86Q46 70 34 60Q8 46 6 6Z" fill="#fff" stroke="#111" stroke-width="6" stroke-linejoin="round"/><path d="M34 26q2 18 10 26M64 26q-2 16-10 24" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/></svg>';
  const RING = '<svg class="ring" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M52 3C18 1 3 14 3 31S22 58 51 57S98 46 97 29S74 1 40 5" stroke-width="3.4"/></svg>';

  /* ---------- the video: always on, always at the top ----------
     YouTube's own player, with its controls, never covered. It starts the moment the page opens, without sound because browsers don't allow it, and flips channels until the first tap anywhere turns it up.
     Pages that are about somebody put their video on. The rest leave it running. It only stops when it's your turn to be the video.
     An iPhone lets a video make noise only if the tap that starts it reaches the player straight away, so the player is already going before the tap, and never swapped for another. */
  const CLEAN = [['zxYjTTXc-J8', 'mrbeast'], ['jxQi7525h4o', 'benazelart'], ['Y3sj_v62dpc', 'unspeakable'], ['P4gNS0Iiu0Q', 'markrober'], ['41tkMAUJr8k', 'stokestwins'], ['DPZzrlFCD_I', 'markrober'], ['I1R5ATGbs5o', 'salishmatter'], ['CN1wxrCBnlI', 'moriahelizabeth']].map(([id, key]) => ({ id, key }));
  // Their videos can have swearing in, so for kids these play without the sound.
  const SWEARY = new Set(['ishowspeed', 'pewdiepie', 'markiplier', 'jacksepticeye', 'sidemen', 'ksi', 'caseoh_', 'kaicenat', 'jynxzi', 'ludwig', 'pokimane', 'ninja']);
  const session = type => { if (navigator.audioSession) try { navigator.audioSession.type = type; } catch { /* older phones */ } };
  let tapped = 0; addEventListener('pointerup', () => { tapped = performance.now(); }, true);
  // It's a telly: everybody has a channel number, and it flips to somebody new on every page, every few seconds, and whenever you press the button.
  const NUM = Object.keys(WHO), YOURS = String(NUM.length + 1).padStart(2, '0'), CASES = ['#ff5a36', '#ffc21a', '#35c8ff', '#ff6fb5', '#9b6bff', '#2ad16a'];
  const tv = (() => {
    const el = $('#tv'), pic = $('#tvt'), led = $('#led'), by = $('#by'), t = { on: false, moved: false, flips: 0 }; let p, now = pick(CLEAN), quiet = false, muted = false, bad = 0, nudged = 0, timer, hop, was, deck = [], dealt, lit, hue = rand(6), auto = !calm;
    const label = noisy => {
      const c = D[now.key], n = String(NUM.indexOf(now.key) + 1).padStart(2, '0'); pic.href = watch(now.id); $('img', pic).src = thumb(now.id);
      $('b', by).textContent = WHO[now.key]?.[0] || ''; $('small', by).textContent = c ? `${short(c.subs)} subs` : 'on youtube'; by.href = c ? `https://www.youtube.com/channel/${encodeURIComponent(c.id)}?sub_confirmation=1` : watch(now.id);
      clearInterval(lit); if (!noisy) { led.textContent = n; return; }
      hue = (hue + 1 + rand(4)) % 6; root.style.setProperty('--case', CASES[hue]); let k = 0; el.classList.remove('zap'); void el.offsetWidth; el.classList.add('zap'); lit = setInterval(() => { led.textContent = ++k > 6 ? n : String(rand(90) + 10); if (k > 6) clearInterval(lit); }, 45);
    };
    const sound = () => { const m = !loud || quiet || t.tease; if (!p || m === muted) return; muted = m; m ? p.mute() : p.unMute(); };
    const check = () => { clearTimeout(timer); el.classList.remove('poke'); timer = setTimeout(() => { if (t.on && !el.classList.contains('err') && ![1, 3].includes(p?.getPlayerState?.())) el.classList.add('poke'); }, 3200); };
    const load = () => { sound(); p.loadVideoById(now.id); check(); };
    const tune = (v, key) => { now = { id: v.id, key }; quiet = me.role === 'kid' && SWEARY.has(key); bad = 0; label(true); S.zap(); if (p && (t.on || t.tease)) load(); };
    // Every so often it changes by itself. Not while somebody's paused it, and never again if the phone says no.
    const later = () => { clearTimeout(hop); if (auto) hop = setTimeout(() => { if ((t.on || t.tease) && !document.hidden && p?.getPlayerState?.() === 1) t.next(); else later(); }, t.tease ? 6500 : 12000); };
    const ev = {
      onStateChange: e => {
        if (e.data === 1) { el.classList.remove('err', 'poke'); clearTimeout(timer); bad = 0; if (at === 0) { if (!t.tease && !t.on) $('.play')?.click(); } else if (!t.on) p.pauseVideo(); }
        // On the first page, tapping the video itself counts as turning it up.
        if (e.data === 2 && t.tease && !document.hidden && document.activeElement?.tagName === 'IFRAME') $('.play')?.click();
        if (e.data === 0 && (t.on || t.tease)) t.next();
        // One of our noises can cut a video off on an iPhone. If it stops right after a tap on our page, carry on, once.
        if (e.data === 2 && t.on && !document.hidden && performance.now() - tapped < 2500 && nudged !== tapped) { nudged = tapped; setTimeout(() => { if (t.on) p.playVideo(); }, 250); }
      },
      onAutoplayBlocked: () => { clearTimeout(hop); if (t.tease) { t.tease = false; sound(); return; } auto = false; if (t.on) el.classList.add('poke'); },
      onError: () => { el.classList.add('err'); if ((t.on || t.tease) && ++bad < 3) { const v = CLEAN[(CLEAN.findIndex(x => x.id === now.id) + bad) % CLEAN.length]; setTimeout(() => { if (t.on || t.tease) { now = v; quiet = false; label(true); sound(); p.loadVideoById(v.id); } }, 400); } },
    };
    label();
    window.onYouTubeIframeAPIReady = () => { const m = new YT.Player('tvp', { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: now.id, playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: { ...ev, onReady: () => { p = m; p.setVolume?.(60); el.classList.add('up'); if (t.on) load(); else if (at < 1 && !calm) { t.tease = true; sound(); p.playVideo(); later(); } } } }); };
    const api = document.createElement('script'); api.src = 'https://www.youtube.com/iframe_api'; document.head.append(api);
    // Called straight from the tap.
    t.start = () => { t.on = true; t.tease = false; clearTimeout(hop); $('#snd').setAttribute('aria-pressed', loud); if (p) { sound(); p.playVideo(); check(); } };
    // A page that's about somebody puts their channel on, and it stays there.
    t.play = (v, key = v?.key || v?.c?.key) => { if (!v || v.embed === false) return; t.moved = true; clearTimeout(hop); if (v.id !== now.id || !t.on) tune(v, key); };
    // Otherwise, whoever's next. Everybody gets a go before anybody comes round again, and kids, or anyone who hasn't said yet, aren't flipped to somebody who'd have to be muted.
    t.next = () => {
      if (!L.length) return later(); if (dealt !== me.role) { dealt = me.role; deck = []; } if (!deck.length) deck = mix(L.filter(c => plays(c).length && !((!me.role || me.role === 'kid') && SWEARY.has(c.key)))); const k = deck.findIndex(c => c.key !== now.key), c = deck.splice(Math.max(0, k), 1)[0]; if (c) tune(vid(c), c.key); later();
    };
    t.fresh = () => { deck = []; t.flips = 0; label(); };
    t.label = label;
    t.rest = () => { t.on = false; clearTimeout(timer); clearTimeout(hop); root.classList.add('solo'); p?.pauseVideo?.(); session('playback'); };
    t.back = () => { root.classList.remove('solo'); if (t.on) return; t.on = true; t.tease = false; session('auto'); $('#snd').setAttribute('aria-pressed', loud); if (p) { p.playVideo(); check(); } };
    t.mute = sound;
    // Mum said turn it down. It does go down. Then it sort of comes back up.
    let vol = 0; const knob = n => { p?.setVolume?.(n * 6); if (out) out.gain.value = .08 * n; led.textContent = n > 9 ? 'MAX' : n; $('b', by).textContent = 'volume'; $('small', by).textContent = '▮'.repeat(n) + '▯'.repeat(10 - n); };
    t.hush = () => { clearInterval(lit); clearInterval(vol); let n = 1; knob(1); setTimeout(() => { vol = setInterval(() => { knob(Math.min(10, ++n)); S.tick(); if (n > 10) { clearInterval(vol); label(); } }, 420); }, 2600); };
    $('#flip').onclick = () => { if (at === 0) return $('.play')?.click(); t.flips++; tally('flip'); cook(1); t.next(); if (t.flips === 12) burst(['📺', '👍', '📡'], 24); };
    document.addEventListener('visibilitychange', () => { if (!p || !(t.on || t.tease)) return; if (document.hidden) { was = p.getPlayerState() === 1; p.pauseVideo(); } else if (was) p.playVideo(); });
    return t;
  })();

  /* ---------- share this bit ----------
     Every screen can become a picture. Only channel pictures and our own drawings go on it: YouTube's thumbnails can't be copied onto one, so those share the link instead. */
  const HERE = `${location.host.includes('vercel.app') ? 'braincook.vercel.app' : `${location.host}/cooked`}`, shareB = $('#share');
  let moment = null;
  const share = m => { moment = m; shareB.hidden = false; shareB.classList.add('new'); shareB.classList.remove('wig'); void shareB.offsetWidth; shareB.classList.add('wig'); };
  const pic = src => new Promise(y => { const i = new Image(); i.onload = () => y(i); i.onerror = () => y(null); i.src = src; });
  const svgPic = s => pic('data:image/svg+xml,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/<svg([^>]*)viewBox="0 0 (\d+) (\d+)"/, '<svg$1viewBox="0 0 $2 $3" width="$2" height="$3"')));
  const wrap = (c, t, max) => { const o = ['']; for (const w of t.split(/\s+/)) { const l = o[o.length - 1], n = l ? l + ' ' + w : w; if (c.measureText(n).width > max && l) o.push(w); else o[o.length - 1] = n; } return o; };
  const poster = async m => {
    await Promise.all(['80px Anton', '700 40px "DM Sans"'].map(f => document.fonts?.load?.(f).catch(() => {})));
    const cv = document.createElement('canvas'), c = cv.getContext('2d'), W = 1080, H = 1350, X = W / 2; cv.width = W; cv.height = H;
    c.fillStyle = m.bg || '#0fd850'; c.fillRect(0, 0, W, H); c.save(); c.translate(X, 560); for (let i = 0; i < 24; i += 2) { c.rotate(Math.PI / 12); c.fillStyle = '#ffffff1c'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 1300, 0, Math.PI / 24); c.fill(); } c.restore();
    c.textAlign = 'center'; c.lineJoin = 'round'; words(c, m.top.toUpperCase(), X, 128, 72, 940, '#fff', -.02, 'center'); let y = 175;
    const box = m.cv ? 510 : m.face ? 470 : 60;
    if (m.cv) { c.fillStyle = '#fff'; c.fillRect(64, y, 952, 545); c.drawImage(m.cv, 78, y + 14, 924, 520); }
    if (m.face) { const f = await pic(m.face), R = m.goat ? 175 : 215, cy = y + (m.goat ? 285 : 232); c.save(); c.beginPath(); c.arc(X, cy, R + 14, 0, 7); c.fillStyle = '#fff'; c.shadowColor = '#0006'; c.shadowBlur = 30; c.fill(); c.restore(); c.save(); c.beginPath(); c.arc(X, cy, R, 0, 7); c.clip(); if (f) c.drawImage(f, X - R, cy - R, R * 2, R * 2); c.restore(); if (m.goat) { const [h, b] = await Promise.all([svgPic(HORNS), svgPic(BEARD)]); if (h) c.drawImage(h, X - 230, cy - R - 165, 460, 199); if (b) c.drawImage(b, X - 62, cy + R - 38, 124, 112); } }
    y += box + (m.cv ? 60 : 30); const room = (m.rows ? 905 : m.line ? 1015 : 1180) - y; let z = m.cv || m.face ? 210 : 330, l; do { c.font = `${z}px Anton, Impact, sans-serif`; l = wrap(c, m.big.toUpperCase(), 930); z -= 6; } while ((l.length * z * 1.16 > room || l.some(t => c.measureText(t).width > 940)) && z > 40);
    y += (room - l.length * z * 1.16) / 2 + z; l.forEach((t, i) => { words(c, t, X, y + i * z * 1.16, z, 960, '#ffe500', -.015, 'center'); });
    if (m.rows) { c.fillStyle = '#0b0b0c'; c.beginPath(); c.roundRect ? c.roundRect(64, 925, W - 128, 292, 26) : c.rect(64, 925, W - 128, 292); c.fill(); m.rows.forEach(([a, b], i) => { const ty = 971 + i * 46; c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '700 33px "DM Sans", sans-serif'; c.fillText(a, 104, ty); c.textAlign = 'right'; c.fillStyle = '#ffe500'; c.font = '800 34px "DM Sans", sans-serif'; c.fillText(b, W - 104, ty, 500); }); c.textAlign = 'center'; }
    if (m.line) { let k = 42, q; do { c.font = `700 ${k}px "DM Sans", sans-serif`; q = wrap(c, m.line, 860); k -= 2; } while (q.length * k * 1.3 > 178 && k > 24); const h = q.length * k * 1.3 + 56, t = 1212 - h; c.fillStyle = '#fff'; c.beginPath(); c.roundRect ? c.roundRect(64, t, W - 128, h, 26) : c.rect(64, t, W - 128, h); c.fill(); c.fillStyle = '#0b0b0c'; q.forEach((x, i) => c.fillText(x, X, t + 28 + k + i * k * 1.3)); }
    c.fillStyle = '#0b0b0c'; c.fillRect(0, 1246, W, 104); c.fillStyle = '#ffe500'; c.font = '46px Anton, Impact, sans-serif'; c.textAlign = 'left'; c.fillText('BRAIN COOK', 64, 1316); c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '700 33px "DM Sans", sans-serif'; c.fillText(HERE, W - 64, 1312); return cv;
  };
  // The link remembers a score or a goat, from fixed lists, so whoever opens it gets heckled about it.
  const link = m => `https://${HERE}/${m.q ? '?' + m.q : ''}`;
  const send = async m => { S.snap();; if (await give(m.card || await poster(m), 'brain-cook.png', `${m.text} ${link(m)}`) === 'saved') { try { await navigator.clipboard.writeText(link(m)); told('saved!'); } catch { told('saved!'); } } };
  shareB.onclick = () => { if (moment) { tally('share'); send(moment); } };

  const told = t => { const l = $('span', shareB), w = l.textContent; l.textContent = t; setTimeout(() => { l.textContent = w; }, 2200); };

  const give = async (cv, name, text) => {
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob) return; const file = new File([blob], name, { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return 'sent'; } catch (e) { if (e.name === 'AbortError') return 'no'; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return 'saved';
  };


  /* ---------- your face, which never leaves your phone ---------- */
  const FW = 480, FH = 600; let mug = null; // the cropped photo, kept in memory only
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

  /* ---------- silly money. None of it is real, and the page says so ---------- */
  let money = 0, paid = -1; const pounds = n => '£' + (Number.isInteger(n) ? full(n) : n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const cash = (n, quiet) => {
    n = Math.round(n * 100) / 100; if (!n) return; money = Math.max(0, Math.round((money + n) * 100) / 100); $('#cash').textContent = pounds(money); if (quiet) return;
    const f = document.createElement('b'); f.className = `paid ${n < 0 ? 'bad' : ''}`; f.textContent = `${n < 0 ? '−' : '+'}${pounds(Math.abs(n))}`; document.body.append(f); setTimeout(() => f.remove(), 1500); if (n > 0) { setTimeout(S.till, 160); burst(['💸', '💵', '💰'], n > 99999 ? 26 : 8, bits.getBoundingClientRect().right - 90, bits.getBoundingClientRect().top + 60); }
  };

  /* ---------- slime ---------- */
  // Drops from the top of the screen and slides off the bottom. For losers.
  const DRIP = 'M0 0H400V520q-14 90-30 0v-60q-14-34-28 0v150q-18 60-36 0v-190q-12-30-24 0v90q-16 50-32 0v-60q-14-34-28 0v210q-20 64-40 0v-240q-12-30-24 0v80q-16 48-32 0v-100q-14-32-28 0v190q-18 58-36 0v-150q-14-32-28 0v60q-16 46-34 0Z';
  const gunge = () => { S.slime(); cash(-Math.ceil(money * .25)); if (calm) return; const d = document.createElement('div'); d.className = 'gunge'; d.innerHTML = `<svg viewBox="0 0 400 700" preserveAspectRatio="none" aria-hidden="true"><path d="${DRIP}" fill="#54e01b"/><path d="M24 30v300M150 20v210M262 40v330M345 10v240" stroke="#c6ff8a" stroke-width="11" stroke-linecap="round" opacity=".85"/></svg>`; document.body.append(d); setTimeout(() => d.remove(), 1500); };

  /* ---------- the show ---------- */
  let cur = null, leave = null, nextTo = null; const gone = el => cur !== el; const nextB = $('#next');
  const ready = (t = 'next') => { nextB.textContent = t; nextB.hidden = false; nextB.classList.add('ready'); if (paid !== at) { paid = at; cash(pick([.37, 4.5, 1, 20, 1e3, 25e3, 1e5, 25e4, 1e6])); } };
  const go = i => {
    leave?.(); leave = null; nextTo = null; moment = null; shareB.classList.remove('new', 'wig'); shareB.hidden = true; at = i;
    const [cls, bg, moves, make] = SHOW[i]; if (cls.includes('solo')) tv.rest(); else if (i) { tv.back(); tv.moved = i < 2; } if (i) dinner(Math.min(i, LAST + .001) >= LAST && i > LAST ? 1 : (i - 1) / LAST); const el = document.createElement('section'), old = $('.s'); cur = el; el.className = `s ${cls} ${calm ? '' : moves}`; if (bg) el.style.setProperty('--bg', bg);
    nextB.hidden = true; nextB.classList.remove('ready'); make(el); if (i && !cls.includes('solo') && !tv.moved) tv.next(); stage.append(el); fit(el); el.after_?.(); S.whoosh(); if (moves === 'punch') setTimeout(S.boom, 90); if (i) cook(4); nag(i); warn(i);
    if (cls === 'lvl') tally(`lvl${SHOW.slice(0, i + 1).filter(x => x[0] === 'lvl').length}`); else if (make === live) tally('live'); else if (make === end4) tally('finish');
    setTimeout(() => { old?.remove(); if (!gone(el)) el.show_?.(); }, calm ? 0 : 340);
  };
  const next = () => { if (nextTo) return nextTo(); if (at < SHOW.length - 1) go(at + 1); };
  // Once a game, next doesn't want to.
  let shy = false; nextB.onclick = () => { if (!shy && SHOW[at][3] === numbers) { shy = true; S.boing(); nextB.textContent = 'nope'; nextB.classList.remove('hop'); void nextB.offsetWidth; nextB.classList.add('hop'); setTimeout(() => { if (nextB.textContent === 'nope') nextB.textContent = 'ok next'; }, 700); return; } next(); };
  // Long words shrink rather than spill, and a screen that's too tall for the phone squashes up.
  const fit = el => {
    if (!el?.isConnected) return; el.classList.remove('tight', 'tighter');
    const titles = () => $$('.t,.duo b,.grid .th b', el).concat(el.classList.contains('duo') ? $$('.half b', el) : []).forEach(t => { t.style.fontSize = ''; let s = parseFloat(getComputedStyle(t).fontSize); while (t.scrollWidth > t.clientWidth + 1 && s > (t.closest('.th') ? 10 : 20)) t.style.fontSize = (s -= t.closest('.th') ? 1 : 2) + 'px'; });
    const tall = () => { const c = getComputedStyle(el), k = [...el.children].filter(x => x.offsetHeight && getComputedStyle(x).position !== 'absolute'); return k.reduce((a, x) => a + x.offsetHeight + parseFloat(getComputedStyle(x).marginTop) + parseFloat(getComputedStyle(x).marginBottom), 0) + (k.length - 1) * parseFloat(c.rowGap || 0) > el.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom) + 2; };
    titles(); if (!el.classList.contains('split')) for (const k of ['tight', 'tighter']) if (tall()) { el.classList.add(k); titles(); }
  };
  addEventListener('resize', () => fit($('.s:last-child')));
  let y0 = null, x0 = 0;
  addEventListener('pointerdown', e => { y0 = e.target.closest('[data-hold],input') ? null : e.clientY; x0 = e.clientX; });
  addEventListener('pointerup', e => { if (y0 !== null && y0 - e.clientY > 70 && Math.abs(e.clientX - x0) < 90 && !nextB.hidden) next(); y0 = null; });
  $('#snd').onclick = e => { if (at < 1) return $('.play')?.click(); loud = !loud; e.currentTarget.setAttribute('aria-pressed', loud); tv.mute(); if (loud) S.ding(); };
  // Lands on their channel with YouTube asking "subscribe?" where it can.
  const subscribe = (c, big) => `<a class="btn sub4 ${big || ''}" href="https://www.youtube.com/channel/${encodeURIComponent(c.id)}?sub_confirmation=1" target="_blank" rel="noopener"><svg viewBox="-100 -100 200 200" aria-hidden="true"><path d="M-84 52C-62 30-62 6-58-20C-52-60-30-80 0-80S52-60 58-20C62 6 62 30 84 52Z"/><circle cy="70" r="22"/></svg>subscribe</a>`;
  const T = t => `<h2 class="t">${t}</h2>`;
  const swap = (el, html) => { const t = $('.t', el); t.innerHTML = html; t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); fit(el); };
  const tile = (v, name, i = 0) => `<button class="th pop" type="button" style="animation-delay:${i * .05}s"><img src="${thumb(v.id)}" alt="${name ? '' : 'a thumbnail'}">${name ? `<b>${esc(name)}</b>` : ''}</button>`;

  /* a wall of the real thing, and one button */
  const WALL = ['T6IuTOAYS8k', 'CN1wxrCBnlI', '4SL8XgDkaX8', 'H33fk5Wcp20', '0e3GPea1Tyg', 'GGBO7rsdllA', 'Fiq9XMRr4jg', '5NxKNrfqUjs', 'Y3sj_v62dpc', 'zxYjTTXc-J8', 'a-iReT6fwVI', 'DPZzrlFCD_I', '41tkMAUJr8k', '1WEAJ-DFkHE', 'jxQi7525h4o', 'L3d0zGMym5c', 'ndsaoMFz9J4', 'lSSWH4NOdgE', 'erLbbextvlY', 'VO2VFCEv_Fg', 'P4gNS0Iiu0Q', 'hFZFjoX2cGg'];
  const door = el => {
    const q = new URLSearchParams(location.search), beat = +q.get('beat'), rival = WHO[q.get('goat')]?.[0], am = WHO[q.get('am')]?.[0], w = ['I1R5ATGbs5o', ...mix(WALL)], row = (a, r) => `<div class="row ${r ? 'back' : ''}"><div>${[...a, ...a].map(id => `<img src="${thumb(id)}" alt="">`).join('')}</div></div>`;
    el.innerHTML = `${row(w.slice(0, 6))}<div class="mid"><h1 class="t">brain <em>cook</em></h1><button class="play" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l6 5V4L7 9z" fill="currentColor"/><path d="M16 8.5q3 3.5 0 7M18.5 6q5.5 6 0 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>turn it up</button><p class="sub">${am ? `your mate is ${esc(am)}. who are you?` : beat > 0 && beat < 100 ? `your mate got ${Math.round(beat)}%` : rival ? `your mate says ${esc(rival)} is the goat` : 'get your own channel before dinner'}</p></div>${row(w.slice(6, 12), 1)}
      <p class="foot"><a href="https://www.youtube.com/" target="_blank" rel="noopener"><img src="https://developers.google.com/static/youtube/images/developed-with-youtube-lowercase-light.png" alt="developed with YouTube"></a><span>by leon diaper. <a href="/privacy.html">privacy</a></span></p>`;
    const b = $('.play', el), on = () => { b.classList.add('busy'); loading.then(() => { $('#hud').hidden = false; tv.label(); go(1); }).catch(() => { b.classList.remove('busy'); $('.sub', el).textContent = 'wifi’s cooked. try again'; loading = load(); loading.catch(() => {}); began = 0; }); };
    el.onclick = e => { if (!e.target.closest('a,.play')) b.click(); }; // a tap anywhere will do
    b.onclick = () => { if (began) return; began = Date.now(); tally('start'); tv.start(); wake(); boom(); on(); };
  };

  /* a screen split in two. Tap a side */
  const halves = (el, a, b) => { el.classList.add('split'); el.innerHTML = `${[a, b].map(x => `<button class="half" type="button" style="--c:${x.c}">${x.html}</button>`).join('')}<b class="vs">VS</b>`; return $$('.half', el); };
  // Two real videos, one on each side.
  const duo = (el, two, ask) => { el.className = 's'; const h = halves(el, ...two.map(([v, name], i) => ({ c: i ? '#1238ff' : '#ff1230', html: `<img src="${thumb(v.id)}" alt=""><b>${esc(name)}</b>` }))); el.classList.add('duo'); $('.vs', el).textContent = ask; fit(el); return h; };
  // Three chapters. Each says what it's about, then gets out of the way.
  const chapter = (n, words2) => el => { el.innerHTML = `<p class="lv pop">level ${n}</p>${T(words2)}`; S.riser(); const go2 = () => { if (!gone(el)) go(at + 1); }; const tm = setTimeout(go2, 1900); el.onclick = go2; setTimeout(() => { if (!gone(el)) boom(); }, 950); leave = () => clearTimeout(tm); };

  const who = el => {
    const W4 = [['kid', 'KID', '#ff9d00', 'HOMEWORK DONE?', ['🍕', '🛹', '🧃']], ['zoomer', 'ZOOMER', '#8b2bff', 'YOU’RE OLD NOW', ['💀', '🧋', '📱']], ['boomer', 'BOOMER PARENT', '#0fae3c', 'IT’S THE ON BUTTON', ['👓', '☕', '📺']], ['streamer', 'WANNABE STREAMER', '#ff2f92', 'HI CHAT', ['🎧', '🎮', '🔴']]]; el.classList.add('split', 'quad');
    el.innerHTML = `${W4.map(x => `<button class="half" type="button" style="--c:${x[2]}"><span class="t">${x[1]}</span></button>`).join('')}<b class="vs">who are you?</b>`;
    $$('.half', el).forEach((b, i) => b.onclick = () => { const x = W4[i]; if (me.role) return; me.role = x[0]; tally(`role:${x[0]}`); tag(...[['funny', 'weird'], ['loud', 'bad'], ['chill', 'good'], ['loud', 'money']][i]); el.classList.remove('quad'); el.innerHTML = `<div class="half pop" style="--c:${x[2]}"><span class="t">${x[3]}</span></div>`; fit(el); boom(); burst(x[4], 30); cook(2); ready(); share({ top: 'who are you?', big: x[1], line: x[3].toLowerCase(), bg: x[2], text: `apparently i’m a ${x[1].toLowerCase()}. what are you?` }); });
  };
  // Money falls. Grab it.
  const grab = el => {
    el.innerHTML = `${T('grab the <em>cash!</em>')}<p class="tot">£0</p><div class="rain" data-hold></div><p class="tiny">pretend money. sorry.</p>`; const rain = $('.rain', el), tot = $('.tot', el); let got = 0, tm, over;
    const drop = () => { const n = document.createElement('button'), gold = Math.random() < .1; n.type = 'button'; n.className = `note ${gold ? 'gold' : ''}`; n.setAttribute('aria-label', 'grab it'); n.innerHTML = `<span>${gold ? '£1M' : '£10K'}</span>`; n.style.cssText = `left:${2 + Math.random() * 68}%;animation-duration:${1.5 + Math.random() * 1.1}s;--r:${rand(50) - 25}deg`; n.addEventListener('pointerdown', e => { if (over) return; const v = gold ? 1e6 : 1e4; got += v; tot.textContent = pounds(got); gold ? (S.till(), boom()) : S.pop(); burst(['💵'], gold ? 16 : 3, e.clientX, e.clientY); n.remove(); }); n.onanimationend = () => n.remove(); rain.append(n); };
    el.show_ = () => { tm = setInterval(drop, 170); setTimeout(() => { if (gone(el)) return; over = true; clearInterval(tm); rain.remove(); $('.tiny', el).remove(); tot.remove(); swap(el, `<em>${pounds(got)}</em>`); got ? S.cheer() : S.womp(); paid = at; cash(got); tag(...(got > 15e4 ? ['money', 'money'] : ['chill'])); cook(3); ready(); share({ top: 'i grabbed', big: pounds(got), line: 'it’s pretend. i’m still not sharing.', bg: '#0fae3c', text: `i just grabbed ${pounds(got)}. it’s pretend. beat me:` }); }, 8000); }; leave = () => clearInterval(tm);
  };
  const goodbad = el => {
    const h = halves(el, { c: '#35c8ff', html: '<span class="emo">😇</span><span class="t">GOOD</span>' }, { c: '#2a0008', html: '<span class="emo">😈</span><span class="t">BAD</span>' }); let done;
    h.forEach((b, i) => b.onclick = () => { if (done) return; done = 1; b.classList.add('win'); h[1 - i].classList.add('lose'); $('.vs', el).remove(); $('.t', b).textContent = i ? 'KNEW IT' : 'LIAR'; tag(i ? 'bad' : 'good'); if (i) { boom(); burst(['😈', '🔥', '💀'], 26); cook(8); } else { S.good(); burst(['😇', '☁️', '✨'], 26); cook(-3); setTimeout(() => { if (!gone(el)) gunge(); }, 700); } ready(); share({ top: 'good or bad?', big: i ? 'bad. obviously' : 'i said good. i lied', bg: i ? '#8d0019' : '#1aa9e6', text: i ? 'good or bad? bad. obviously.' : 'good or bad? i said good. i got slimed.' }); });
  };
  // Tug of war. Mash your side.
  const mash = el => {
    const N = ['BOYS', 'GIRLS'], h = halves(el, { c: '#0a6bff', html: '<span class="t">BOYS</span>' }, { c: '#ff2fa0', html: '<span class="t">GIRLS</span>' }); let side = -1, p = .5, over, began2 = 0, tm; $('.vs', el).textContent = 'MASH!'; leave = () => clearInterval(tm);
    const draw = () => { h[0].style.flexGrow = p; h[1].style.flexGrow = 1 - p; };
    const end = i => { over = true; clearInterval(tm); h[i].classList.add('win'); h[1 - i].classList.add('lose'); $('.vs', el).remove(); $('.t', h[i]).innerHTML = `${N[i]}<br>WIN`; const won = i === side; cook(3); tag(won ? 'loud' : 'chill'); if (won) { boom(); S.horn(); burst(['🏆', '💪', '🔥'], 32); } else setTimeout(gunge, 250); ready(); share({ top: 'boys vs girls', big: `${N[i]} win`, line: won ? 'i did that. with my thumb.' : 'i got slimed.', bg: i ? '#ff2fa0' : '#0a6bff', text: `boys vs girls: ${N[i].toLowerCase()} win. come and change it:` }); };
    h.forEach((b, i) => b.addEventListener('pointerdown', e => { if (over) return; e.preventDefault(); if (side < 0) { side = i; began2 = performance.now(); tm = setInterval(() => { p += side ? .016 : -.016; draw(); if (p < .06 || p > .94) end(p > .5 ? 0 : 1); else if (performance.now() - began2 > 6500) end(p > .5 ? 0 : 1); }, 100); } if (i !== side) return; p += i ? -.036 : .036; draw(); S.pop(); burst([i ? '💖' : '💙'], 2, e.clientX, e.clientY); }));
  };
  // Covered in it. Wipe it off to see who's under there.
  const slime = el => {
    const c0 = pick(['mrbeast', 'ishowspeed', 'benazelart', 'markrober', 'dudeperfect', 'stokestwins', 'unspeakable', 'sidemen'].map(k => D[k]).filter(c => c && plays(c).length)); el.innerHTML = `${T('<em>SLIMED!</em>')}<div class="under">${face(c0)}</div>${T(esc(nm(c0)))}<canvas class="goo" data-hold></canvas><b class="wipe">wipe it off</b>`;
    const cv = $('.goo', el), c = cv.getContext('2d'); let W, H, y = 0, raf2, full2 = false, lx, ly, done, last = 0, cols, cells = new Set(); const R = 46;
    const paint2 = () => { c.clearRect(0, 0, W, H); const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#7dff2e'); g.addColorStop(1, '#23b80c'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); cols.forEach((k, i) => { const x = i * W / (cols.length - 1), h = Math.min(H + 90, y * k); if (!i) c.lineTo(0, h); else { const px = (i - 1) * W / (cols.length - 1), ph = Math.min(H + 90, y * cols[i - 1]); c.bezierCurveTo((px + x) / 2, ph, (px + x) / 2, h, x, h); } }); c.lineTo(W, 0); c.fill(); c.fillStyle = '#d8ffb0'; for (let i = 0; i < 16; i++) { const x = Math.abs(Math.sin(i * 12.99) * 437.5 % 1) * W, by = Math.abs(Math.sin(i * 78.23) * 197.3 % 1) * H; if (by < y * .7) { c.beginPath(); c.ellipse(x, by, 7 + i % 4 * 5, 12 + i % 3 * 9, .4, 0, 7); c.fill(); } } };
    const fall = () => { y += H / 26; paint2(); if (y * .72 < H + 60) raf2 = requestAnimationFrame(fall); else { full2 = true; $('.wipe', el).classList.add('on'); } };
    el.show_ = () => { W = cv.width = cv.clientWidth; H = cv.height = cv.clientHeight; cols = Array.from({ length: 9 }, () => .72 + Math.random() * .6); S.slime(); setTimeout(S.slime, 420); raf2 = requestAnimationFrame(fall); };
    cv.addEventListener('pointermove', e => {
      if (!full2 || done || (e.pointerType === 'mouse' && !e.buttons)) return; const x = e.offsetX, y1 = e.offsetY; c.globalCompositeOperation = 'destination-out'; c.lineWidth = R * 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(lx ?? x, ly ?? y1); c.lineTo(x, y1); c.stroke(); lx = x; ly = y1; $('.wipe', el).classList.remove('on');
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cells.add(`${Math.round((x + a * 28) / 30)},${Math.round((y1 + b * 28) / 30)}`); if (performance.now() - last > 130) { last = performance.now(); hiss(.12, { f: 500 + rand(500), vol: .4, q: 4 }); } if (cells.size > W * H / 900 * .42) clean();
    }); ['pointerup', 'pointerleave'].forEach(n => cv.addEventListener(n, () => { lx = ly = null; }));
    const clean = () => { if (done) return; done = true; cv.classList.add('off'); $('.wipe', el).remove(); tv.play(vid(c0), c0.key); S.good(); burst(['🟢', '🧼', '✨'], 30); cook(3); ready(); share({ top: 'i un-slimed', big: nm(c0), line: 'you’re welcome.', face: c0.avatar, bg: '#2fbf14', text: `i just wiped slime off ${nm(c0)}. you’re welcome.` }); };
    const bored = setTimeout(() => { if (!gone(el)) clean(); }, 15000); leave = () => { cancelAnimationFrame(raf2); clearTimeout(bored); };
  };

  /* a squishy. You know what's going to happen */
  const DOUGH = '<svg viewBox="0 0 300 250" aria-hidden="true"><path d="M150 22C168 6 184 20 178 38C246 52 290 112 284 170C280 220 226 238 150 238S20 220 16 170C10 112 54 52 122 38C116 20 132 6 150 22Z" fill="var(--sq,#ffd3e6)" stroke="#111" stroke-width="8" stroke-linejoin="round"/><path d="M122 38Q110 60 88 72M150 26V66M178 38Q190 60 212 72" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round" opacity=".35"/><ellipse cx="78" cy="112" rx="22" ry="12" fill="#fff" opacity=".8" transform="rotate(-35 78 112)"/><g class="eyes"><circle cx="104" cy="146" r="15" fill="#111"/><circle cx="196" cy="146" r="15" fill="#111"/><circle cx="109" cy="140" r="5" fill="#fff"/><circle cx="201" cy="140" r="5" fill="#fff"/></g><ellipse cx="72" cy="176" rx="17" ry="10" fill="#ff5f9e" opacity=".6"/><ellipse cx="228" cy="176" rx="17" ry="10" fill="#ff5f9e" opacity=".6"/><path class="gob" d="M132 168Q150 190 168 168" fill="none" stroke="#111" stroke-width="7" stroke-linecap="round"/><ellipse class="aah" cx="150" cy="182" rx="17" ry="21" fill="#7a1232" stroke="#111" stroke-width="6"/></svg>';
  const squish = el => {
    const SAY = ['squish it', 'again', 'again', 'it likes it', 'harder', 'careful', 'CAREFUL', 'it’s your last one', `${cast().pop[0]} said DON’T`], COL = ['#ffd3e6', '#d9c8ff', '#bfeaff', '#c9ffd2', '#fff2a8', '#ffcf9e', '#ffab9e', '#ff8a8a', '#ff5f5f']; let n = 0, done;
    el.innerHTML = `${T('don’t <em>pop it</em>')}<button class="dough" type="button" data-hold aria-label="squish it">${DOUGH}</button><p class="big">${SAY[0]}</p>`; const b = $('.dough', el), say = $('.big', el); const c = D.moriahelizabeth || D.salishmatter; if (c) tv.play(vid(c), c.key);
    const down = e => {
      if (done) return; e?.preventDefault?.(); n++; b.classList.remove('up'); void b.offsetWidth; b.classList.add('dn'); S.squeak(n); navigator.vibrate?.(12); setTimeout(up, 170);
      if (n >= SAY.length) return pop4(); say.textContent = SAY[n]; b.style.setProperty('--sq', COL[n]); b.style.setProperty('--g', 1 + n * .045);
    };
    const up = () => { b.classList.remove('dn'); b.classList.add('up'); };
    const pop4 = () => { done = true; b.classList.add('gone'); S.pop(); boom(); S.slime(); burst(['💦', '🫧', '🩷', '💥'], 40); cook(5); tag('weird', 'funny'); setTimeout(() => { if (gone(el)) return; swap(el, 'you <em>popped it</em>'); const [from, says] = cast().pop; say.outerHTML = `<p class="mum pop"><b>${from}</b>${says}</p>`; paid = at; cash(-12); S.msg(); fit(el); ready(); share({ top: 'i was told not to', big: 'i popped it', line: 'that was twelve pounds.', bg: '#ff5fb0', text: 'i popped the squishy. i was told not to. you try:' }); }, 700); };
    b.addEventListener('pointerdown', down); b.addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) down(e); });
  };

  /* an advert, from mum or whoever's paying. The skip button doesn't want to be pressed */
  const advert = el => {
    const NO = ['skip', 'nope', 'too slow', 'over here', 'lol', 'ok FINE'], [em, what] = pick(cast().ads); let n = 0, tm, left = 3;
    el.innerHTML = `<p class="who">an advert from ${cast().by}</p><div class="veg" aria-hidden="true">${em}</div>${T(`<em>${what}</em>`)}<button class="btn skip" type="button" disabled>skip in 3</button>`; const b = $('.skip', el);
    const go3 = [2, 1, 2, 3, 1, 0]; leave = () => clearInterval(tm); tm = setInterval(() => { left = go3.shift(); S.tick(); if (left) { b.textContent = `skip in ${left}`; if (left === 3) S.nope(); return; } clearInterval(tm); b.disabled = false; b.textContent = NO[0]; b.classList.add('run'); }, 650);
    const hop = e => { if (b.disabled || n >= NO.length - 1) return; e.preventDefault(); n++; b.textContent = NO[n]; pick([S.boing, S.quack, S.nope])(); cook(1); const w = el.clientWidth - b.offsetWidth - 28, h = el.clientHeight - b.offsetHeight - 90, last = n === NO.length - 1; b.style.left = last ? '50%' : 14 + Math.random() * w + 'px'; b.style.top = last ? '62%' : 64 + Math.random() * h + 'px'; b.classList.toggle('mid2', last); setTimeout(() => { b.dataset.ok = last ? 1 : ''; }, 200); };
    b.addEventListener('pointerdown', hop); b.onclick = e => { if (b.dataset.ok) { S.ding(); tag('bad'); go(at + 1); } else if (!e.detail) hop(e); };
  };

  /* tap the bigger one */
  const biggest = el => {
    const PAIRS = [['ishowspeed', 'dudeperfect'], ['pewdiepie', 'markrober'], ['sidemen', 'unspeakable'], ['benazelart', 'ishowspeed'], ['stokestwins', 'pewdiepie'], ['kaicenat', 'caseoh_'], ['markiplier', 'jordanmatter'], ['ksi', 'msrachel'], ['ludwig', 'jynxzi'], ['cocomelon', 'mrbeast']];
    const SAL = [['jordanmatter', 'ksi'], ['salishmatter', 'ludwig'], ['jordanmatter', 'sidemen'], ['salishmatter', 'moriahelizabeth']]; PAIRS.push(['ninja', 'kaicenat'], ['typicalgamer', 'jynxzi']);
    const seen = new Set(), rounds = []; for (const p of [...mix(SAL).slice(0, 1), ...mix(PAIRS)]) if (rounds.length < 3 && p.every(k => D[k] && !seen.has(k)) && D[p[0]].subs !== D[p[1]].subs) { p.forEach(k => seen.add(k)); rounds.push(mix(p).map(k => D[k])); }
    let r = 0, got = 0, busy;
    const show = () => {
      busy = false; const h = duo(el, rounds[r].map(c => [vid(c), nm(c)]), 'who’s bigger?');
      h.forEach((b, i) => b.onclick = async () => {
        if (busy) return; busy = true; const p = rounds[r], win = p[0].subs > p[1].subs ? 0 : 1, right = i === win; got += right; tag(right ? 'clever' : 'funny'); tv.play(vid(p[win]), p[win].key);
        h.forEach((x, j) => { x.classList.add(j === win ? 'yes' : 'no'); $('b', x).innerHTML = `${short(p[j].subs)}<small>subscribers</small>`; }); $('.vs', el).textContent = right ? 'YES!' : 'nope'; right ? (S.ding(), burst(['🔥', '👏', '✨'], 14)) : (S.nope(), gunge()); cook(right ? 4 : 0);
        await wait(2100); if (gone(el)) return; if (++r < rounds.length) return show(); const c = p[win]; boom(); el.className = 's vsy'; el.innerHTML = T(`<em>${got}</em> out of ${rounds.length}`); fit(el); if (got === rounds.length) S.horn(); ready();
        share({ top: 'who’s bigger on youtube?', big: `${got} out of ${rounds.length}`, face: c.avatar, bg: '#0a5cff', text: `i got ${got} out of ${rounds.length} on who’s bigger on youtube. bet you can’t.` });
      });
    };
    show();
  };

  /* numbers that don't fit */
  const numbers = el => {
    const list = ['mrbeast', 'jordanmatter', 'cocomelon', 'ishowspeed', 'benazelart', 'likenastyaofficial', 'sidemen', 'vladandniki', 'markrober', 'pewdiepie'].map(k => D[k]).filter(Boolean); let i = 0, tm;
    // Our own sums on their real figures. World: 8.3 billion (UN). UK: 69 million (ONS).
    const fact = c => { const w = c.views / 8.3e9; return w >= 1.5 ? `${full(w)} each. for everyone alive.` : `${full(Math.max(1, c.views / 69e6))} each. for the whole uk.`; };
    const show = () => {
      const c = list[i]; tv.play(vid(c), c.key); el.innerHTML = `<p class="who">${esc(nm(c))}</p><h2 class="huge" aria-label="${full(c.views)} views"></h2><p class="big">${fact(c)}</p><button class="btn big" type="button">another</button>`;
      const h = $('.huge', el), b = full(c.views).split(','), rows = []; for (let k = b.length; k > 0; k -= 2) rows.unshift(b.slice(Math.max(0, k - 2), k)); clearInterval(tm); let k = 0;
      const draw = () => { h.innerHTML = rows.map((r, a) => `<span>${r.map((x, j) => (calm || k > 9 + a * 6 ? x : [...x].map(() => rand(10)).join('')) + (a < rows.length - 1 || j < r.length - 1 ? ',' : '')).join('')}</span>`).join('') + '<i>views</i>'; };
      draw(); fit(el); tm = setInterval(() => { k++; draw(); S.tick(); if (calm || k > 10 + rows.length * 6) { clearInterval(tm); S.boom(); } }, 45);
      $('.btn', el).onclick = () => { S.scratch(); cook(2); i = (i + 1) % list.length; show(); }; ready();
      share({ top: `${nm(c)} on youtube`, big: `${full(c.views)} views`, line: fact(c), face: c.avatar, bg: '#ff0033', text: `${nm(c)} has ${full(c.views)} views on youtube. ${fact(c)}` });
    };
    show(); leave = () => clearInterval(tm);
  };

  /* the goat */
  const goat = el => {
    let deck = [], stars = ['mrbeast', 'ishowspeed', 'ksi', 'kaicenat', 'benazelart', 'sidemen', 'pewdiepie', 'markiplier', 'caseoh_', 'jynxzi', 'markrober', 'dantdm', 'ninja', 'typicalgamer', 'moriahelizabeth', 'jordanmatter', 'stokestwins', 'unspeakable', 'jacksepticeye', 'dudeperfect', 'ludwig', 'pokimane'].map(k => D[k]).filter(Boolean);
    el.innerHTML = `${T('tap the <em>goat</em>')}<div class="grid"></div><button class="btn big" type="button">who?</button>`;
    const deal = () => { if (deck.length < 4) { deck = mix(stars); const j = deck.findIndex(c => c.key === 'jordanmatter'); if (j > 3) [deck[1], deck[j]] = [deck[j], deck[1]]; } const six = deck.splice(0, 4); $('.grid', el).innerHTML = six.map((c, i) => tile(vid(c), nm(c), i)).join(''); $$('.th', el).forEach((b, i) => b.onclick = () => crown(six[i])); fit(el); };
    const crown = c => {
      me.goat = c; tally(`goat:${c.key}`); el.className = 's rays'; el.style.setProperty('--r1', '#ffe500'); el.style.setProperty('--r2', '#ff9d00'); el.innerHTML = `<div class="goat pop">${face(c)}${HORNS}${BEARD}</div>${T(esc(nm(c)))}${subscribe(c)}`; fit(el);
      S.horn(); setTimeout(S.goat, 950); burst(['🐐', '🏆', '👑'], 28); cook(4); ready(); tv.play(vid(c), c.key); share({ top: 'the goat. official.', big: nm(c), face: c.avatar, goat: 1, bg: '#ff9d00', q: `goat=${c.key}`, text: `${nm(c)} is the goat 🐐 argue with me.` });
    };
    $('.btn', el).onclick = () => { S.scratch(); deal(); }; deal();
  };

  /* would mum allow it */
  const mum = el => {
    const list = [pick(['salishmatter', 'jordanmatter', 'moriahelizabeth']), ...mix(['ishowspeed', 'caseoh_', 'jynxzi', 'cocomelon', 'benazelart', 'kaicenat', 'unspeakable', 'ksi', 'sidemen', 'ryansworld', 'blippi', 'ninja', 'typicalgamer', 'markiplier', 'stokestwins'])].map(k => D[k]).filter(c => c && plays(c).length).slice(0, 3); let i = 0, yes = 0, busy;
    const show = () => { busy = false; const c = list[i]; tv.play(vid(c), c.key); el.innerHTML = `${T(`would ${me.role === 'boomer' ? 'you' : 'mum'} <em>allow it?</em>`)}<p class="who">${esc(nm(c))}</p><div class="yn"><button class="no" type="button">NO</button><button class="ye" type="button">YES</button></div>`; fit(el); $('.no', el).onclick = () => vote(0); $('.ye', el).onclick = () => vote(1); };
    const vote = async on => {
      if (busy) return; busy = true; const c = list[i]; yes += on; tag(on ? 'good' : 'bad'); on ? S.ding() : S.scratch(); cook(2); $('.yn', el).outerHTML = `<p class="mum pop"><b>${me.role === 'boomer' ? 'you' : 'mum'}</b>${esc(WHO[c.key][1])}</p>`; S.msg(); fit(el); await wait(2100); if (gone(el)) return; if (++i < list.length) return show();
      swap(el, `${me.role === 'boomer' ? 'you' : 'mum'} said yes to <em>${yes}</em>`); yes ? S.good() : S.womp(); ready(); share({ top: `${me.role === 'boomer' ? 'me' : 'mum'} on ${nm(c)}`, big: WHO[c.key][1], face: c.avatar, bg: '#ff7a1a', text: `${me.role === 'boomer' ? 'me' : 'mum'} on ${nm(c)}: “${WHO[c.key][1]}”` });
    };
    show();
  };

  /* the weirdest thumbnail */
  const weird = el => {
    const a = every(); let pool = mix(WEIRD.map(id => a.find(v => v.id === id)).filter(Boolean)); if (pool.length < 4) pool = mix(a); const set = pool.slice(0, 4);
    el.innerHTML = `${T('tap the <em>weirdest</em>')}<div class="grid">${set.map((v, i) => tile(v, '', i)).join('')}</div>`; let done;
    $$('.th', el).forEach((b, i) => b.onclick = () => {
      if (done) return; done = 1; const v = set[i]; tv.play(v, v.c.key); b.insertAdjacentHTML('beforeend', RING); boom(); burst(['😳', '💀', '😂'], 18); cook(4); setTimeout(() => { if (gone(el)) return; el.innerHTML = `${T(`${short(v.views)} <em>views</em>`)}<p class="big">why.</p>`; fit(el); S.womp(); ready(); }, 1000);
      share({ top: 'weirdest on youtube', big: clip(v.title, 60), line: `${short(v.views)} views. why.`, face: v.c.avatar, bg: '#ff4b2e', text: `weirdest thing on youtube? ${watch(v.id)} pick yours:` });
    });
  };

  /* security. The video is a real one: Ben Azelart sneaking past people's security */
  const GUARD = { id: 'zZsI5nIlEdo', title: 'I Broke Into Famous YouTuber Houses!', dur: 1500 };
  const grass = el => {
    tv.play(GUARD, 'benazelart');
    el.innerHTML = `${T('touch <em>grass!</em>')}<p class="big">you’ve been on here ${clock(secs)}</p><div class="lawn" data-hold><canvas></canvas><b>rub it</b></div>`;
    const cv = $('canvas', el), c = cv.getContext('2d'); let blades = [], raf2, rubbed = 0, lx = null, done, H = 0, W = 0, last = 0;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); blades = Array.from({ length: Math.round(W / 1.9) }, () => ({ x: Math.random() * W, b: Math.random(), h: 44 + Math.random() * 66, l: 0, w: 6 + Math.random() * 6, c: `hsl(${112 + rand(26)} 78% ${27 + rand(20)}%)` })).sort((a, b) => a.b - b.b); };
    const draw = t => { c.clearRect(0, 0, W, H); c.fillStyle = '#0c8a35'; c.fillRect(0, 70, W, H); for (const g of blades) { g.l *= .94; const y = 82 + g.b * (H - 60), a = Math.sin(t / 700 + g.x / 40) * 5 + g.l; c.fillStyle = g.c; c.beginPath(); c.moveTo(g.x - g.w / 2, y); c.quadraticCurveTo(g.x + a * .3, y - g.h * .6, g.x + a, y - g.h + Math.abs(a) * .4); c.quadraticCurveTo(g.x + g.w / 2 + a * .3, y - g.h * .5, g.x + g.w / 2, y); c.fill(); } raf2 = requestAnimationFrame(draw); };
    el.after_ = () => { size(); raf2 = requestAnimationFrame(draw); }; el.show_ = () => { size(); S.nope(); };
    const lawn = $('.lawn', el);
    lawn.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && !e.buttons) return; const x = e.clientX - cv.getBoundingClientRect().left, d = lx === null ? 0 : x - lx; lx = x; for (const g of blades) if (Math.abs(g.x - x) < 50) g.l = clamp(g.l + d * 1.4, -50, 50);
      rubbed += Math.abs(d); if (performance.now() - last > 75 && Math.abs(d) > 2) { last = performance.now(); S.rustle(); } if (rubbed > 900) end(1);
    }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => lawn.addEventListener(n, () => { lx = null; }));
    const end = yes => { if (done) return; done = true; tag(...(yes ? ['chill', 'good'] : ['bad', 'game'])); $('.lawn b', el).textContent = yes ? 'aah' : 'fine'; if (yes) { S.good(); cook(-10); burst(['🌱', '🦋', '☀️', '🐛'], 24, bits.getBoundingClientRect().left + bits.clientWidth / 2, innerHeight * .8); swap(el, 'grass <em>touched</em>'); } ready(); share({ top: 'security made me', big: yes ? 'touch grass' : 'i refused to touch grass', line: 'on my phone. still counts.', bg: '#0fb344', text: 'i touched grass today. on my phone. it counts.' }); };
    const bored = setTimeout(() => { if (el.isConnected) end(0); }, 12000); leave = () => { cancelAnimationFrame(raf2); clearTimeout(bored); };
  };

  /* streamer bestie. Luck, not romance. It's only ever a bestie for kids, and a crush has grown-up creators and nobody else. */
  const bestie = el => {
    const word = me.role === 'kid' ? 'bestie' : 'crush';
    const P = mix(['mrbeast', 'ishowspeed', 'markrober', 'markiplier', 'jacksepticeye', 'dantdm', 'ksi', 'caseoh_', 'kaicenat', 'jynxzi', 'ludwig', 'pokimane', 'valkyrae', 'ninja', 'typicalgamer', 'moriahelizabeth', 'pewdiepie', 'benazelart', 'unspeakable', ...(me.role === 'kid' ? ['salishmatter', 'jordanmatter'] : [])].map(k => D[k]).filter(Boolean)); let i = 0, done;
    el.innerHTML = `${T(`your streamer <em>${word}</em>`)}<div class="spin">${face(P[0])}</div><button class="btn mega" type="button">stop!</button>`; const im = $('.spin img', el), tm = setInterval(() => { i = (i + 1) % P.length; im.src = P[i].avatar; S.tick(); }, 90); leave = () => clearInterval(tm);
    $('.btn', el).onclick = async () => {
      if (done) return; done = 1; clearInterval(tm); for (const w of [130, 190, 270, 380]) { i = (i + 1) % P.length; im.src = P[i].avatar; S.tick(); await wait(w); } if (gone(el)) return; const c = P[i]; me.crush = c;
      el.innerHTML = `<div class="spin sm pop">${face(c)}</div>${T(`<em>${esc(nm(c))}</em>`)}<p class="big">they don’t know yet</p>${subscribe(c)}`; fit(el); S.cheer(); S.ding(); burst(['💖', '🤝', '✨'], 28); cook(4); tv.play(vid(c), c.key); ready(); share({ top: `my streamer ${word}`, big: nm(c), line: 'they don’t know yet.', face: c.avatar, bg: '#ff4fa3', text: `my streamer ${word} is ${nm(c)}. they don’t know yet. who’s yours?` });
    };
  };

  /* your challenge */
  const PLACES = ['ikea', 'the big tesco', 'nan’s house', 'the school run', 'a bouncy castle', 'the downstairs loo', 'the car wash', 'a bath of beans', 'double maths', 'the trampoline'], PRIZES = ['£4.50', 'a meal deal', 'half a car', 'nothing', 'a nugget', 'the aux'];
  const dare = el => {
    el.innerHTML = `${T('what’s the <em>video?</em>')}<p class="reel"><small>last to leave</small><b>?</b><small>wins</small><b>?</b></p><button class="btn mega" type="button">spin</button>`; const [p, z] = $$('.reel b', el), b = $('.btn', el); let busy, tm; leave = () => clearInterval(tm);
    b.onclick = async () => { if (busy) return; busy = true; S.pop(); let a, c; tm = setInterval(() => { p.textContent = a || pick(PLACES); z.textContent = c || pick(PRIZES); S.tick(); }, 75); await wait(900); a = pick(PLACES); boom(); await wait(700); c = pick(PRIZES); clearInterval(tm); if (gone(el)) return; p.textContent = a; z.textContent = c; me.dare = { place: a, prize: c }; boom(); cook(3); busy = false; b.textContent = 'again'; b.className = 'btn big'; ready('film it'); fit(el); share({ top: 'my next video', big: `last to leave ${a} wins ${c}`, bg: '#ff9d00', text: `last to leave ${a} wins ${c}. who’s in?` }); };
  };

  /* your face, then one button that only goes one way */
  const booth = el => {
    let stream; const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; }; leave = stop;
    const GUIDE = `<svg viewBox="0 0 480 600" aria-hidden="true"><path fill-rule="evenodd" fill="#0fd850" fill-opacity=".9" d="M0 0H480V600H0ZM240 12C413 6 480 144 461 300C446 468 355 594 240 594S34 468 19 300C0 144 67 6 240 12Z"/><g fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="12 11" stroke-linecap="round"><circle cx="168" cy="252" r="46"/><circle cx="312" cy="252" r="46"/><ellipse cx="240" cy="432" rx="70" ry="52"/></g></svg>`;
    const start = note => {
      stop(); nextB.hidden = true; shareB.hidden = true; el.innerHTML = `${T(note || 'shocked <em>face!</em>')}<button class="cam" type="button" aria-label="open the camera"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 18h11l5-8h12l5 8h11v32H8z"/><circle cx="30" cy="33" r="10"/></svg></button><div class="lil"><button type="button" data-a="pic">use a photo</button><button type="button" data-a="egg">be an egg</button></div><p class="tiny">stays on your phone. under 13? ask a grown-up.</p><input type="file" accept="image/*" hidden>`;
      fit(el); $('.cam', el).onclick = camera; $('[data-a=egg]', el).onclick = () => { mug = egg(); S.pop(); edit(); }; const f = $('input', el); $('[data-a=pic]', el).onclick = () => f.click(); f.onchange = () => { if (f.files[0]) place(f.files[0]); };
    };
    const frame = (more, under) => { el.innerHTML = `${T('face in the <em>hole</em>')}<div class="booth" data-hold>${more}${GUIDE}</div>${under}`; fit(el); };
    const grab = (img, sx, sy, sw, sh, flip) => { const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const c = cv.getContext('2d', { willReadFrequently: true }); if (flip) { c.translate(FW, 0); c.scale(-1, 1); } c.drawImage(img, sx, sy, sw, sh, 0, 0, FW, FH); mug = cv; };
    const camera = async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); } catch { S.nope(); return start('camera said <em>no</em>'); } if (gone(el)) return stop();
      frame('<video autoplay playsinline muted></video>', '<button class="btn mega" type="button">snap</button>'); const v = $('video', el), shoot = $('.btn', el); v.srcObject = stream; v.play().catch(() => {});
      shoot.onclick = async () => {
        shoot.disabled = true; const n = document.createElement('div'); n.className = 'n'; $('.booth', el).append(n); for (const t of ['3', '2', '1']) { n.textContent = t; tone(660, .12, { vol: .2 }); await wait(620); if (!stream) return; } if (!v.videoWidth) return start('try <em>again</em>');
        const w = v.videoWidth, h = v.videoHeight, k = Math.min(w / FW, h / FH); grab(v, (w - FW * k) / 2, (h - FH * k) / 2, FW * k, FH * k, true); S.snap(); document.body.insertAdjacentHTML('beforeend', '<div class="flash"></div>'); setTimeout(() => $('.flash')?.remove(), 500); stop(); edit();
      };
    };
    const place = async file => {
      let img; try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { img = await new Promise((y, n) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); y(i); }; i.onerror = n; i.src = u; }).catch(() => null); } if (!img) { S.nope(); return start('try <em>another</em>'); }
      frame('<canvas></canvas>', '<input type="range" min="1" max="6" step=".02" value="1" aria-label="bigger or smaller"><button class="btn mega" type="button">that’s me</button>'); const cv = $('canvas', el), c = cv.getContext('2d'); cv.width = FW; cv.height = FH; const base = Math.max(FW / img.width, FH / img.height); let z = 1, x = 0, y = 0, p;
      const draw = () => { const w = img.width * base * z, h = img.height * base * z; x = clamp(x, -(w - FW) / 2, (w - FW) / 2); y = clamp(y, -(h - FH) / 2, (h - FH) / 2); c.drawImage(img, (FW - w) / 2 + x, (FH - h) / 2 + y, w, h); }; draw(); $('input', el).oninput = e => { const o = z; z = +e.target.value; x *= z / o; y *= z / o; draw(); };
      const b = $('.booth', el); b.onpointerdown = e => { p = [e.clientX, e.clientY]; b.setPointerCapture(e.pointerId); }; b.onpointermove = e => { if (!p) return; const k = FW / b.clientWidth; x += (e.clientX - p[0]) * k; y += (e.clientY - p[1]) * k; p = [e.clientX, e.clientY]; draw(); }; b.onpointerup = b.onpointercancel = () => { p = null; }; $('.btn', el).onclick = () => { grab(cv, 0, 0, FW, FH); S.snap(); edit(); };
    };
    const edit = async () => {
      stop(); level = 0; el.innerHTML = `${T('make it <em>worse</em>')}<canvas class="mine" role="img" aria-label="your thumbnail"></canvas><button class="btn mega r" type="button">worse</button><div class="lil"><button type="button" data-a="redo">new face</button></div>`; fit(el); await document.fonts?.load?.('80px Anton').catch(() => {});
      const cv = $('.mine', el), b = $('.btn', el), hits = [0, S.ding, S.pop, S.scratch, S.goat, S.till, S.pipe, S.horn], draw = () => { paint(card, level); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(card, 0, 0); if (level > 2) share({ top: 'my new video', big: level > 6 ? 'not clickbait' : 'gone wrong', cv: card, bg: '#ff1838', text: 'my new video just dropped. it’s not clickbait. make yours:' }); }; draw();
      b.onclick = () => { if (level >= 7) return S.nope(); level++; if (level === 7) tag('weird', 'money'); draw(); hits[level](); boom(); cook(2); cv.classList.remove('pop'); void cv.offsetWidth; cv.classList.add('pop'); b.textContent = ['', 'worse', 'WORSE', 'MORE', 'MORE!!', 'MOOORE', 'ONE MORE', 'perfect'][level]; if (level > 2) ready('go live'); if (level === 7) burst(['💥', '💰', '😱'], 30); }; $('[data-a=redo]', el).onclick = () => start();
    };
    start();
  };

  /* you're live: mash the buttons until mum comes in */
  const NAMES = ['toastlord', 'gary', 'nanswifi', 'beans', 'wetsock', 'big_kev', 'mildcheddar'], INKS = ['#ff7ac0', '#ffe500', '#46f08a', '#6fc3ff', '#ff9a4d', '#c9a2ff'];
  const live = el => {
    let n = 1, peak = 1, hits = 0, over; const timers = [], later = (ms, f) => timers.push(setTimeout(() => { if (!over) f(); }, ms)); if (!mug) mug = egg(); paint(card, Math.max(level, 1));
    el.innerHTML = `<div class="mytv"><canvas class="mine" role="img" aria-label="your stream"></canvas><p><b class="led">${YOURS}</b><span class="by"><b>you</b><small>your own channel</small></span><span class="n"><i></i><span>1 watching</span></span></p></div><div class="log" aria-hidden="true"></div><div class="pads">${[['boom', 'BOOM'], ['horn', 'HORN'], ['pipe', 'PIPE'], ['goat', 'GOAT']].map(([k, t]) => `<button type="button" data-s="${k}">${t}</button>`).join('')}</div>`;
    const cv = $('.mine', el); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(card, 0, 0); const log = $('.log', el), add = (t, who = pick(NAMES)) => { log.insertAdjacentHTML('beforeend', `<div><b style="color:${INKS[who.length % 6]}">${who}</b>${t}</div>`); while (log.children.length > 9) log.firstChild.remove(); };
    const seen = v => { n = v; peak = Math.max(peak, n); $('.n span', el).textContent = `${full(n)} watching`; }, RE = { boom: ['BOOM', 'i felt that'], horn: ['MY EARS', 'again'], pipe: ['who dropped that', 'PIPE'], goat: ['GOAT', '🐐🐐🐐'] };
    $$('[data-s]', el).forEach(b => b.onclick = () => { if (over) return; hits++; S[b.dataset.s](); if (b.dataset.s === 'boom') boom(); burst(['😂', '💀', '🔥', '😭'], 7, undefined, innerHeight * .5); add(pick(RE[b.dataset.s])); seen(n + 1 + rand(3 + hits)); cook(1); if (hits === 10) end(); });
    ['first', 'who is this', 'LETS GO'].forEach((t, i) => later(400 + i * 900, () => add(t))); const [them, ...say] = cast().live; later(3200, () => { add(say[0], them); seen(n + 1); }); later(6500, () => add(say[1], them)); later(10000, () => add(say[2], them)); later(14500, () => end());
    const end = async () => { if (over) return; over = true; dinner(1); if (hits > 9) tag('loud', 'loud', 'game'); S.knock(); await wait(900); if (!el.isConnected) return; S.scratch(); el.insertAdjacentHTML('beforeend', `<div class="door pop"><h2 class="t">${cast().end[0]}</h2><p class="big">${cast().end[1]}</p></div>`); fit(el); boom(); setTimeout(S.womp, 500); me.peak = peak; share({ top: 'i went live', big: `${full(peak)} viewers`, line: cast().end[2], cv: card, bg: '#ff1838', text: `i went live. ${full(peak)} viewers. ${cast().end[2]}` }); ready('who am i?'); }; leave = () => { over = true; timers.forEach(clearTimeout); };
  };

  /* the verdict */
  const ARE = { ishowspeed: ['loud bad loud', 'zero chill'], mrbeast: ['money money good', 'gives it all away'], markrober: ['clever good clever', 'secret genius'], kaicenat: ['loud funny money', 'never logs off'], ksi: ['funny loud funny', 'laughs at own jokes'], caseoh_: ['game loud funny', 'one more game'], jynxzi: ['loud game bad', 'shouts at nothing'],
    pokimane: ['good clever chill', 'has their life together'], markiplier: ['weird funny bad', 'scared of the dark'], pewdiepie: ['chill weird funny', 'retired. sort of'], benazelart: ['money weird bad', 'lives in a wall'], moriahelizabeth: ['weird good good', 'owns too many squishies'], ninja: ['game loud money', 'blue hair energy'], typicalgamer: ['game chill game', 'just one more round'], dantdm: ['chill good game', 'been here forever'], ludwig: ['clever weird clever', 'overthinks it'], valkyrae: ['bad clever game', 'definitely the impostor'], unspeakable: ['weird money weird', 'needs a hoover'] };
  const verdict = el => {
    const h = Math.round(heat); el.innerHTML = T('which streamer <em>are you?</em>'); S.riser(); setTimeout(S.roll, 500); paint(card, Math.max(level, 1));
    const key = mix(Object.keys(ARE).filter(k => D[k] && plays(D[k]).length)).map(k => [k, ARE[k][0].split(' ').reduce((a, t) => a + Math.min(3, me.t[t] || 0), 0) + Math.random() * 1.5]).sort((a, b) => b[1] - a[1])[0][0], c = D[key], why = ARE[key][1];
    me.am = c; me.why = why; me.key = key; tally(`am:${key}`);
    setTimeout(() => {
      if (gone(el)) return; el.className = 's rays'; el.style.setProperty('--r1', '#ffe500'); el.style.setProperty('--r2', '#ff9d00');
      el.innerHTML = `${T(`you’re <em>${esc(nm(c))}</em>`)}<p class="big">${why}</p>${subscribe(c)}`; fit(el); boom(); S.horn(); S.cheer(); burst(['👑', '🔥', '🎉', '💸'], 40); tv.play(vid(c), key); ready('the end'); share(final(h));
    }, calm ? 100 : 1900);
  };
  const final = h => ({ top: 'which streamer am i?', big: `i’m ${nm(me.am)}`, cv: card, bg: '#ff9d00', q: `am=${me.key}&beat=${h}`, text: `i’m ${nm(me.am)}. ${me.why}. which streamer are you?`,
    rows: [['brain cooked', `${h}%`], ['screen time', clock(secs)], ['won (not real)', pounds(money)], ['my goat', me.goat ? nm(me.goat) : 'too many'], ['my ' + (me.role === 'kid' ? 'bestie' : 'crush'), me.crush ? nm(me.crush) : 'a secret'], ['peak viewers', `${full(me.peak || 1)}, mostly ${cast().end[3]}`]] });
  /* the end: a card to show off, and the three things to do next */
  const end4 = el => {
    if (!me.am) { me.am = D.mrbeast || L[0]; me.why = 'gives it all away'; me.key = me.am.key; paint(card, Math.max(level, 1)); }
    const m = final(Math.round(heat)); nextB.hidden = true; $('#hud').hidden = true; leave = () => { $('#hud').hidden = false; };
    el.innerHTML = `<div class="hold"></div><button class="btn mega long" type="button">tell your fans</button><div class="btns2"><button class="btn w" type="button" data-a="save">save</button><button class="btn w" type="button" data-a="again">again</button></div>${subscribe(me.am, 'wide')}<p class="tiny">real numbers from youtube, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. made by leon diaper. <a href="/privacy.html">privacy</a></p>`;
    $('.sub4', el).lastChild.textContent = `subscribe to ${nm(me.am)}`; S.cheer(); burst(['👑', '🎉', '💸', '🍝'], 36);
    const made = poster(m).then(x => { m.card = x; if (gone(el)) return x; x.className = 'res pop'; x.setAttribute('role', 'img'); x.setAttribute('aria-label', `${m.big}. ${m.rows.map(q => q.join(': ')).join('. ')}`); $('.hold', el).append(x); fit(el); boom(); S.horn(); return x; });
    $('.mega', el).onclick = () => { tally('share'); send(m); }; $('[data-a=save]', el).onclick = async e => { const x = await made, b = e.target; tally('save'); S.snap(); if (matchMedia('(pointer:coarse)').matches) return send(m); const a = document.createElement('a'); a.href = x.toDataURL('image/png'); a.download = 'brain-cook.png'; a.click(); b.textContent = 'saved!'; };
    $('[data-a=again]', el).onclick = () => { tally('again'); me = { t: {} }; tv.fresh(); nagged = 0; warned = 0; secs = 0; shy = false; heat = 4; level = 0; money = 0; paid = -1; $('#cash').textContent = '£0'; go(1); };
  };

  /* The story: get your own channel before dinner. Who you are, meet the streamers, beat the challenges, go outside for a second, then it's your turn until mum walks in. */
  const SHOW = [['land', '#0b0b0c', '', door], ['', '', 'punch', who], ['', '', 'whip', goodbad],
    ['lvl', '#ff0033', 'punch', chapter(1, 'meet the <em>streamers</em>')], ['', '', 'slide', biggest], ['', '#ff0033', 'punch', numbers], ['', '#ff4b2e', 'whip', weird], ['set', '', 'slide', goat], ['', '#ff5fb0', 'whip', bestie], ['', '#ffb800', 'slide', mum],
    ['lvl', '#1238ff', 'punch', chapter(2, 'beat the <em>challenges</em>')], ['', '#8fd8ff', 'whip', squish], ['', '#ff9d00', 'slide', slime], ['', '', 'punch', mash], ['', '#fff', 'whip', advert], ['rays', '', 'punch', grab], ['', '#58b9ff', 'whip', grass],
    ['lvl', '#0fae3c', 'punch', chapter(3, 'channel <em>you</em>')], ['', '#ffd000', 'slide', dare], ['set solo', '', 'punch', booth], ['stream solo', '#16161a', 'slide', live], ['set', '', 'punch', verdict], ['set solo end', '', 'whip', end4]];
  /* somebody texts you all the way through. They can't be blocked, only answered */
  let nagged = 0, nagT;
  const hush = () => { clearTimeout(nagT); $$('.nag').forEach(x => x.remove()); };
  const nag = i => {
    hush(); if (nagged >= cast().texts.length || !NAGS.has(SHOW[i][3])) return;
    const drop = () => { const b = document.createElement('button'), k = $$('.nag').length; b.type = 'button'; b.className = 'nag'; b.style.setProperty('--k2', k); const [from, says, back, down] = cast().texts[nagged++]; b.innerHTML = `<b>${from}</b>${says}`; b.setAttribute('aria-label', `${from}: ${says}. answer`); document.body.append(b); S.msg(); navigator.vibrate?.([30, 40, 30]);
      b.onclick = e => { e.stopPropagation(); b.innerHTML = `<b>you</b>${back}`; b.classList.add('me2'); S.whoosh(); if (down) tv.hush(); cook(1); setTimeout(() => b.remove(), 1000); }; if (k < 1 && nagged < cast().texts.length) nagT = setTimeout(drop, 3800); };
    nagT = setTimeout(drop, 2400);
  };
  /* screen time. The time on it is real */
  const TIMES = ['⏳', '🥴', '👀']; let warned = 0, warnT;
  const warn = i => {
    clearTimeout(warnT); $('.warn')?.remove(); if (warned >= TIMES.length || !WARNS.has(SHOW[i][3])) return;
    warnT = setTimeout(() => {
      const e = TIMES[warned], why = cast().time[warned++], d = document.createElement('div'); d.className = 'warn'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'screen time');
      d.innerHTML = `<div class="pop"><span aria-hidden="true">${e}</span><h2>screen time</h2><b>${clock(secs)}</b><p>${why}</p><button class="btn mega" type="button">${cast().more}</button></div>`; document.body.append(d); S.nope(); setTimeout(S.nope, 260); navigator.vibrate?.([60, 50, 60]);
      const n = setInterval(() => { if (!d.isConnected) return clearInterval(n); $('b', d).textContent = clock(secs); }, 500); $('.btn', d).onclick = b => { b.currentTarget.textContent = 'FINE.'; S.boing(); cook(3); d.classList.add('off'); setTimeout(() => d.remove(), 380); };
    }, 900);
  };
  // Tapping nothing in particular still does something.
  stage.addEventListener('pointerdown', e => { if (e.target.closest('button,a,input,canvas,[data-hold]') || !began) return; pick([S.pop, S.quack, S.boing, S.squeak])(); burst([pick(['💀', '🧠', '🍳', '🐐', '🦆', '🚽', '🥔', '🤡'])], 3, e.clientX, e.clientY); });
  const NAGS = new Set([weird, bestie, mum, mash, grass]), WARNS = new Set([goat, squish, dare]);
  const LAST = SHOW.findIndex(x => x[3] === live);
  // For checking one screen at a time: /cooked?s=5
  const jump = +new URLSearchParams(location.search).get('s'); go(0);
  if (jump > 0 && jump < SHOW.length) loading.then(() => { began = Date.now(); $('#hud').hidden = false; go(jump); }).catch(() => {});
})();
