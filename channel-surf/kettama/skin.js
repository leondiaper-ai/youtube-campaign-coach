/**
 * KETTAMA's own Channel Surf. The site is Channel Surf (../surf.js); this is what makes it his: words, colours, noises and four rooms of its own.
 * A concept, not official. Every figure, title and comment is YouTube's, read when the page opens. What you confess stays on your phone.
 */
(() => {
  const OLD = '"Pirata One","Old English Text MT",serif', LOUD = 'Anton,Impact,"Arial Narrow Bold",sans-serif', INK = '#070405', BLOOD = '#e5121f', BONE = '#ece6da';
  const clean = s => s.split('|')[0].replace(/^kettama\s*[-–,&@x]*\s*/i, '').replace(/\s*\(.*?\)/g, '').replace(/\s*#\S+/g, '').trim();
  // Where there's only room for the name: who or where, without "live from" and the rest.
  const brief = s => clean(s).split(/\s+[-–]\s+/)[0];
  const mins = s => { const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m} min`; };
  // It's 3am when you walk in, so the length of a set is when you get home.
  const home = s => { const m = 180 + Math.round(s / 60); return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}am`; };
  let sin = null;

  /* What you did, and which of his videos you watch to make up for it. */
  const SINS = [
    ['filmed the whole set', /silo dublin/i, 'phone away. all of it.'],
    ['asked for a request', /comes and goes/i, 'three times. no skipping.'],
    ['left before the last tune', /yuma stage/i, 'right to the end this time.'],
    ['stood still at the front', /yosemite/i, 'arms up. whole thing.'],
    ['went home at midnight', /josh baker/i, 'no taxis till it’s done.'],
    ['said “never again”', /it gets better/i, 'see you next weekend.'],
  ];

  // Room 2: the view count, but you have to hold on for the drop.
  const drop = k => d => {
    const s = k.number(d), was = s.setup, str = k.full(d.channel.views);
    s.html = s.html.replace(/<h2>.*?<\/h2>/, '<h2><span>hold for the <em>drop.</em></span></h2>').replace('class="pill" type="button">show me another', 'class="hold" type="button">hold');
    s.setup = el => {
      // Channel Surf's own room does the sizes and the facts. It looks for .pill, so it gets one.
      const b = k.$('.hold', el); b.classList.add('pill'); was(el); b.classList.remove('pill'); b.hidden = false;
      const another = b.onclick, h = k.$('h2', el), fact = k.$('.fact', el), first = fact.textContent; let p = 0, on = false, done = false, last = 0, beat = 0;
      const put = n => { let t = k.full(Math.floor(n)); t = str.replace(/\d/g, '0').slice(0, str.length - t.length) + t; let i = 0; k.$$('.big span', el).forEach(x => { const l = x.textContent.length; x.textContent = t.slice(i, i + l); i += l; }); };
      put(0); fact.textContent = 'every view he’s ever had.';
      const tick = t => {
        if (done || !el.isConnected) return; const dt = Math.min(.05, (t - last) / 1000); last = t; p = Math.max(0, Math.min(1, p + dt * (on ? 1 / 2.8 : -1.3))); put(d.channel.views * p ** 2.6); b.style.setProperty('--p', p);
        if (on && t - beat > 420 - 340 * p) { beat = t; k.tone(90 + 500 * p * p, .07, 'square', .12); }
        if (p === 1) {
          done = true; put(d.channel.views); k.sfx.drop(); el.classList.add('boom'); navigator.vibrate?.([60, 80, 140]); h.innerHTML = '<span>views. <em>massive.</em></span>'; fact.textContent = first;
          b.className = 'pill'; b.textContent = 'show me another'; setTimeout(() => { b.onclick = another; }, 700); return;
        }
        if (on || p) requestAnimationFrame(tick);
      };
      b.onclick = null;
      const press = e => { if (done || on) return; e.preventDefault(); on = true; b.classList.add('on'); b.textContent = 'hold it'; last = performance.now(); try { b.setPointerCapture?.(e.pointerId); } catch { /* a keyboard */ } requestAnimationFrame(tick); };
      const lift = () => { if (!on || done) return; on = false; b.classList.remove('on'); b.textContent = 'don’t let go'; };
      b.addEventListener('pointerdown', press); ['pointerup', 'pointercancel', 'blur'].forEach(n => b.addEventListener(n, lift));
      b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') press(e); }); b.addEventListener('keyup', lift); b.addEventListener('contextmenu', e => e.preventDefault());
      return () => {};
    };
    return s;
  };

  // Room 5: his full sets, picked by when you'd get home.
  const sets = k => d => {
    const L = d.hits.filter(v => v.dur > 3000).sort((a, b) => a.dur - b.dur).slice(0, 4);
    return k.slide('full sets', '#2a0a3f', '#ff5fae', `
      <h2>it’s 3am. home by when?</h2>
      <div class="stage"><div class="nights">${L.map((v, i) => `<button type="button" data-i="${i}"><b>${home(v.dur)}</b><span>${k.esc(clean(v.title))}</span></button>`).join('')}</div></div>
      <p class="say" aria-live="polite">his full sets. pick a night.</p>`, el => {
      k.$$('.nights button', el).forEach((b, i) => { b.onclick = () => {
        const v = L[i]; k.$$('.nights button', el).forEach(x => x.classList.toggle('sel', x === b)); k.sfx.stamp();
        k.$('.say', el).innerHTML = `${mins(v.dur)}. ${k.short(v.views)} views. ${k.tv.on && v.embed !== false ? 'no sitting down.' : `<a href="${k.watch(v.id)}" target="_blank" rel="noopener">watch it${k.OUT}</a>`}`; if (k.tv.on) k.tv.play(v);
      }; });
    });
  };

  // Confession. What you say here goes on your card and nowhere else.
  const confess = k => d => k.slide('confession', 'var(--red)', 'var(--ink)', `
      <h2>confess. what did you do?</h2>
      <div class="stage"><div class="sins">${SINS.map((s, i) => `<button type="button" data-i="${i}">${s[0]}</button>`).join('')}</div><div class="penance" hidden></div></div>
      <p class="say" aria-live="polite">we won’t tell him.</p>`, el => {
    const list = k.$('.sins', el), pen = k.$('.penance', el), h = k.$('h2', el), say = k.$('.say', el);
    k.$$('button', list).forEach((b, i) => { b.onclick = () => {
      const [did, find, pay] = SINS[i], v = d.hits.find(x => find.test(x.title)) || [...d.hits].sort((a, c) => c.dur - a.dur)[0]; sin = { did, v };
      list.hidden = true; pen.hidden = false; h.textContent = 'your penance:'; k.sfx.bell(); el.classList.remove('boom'); void el.offsetWidth; el.classList.add('boom');
      pen.innerHTML = `<b>${k.esc(brief(v.title))}</b><strong>${mins(v.dur)}</strong><span>${pay}</span>`;
      say.innerHTML = `you’ll get a card of this to share. <button class="pill" type="button">i did worse</button>${k.tv.on ? '' : ` <a href="${k.watch(v.id)}" target="_blank" rel="noopener">watch it${k.OUT}</a>`}`;
      k.$('.pill', say).onclick = () => { list.hidden = false; pen.hidden = true; h.textContent = 'go on then. what else?'; say.textContent = 'we won’t tell him.'; k.sfx.pop(); };
      // However long the name, it stays between the telly and the line underneath.
      const name = k.$('b', pen), len = k.$('strong', pen), over = () => { const box = pen.getBoundingClientRect(); return pen.firstChild.getBoundingClientRect().top < box.top - 1 || pen.lastChild.getBoundingClientRect().bottom > box.bottom + 1; };
      for (let a = parseFloat(getComputedStyle(name).fontSize), b = parseFloat(getComputedStyle(len).fontSize), z = .95; z > .35 && over(); z -= .05) { name.style.fontSize = a * z + 'px'; len.style.fontSize = b * z + 'px'; }
      if (k.tv.on) k.tv.play(v);
    }; });
  });

  window.SKIN = {
    who: '@kettamag-town', name: 'Kettama', hello: 'it’s 3am. the crypt’s open.', enter: 'let me in',
    // Static, dark and light, written backwards (alpha, blue, green, red) because that's how a canvas stores it.
    snow: [0xff050407, 0xff1f12e5],
    face: OLD, heavy: 400, tall: 1.03, fonts: ['80px "Pirata One"', '40px Anton'],
    // Sets are named by where they were, not "full set". And a few comments have a go at the crowd: those stay on YouTube.
    tidy: d => {
      [...d.hits, d.last, d.first, ...d.trophies.map(t => t.video)].forEach(v => { if (v?.dur > 900) v.song = clean(v.title); });
      d.comments = d.comments.filter(c => !/influencer|deserv|barricade|drink|drunk/i.test(c.text)).sort((a, b) => b.likes - a.likes); return d;
    },
    // Each room, by its Channel Surf name: the colour of the wall, and of what's on it.
    look: {
      tonight: ['var(--red)', 'var(--ink)'], 'total views': ['var(--ink)', 'var(--red)'], 'guess the views': [BONE, INK], 'biggest videos': ['var(--ink)', BONE],
      'the awards': ['var(--ink)', BONE], 'time machine': ['#1c0306', BONE], 'what fans love': [BONE, INK], 'top shorts': [BONE, INK], 'latest video': ['#ff5fae', '#1c0420'],
      'fan comments': ['var(--ink)', BONE], vote: ['#2a0a3f', '#ff5fae'], 'dream video': ['#1c0306', BONE], 'share it': ['var(--ink)', BONE],
    },
    called: { 'time machine': 'back to the start', 'fan comments': 'the scriptures', vote: 'signed in blood', 'dream video': 'the summoning', 'share it': 'your round' },
    words: [
      [' made by leon diaper', ''],
      ['tonight’s artist', 'tonight, till late'], ['they make noises', 'they bite'], [/their (\d+) biggest videos\./, 'his $1 biggest.'], ['the top 5 on their channel. taller means more views.', 'tallest candle, most views.'],
      ['which has more views?', 'which one’s bigger?'], ['fancy a trip back in time?', 'back to the very start?'], ['take me back', 'dig it up'], ['to the oldest video on their channel.', 'the first video on his channel.'],
      [/their top (\d+) shorts\./, 'his top $1 shorts.'], ['what the fans say.', 'what the faithful say.'], ['dream up another', 'summon another'], ['dreaming…', 'chanting…'], ['real youtube comments. tap for another.', 'real youtube comments. tap for more, amen.'],
      ['circle what you want!', 'sign it in blood.'], [/dear kettama, can we have…/, 'dear Kettama, we want…'], ['dream up their next video.', 'summon his next video.'], ['>dream one up<', '>summon one<'], ['zzz…', 'candles lit…'],
      ['tap the button to dream up a video.', 'tap to summon a video.'], ['>share it<', '>make a mate confess<'], [/<button class="pill more".*?<\/button>/, '<button class="pill more" type="button" hidden></button>'],
    ],
    wishes: {
      live: ['more full sets', 'more full sets please'], like: ['more like it gets better', 'more like It Gets Better please'], back: ['pretty green eyes. again.', 'play Pretty Green Eyes again'], new: ['new tunes', 'new tunes please'],
      tour: ['a rave near me', 'come and play near me'], bts: ['more daft vlogs', 'more vlogs please'], shorts: ['more shorts', 'more shorts please'], wait: ['one more tune', 'one more tune'],
    },
    ideas: S => [
      ['live', 'a full set', () => 'in an actual crypt', 'candles only'], ['live', 'a b2b', () => 'with somebody’s nan', 'vinyl only'], ['remix', 'a remix', S('of'), 'way too fast'], ['making', 'the story', S('of'), 'from first kick to finished'],
      ['party', 'a watch party', () => 'for a full set', 'with him in the chat'], ['fans', 'a crowd video', S('for'), 'made from your clips'], ['reply', 'a video reply', () => 'to a fan’s comment', 'and it could be yours'], ['vlog', 'a vlog', () => 'back in galway', 'with his old mates'],
      ['react', 'a reaction', () => 'to your worst dancing', 'no mercy'], ['demo', 'the very first demo', S('of'), 'rough bits and all'], ['visual', 'a sunrise visualiser', S('for'), 'for the way home'],
    ],
    bits: [BLOOD, BONE, '#ff5fae', '#8c0911', '#fff'], neon: ['#ff2a37', BONE, '#ff5fae', '#c1121c', '#fff'], tunnel: ['#3b060b', '#16030a'], bubbles: [BONE, BLOOD, '#ff5fae', BONE], hearts: [BLOOD, '#a50b14', '#8c0911'], pen: '#b50d18', glitter: ['#d0101c', '#7a0a12', '#8c0911', '#e5121f'],
    // Blood splats where Channel Surf has hearts, and a quick signature in place of the one it draws by the name.
    mark: 'M0.49 -0.76Q0.49 -0.76 0.72 -0.72Q0.95 -0.68 1.01 -0.65Q1.08 -0.62 1.01 -0.59Q0.95 -0.57 0.71 -0.54Q0.48 -0.51 0.47 -0.49Q0.46 -0.46 0.56 -0.34Q0.66 -0.21 0.69 -0.16Q0.72 -0.11 0.66 -0.13Q0.61 -0.14 0.46 -0.20Q0.32 -0.26 0.33 -0.28Q0.35 -0.30 0.36 -0.21Q0.36 -0.13 0.36 -0.08Q0.37 -0.03 0.33 -0.06Q0.29 -0.09 0.22 -0.13Q0.15 -0.17 0.08 -0.16Q0.02 -0.15 -0.04 -0.05Q-0.11 0.05 -0.14 0.09Q-0.17 0.13 -0.18 0.08Q-0.19 0.03 -0.20 -0.09Q-0.22 -0.20 -0.23 -0.21Q-0.24 -0.21 -0.34 -0.16Q-0.45 -0.11 -0.50 -0.09Q-0.55 -0.06 -0.53 -0.11Q-0.51 -0.16 -0.46 -0.27Q-0.42 -0.38 -0.41 -0.37Q-0.41 -0.36 -0.49 -0.37Q-0.57 -0.38 -0.62 -0.38Q-0.67 -0.38 -0.64 -0.42Q-0.60 -0.45 -0.55 -0.52Q-0.50 -0.58 -0.50 -0.65Q-0.50 -0.71 -0.55 -0.78Q-0.60 -0.85 -0.64 -0.88Q-0.67 -0.91 -0.62 -0.91Q-0.58 -0.92 -0.49 -0.93Q-0.41 -0.94 -0.41 -0.94Q-0.41 -0.94 -0.48 -1.08Q-0.55 -1.22 -0.56 -1.28Q-0.58 -1.34 -0.53 -1.31Q-0.48 -1.28 -0.35 -1.19Q-0.22 -1.10 -0.22 -1.10Q-0.22 -1.10 -0.20 -1.22Q-0.18 -1.33 -0.17 -1.38Q-0.16 -1.43 -0.13 -1.39Q-0.10 -1.35 -0.04 -1.25Q0.02 -1.15 0.05 -1.15Q0.08 -1.14 0.16 -1.23Q0.24 -1.31 0.28 -1.35Q0.32 -1.38 0.32 -1.33Q0.32 -1.28 0.31 -1.16Q0.30 -1.05 0.34 -1.01Q0.38 -0.98 0.46 -0.97Q0.55 -0.97 0.59 -0.97Q0.64 -0.98 0.61 -0.94Q0.58 -0.90 0.53 -0.83Q0.49 -0.76 0.49 -0.76ZM0.87 -1.45a0.13 0.13 0 1 0 0.26 0a0.13 0.13 0 1 0 -0.26 0ZM-1.19 -0.1a0.11 0.11 0 1 0 0.22 0a0.11 0.11 0 1 0 -0.22 0ZM0.86 0.2a0.09 0.09 0 1 0 0.18 0a0.09 0.09 0 1 0 -0.18 0Z',
    sign: (t, x, y, z) => [x - 16 + t * 44, y + Math.sin(t * 24) * z * (1 - t * .55)],
    // What flies past on the way back: a coffin, a record, a bat, a candle, a skull.
    props: (rr, dot) => [
      c => { c.beginPath(); c.moveTo(-20, -56); c.lineTo(20, -56); c.lineTo(36, -26); c.lineTo(20, 56); c.lineTo(-20, 56); c.lineTo(-36, -26); c.closePath(); c.fillStyle = '#5c2a1c'; c.fill(); c.stroke(); c.fillStyle = BONE; c.fillRect(-4, -38, 8, 44); c.fillRect(-15, -26, 30, 8); },
      c => { dot(c, 0, 0, 48, '#1b1518'); dot(c, 0, 0, 34, '#1b1518'); dot(c, 0, 0, 17, BLOOD); dot(c, 0, 0, 4, BONE, 0); },
      c => { c.beginPath(); c.moveTo(0, -12); c.lineTo(8, -26); c.lineTo(14, -8); c.quadraticCurveTo(38, -34, 66, -20); c.quadraticCurveTo(50, -4, 52, 16); c.quadraticCurveTo(36, 4, 26, 20); c.quadraticCurveTo(14, 12, 0, 30); c.quadraticCurveTo(-14, 12, -26, 20); c.quadraticCurveTo(-36, 4, -52, 16); c.quadraticCurveTo(-50, -4, -66, -20); c.quadraticCurveTo(-38, -34, -14, -8); c.lineTo(-8, -26); c.closePath(); c.fillStyle = '#ff5fae'; c.fill(); c.stroke(); },
      c => { rr(c, -15, -18, 30, 70, 5, BONE); c.beginPath(); c.moveTo(0, -62); c.quadraticCurveTo(20, -36, 0, -22); c.quadraticCurveTo(-20, -36, 0, -62); c.fillStyle = '#ffb347'; c.fill(); c.stroke(); },
      c => { dot(c, 0, -10, 40, BONE); rr(c, -22, 18, 44, 26, 6, BONE); dot(c, -15, -8, 11, INK, 0); dot(c, 15, -8, 11, INK, 0); c.beginPath(); c.moveTo(0, 4); c.lineTo(-6, 15); c.lineTo(6, 15); c.fillStyle = INK; c.fill(); },
    ],
    // Minor key, and a kick drum where Channel Surf has a fuzz of static.
    scale: [147, 165, 175, 220, 233, 294, 330, 349, 440, 466],
    noises: (tone, hiss) => ({
      zap: () => { tone(150, .3, 'sine', .9, 0, 40); hiss(.08, 2600, .1); }, good: () => [220, 262, 330, 440].forEach((f, i) => tone(f, .2, 'sawtooth', .08, i * .08)), pop: () => tone(140, .12, 'sine', .6, 0, 55),
      bell: () => [196, 470, 764].forEach((f, i) => tone(f, 1.9 - i * .45, 'sine', .34 / (i + 1))), drop: () => { [0, .43, .86, 1.29].forEach(t => { tone(160, .32, 'sine', 1, t, 38); hiss(.05, 7000, .14, t + .215); }); tone(700, .6, 'sawtooth', .14, 0, 45); },
      on: () => { [196, 470, 764].forEach((f, i) => tone(f, 1.9 - i * .45, 'sine', .3 / (i + 1))); tone(150, .35, 'sine', .9, .1, 38); },
    }),
    // His own rooms go in among Channel Surf's.
    rooms: (line, k) => line.flatMap(f => (f.name === 'number' ? [drop(k)] : f.name === 'awards' ? [f] : f.name === 'skyline' ? [f, sets(k)] : f.name === 'talk' ? [f, confess(k)] : [f])),
    invite: () => `${sin ? `i ${sin.did}.` : 'i confess nothing.'} what did you do? https://channel-surf.vercel.app/kettama`,
    alt: 'your confession, on a pint of stout',
    // A pint: his name in the head, what you did in the black. Nobody's brand: no name, no harp.
    card(c) {
      const s = sin || { did: 'confess nothing', v: null }, put = (t, y, max, size, face, col) => { do c.font = `${size}px ${face}`; while (c.measureText(t).width > max && (size -= 4) > 24); c.fillStyle = col; c.fillText(t, 540, y); };
      if ('letterSpacing' in c) c.letterSpacing = '0px'; c.textAlign = 'center'; c.lineJoin = 'round'; c.clearRect(0, 0, 1080, 1350);
      const glass = k => { c.beginPath(); c.moveTo(178 + k, 96); c.bezierCurveTo(150 + k, 260, 118 + k, 400, 150 + k, 560); c.bezierCurveTo(190 + k, 770, 262 + k, 950, 282 + k, 1240); c.quadraticCurveTo(284 + k, 1312 - k, 350, 1312 - k); c.lineTo(730, 1312 - k); c.quadraticCurveTo(796 - k, 1312 - k, 798 - k, 1240); c.bezierCurveTo(818 - k, 950, 890 - k, 770, 930 - k, 560); c.bezierCurveTo(962 - k, 400, 930 - k, 260, 902 - k, 96); };
      // the glass, then the drink inside it
      glass(0); c.closePath(); c.fillStyle = '#3a1518'; c.fill();
      c.save(); glass(20); c.closePath(); c.clip();
      let g = c.createLinearGradient(0, 420, 0, 1290); g.addColorStop(0, '#6b3a22'); g.addColorStop(.09, '#2a0d0c'); g.addColorStop(.3, '#0d0506'); g.addColorStop(1, '#070304'); c.fillStyle = g; c.fillRect(0, 0, 1080, 1350);
      // still settling
      for (let i = 0; i < 420; i++) { const y = 440 + Math.random() ** 2.4 * 420; c.globalAlpha = .34 * (1 - (y - 440) / 440); c.fillStyle = '#e9c79a'; c.beginPath(); c.arc(130 + Math.random() * 820, y, 1 + Math.random() * 3, 0, 7); c.fill(); } c.globalAlpha = 1;
      g = c.createLinearGradient(0, 70, 0, 450); g.addColorStop(0, '#fff6e2'); g.addColorStop(1, '#e8d5b0'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(1080, 0); c.lineTo(1080, 436); for (let x = 1080; x >= 0; x -= 60) c.quadraticCurveTo(x - 30, 436 + (x % 120 ? 20 : 6), x - 60, 438); c.closePath(); c.fill(); c.restore();
      // the head stands proud of the rim
      c.beginPath(); c.moveTo(180, 108); c.bezierCurveTo(230, 34, 850, 34, 900, 108); c.bezierCurveTo(850, 142, 230, 142, 180, 108); c.fillStyle = '#fff6e2'; c.fill();
      glass(0); c.lineWidth = 9; c.strokeStyle = BONE; c.stroke();
      c.lineWidth = 16; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.moveTo(182, 500); c.bezierCurveTo(205, 720, 290, 930, 312, 1180); c.stroke();
      put('Kettama', 366, 660, 250, OLD, INK); put('I CONFESS', 556, 600, 58, LOUD, BONE);
      c.fillStyle = BLOOD; c.beginPath(); c.moveTo(66, 604); c.lineTo(1014, 590); c.lineTo(1022, 738); c.lineTo(58, 748); c.fill(); put(`I ${s.did}`.toUpperCase(), 706, 880, 94, LOUD, '#fff');
      put('MY PENANCE', 832, 560, 42, LOUD, '#b9aca2'); put(s.v ? brief(s.v.title) : 'Liar.', 944, 530, 118, OLD, BONE); put(s.v ? mins(s.v.dur).toUpperCase() : 'ALL OF IT', 1048, 500, 84, LOUD, BLOOD);
      put('WHAT DID YOU DO?', 1156, 440, 48, LOUD, BONE); put('channel-surf.vercel.app/kettama', 1210, 440, 30, LOUD, '#b9aca2');
    },
    // Sent to a friend, the pint needs something behind it: see-through pictures turn up on black or white depending on the app.
    framed(cv) {
      const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const c = o.getContext('2d'), g = c.createRadialGradient(540, 620, 60, 540, 620, 900);
      g.addColorStop(0, '#c4101b'); g.addColorStop(1, '#1c0306'); c.fillStyle = g; c.fillRect(0, 0, o.width, o.height); c.drawImage(cv, 43, 54, 994, 1242); return o;
    },
  };
})();
