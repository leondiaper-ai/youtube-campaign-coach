/* channel surf: one YouTube channel, one screen at a time. Data comes from /api/surf. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  /* One artist's own version is this same site in different clothes: a folder with a page, a skin.css and a skin.js that sets window.SKIN.
     It can change the words, the colours, the lettering and the noises, and add or swap rooms. With no skin, nothing here does anything. */
  const SKIN = window.SKIN || null, FACE = SKIN?.face || '"Bricolage Grotesque","Arial Narrow",Arial,sans-serif', HEAVY = SKIN?.heavy || 800;
  // Somebody looking at a draft isn't a fan voting.
  const DRAFT = !!SKIN && location.host !== 'channel-surf.vercel.app';
  const worded = html => (SKIN?.words || []).reduce((h, [a, b]) => h.replace(a, b), html);
  const rand = n => Math.floor(Math.random() * n);
  const pick = a => a[rand(a.length)];
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const full = n => Math.round(n).toLocaleString('en-GB');
  const short = n => {
    for (const [v, u] of [[1e9, 'bn'], [1e6, 'm'], [1e3, 'k']]) if (n >= v * .9995) { const x = n / v; return (x >= 99.95 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, '')) + u; }
    return String(Math.round(n));
  };
  const plural = (n, w) => `${full(n)} ${w}${n === 1 ? '' : 's'}`;
  const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
  // How many people visit, finish and share. Each is counted once a visit, with nothing about who. See api/seen.js.
  const cameFrom = (() => {
    const ref = document.referrer, ua = navigator.userAgent;
    if (/LinkedInApp/i.test(ua) || /linkedin\.|lnkd\.in/i.test(ref)) return 'linkedin';
    if (/Twitter/i.test(ua) || /\/\/(t\.co|([\w-]+\.)?(x|twitter)\.com|com\.twitter\.android)(\/|$)/i.test(ref)) return 'x';
    if (/whatsapp/i.test(ref)) return 'whatsapp';
    if (/\/\/([\w-]+\.)*(google|bing|duckduckgo|ecosia)\./i.test(ref)) return 'search';
    return ref && !ref.startsWith(location.origin) ? 'other' : 'none';
  })();
  const counted = new Set();
  const tally = what => {
    if (SKIN || counted.has(what) || navigator.webdriver) return;
    counted.add(what);
    fetch('/api/seen', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what, from: cameFrom }) }).catch(() => {});
  };
  // Lands on the channel with YouTube asking "subscribe?" where it can. On some phones it only opens the channel.
  const join = id => `https://www.youtube.com/channel/${encodeURIComponent(id)}?sub_confirmation=1`;
  // Drawn, because an iPhone turns the arrow character into a blue emoji.
  const OUT = ' <svg class="out" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19L19 5M8 5h11v11"/></svg>';
  const watch = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  const PLAY = '<svg class="go" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="30"/><path d="M23 17l22 13-22 13z"/></svg>';
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

  /* ---------- moving pictures ---------- */
  // YouTube makes three extra stills for every video. Flicking through them brings a thumbnail to life.
  const still = id => `<img alt="" data-v="${esc(id)}" src="${thumb(id)}">`;
  const press = v => `<button class="press" type="button" aria-label="play ${esc(v.title)}">${still(v.id)}${PLAY}</button>`;
  const reels = new Map();
  const frames = id => {
    if (reels.has(id)) return reels.get(id);
    const list = [thumb(id)]; reels.set(id, list);
    [1, 2, 3].forEach(n => { const im = new Image(); im.onload = () => { if (im.naturalWidth > 120) list.push(im.src); }; im.src = `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hq${n}.jpg`; });
    return list;
  };
  let beatNo = 0;
  if (!calm) setInterval(() => {
    if (document.hidden || !slides[cur]) return;
    beatNo++;
    $$('img[data-v]', slides[cur].el).forEach((im, i) => { const f = frames(im.dataset.v); if (f.length > 1) im.src = f[(beatNo + i) % f.length]; });
  }, 620);
  // The real thing, in YouTube's own player. One at a time, and never with anything on top of it.
  let playing = null;
  const stopVideo = () => { if (playing) { const p = playing; playing = null; p.box.innerHTML = p.was; p.box.classList.remove('playing'); p.after?.(); } };
  const playVideo = (box, v, after) => {
    stopVideo();
    if (tv.wont(v)) { open(watch(v.id), '_blank', 'noopener'); return; }
    playing = { box, was: box.innerHTML, after };
    box.classList.add('playing');
    box.innerHTML = `<iframe title="youtube video" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?autoplay=1&playsinline=1&rel=0${loud ? '' : '&mute=1'}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
  };

  /* ---------- the telly: their real videos, playing as you surf ----------
     YouTube asks for its player to stay visible, uncovered and at least 200px square, with one playing at a time.
     So it sits in the corner of every channel rather than running hidden behind them. */
  const root = document.documentElement;
  const tv = (() => {
    const el = $('#tv'), t = { on: false, unlocked: false, now: null, nudge: false };
    let p, list = [], bad = 0, nudged = 0, timer, api, settle = null, back = null;
    const blocked = new Set(), free = v => v.embed !== false && !blocked.has(v.id);
    t.wont = v => !free(v);
    const getApi = () => api ||= new Promise((ok, no) => {
      window.onYouTubeIframeAPIReady = ok;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.append(s);
      setTimeout(no, 5000);
    });
    const state = () => p?.getPlayerState?.() ?? -1;
    // Put away means quiet, whatever was still loading or about to start again.
    const parked = () => el.className === 'away';
    t.near = () => t.on && !parked();
    const check = () => { clearTimeout(timer); t.nudge = false; timer = setTimeout(() => { if (t.on && !parked() && ![1, 3].includes(state())) { t.nudge = true; label(); } }, 2600); };
    const events = {
      onStateChange: e => {
        if (parked()) { if (e.data === 1) p.pauseVideo(); return; }
        if (e.data === 1) { t.unlocked = true; t.nudge = false; back = null; bad = 0; clearTimeout(timer); if (pending) launch(); label(); }
        if (e.data === 0) t.next();
        // Paused, but not by us (a call, a tab change, a stray tap): say how to get it going again.
        if (e.data === 2 && t.on && !pending) {
          // A pause straight after a tap on our own page is a sound effect cutting in, not the viewer. Carry on, once.
          if (performance.now() - tapped < 2500 && nudged !== tapped) { nudged = tapped; setTimeout(() => { if (!parked()) p.playVideo(); }, 250); }
          check();
        }
      },
      onAutoplayBlocked: () => { t.nudge = true; label(); },
      onError: e => {
        const v = t.now, b = back, no = [100, 101, 150].includes(e.data); back = null; // those three mean gone, or not allowed off youtube. Anything else is a hiccup.
        if (v && (no || settle)) blocked.add(v.id);
        if (settle) return settle(false);
        if (!t.on) return;
        if (parked()) { if (step()) p.cueVideoById(t.now.id); return; } // ready for next time, without playing
        // Asked for by name: never pass another song off as it. Say where it plays, and carry on with what was on.
        if (b) { t.now = b.v; load(b.v, b.at); if (no) { zap(); only(v, b.tell); } }
        else if ((!no && ++bad > 3) || !step()) t.off();
        else if (pending) p.cueVideoById(t.now.id);
        else load(t.now);
      },
    };
    const step = () => { const i = list.findIndex(v => v.id === t.now?.id); return t.now = [...list.slice(i + 1), ...list.slice(0, i + 1)].find(free) || null; };
    const load = (v, at = 0) => { p.loadVideoById(v.id, at); check(); label(); };
    let told = null;
    const untell = t.untell = () => { told?.remove(); told = null; };
    // It is the label's choice and nobody's fault, so make it a compliment, with a small cartoon to match. The link always says where to go.
    // Each is the line, the part of the drawing to show, and the drawing.
    const box = (x, y, k, face, more = '') => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#111" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M50 8L32-14M50 8L68-14" fill="none" stroke="#ff3b2f" stroke-width="6"/><rect y="8" width="100" height="80" rx="17" fill="#ff3b2f"/><rect x="12" y="20" width="76" height="48" rx="8" fill="#f6efe0"/><g fill="#111" stroke="none"><circle cx="24" cy="78" r="4"/><circle cx="38" cy="78" r="4"/></g>${face}${more}</g>`;
    const eyes = '<g fill="#111" stroke="none"><circle cx="38" cy="38" r="5"/><circle cx="62" cy="38" r="5"/></g>';
    const flash = (x, y, k, d) => `<path class="gtwk" style="--d:${d}s" transform="translate(${x} ${y}) scale(${k})" d="M0-16L4-4L16 0L4 4L0 16L-4 4L-16 0L-4-4Z" fill="#fff" stroke="#111" stroke-width="2.5"/>`;
    const GAGS = [
      // sunglasses, a red carpet and the press
      [s => `${s} is too famous for our little telly.`, '76 16 168 168', () => `<path d="M112 200L136 142H184L208 200Z" fill="#ff3b2f" stroke="#111" stroke-width="5"/>${box(105, 40, 1.1, '', '<path d="M22 33H78M26 33q0 17 11 17t11-17M52 33q0 17 11 17t11-17" fill="#111"/><path d="M42 59q8 5 16 0" fill="none"/>')}${flash(96, 52, 1.1, 0)}${flash(228, 44, 1.2, .5)}${flash(224, 104, .7, .9)}`],
      // our telly, dressed for the occasion
      [s => `our telly’s not posh enough for ${s}.`, '71 4 178 178', () => box(102, 62, 1.16, eyes, '<g class="gtip"><path d="M28 6V-34H72V6Z" fill="#111"/><path d="M28-6H72" stroke="#ffb81f" stroke-width="7"/><path d="M16 7H84" stroke-width="9"/></g><circle cx="62" cy="38" r="12" fill="none" stroke="#ffb81f" stroke-width="4"/><path d="M73 44q10 14 4 30" fill="none" stroke="#ffb81f" stroke-width="3"/><path d="M50 53q-8-8-18 1q9 7 18 2q9 5 18-2q-10-9-18-1Z" fill="#111" stroke="none"/><path d="M50 92L30 82V102ZM50 92L70 82V102Z" fill="#2546ff"/>')],
      // the star's own door
      [s => `${s} has its own dressing room.`, '63 2 194 194', t => `<path d="M0 186H320" stroke="#111" stroke-width="5"/><g stroke="#111" stroke-width="5" stroke-linejoin="round"><rect x="92" y="10" width="136" height="176" rx="6" fill="#f6efe0"/><rect x="104" y="22" width="112" height="164" fill="#ff3b2f"/><path class="gtwk" style="--d:0s" d="M160 32l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3Z" fill="#ffb81f"/><rect x="112" y="102" width="96" height="30" rx="5" fill="#f6efe0"/><circle cx="202" cy="150" r="6" fill="#ffb81f"/></g><text x="160" y="122" text-anchor="middle" font-size="15" textLength="${t.length > 9 ? 84 : ''}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text><path d="M108 186H212" stroke="#fff3b0" stroke-width="6"/>`],
      // it does not fit
      [s => `${s} is too big for this screen.`, '64 0 192 192', t => `${box(82, 34, 1.56, '')}<text x="160" y="112" text-anchor="middle" textLength="186" lengthAdjust="spacingAndGlyphs" font-size="${Math.max(42, Math.min(92, Math.round(400 / t.split(' ')[0].length)))}" stroke="#fff" stroke-width="10" paint-order="stroke" stroke-linejoin="round">${esc(t.split(' ')[0])}</text>`],
      // a very polite letter
      [s => `${s} sent its apologies.`, '64 6 192 192', t => `<g stroke="#111" stroke-width="5" stroke-linejoin="round"><path d="M70 92L160 26L250 92V188H70Z" fill="#e2d6bb"/><g class="gpop"><rect x="88" y="16" width="144" height="130" rx="5" fill="#fff"/><g stroke="none" text-anchor="middle"><text x="160" y="58" font-size="30">so sorry!</text><text x="160" y="82" font-size="${Math.min(16, 230 / (t.length + 8)).toFixed(1)}">love, ${esc(t)} x</text></g></g><path d="M70 92L160 146L250 92V188H70Z" fill="#f6efe0"/><path d="M70 188L138 133M250 188L182 133" fill="none"/><path d="M160 162c-22-16-14-30-4-28q4 1 4 6q0-5 4-6c10-2 18 12-4 28Z" fill="#ff3b2f"/></g>`],
    ];
    let gags = [];
    const only = (v, tell) => setTimeout(() => {
      if (tell) return tell();
      const on = slides[cur]?.el; if (!on) return;
      untell(); if (!gags.length) gags = mix(GAGS);
      const [line, view, art] = gags.pop(), name = v.song.toLowerCase().replace(/\s*[([].*$/, '').replace(/[.!]+$/, '') || v.song.toLowerCase();
      told = document.createElement('div'); told.className = 'gag'; told.setAttribute('role', 'status');
      told.innerHTML = `<svg viewBox="${view}" aria-hidden="true">${art(clip(name, 18))}</svg><p>${esc(line(`“${clip(name, 24)}”`))} you can still <a href="${watch(v.id)}" target="_blank" rel="noopener">watch on youtube${OUT}</a></p>`;
      on.append(told);
    }, 60);
    // Some labels, Vevo above all, only let their videos play on YouTube itself. There is no way to ask first, so each one is
    // cued before anyone sees it, and the telly opens on the first that will play.
    const settled = () => new Promise(ok => { const wait = setTimeout(() => settle(true), 900); settle = fine => { clearTimeout(wait); settle = null; ok(fine); }; });
    t.load = async d => {
      const seen = new Set(), tunes = [...d.hits, ...d.love.rows.map(r => r.best)], ends = performance.now() + 9000;
      const each = vs => vs.filter(v => free(v) && !seen.has(v.song) && seen.add(v.song));
      list = each(tunes); const main = list; list = [...list, ...each(d.shorts?.top || [])];
      t.on = false; back = null;
      if (!list.length || innerHeight < 600) return false;
      t.now = list[0];
      try {
        await getApi();
        el.hidden = false; el.className = 'away';
        if (!p) {
          await new Promise((ok, no) => {
            const made = new YT.Player('tvp', { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: t.now.id, playerVars: { playsinline: 1, rel: 0, controls: 0, disablekb: 1, fs: 0, origin: location.origin }, events: { ...events, onReady: () => { p = made; ok(); } } });
            setTimeout(no, 6000);
          });
        } else p.cueVideoById(t.now.id);
        while (blocked.has(t.now.id) || !await settled()) { if (performance.now() > ends || !step()) throw new Error('nothing will play'); p.cueVideoById(t.now.id); }
        if (main.includes(t.now)) list = main;
        t.on = true;
      } catch { el.hidden = true; }
      return t.on;
    };
    const spot = r => { ['left', 'top', 'width', 'height'].forEach(k => { el.style[k] = r ? r[k] + 'px' : ''; }); };
    t.inGlass = () => { el.hidden = false; el.className = ''; spot($('.glass').getBoundingClientRect()); };
    t.dock = () => { share(true); el.hidden = false; root.classList.add('tunes'); el.className = 'dock'; spot(null); };
    t.away = () => { root.classList.remove('tunes'); el.className = 'away'; spot(null); share(false); clearTimeout(timer); p?.pauseVideo?.(); };
    t.off = () => { t.on = false; share(false); t.away(); el.hidden = true; slides.forEach(s => s.fit?.()); if (pending) standby(pending); label(); };
    t.live = () => t.on && [1, 3].includes(state());
    t.start = () => { if (t.on) { p.playVideo(); check(); } };
    // tell: how this screen breaks the news that a video will not play, if not with a cartoon.
    t.play = (v, tell) => {
      if (!free(v)) { only(v, tell); return; }
      untell();
      back = t.now && t.now.id !== v.id && free(t.now) ? { v: t.now, at: p.getCurrentTime?.() || 0, tell } : null;
      t.now = v; load(v);
    };
    t.next = () => { back = null; if (step()) load(t.now); };
    t.mute = m => { if (p) m ? p.mute() : p.unMute(); };
    let was = false;
    document.addEventListener('visibilitychange', () => { if (!t.on) return; if (document.hidden) { was = state() === 1; if (was) p.pauseVideo(); } else if (was && !parked()) { p.playVideo(); check(); } });
    return t;
  })();

  /* ---------- how much room there really is ---------- */
  const room = document.createElement('div'); room.className = 'room'; document.body.append(room);
  const measure = () => {
    const s = getComputedStyle(room), h = room.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    if (h > 0) root.style.setProperty('--v', h / 100 + 'px');
  };
  measure(); addEventListener('resize', measure);

  /* ---------- sound, all made on the spot ---------- */
  let ac, out, loud = true, justWoke = false;
  // An iPhone that has been locked, or gone to another app, can come back with our effects silent while still calling them 'running'.
  // Nothing wakes them after that, so start again with the next tap.
  let heard = 0, heardAt = 0;
  const drop = () => { const old = ac; ac = null; old?.close?.().catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
  const wake = () => {
    const now = performance.now();
    if (now - heardAt > 500) { if (ac?.state === 'running' && ac.currentTime === heard) drop(); heard = ac?.currentTime ?? -1; heardAt = now; }
    if (!ac) {
      // An iPhone on silent mutes website sound unless the page says it is playing media.
      if (navigator.audioSession) share(tv.near());
      else if (/iP(hone|ad|od)/.test(navigator.userAgent)) hush ||= new Audio(silence());
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A(); out = ac.createGain(); out.gain.value = .85;
      // Loud enough for a phone speaker, with a limiter so nothing distorts.
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .12;
      out.connect(lim).connect(ac.destination);
      ac.addEventListener('statechange', woken);
    }
    if (hush?.paused && loud && !tv.near()) { hush.loop = true; hush.play().catch(() => {}); }
    if (ac.state !== 'running') ac.resume().then(woken).catch(() => {});
    woken();
  };
  let awake = false, hush = null;
  // iPhones on silent mute our effects unless the page asks for 'playback'. But that mode is exclusive, and can stop the video.
  // So while the telly is out, 'auto' lets the video set the mode for both. Do not switch between songs: that stops the next one. Never 'ambient': the silent switch mutes it.
  const share = mix => { hush?.pause(); if (navigator.audioSession) { try { navigator.audioSession.type = mix ? 'auto' : 'playback'; } catch { /* not supported */ } } };
  let tapped = 0;
  addEventListener('pointerup', () => { tapped = performance.now(); }, true);
  // Older iPhones have no setting for it, but a silent looping track has the same effect.
  const silence = () => {
    const n = 8000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
    for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  };
  const woken = () => {
    if (awake || !ac || ac.state !== 'running') return;
    awake = true; justWoke = true; setTimeout(() => { justWoke = false; }, 500);
    label(); sfx.on();
  };
  // iPhones only allow sound from the end of a tap, so listen for that as well as the start.
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(e => addEventListener(e, wake, true));
  const ready = () => loud && ac && ac.state === 'running' && !playing;
  const under = () => (tv.near() ? .4 : 1);
  const tone = (f, len = .15, type = 'square', vol = .2, at = 0, slide = 0) => {
    if (!ready()) return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(vol * under(), t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
  };
  let noiseBuf;
  const hiss = (len = .12, freq = 3000, vol = .25, at = 0, type = 'highpass') => {
    if (!ready()) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ac.currentTime + at, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol * under(), t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    n.connect(f).connect(g).connect(out); n.start(t, Math.random() * .5, len + .02);
  };
  const scale = SKIN?.scale || [262, 294, 330, 392, 440, 523, 587, 659, 784, 880];
  const sfx = {
    on: () => { hiss(.35, 900, .3); tone(180, .5, 'triangle', .35, 0, 900); tone(1047, .3, 'square', .1, .42); },
    tick: () => tone(700, .05, 'square', .08),
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'square', .13, i * .07)),
    nope: () => { tone(330, .16, 'triangle', .3); tone(262, .26, 'triangle', .3, .14); },
    zap: () => hiss(.13, 1400, .16),
    stamp: () => { tone(170, .13, 'sine', .9, 0, 60); hiss(.05, 1200, .35, 0, 'bandpass'); },
    pop: () => tone(260, .09, 'sine', .4, 0, 760),
  };

  if (SKIN?.noises) Object.assign(sfx, SKIN.noises(tone, hiss));

  /* ---------- telly static ---------- */
  /* Tape: takes a flat picture and plays it back like a worn VHS on curved glass. Colour smears and lags, lines wobble, a dark bar rolls down.
     Only ever for our own static and title cards. Never put it over a video: YouTube's rules say nothing goes on top of their player. */
  /* eslint-disable */
  function tape(c){var g=c.getContext('webgl',{alpha:false,antialias:false});if(!g)return null;
  var F='precision highp float;uniform sampler2D m;uniform vec2 r;uniform float t,f,snow,roll,cv,ln;varying vec2 u;'+
  'float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}'+
  'float n1(float x){float i=floor(x);float k=x-i;k=k*k*(3.-2.*k);return mix(h(vec2(i,7.)),h(vec2(i+1.,7.)),k);}'+
  'float hx(float x,float l){float i=floor(x),k=x-i;k=k*k*(3.-2.*k);return mix(h(vec2(i,l)),h(vec2(i+1.,l)),k);}'+
  'vec3 yc(vec3 c){return vec3(dot(c,vec3(.299,.587,.114)),dot(c,vec3(.596,-.274,-.322)),dot(c,vec3(.211,-.523,.312)));}'+
  'vec3 rg(vec3 c){return vec3(c.x+.956*c.y+.621*c.z,c.x-.272*c.y-.647*c.z,c.x-1.106*c.y+1.703*c.z);}'+
  'void main(){vec2 p=u*2.-1.;p*=1.+cv*vec2(p.y*p.y,p.x*p.x)*vec2(.75,1.);vec2 q=p*.5+.5;'+
  'vec2 e=abs(p);float ed=pow(pow(e.x,9.)+pow(e.y,9.),1./9.);float gl=cv>0.?smoothstep(1.,1.-5./r.y,ed):1.;'+
  'float L=floor(q.y*ln),fr=mod(f,997.);'+
  /* sideways: every line a hair out, a slow bend, a tear that travels, and the ragged bottom edge */
  'float y=fract(q.y+roll),x=q.x;x+=(h(vec2(L,fr))-.5)*(.0035+.03*snow);x+=sin(q.y*5.+t*1.1)*.0022+sin(q.y*23.-t*2.3)*.0008;'+
  'float tp=fract(t*.055)*1.5-.25,tr=exp(-pow((q.y-tp)*26.,2.));x+=tr*(.005+.012*h(vec2(L,fr+3.)));float hs=smoothstep(.955,1.,q.y);x+=hs*(.03+.07*h(vec2(floor(L*.5),fr)));'+
  /* sharp-ish brightness with a ghost edge, colour that is wide, soft and late */
  'float a=.0032;vec3 c0=yc(texture2D(m,vec2(x,y)).rgb);float Y=c0.x*.4+yc(texture2D(m,vec2(x-a,y)).rgb).x*.3+yc(texture2D(m,vec2(x+a,y)).rgb).x*.3;Y+=.28*(Y-yc(texture2D(m,vec2(x-.014,y)).rgb).x);'+
  'vec2 C=vec2(0.);for(int i=0;i<7;i++){C+=yc(texture2D(m,vec2(x-.010-float(i-3)*.0075,y+.004)).rgb).yz;}C/=7.;C*=1.08;'+
  'float gr=hx(q.x*ln*1.7,L+fr*1.7)-.5,gs=h(vec2(floor(q.x*ln*.3),L*1.3+fr*2.1))-.5;Y+=gr*.12+gs*.04;C+=vec2(h(vec2(floor(q.x*22.),floor(L*.25)+fr))-.5,h(vec2(floor(q.x*22.)+9.,floor(L*.25)+fr))-.5)*.05;'+
  'Y+=tr*.10*h(vec2(floor(q.x*60.),L+fr))+hs*.45*h(vec2(floor(q.x*40.),L+fr));float dk=h(vec2(L*1.9,fr+11.));if(dk>.9965){float s0=h(vec2(L,fr+5.));Y+=.7*smoothstep(s0+.16,s0,q.x)*step(s0,q.x);}'+
  /* no signal */
  'float s1=hx(q.x*ln*1.9,L+fr*3.1),s2=hx(q.x*ln*.55+.5,L+fr*5.3),S=mix(s1,s2,.36);S=smoothstep(.20,.86,S);S*=.82+.36*n1(q.y*4.+t*5.);vec3 no=vec3(S*.70,(s2-.5)*.09-.015,(s1-.5)*.07);'+
  'float k=clamp(snow*(1.+.5*(n1(q.y*7.-t*9.)-.5)),0.,1.);vec3 o=mix(vec3(Y,C),no,k);o=rg(o);'+
  /* the glass */
  'o=o*.90+vec3(.030,.040,.038);float bar=fract(q.y-t*.085);o*=1.-.24*smoothstep(.0,.10,bar)*smoothstep(.34,.12,bar);'+
  'float sc=.5+.5*cos(q.y*ln*6.28318);o*=mix(1.,.62+.50*sc,.62);float tri=mod(gl_FragCoord.x,3.);o*=vec3(tri<1.?1.06:.96,tri>=1.&&tri<2.?1.06:.96,tri>=2.?1.06:.96);'+
  'o*=1.+(h(vec2(fr,1.))-.5)*.05+.018*sin(t*47.);o*=1.-.34*pow(length(p*vec2(.72,.78)),3.2)*step(.001,cv);o+=cv*.32*smoothstep(.75,.0,length((p-vec2(-.55,-.72))*vec2(.9,1.7)))*vec3(.9,1.,1.);'+
  'gl_FragColor=vec4(clamp(o,0.,1.)*gl+vec3(.022)*(1.-gl),1.);}';
  function sh(k,s){var o=g.createShader(k);g.shaderSource(o,s);g.compileShader(o);return o}
  var P=g.createProgram();g.attachShader(P,sh(g.VERTEX_SHADER,'attribute vec2 p;varying vec2 u;void main(){u=vec2(p.x,-p.y)*.5+.5;gl_Position=vec4(p,0.,1.);}'));g.attachShader(P,sh(g.FRAGMENT_SHADER,F));g.linkProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))return null;g.useProgram(P);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);var l=g.getAttribLocation(P,'p');g.enableVertexAttribArray(l);g.vertexAttribPointer(l,2,g.FLOAT,false,0,0);
  g.bindTexture(g.TEXTURE_2D,g.createTexture());[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]].forEach(function(q){g.texParameteri(g.TEXTURE_2D,q[0],q[1])});
  var u={};['r','t','f','snow','roll','cv','ln'].forEach(function(n){u[n]=g.getUniformLocation(P,n)});var fr=0;
  return function(src,ms,o){if(g.isContextLost())return;if(src.fresh){src.fresh=false;g.texImage2D(g.TEXTURE_2D,0,g.RGB,g.RGB,g.UNSIGNED_BYTE,src)}g.viewport(0,0,c.width,c.height);g.uniform2f(u.r,c.width,c.height);g.uniform1f(u.t,ms/1000%600);g.uniform1f(u.f,fr++%997);g.uniform1f(u.snow,o.snow);g.uniform1f(u.roll,o.roll);g.uniform1f(u.cv,o.curve);g.uniform1f(u.ln,o.lines);g.drawArrays(g.TRIANGLES,0,3)}}
  function nameCard(c,bg,ink,big,small){var x=c.getContext('2d'),W=c.width,H=c.height,G='"Bricolage Grotesque","Arial Narrow",Arial,sans-serif',w=big.split(' '),best=null;x.fillStyle=bg;x.fillRect(0,0,W,H);x.fillStyle=ink;x.textAlign='center';x.textBaseline='alphabetic';
  for(var m=0;m<1<<Math.min(w.length-1,4);m++){var L=[w[0]];for(var i=1;i<w.length;i++){if(m>>(i-1)&1)L.push(w[i]);else L[L.length-1]+=' '+w[i]}x.font='condensed 800 100px '+G;var mw=Math.max.apply(0,L.map(function(s){return x.measureText(s).width})),z=Math.min(W*.80/mw*100,H*(small?.60:.74)/(L.length*.86),H*.34);if(!best||z>best[0]+1)best=[z,L]}
  var z=best[0],L=best[1],sm=small?H*.085:0,h=L.length*z*.86+(small?sm*1.7:0),y=(H-h)/2;if(small){x.font='condensed 800 '+sm+'px '+G;x.fillText(small,W/2,y+sm*.8);y+=sm*1.7}x.font='condensed 800 '+z+'px '+G;L.forEach(function(s,i){x.fillText(s,W/2,y+z*.70+i*z*.86)});c.fresh=true}
  /* eslint-enable */
  // A skin keeps its own static. So does any phone without WebGL.
  const reel = SKIN ? null : document.createElement('canvas'), glass = reel && document.createElement('canvas'), vcr = reel && tape(glass);
  const CURVE = .085, INKS = ['#c9f53a', '#b9a0ff', '#ffb81f', '#ff9fce'];
  if (vcr) { reel.width = 480; reel.height = 384; glass.id = 'tape'; glass.setAttribute('aria-hidden', 'true'); $('.glass').prepend(glass); }
  // 'flick' is between channels, 'wait' is looking for one, 'card' is the name it lands on, '' is off.
  const deck = {
    mode: '', at: 0, raf: 0, last: 0, n: 0,
    put(mode, big = '', small = '') {
      if (!vcr) return;
      if (mode !== this.mode) this.at = performance.now();
      this.mode = mode; $('#form').classList.toggle('taped', !!mode);
      if (!mode) return;
      nameCard(reel, '#111', mode === 'flick' ? INKS[this.n++ % 4] : mode === 'wait' ? '#f6efe0' : '#c9f53a', big, small);
      if (calm) this.draw(0); else if (!this.raf) this.raf = requestAnimationFrame(t => this.run(t));
    },
    run(ms) {
      this.raf = 0;
      if (!this.mode || $('#intro').hidden) return;
      this.raf = requestAnimationFrame(t => this.run(t));
      if (ms - this.last >= 38) { this.last = ms; this.draw(ms); }
    },
    draw(ms) {
      const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(glass.clientWidth * d), h = Math.round(glass.clientHeight * d);
      if (!w) return;
      if (glass.width !== w || glass.height !== h) { glass.width = w; glass.height = h; reel.fresh = true; }
      const a = (ms - this.at) / 1000, card = this.mode === 'card';
      vcr(reel, ms, {
        snow: calm ? 0 : card ? .72 * Math.exp(-a * 5.5) : this.mode === 'flick' ? .8 : .3,
        roll: calm || this.mode === 'wait' ? 0 : card ? .16 * Math.exp(-a * 7) * Math.cos(a * 15) : (ms / 1000 * 2.1) % 1,
        curve: CURVE, lines: Math.max(96, Math.min(170, Math.round(h / d / 2.1))),
      });
    },
  };
  const snow = (cv, light) => {
    const c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height), px = new Uint32Array(im.data.buffer);
    for (let i = 0; i < px.length; i++) { const v = Math.random() < .5 ? 17 : light; px[i] = SKIN?.snow ? SKIN.snow[+(v > 17)] : 0xff000000 | v << 16 | v << 8 | v; }
    c.putImageData(im, 0, 0);
  };
  // Between screens: a burst of the same static, over in a third of a second. It sits under the little telly, so the video stays clear.
  // Drawn off screen and copied over: with the bar on top of it, a WebGL canvas can lose a strip along its top edge.
  const blank = vcr && document.createElement('canvas'), mist = vcr && document.createElement('canvas'), fog = vcr && tape(mist);
  if (fog) { blank.width = blank.height = 2; blank.fresh = true; $('#zap').classList.add('real'); }
  let burst = 0;
  const zap = () => {
    if (calm) return;
    const z = $('#zap');
    if (fog) {
      cancelAnimationFrame(burst);
      const w = innerWidth, h = innerHeight; if (z.width !== w || z.height !== h) { z.width = mist.width = w; z.height = mist.height = h; }
      let from = 0, drawn = 0;
      const go = ms => {
        from ||= ms; const a = (ms - from) / 340;
        if (a >= 1) { z.style.opacity = 0; return; }
        if (ms - drawn >= 30) { drawn = ms; fog(blank, ms, { snow: 1, roll: 0, curve: 0, lines: Math.max(120, Math.round(h / 3)) }); z.getContext('2d').drawImage(mist, 0, 0); }
        z.style.opacity = a < .35 ? .94 : .94 * (1 - (a - .35) / .65) ** 1.4;
        burst = requestAnimationFrame(go);
      };
      burst = requestAnimationFrame(go); return;
    }
    let n = 0;
    const go = () => { snow(z, 246); z.style.opacity = n < 5 ? .75 : 0; if (n++ < 5) setTimeout(go, 28); };
    go();
  };

  /* ---------- intro ---------- */
  const form = $('#form'), at = $('#at'), status = $('#status');
  // Big names with something for everyone. Each was checked on 27 December 2026: right channel, reads well, and every video on every
  // screen plays here. Plenty of big artists' labels only let videos play on YouTube, so check a new one the same way before adding it.
  const STARS = {
    '@gorillaz': 'gorillaz', '@officialcharlixcx': 'charli xcx', '@dualipa': 'dua lipa', '@coldplay': 'coldplay', '@edsheeran': 'ed sheeran',
    '@brunomars': 'bruno mars', '@kylieminogue': 'kylie minogue', '@radiohead': 'radiohead', '@blur': 'blur', '@paramore': 'paramore',
    '@greenday': 'green day', '@redhotchilipeppers': 'red hot chili peppers', '@centralcee': 'central cee', '@santandave': 'dave', '@stormzy': 'stormzy',
    '@fontainesdc': 'fontaines d.c.', '@bts': 'bts', '@blackpink': 'blackpink',
  };
  const LUCKY = Object.keys(STARS);
  const WAIT = ['warming up the telly', 'counting the views', 'reading the comments', 'finding the best bits', 'untangling the cables', 'nearly there'];
  const OOPS = {
    handle: 'can’t read that one. try the artist’s name.',
    missing: 'can’t find them. check the spelling?',
    empty: 'found them! but there are no videos yet.',
    slow: 'that’s a lot of searching! try again in an hour.',
    full: 'so many people here today! try “surprise me” below.',
    off: 'the telly’s unplugged right now. try again later.',
    broke: 'lost the signal for a second. try again?',
  };
  // Long names shrink to fit the glass. Never below 18px, where they start to scroll.
  const pen = document.createElement('canvas').getContext('2d');
  const snug = () => {
    at.style.fontSize = '';
    const c = getComputedStyle(at), size = parseFloat(c.fontSize);
    pen.font = `${c.fontWeight} ${size}px ${c.fontFamily}`;
    const wide = pen.measureText(at.value).width, room = at.clientWidth - 4;
    if (room > 0 && wide > room) at.style.fontSize = Math.max(18, Math.floor(size * room / wide)) + 'px';
  };
  addEventListener('resize', snug);
  let snowing, chatter, blips;
  const fuzz = on => { clearInterval(snowing); if (vcr) { if (!on) deck.put(''); return; } if (on) { snow($('#snow'), 246); if (!calm) snowing = setInterval(() => snow($('#snow'), 246), 70); } };
  // Someone flicking through the channels: one name after another on the glass.
  const flick = on => {
    clearInterval(blips); form.classList.toggle('flick', on); if (!on) return;
    let last; const next = () => { last = pick(LUCKY.filter(x => x !== last)); status.textContent = STARS[last]; deck.put('flick', STARS[last]); sfx.tick(); };
    next(); blips = setInterval(next, 130);
  };
  const busy = (on, stars = false) => {
    snug(); flick(false);
    form.classList.toggle('busy', on); $('#tune').disabled = on; at.readOnly = on;
    fuzz(on); clearInterval(chatter);
    $('#tonight').textContent = SKIN ? 'one sec…' : !on ? 'type any singer or band.' : stars ? 'let’s see what’s on…' : 'one sec…';
    if (!on) return;
    if (stars && !calm) return flick(true);
    let i = 0; status.textContent = WAIT[0]; deck.put('wait', WAIT[0]);
    chatter = setInterval(() => { status.textContent = WAIT[++i % WAIT.length]; deck.put('wait', status.textContent); sfx.tick(); }, 1500);
  };
  // The picture wobbles, then locks on to a name, before the video takes over. The video itself is never touched.
  let hurry = null;
  const landOn = async d => {
    if (!vcr || calm) return;
    if (document.fonts) await Promise.race([document.fonts.load('800 80px "Bricolage Grotesque"'), new Promise(ok => setTimeout(ok, 600))]).catch(() => {});
    clearInterval(blips);
    const name = clip(d.channel.name.toLowerCase(), 30); status.textContent = name; deck.put('card', name, 'tonight:');
    await new Promise(ok => { hurry = ok; setTimeout(ok, 1300); }); hurry = null;
  };
  let demo = false, pending = null;
  // On the way in, the big button works from the first second. A tap before the first artist is ready is kept, and counts the moment they are.
  let opening = false, early = false;
  const knob = (soon = false) => { $('#tune span').textContent = SKIN?.enter || (soon ? 'coming up…' : 'press play'); form.classList.toggle('soon', soon); };
  // Phones only allow sound after a real tap (swiping does not count), so the first screen waits to be switched on.
  const standby = d => {
    if (form.classList.contains('flick')) { flick(false); fuzz(false); form.classList.remove('busy'); }
    pending = d; form.classList.toggle('standby', !!d); form.classList.toggle('video', !!d && tv.on);
    $('#tonight').textContent = d && SKIN ? SKIN.hello : d && tv.on ? `flip through ${clip(d.channel.name.toLowerCase(), 24)}${/s$/i.test(d.channel.name) ? '’' : '’s'} youtube.` : d ? 'ready when you are.' : 'type any singer or band.';
    $('#tonight').style.setProperty('--n', $('#tonight').textContent.length || 1);
    if (d) knob(); else { form.classList.remove('soon'); $('#tune span').textContent = 'go'; }
    $('#lucky').textContent = d ? 'or pick your own artist' : 'no idea? surprise me';
    $('#intro h1').textContent = SKIN?.name || (d ? 'channel surf' : 'pick an artist');
    status.style.setProperty('--n', d ? Math.max(7, ...clip(d.channel.name, 30).split(/\s+/).map(w => w.length)) : 7);
    status.innerHTML = d ? `<span><small>tonight</small>${esc(clip(d.channel.name.toLowerCase(), 30))}</span>` : '';
    deck.put(d && !tv.on ? 'card' : '', d ? clip(d.channel.name.toLowerCase(), 30) : '', 'tonight:'); // with music, the glass holds the real player instead
    if (d && tv.on) tv.inGlass();
    // Only the red case moves, and only once the player has been placed, so it always sits square in the glass.
    if (vcr) { form.classList.remove('jolt'); if (d) { void form.offsetWidth; form.classList.add('jolt'); } }
  };
  const launch = () => { const d = pending; standby(null); show(d); zap(); };
  const home = () => { stopVideo(); tv.away(); feed.hidden = true; bar.hidden = true; $('#intro').hidden = false; $('#intro h1').textContent = 'pick an artist'; };
  const tune = async (who, isDemo = false, arriving = false) => {
    who = who.trim();
    if (!who) { status.textContent = 'pop a name in first'; at.focus(); return; }
    if (form.classList.contains('busy')) return;
    busy(true, isDemo); sfx.zap(); $('#maybe').innerHTML = '';
    opening = arriving && !SKIN; early = false; form.classList.toggle('opening', opening); if (opening) { $('#tune').disabled = false; knob(); }
    let d, maybe = [], why = 'broke';
    try {
      const r = await fetch('/api/surf?c=' + encodeURIComponent(who));
      const j = await r.json();
      if (r.ok) d = SKIN?.tidy ? SKIN.tidy(j) : j; else { why = j.error; maybe = j.maybe || []; }
    } catch { /* offline: the message below covers it */ }
    await hopping;
    const music = !!d && await tv.load(d);
    if (d && isDemo) await landOn(d);
    busy(false); opening = false; form.classList.remove('opening', 'soon'); if (!d) $('#tune span').textContent = 'go';
    // A random artist is only the welcome. If it will not load, go straight to the question.
    if (!d && isDemo) { at.value = ''; $('#intro h1').textContent = 'pick an artist'; return; }
    if (!d) {
      sfx.nope();
      $('#intro h1').textContent = 'pick an artist';
      status.textContent = maybe.length ? (why === 'which' ? 'ooh, which one?' : why === 'close' ? 'ooh, did you mean…' : 'not quite. one of these?') : OOPS[why] || OOPS.broke;
      $('#maybe').innerHTML = maybe.map(m => `<button class="pill" type="button" data-at="${esc(m.handle)}">${esc(m.name.toLowerCase())} <small>${short(m.subs)}</small></button>`).join('');
      $$('#maybe button').forEach(b => { b.onclick = () => { at.value = b.dataset.at; tune(b.dataset.at); }; });
      return;
    }
    status.textContent = '';
    demo = isDemo;
    if (!isDemo && !arriving) tally('own');
    if (!SKIN) history.replaceState(null, '', demo ? location.pathname : '?c=' + encodeURIComponent(d.channel.handle || d.channel.id));
    if (document.fonts) await Promise.race([Promise.all([document.fonts.load('800 80px "Bricolage Grotesque"'), document.fonts.load('38px "Gochi Hand"'), ...(SKIN?.fonts || []).map(f => document.fonts.load(f))]), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
    // The first video needs a tap on it. After that the same player can carry on by itself.
    if (music ? !tv.unlocked : arriving && !awake) { standby(d); if (early) { early = false; launch(); tv.start(); } else roam(); }
    else { show(d); if (music) tv.play(tv.now); }
  };
  form.addEventListener('submit', e => {
    e.preventDefault(); at.blur();
    if (opening) { early = true; knob(true); hurry?.(); return; }
    if (!pending) return tune(at.value);
    if (form.classList.contains('flick')) { pressed = true; if (!SKIN) knob(true); hurry?.(); return; } // between channels: play the next one as soon as it lands
    launch(); tv.start();
  });
  $('.glass').onclick = () => { if (pending || opening) form.requestSubmit(); };
  addEventListener('resize', () => { if (pending && tv.on) tv.inGlass(); });
  // Opens an email, and shows the address too, for anyone whose phone has no mail app or is inside another app's browser.
  // A skin can leave this button out.
  if ($('#hi')) $('#hi').onclick = async e => {
    const b = e.currentTarget, say = t => { b.previousElementSibling.hidden = true; b.textContent = t; }; // swaps the line, so the telly stays put
    try {
      const { to } = await (await fetch('/api/hi')).json(); if (!to) throw new Error();
      say(to); location.href = `mailto:${to}?subject=channel%20surf`;
    } catch { say('not right now, sorry'); }
  };

  /* Left alone, the telly keeps flicking from artist to artist. A touch holds it where it is for ten seconds, so it never changes under a finger. */
  // Everyone gets a turn before anyone comes round again, and each is only fetched once.
  let queue = []; const deal = () => { if (!queue.length) queue = mix(LUCKY.filter(x => x !== lastLucky)); return lastLucky = queue.pop(); };
  let idle, held = 0, keys = false, hopping = null, pressed = false;
  const got = new Map();
  const roam = () => {
    clearTimeout(idle);
    if (calm || keys || !demo || !pending || hopping) return;
    const from = pending, who = deal();
    if (!got.has(who)) got.set(who, fetch('/api/surf?c=' + encodeURIComponent(who)).then(r => (r.ok ? r.json() : null)).catch(() => null));
    const turn = async () => {
      if (keys || pending !== from || document.hidden) return;
      const wait = held - performance.now();
      if (wait > 0 || tv.live()) { idle = setTimeout(turn, Math.max(wait, 1000)); return; }
      const d = await got.get(who);
      if (!d) { got.delete(who); idle = setTimeout(roam, 4200); return; }
      if (keys || pending !== from || held > performance.now()) return roam();
      hopping = hop(d, from); await hopping; hopping = null;
      if (pending === d) roam();
    };
    idle = setTimeout(turn, 7000); // long enough to read the name and decide
  };
  const hold = () => { held = performance.now() + 10000; };
  addEventListener('pointerdown', hold, true);
  addEventListener('blur', () => { if (document.activeElement?.tagName === 'IFRAME') hold(); }); // a tap on YouTube's own player
  // Someone using a keyboard or a screen reader needs it to stay still.
  addEventListener('keydown', () => { keys = true; clearTimeout(idle); status.setAttribute('aria-live', 'polite'); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) roam(); });
  const hop = async (d, from) => {
    status.setAttribute('aria-live', 'off');
    form.classList.remove('standby', 'video'); form.classList.add('busy'); fuzz(true); flick(true); tv.away();
    $('#tonight').textContent = 'what else is on…'; $('#tonight').style.setProperty('--n', 1);
    await Promise.all([tv.load(d), new Promise(ok => setTimeout(ok, vcr && !calm ? 2000 : 1100))]);
    if (pending !== from) return; // they went to pick their own
    if (!pressed) await landOn(d);
    if (pending !== from) return;
    standby(d);
    if (pressed) { pressed = false; launch(); tv.start(); }
  };

  let lastLucky;
  const lucky = arriving => { deal(); at.value = lastLucky; tune(lastLucky, true, arriving === true); };
  $('#lucky').onclick = () => { if (opening) { early = true; knob(true); hurry?.(); return; } if (!pending) return lucky(); standby(null); tv.away(); at.value = ''; at.focus(); };
  at.addEventListener('input', () => {
    snug();
    status.textContent = '';
    const a = (rand(2) ? 1 : -1) * (5 + rand(9));
    if (!calm) { $('.ear.l').style.transform = `rotate(${a}deg)`; $('.ear.r').style.transform = `rotate(${-a / 2}deg)`; }
    tone(pick(scale), .06, 'square', .07);
  });

  /* ---------- the feed ---------- */
  let D, slides = [], cur = -1;
  const feed = $('#feed'), bar = $('#bar');
  const slide = (name, bg, fg, html, setup) => { const [b, f] = SKIN?.look?.[name] || [bg, fg]; return { name: SKIN?.called?.[name] || name, bg: b, fg: f, html: worded(html), setup }; };

  function show(d) {
    D = d; stopVideo(); cur = -1;
    const line = [title, number, d.hits.length >= 3 && duel, d.hits.length >= 3 && skyline, demo && yours, d.trophies.length >= 2 && awards, d.first && machine, d.love?.rows.length > 1 && clapometer, d.shorts && washing, d.last && dust, d.comments.length && talk, requests, slot, card].filter(Boolean);
    slides = (SKIN?.rooms ? SKIN.rooms(line, { $, $$, esc, slide, short, full, clip, tv, tone, hiss, sfx, pick, calm, confetti, watch, OUT, number }) : line).map(f => f(d));
    feed.innerHTML = slides.map((s, i) => `<section class="s wait" data-i="${i}" aria-label="${esc(s.name)}" style="--bg:${s.bg};--fg:${s.fg}">${s.html}</section>`).join('');
    if (tv.on) tv.dock();
    $('#intro').hidden = true; feed.hidden = false; bar.hidden = false; feed.scrollTop = 0; tally('start');
    $$('.s').forEach((el, i) => { slides[i].el = el; slides[i].play = slides[i].setup?.(el) || (() => {}); });
    seen.disconnect(); $$('.s').forEach(el => seen.observe(el));
    feed.focus({ preventScroll: true });
  }
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) enter(+e.target.dataset.i); }), { root: feed, threshold: .6 });
  // Browsers keep quiet until the first tap, so say so.
  const label = () => {
    const c = $('#chan'); c.classList.toggle('song', tv.on); c.disabled = !tv.on;
    if (tv.on) { c.textContent = tv.nudge ? 'tap the telly for music' : `♪ ${tv.now.song.toLowerCase()}`; c.setAttribute('aria-label', tv.nudge ? 'tap the telly for music' : `playing ${tv.now.song}. next song`); return; }
    c.removeAttribute('aria-label');
    if (slides[cur]) $('#chan').innerHTML = !awake && cur === 0 ? 'tap for sound' : esc(slides[cur].name);
  };
  // Swiping is the whole trick on a phone. Anyone who sits on the first screen sees the next one pop up and say so.
  const touch = matchMedia('(pointer:coarse)').matches;
  let peekT;
  const peek = ms => {
    clearTimeout(peekT); feed.classList.remove('peek');
    if (touch && cur === 0) peekT = setTimeout(() => { if (feed.hidden || cur) return; feed.classList.add('peek'); peekT = setTimeout(() => peek(4500), 2400); }, ms);
  };
  feed.addEventListener('pointerdown', () => peek(6000));
  // The label is on the bar, so people swipe the bar too.
  let from = null;
  bar.addEventListener('touchstart', e => { from = e.touches[0].clientY; }, { passive: true });
  bar.addEventListener('touchend', e => { const dy = e.changedTouches[0].clientY - from; if (Math.abs(dy) < 18) return; e.preventDefault(); go(cur + (dy < 0 ? 1 : -1)); });
  function enter(i) {
    if (i === cur || !slides[i]) return;
    stopVideo(); tv.untell();
    if (cur >= 0) { sfx.zap(); zap(); }
    cur = i;
    const s = slides[i], fresh = s.el.classList.contains('wait');
    s.el.classList.remove('wait'); s.el.classList.add('on');
    bar.style.setProperty('--bg', s.bg); bar.style.setProperty('--fg', s.fg); $('#tv').style.setProperty('--case', s.bg === 'var(--red)' ? 'var(--ink)' : 'var(--red)'); $('#tv').style.setProperty('--knob', s.bg === 'var(--red)' ? 'var(--cream)' : 'var(--ink)');
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(s.el).backgroundColor;
    $('#chan').textContent = ''; label();
    const end = i === slides.length - 1;
    if (end) tally('finish');
    $('#next span').textContent = end ? 'start again' : touch ? 'swipe up' : 'next';
    $('#next').setAttribute('aria-label', end ? 'back to the start' : 'next');
    $('#next path').setAttribute('d', end ? 'M5 9a8 8 0 1 1-1 6M4 3v7h7' : touch ? 'M5 12l7-7 7 7M5 20l7-7 7 7' : 'M12 4v15M5 12l7 7 7-7');
    $('#next').classList.toggle('up', touch && !end && i < 3);
    peek(3200);
    s.play(fresh);
  }
  const go = i => feed.scrollTo({ top: Math.max(0, Math.min(slides.length - 1, i)) * feed.clientHeight, behavior: calm ? 'auto' : 'smooth' });
  $('#next').onclick = () => go(cur === slides.length - 1 ? 0 : cur + 1);
  $('#chan').onclick = () => { if (tv.on && !tv.nudge) tv.next(); };
  let said;
  $('#sound').onclick = e => { if (justWoke || !awake) return; loud = !loud; tv.mute(!loud); e.currentTarget.setAttribute('aria-pressed', loud); if (loud) sfx.on(); else hush?.pause(); $('#chan').textContent = loud ? 'sound on' : 'sound off'; clearTimeout(said); said = setTimeout(label, 1400); };
  addEventListener('keydown', e => {
    if (feed.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
  });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (feed.hidden) return; slides.forEach(s => s.fit?.()); feed.scrollTop = cur * feed.clientHeight; }, 120); });

  /** Largest shared or per-line size at which every line fits its box. */
  function fit(box, lines, each, tall = .84) {
    const W = box.clientWidth, H = box.clientHeight;
    lines.forEach(l => { l.style.fontSize = '100px'; });
    let sizes = lines.map(l => 100 * W / Math.max(1, l.scrollWidth) * .985);
    if (!each) sizes = sizes.map(() => Math.min(...sizes));
    const h = sizes.reduce((a, s) => a + s * tall, 0);
    if (h > H) sizes = each ? sizes.map(s => Math.min(s, H / lines.length / tall)) : sizes.map(s => s * H / h);
    lines.forEach((l, i) => { l.style.fontSize = sizes[i] + 'px'; });
  }

  /* Who this is for: fans, not music people. Every heading says plainly what you are looking at, in a second.
     The artist is always "they". Jokes go in the small line, never in the way. */
  const named = d => clip(d.channel.name.toLowerCase(), 24);
  const theNamed = d => named(d).replace(/^(the )?/, 'the ');

  /** Counts a tap towards what fans want from this artist. Nothing on screen waits for it. */
  const bank = (ask, wish) => { if (DRAFT) return; fetch('/api/wish', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: D.channel.id, ask, wish }) }).catch(() => {}); };

  /* 1. name in lights */
  function title(d) {
    const c = d.channel, words = (SKIN?.name || c.name.toLowerCase()).split(/\s+/).filter(Boolean);
    while (words.length > 4) { let k = 0; for (let i = 1; i < words.length - 1; i++) if ((words[i] + words[i + 1]).length < (words[k] + words[k + 1]).length) k = i; words.splice(k, 2, words[k] + ' ' + words[k + 1]); }
    const letters = w => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(w)].map(x => x.segment) : [...w]).map(l => `<b>${l === ' ' ? '&nbsp;' : esc(l)}</b>`).join('');
    const s = slide('tonight', 'var(--red)', 'var(--ink)', `
      <p class="say">tonight’s artist</p>
      <div class="stage"><div class="name" role="img" aria-label="${esc(c.name)}">${words.map(w => `<div><span>${letters(w)}</span></div>`).join('')}</div></div>
      <div class="who">${c.avatar ? `<div class="disc"><img alt="" src="${esc(c.avatar)}"></div>` : ''}<p class="say">${c.subs !== null ? `${short(c.subs)} subscribers.<br>` : ''}on youtube since ${(d.first && d.first.at < c.since ? d.first.at : c.since).slice(0, 4)}.<br>tap the letters. they make noises.</p></div>`, el => {
      const box = $('.name', el), hop = (b, n, hush) => { b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); if (!hush) tone(scale[n % scale.length], .3, 'triangle', .35); };
      const spans = $$('.name span', el);
      // One word per line on a phone. On a wide screen, whichever way of breaking the name fills the most of it.
      const breaks = () => {
        const each = spans.map(w => [w]), W = box.clientWidth, H = box.clientHeight;
        if (spans.length < 2 || W < H * 1.8) return each;
        box.style.fontSize = '100px'; const wide = spans.map(w => w.offsetWidth); box.style.fontSize = '';
        let best = each, most = 0;
        for (let m = 0; m < 1 << (spans.length - 1); m++) {
          const rows = [[0]]; for (let i = 1; i < spans.length; i++) m >> (i - 1) & 1 ? rows.push([i]) : rows[rows.length - 1].push(i);
          let ink = 0, across = 0; // big letters, but reaching the far side counts most
          rows.forEach(r => { const w = r.reduce((x, i) => x + wide[i], 22 * (r.length - 1)), size = Math.min(100 * W / w, H / rows.length / .86); ink += size * size * w; across += size * w / 100 / W / rows.length; });
          const score = ink * across * across;
          if (score > most) { most = score; best = rows.map(r => r.map(i => spans[i])); }
        }
        return best;
      };
      s.fit = () => {
        $$('.name>div', el).forEach(l => { l.style.fontSize = 'inherit'; });
        box.replaceChildren(...breaks().map(row => { const l = document.createElement('div'); l.append(...row); return l; }));
        fit(box, [...box.children], true, .86);
      };
      s.fit();
      const bs = $$('b', box);
      box.addEventListener('pointermove', e => { const b = e.target.closest('b'); if (b && b !== box.last) { box.last = b; hop(b, bs.indexOf(b)); } });
      box.addEventListener('pointerdown', e => { const b = e.target.closest('b'); if (b) { box.last = b; hop(b, bs.indexOf(b)); } });
      return fresh => { if (fresh) bs.slice(0, 24).forEach((b, i) => setTimeout(() => hop(b, i, tv.on), 350 + i * 80)); };
    });
    return s;
  }

  /* 2. the number */
  function number(d) {
    const v = d.channel.views, wide = () => innerWidth >= 800 && innerWidth >= innerHeight;
    const round = x => x >= 100 ? full(x) : x >= 10 ? full(x) : String(Math.round(x * 10) / 10);
    const facts = [
      [90000, x => `that’s wembley stadium, sold out ${round(x)} times.`],
      [69e6, x => `that’s everyone in the uk pressing play ${round(x)} times.`],
      [390000, x => `that’s every person in iceland, ${round(x)} times each.`],
      [31557600, x => `at one second per view, that’s ${round(x)} years of non-stop watching.`],
      [20000, x => `that’s the o2 arena, packed out ${round(x)} times.`],
      [9e6, x => `that’s all of london pressing play ${round(x)} times.`],
      [500, x => `that’s a sold-out show for 500 people, ${round(x)} nights in a row.`],
      [87, x => `that’s ${round(x)} completely full double-decker buses.`],
    ].filter(([n]) => v / n >= 1.5 && v / n <= 20000).map(([n, f]) => f(v / n));
    if (!facts.length) facts.push('and every single one counts.');
    let k = 0;
    const s = slide('total views', 'var(--lime)', 'var(--ink)', `
      <h2>total views. ever.</h2>
      <div class="stage"><div class="big" role="img" aria-label="${full(v)} views"></div></div>
      <p class="say fact" aria-live="polite"></p>
      <div><button class="pill" type="button">show me another</button></div>`, el => {
      const box = $('.big', el), str = full(v);
      // Break the number at its commas in whichever way fills the space best.
      const parts = str.split(/(?<=,)/);
      const draw = n => {
        const lines = Array(n).fill(''); parts.forEach((x, i) => { lines[Math.min(n - 1, Math.floor((i + (n - parts.length % n) % n) * n / (parts.length + (n - parts.length % n) % n)))] += x; });
        box.innerHTML = lines.map(x => `<span>${x}</span>`).join(''); fit(box, $$('span', box), false, SKIN?.tall || .79); return parseFloat(box.firstChild.style.fontSize);
      };
      s.fit = () => { const tries = wide() ? [1] : parts.map((_, i) => i + 1); draw(tries.map(n => [draw(n), n]).sort((a, b) => b[0] - a[0])[0][1]); };
      s.fit();
      const say = () => { $('.fact', el).textContent = facts[k++ % facts.length]; };
      say(); if (facts.length < 2) $('.pill', el).hidden = true;
      $('.pill', el).onclick = () => { say(); sfx.pop(); };
      return fresh => {
        if (!fresh || calm) return;
        const digits = [...str], t0 = performance.now(), dur = 1500, spans = $$('span', box); let last = 0;
        const step = t => {
          const done = Math.floor((t - t0) / dur * digits.length);
          const txt = digits.map((c, i) => (i < done || c === ',' ? c : rand(10))).join('');
          let p = 0; spans.forEach(sp => { const n = sp.textContent.length; sp.textContent = txt.slice(p, p + n); p += n; });
          if (done !== last) { last = done; tone(300 + done * 60, .05, 'square', .09); }
          if (t - t0 < dur) requestAnimationFrame(step); else { s.fit(); sfx.good(); }
        };
        requestAnimationFrame(step);
      };
    });
    return s;
  }

  /* 3. which one's bigger */
  function duel(d) {
    const s = slide('guess the views', 'var(--lilac)', 'var(--ink)', `
      <h2>which has more views?</h2>
      <div class="stage"><div class="duel"></div></div>
      <p class="say" aria-live="polite">tap the one you think.</p>`, el => {
      const box = $('.duel', el), say = $('.say', el);
      const pairs = [], h = d.hits;
      for (let a = 0; a < h.length; a++) for (let b = a + 1; b < h.length; b++) if (h[a].views > h[b].views * 1.05 && h[a].song !== h[b].song) pairs.push([h[a], h[b]]);
      let deck = mix(pairs), n = 0, right = 0;
      const deal = () => {
        if (n === 3 || !deck.length) {
          say.innerHTML = `${['none right! tricky, these.', 'one right. not bad.', 'two right. proper fan.', 'three out of three. superfan!'][right] || ''} <button class="pill" type="button">go again</button>`;
          $('button', say).onclick = () => { n = 0; right = 0; if (deck.length < 3) deck = mix(pairs); say.textContent = 'tap the one you think.'; deal(); };
          return;
        }
        const two = mix(deck.pop());
        box.classList.remove('done');
        box.innerHTML = two.map((v, i) => `<button type="button" data-n="${i}">${still(v.id)}<span><strong>${short(v.views)}</strong><em>${esc(v.song.toLowerCase())}</em></span></button>`).join('');
        $$('button', box).forEach((b, i) => {
          const other = two[1 - i];
          if (two[i].views < other.views) b.classList.add('less');
          b.onclick = () => {
            if (box.classList.contains('done')) return;
            box.classList.add('done'); n++;
            const ok = two[i].views > other.views; if (ok) right++;
            say.textContent = ok ? pick(['yes! you got it.', 'correct!', 'spot on.']) : pick(['ooh, close. it’s the other one.', 'nope, the other one!']);
            ok ? sfx.good() : sfx.nope();
            setTimeout(deal, 2000);
          };
        });
      };
      if (pairs.length) deal(); else { box.innerHTML = ''; say.textContent = 'too close to call. they’re all loved.'; }
    });
    return s;
  }

  /* 4. skyline: bar heights are to scale */
  function skyline(d) {
    const top = d.hits.slice(0, 5), order = [3, 1, 0, 2, 4].filter(i => top[i]), p = d.share === null ? 0 : Math.round(d.share * 100);
    const head = p >= 15 ? `one song gets ${p}% of all their views!` : `their ${top.length} biggest videos.`;
    return slide('biggest videos', 'var(--gold)', 'var(--ink)', `
      <h2>${head}</h2>
      <div class="stage"><div class="city"><div class="bill"><div class="tv"></div><p></p></div><div class="row">${order.map((i, n) =>
        `<button type="button" data-i="${i}" style="--n:${n}" aria-label="${esc(top[i].song)}, ${full(top[i].views)} views">${short(top[i].views)}<i style="--h:${(top[i].views / top[0].views * 86).toFixed(1)}%;--k:${(top[i].views / top[0].views).toFixed(3)}"></i></button>`).join('')}</div></div></div>
      <p class="say">the top ${top.length} on their channel. taller means more views. ${tv.on ? 'tap one to play it.' : 'tap one, then press play.'}</p>`, el => {
      const set = i => {
        const v = top[i], box = $('.tv', el);
        stopVideo();
        box.innerHTML = press(v);
        box.onclick = () => { if (!box.classList.contains('playing')) playVideo(box, v); };
        $('.bill p', el).innerHTML = `${esc(clip(v.song.toLowerCase(), 48))}<small>${full(v.views)} views. ${v.at.slice(0, 4)}. <a href="${watch(v.id)}" target="_blank" rel="noopener">youtube${OUT}</a></small>`;
        $$('.row button', el).forEach(x => x.classList.toggle('sel', +x.dataset.i === i));
      };
      $$('.row button', el).forEach(b => { b.onclick = () => { const v = top[b.dataset.i]; set(+b.dataset.i); if (tv.on && v.embed !== false) tv.play(v); tone(scale[8 - b.dataset.i * 2], .3, 'triangle', .4); }; });
      set(0);
      return fresh => { if (fresh) order.forEach((i, n) => tone(scale[8 - i * 2], .25, 'triangle', .3, .25 + n * .09)); };
    });
  }

  /* ad break: only when we picked the artist */
  function yours(d) {
    return slide('your turn', '#7fd0ff', 'var(--ink)', `
      <h2>who’s your favourite?</h2>
      <div class="stage"><form class="swap"><label class="say" for="swap">type any singer or band.</label>
      <input id="swap" type="text" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="artist name" maxlength="200"><button class="pill" type="submit">go</button></form></div>
      <p class="say">or keep going for more from ${esc(named(d))}.</p>`, el => {
      $('form', el).onsubmit = e => { e.preventDefault(); const v = $('input', el).value.trim(); if (!v) return $('input', el).focus(); home(); at.value = v; tune(v); };
      $('input', el).oninput = () => tone(pick(scale), .06, 'square', .07);
    });
  }

  /* 5. the surfies: a small awards show. The trophy is our own telly, in gold. */
  function awards(d) {
    const all = d.trophies, asked = 'tap an award to see which video won.';
    return slide('the awards', 'var(--forest)', 'var(--cream)', `
      <h2>${esc(theNamed(d))} video awards.</h2>
      <div class="stage gala shut"><div class="env">${all.map(t => `<button type="button" aria-label="open: ${esc(t.name)}"><span class="flap"></span><span class="lab">${esc(t.name)}</span>
        <span class="won"><i>${still(t.video.id)}</i><p><b>${esc(t.video.song.toLowerCase())}</b><small>${esc(t.name)}</small></p></span></button>`).join('')}</div>
        <div class="podium" hidden></div><canvas class="conf" aria-hidden="true"></canvas><i class="curt l" aria-hidden="true"></i><i class="curt r" aria-hidden="true"></i></div>
      <p class="say" aria-live="polite">${asked}</p>`, el => {
      const st = $('.stage', el), env = $('.env', el), pod = $('.podium', el), say = $('.say', el), h = $('h2', el), won = new Set();
      let busy = false;
      const ms = n => (calm ? 0 : n);
      // Curtains close, the scene changes behind them, curtains open.
      const scene = (change, hold, then) => { busy = true; st.classList.add('shut'); setTimeout(() => { change(); setTimeout(() => { st.classList.remove('shut'); busy = false; then?.(); }, ms(hold)); }, ms(420)); };
      const back = () => {
        if (busy) return;
        const sweep = won.size === all.length;
        scene(() => { pod.hidden = true; env.hidden = false; h.textContent = sweep ? 'that’s all of them!' : `${theNamed(d)} video awards.`; }, 120, () => {
          say.textContent = sweep ? `${all.length} awards. they’ll need a bigger shelf.` : `${all.length - won.size} to go. tap another.`;
          if (sweep) { sfx.applause(2.6); confetti($('.conf', el), 160); }
        });
      };
      const present = i => {
        if (busy) return;
        const t = all[i], v = t.video, on = tv.on && v.embed !== false;
        h.textContent = 'and the winner is…'; say.textContent = '…';
        for (let k = 0; k < 22; k++) sfx.clapSoft(k * .045);
        scene(() => {
          won.add(i);
          const b = env.children[i]; b.classList.add('open'); b.setAttribute('aria-label', `${t.name}: ${v.song}. see it again`);
          env.hidden = true; pod.hidden = false;
          pod.innerHTML = `<i class="beam"></i><div class="prize"><svg viewBox="0 0 80 22" aria-hidden="true"><path d="M40 22L20 3M40 22L60 3"/></svg><div class="gold">${still(v.id)}<span><b></b><b></b></span></div><i class="neck"></i><div class="plinth">${esc(t.name)}</div></div>
            <p class="to"><b>${esc(clip(v.song.toLowerCase(), 46))}</b><small>${esc(t.line)}</small></p>`;
        }, 620, () => {
          sfx.good(); sfx.applause(1.8); confetti($('.conf', el), 90);
          say.innerHTML = `<button class="pill" type="button">${won.size === all.length ? 'finish' : 'next award'}</button>${on ? '' : ` <a href="${watch(v.id)}" target="_blank" rel="noopener">watch it${OUT}</a>`}`;
          $('button', say).onclick = back;
          // Walk-on music. If the winner will not play here, say so on the plinth: silence with another song on looks like a mistake.
          if (on) tv.play(v, () => { if (pod.hidden) return; $('.to small', pod).insertAdjacentHTML('afterend', '<em>accepting its award on youtube</em>'); say.insertAdjacentHTML('beforeend', ` <a href="${watch(v.id)}" target="_blank" rel="noopener">watch it${OUT}</a>`); });
        });
      };
      $$('.env>button', el).forEach((b, i) => { b.onclick = () => present(i); });
      pod.onclick = back;
      return fresh => { if (fresh) setTimeout(() => { st.classList.remove('shut'); sfx.applause(1); }, ms(550)); };
    });
  }
  sfx.applause = secs => { for (let k = 0; k < secs * 26; k++) sfx.clapSoft(Math.random() * secs); };
  function confetti(cv, n) {
    if (calm) return;
    const W = cv.width = cv.clientWidth, H = cv.height = cv.clientHeight, c = cv.getContext('2d'), cols = SKIN?.bits || ['#ffb81f', '#ff3b2f', '#c9f53a', '#ff9fce', '#7fd0ff', '#f6efe0'];
    const bits = Array.from({ length: n }, () => ({ x: W / 2, y: H * .45, vx: (Math.random() - .5) * W / 34, vy: -Math.random() * H / 26 - 2, s: 5 + rand(7), r: Math.random() * 6, c: pick(cols) }));
    const t0 = performance.now(); let last = t0;
    const go = t => {
      const k = Math.min(3, (t - last) / 16.7); last = t; c.clearRect(0, 0, W, H);
      bits.forEach(b => { b.vy += .26 * k; b.vx *= .985; b.x += b.vx * k; b.y += b.vy * k; b.r += .14 * k; c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.fillStyle = b.c; c.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); c.restore(); });
      if (t - t0 < 2600) requestAnimationFrame(go); else c.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(go);
  }
  sfx.clapSoft = at => hiss(.05, 1800, .22, at, 'bandpass');

  /* What each type of video is called, in words a fan would use */
  const NAMES = { omv: 'music videos', live: 'live videos', lyric: 'lyric videos', visualiser: 'visualisers', acoustic: 'acoustic videos', bts: 'behind the scenes videos', documentary: 'documentaries', interview: 'interviews', audio: 'just the music', tour: 'tour videos', vlog: 'vlogs', dance: 'dance videos', cover: 'covers', reaction: 'reaction videos' };
  const called = r => (r.key === 'series' ? `“${r.label}” videos` : NAMES[r.key]);

  /* the clapometer: which format gets the most likes per view. Music videos only run when there is just one other type */
  function clapometer(d) {
    // Words, not numbers: nobody should need to know what a like rate is. The needle is still to scale, with the favourite at the top.
    const ZONES = [['like', '#c9f53a'], ['love', '#ffb81f'], ['adore', '#ff5a4a']];
    const rows = d.love.rows.filter(called), turn = r => -84 + 158 * r.per1000 / rows[0].per1000, zone = r => (turn(r) < -30 ? 0 : turn(r) < 30 ? 1 : 2);
    const at = (r, t) => `${(150 + r * Math.cos(t)).toFixed(1)} ${(152 - r * Math.sin(t)).toFixed(1)}`;
    return slide('what fans love', '#7fd0ff', 'var(--ink)', `
      <h2>${rows.some(r => r.key === 'omv') ? 'what do fans love more?' : 'apart from music videos, what do fans love?'}</h2>
      <div class="stage"><div class="clap"><svg viewBox="-4 6 308 164" role="img" aria-label="${esc(rows.map(r => `${called(r)}: ${ZONES[zone(r)][0]}`).join('. '))}">
        ${ZONES.map(([word, c], i) => { const a = Math.PI * (1 - i / 3), b = Math.PI * (1 - (i + 1) / 3); return `<g class="zone" style="--on:${c}"><path stroke="#111" stroke-width="5" stroke-linejoin="round" d="M${at(140, a)}A140 140 0 0 1 ${at(140, b)}L${at(84, b)}A84 84 0 0 0 ${at(84, a)}Z"/><path id="arc${i}" fill="none" d="M${at(103, a)}A103 103 0 0 1 ${at(103, b)}"/><text text-anchor="middle"><textPath href="#arc${i}" startOffset="50%">${word}</textPath></text></g>`; }).join('')}
        <g class="needle"><path d="M142 152L150 74L158 152Z" fill="#111"/></g><circle cx="150" cy="152" r="15" fill="#111"/></svg>
      <div class="acts4">${rows.map((r, i) => `<button type="button" data-i="${i}">${esc(called(r))}</button>`).join('')}</div></div></div>
      <p class="say" aria-live="polite">let’s find out…</p>`, el => {
      const needle = $('.needle', el), btns = $$('.acts4 button', el), zones = $$('.zone', el), say = $('.say', el);
      const swing = i => { needle.style.transform = `rotate(${turn(rows[i])}deg)`; btns.forEach((b, k) => b.classList.toggle('sel', k === i)); zones.forEach((z, k) => z.classList.toggle('on', k === zone(rows[i]))); };
      const show = i => {
        const r = rows[i], z = zone(r); swing(i);
        $('h2', el).textContent = `fans ${ZONES[z][0]} ${called(r)}.`;
        say.textContent = i ? 'we worked it out from the likes.' : `their favourite, ${rows[1].per1000 > .9 * rows[0].per1000 ? 'but only just' : 'going by the likes'}. tap another to see.`;
        sfx.applause(.5 + 1.4 * r.per1000 / rows[0].per1000);
      };
      btns.forEach((b, i) => { b.onclick = () => { clearTimeout(el.roll); show(i); bank('format', rows[i].key); if (tv.on && rows[i].best.embed !== false) tv.play(rows[i].best); }; });
      return fresh => {
        if (!fresh) return;
        // Warm up through the others, then land on the winner.
        const order = calm ? [0] : [...rows.keys()].reverse(); let n = 0;
        const step = () => { const i = order[n++]; if (i) { swing(i); sfx.applause(.35); el.roll = setTimeout(step, 750); } else show(0); };
        el.roll = setTimeout(step, 600);
      };
    });
  }

  /* washing day: their most-viewed shorts, pegged out as actual shorts */
  function washing(d) {
    const top = d.shorts.top, peak = top[0]?.views || 1;
    const pair = (v, i) => `<button type="button" data-i="${i}" style="--k:${(.72 + .28 * Math.sqrt(v.views / peak)).toFixed(2)};--d:${-i * .7}s" aria-label="play the short ${esc(v.song)}, ${full(v.views)} views"><i>${still(v.id)}</i><b>${short(v.views)}</b></button>`;
    const bare = '<span class="bare"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 3H86L97 91L61 97L50 48L39 97L3 91ZM13 15H87"/></svg></span>';
    return slide('top shorts', 'var(--gold)', 'var(--ink)', `
      <h2>${top.length > 1 ? `their top ${top.length} shorts.` : top.length ? 'their top short.' : 'no shorts yet.'}</h2>
      <div class="stage"><div class="wash${top.length > 3 || !top.length ? '' : ' one'}"><div>${top.length ? top.slice(0, 3).map(pair).join('') : bare.repeat(3)}</div>${top.length > 3 ? `<div>${top.slice(3).map((v, i) => pair(v, i + 3)).join('')}</div>` : ''}</div></div>
      <p class="say" aria-live="polite">${top.length ? 'the short videos, not the trousers. tap one to watch it.' : 'the short videos, not the trousers. we couldn’t find any. one day!'}</p>`, el => {
      $$('.wash button', el).forEach((b, i) => {
        b.onclick = () => {
          const v = top[i]; sfx.pop(); $$('.wash button', el).forEach(x => x.classList.toggle('sel', x === b));
          $('.say', el).innerHTML = `“${esc(clip(v.song.toLowerCase(), 44))}”. ${full(v.views)} views. ${tv.on && v.embed !== false ? '' : `<a href="${watch(v.id)}" target="_blank" rel="noopener">watch it${OUT}</a>`}`;
          if (tv.on && v.embed !== false) tv.play(v);
        };
      });
      return fresh => { if (fresh) top.forEach((_, i) => setTimeout(() => sfx.pop(), 250 + i * 110)); };
    });
  }

  /* 7. last upload, under however much dust it has earned */
  function dust(d) {
    const q = d.quiet, v = d.last, fans = d.channel.subs, crowd = fans ? `${short(fans)} people` : 'the fans';
    const t = q <= 14
      ? { h: q === 0 ? 'new video today!' : `new video, ${plural(q, 'day')} ago!`, ask: 'it’s still hot. wipe the steam to see it.', done: 'fresh out the oven.', a: .8, tint: [255, 255, 255] }
      : q <= 60 ? { h: `their last video was ${full(q)} days ago.`, ask: 'a bit dusty. wipe it clean to see it.', done: 'good as new.', a: .84, tint: [214, 205, 190] }
      : q <= 365 ? { h: `no new video for ${full(q)} days.`, ask: 'brrr. it’s gone cold in here. wipe the dust off the last one.', done: `still great. ${crowd} would love another.`, a: .95, tint: [172, 160, 142] }
      : { h: `no new video for ${full(q)} days!`, ask: 'it’s freezing in here. wipe the dust off the last one.', done: `still great. ${crowd} are ready for the next one.`, a: .98, tint: [146, 134, 116] };
    if (d.channel.past && q > 14) { t.h = `last video: ${full(q)} days ago.`; t.ask = 'wipe the dust off to see it.'; t.done = 'still great.'; }
    const spider = q > 60 ? '<svg class="spider" viewBox="0 0 46 130" aria-hidden="true"><path d="M23 0v88" stroke="#111" stroke-width="2"/><path d="M23 100L4 86M23 104L2 104M23 108L6 124M23 100L42 86M23 104L44 104M23 108L40 124" stroke="#111" stroke-width="3" fill="none"/><circle cx="23" cy="103" r="12" fill="#111"/><circle cx="19" cy="101" r="3" fill="#fff"/><circle cx="27" cy="101" r="3" fill="#fff"/></svg>' : '';
    const s = slide('latest video', 'var(--pink)', 'var(--ink)', `
      <h2>${t.h}</h2>
      <div class="stage"><div class="wipe"><div class="frame">${spider}<div class="tv">${press(v)}</div><canvas width="480" height="430" aria-hidden="true"></canvas></div></div></div>
      <p class="say" aria-live="polite">${t.ask}</p>`, el => {
      const cv = $('canvas', el), c = cv.getContext('2d', { willReadFrequently: true }), fr = $('.frame', el), box = $('.tv', el);
      const roll = () => { if (tv.on && v.embed !== false) tv.play(v); else playVideo(box, v); };
      const r = fr.getBoundingClientRect(); cv.height = Math.max(120, Math.round(480 * (r.height - 28) / Math.max(1, r.width - 28)));
      const [R, G, B] = t.tint;
      c.fillStyle = `rgba(${R},${G},${B},${t.a})`; c.fillRect(0, 0, 480, cv.height);
      for (let i = 0; i < 2600; i++) { const k = rand(50) - 25; c.fillStyle = `rgba(${R + k},${G + k},${B + k},.5)`; c.beginPath(); c.arc(rand(480), rand(cv.height), Math.random() * (q > 60 ? 4 : 2.4), 0, 7); c.fill(); }
      c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; c.lineWidth = 74;
      let last, moves = 0;
      const finish = () => { if (fr.classList.contains('clean')) return; fr.classList.add('clean'); $('.say', el).textContent = `${clip(v.song.toLowerCase(), 40)}. ${t.done}`; sfx.good(); setTimeout(() => { if (slides[cur]?.el === el && !playing && (tv.on || !tv.wont(v))) roll(); }, 650); };
      box.onclick = () => { finish(); if (!box.classList.contains('playing')) roll(); };
      const pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 480, (e.clientY - b.top) / b.height * cv.height]; };
      cv.onpointerdown = e => { last = pos(e); try { cv.setPointerCapture(e.pointerId); } catch { /* fine without it */ } };
      cv.onpointermove = e => {
        if (!last) return;
        const p = pos(e); c.beginPath(); c.moveTo(...last); c.lineTo(...p); c.stroke(); last = p;
        if (++moves % 5 === 0) tone(500 + p[0] * 1.6, .06, 'sine', .12, 0, 700 + p[0] * 1.6);
        if (moves % 10 === 0) { const px = c.getImageData(0, 0, 480, cv.height).data; let clear = 0, n = 0; for (let i = 3; i < px.length; i += 4 * 37) { n++; if (px[i] < 40) clear++; } if (clear / n > .55) finish(); }
      };
      cv.onpointerup = cv.onpointercancel = () => { last = null; };
    });
    return s;
  }

  /* 7b. the time machine: down a tunnel of tellies, past the years, to the oldest video on the channel */
  // What flies past on the way. Each is drawn about 100 across, in the same thick line as everything else.
  const RELICS = [
    c => { rr(c, -50, -33, 100, 66, 9, '#ff5db1'); rr(c, -38, -23, 76, 30, 5, '#f6efe0'); dot(c, -17, -8, 9, '#111'); dot(c, 17, -8, 9, '#111'); rr(c, -26, 16, 52, 17, 3, '#b9368a'); }, // a tape
    c => { rr(c, -24, -64, 48, 60, 9, '#59c7ff'); rr(c, -15, -55, 30, 36, 4, '#f6efe0'); rr(c, -24, 2, 48, 60, 9, '#59c7ff'); [-12, 0, 12].forEach(x => [16, 31, 46].forEach(y => dot(c, x, y, 3.4, '#111', 0))); }, // a flip phone
    c => { dot(c, 0, 0, 48, '#dfe3ff'); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 46, -.9, -.3); c.fillStyle = '#ff9fce'; c.fill(); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 46, 2.2, 2.8); c.fillStyle = '#c9f53a'; c.fill(); dot(c, 0, 0, 15, '#f6efe0'); dot(c, 0, 0, 5, '#111', 0); }, // a cd
    c => { rr(c, -43, -43, 86, 86, 7, '#2546ff'); rr(c, -22, -43, 44, 27, 3, '#dfe3ff'); rr(c, -29, 3, 58, 40, 3, '#f6efe0'); }, // a floppy disk
    c => { dot(c, -27, -39, 14, '#ffb81f'); dot(c, 27, -39, 14, '#ffb81f'); dot(c, 0, 0, 44, '#f6efe0'); c.beginPath(); c.moveTo(0, -27); c.lineTo(0, 0); c.lineTo(19, 11); c.stroke(); }, // an alarm clock
    c => { rr(c, -56, -29, 112, 58, 27, '#ffb81f'); c.lineWidth = 11; c.beginPath(); c.moveTo(-42, 0); c.lineTo(-16, 0); c.moveTo(-29, -13); c.lineTo(-29, 13); c.stroke(); c.lineWidth = 6; dot(c, 20, 7, 8, '#ff3b2f'); dot(c, 39, -7, 8, '#ff3b2f'); }, // a games pad
  ];
  function rr(c, x, y, w, h, r, fill) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); c.stroke(); } }
  function dot(c, x, y, r, fill, line = 1) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); if (line) c.stroke(); }
  function machine(d) {
    const v = d.first, year = +v.at.slice(0, 4), today = +d.at.slice(0, 4), n = today - year, days = Math.floor((Date.parse(d.at) - Date.parse(v.at)) / 864e5);
    const NEON = SKIN?.neon || ['#c9f53a', '#ff5db1', '#ffb81f', '#59c7ff', '#ff6a4d'], [wall, wall2] = SKIN?.tunnel || ['#4b2bb0', '#3b2092'], PROPS = SKIN?.props?.(rr, dot) || RELICS;
    const s = slide('time machine', '#4b2bb0', 'var(--cream)', `
      <h2>fancy a trip back in time?</h2>
      <div class="stage"><canvas class="warp" aria-hidden="true"></canvas><div class="when"><div class="year" role="img" aria-label="${today}"></div><button class="pull" type="button">take me back</button></div></div>
      <p class="say" aria-live="polite">to the oldest video on their channel.</p>`, el => {
      const cv = $('.warp', el), c = cv.getContext('2d'), spot = $('.year', el), btn = $('.pull', el), say = $('.say', el), h = $('h2', el);
      let W = 0, H = 0, X = 0, Y = 0, big = 0, raf = 0, last = 0, roll = 0, turn = 0, at = 0, trip = null, flash = 0, pop = 0, owed = 0, bits = [];
      const stars = Array.from({ length: 46 }, () => ({ a: Math.random() * 6.283, r: Math.random(), c: pick(['#fff', '#fff', '#ffe27a', '#ffc3ec']) }));
      const size = () => {
        // Offsets, not where things are on screen right now: the stage is still sliding in when this first runs.
        const st = $('.stage', el), k = Math.min(1.5, devicePixelRatio || 1), w = spot.offsetWidth, t = spot.offsetHeight;
        W = el.clientWidth; H = el.clientHeight; X = st.offsetLeft + spot.offsetLeft + w / 2; Y = st.offsetTop + spot.offsetTop + t / 2; big = Math.min(w * .36, t * .7, 250);
        cv.style.cssText = `left:${-st.offsetLeft}px;top:${-st.offsetTop}px;width:${W}px;height:${H}px`; cv.width = W * k; cv.height = H * k; c.setTransform(k, 0, 0, k, 0, 0); c.lineJoin = c.lineCap = 'round';
      };
      const paint = heat => {
        const far = Math.hypot(Math.max(X, W - X), Math.max(Y, H - Y)), shake = heat * 5;
        c.save(); c.translate(X + (Math.random() - .5) * shake, Y + (Math.random() - .5) * shake);
        // Rounded frames, like our telly, one inside the next. Each step out is a third bigger, so it never ends.
        const step = 1.34, lap = Math.floor(roll), part = roll - lap;
        for (let i = 17; i >= 0; i--) {
          const r = 9 * step ** (i + part); if (r > far * 2.4) continue;
          const id = i - lap; c.save(); c.rotate(turn + (i + part) * (.05 + heat * .1)); rr(c, -r, -r * .84, r * 2, r * 1.68, r * .42);
          c.fillStyle = id & 1 ? wall : wall2; c.fill();
          if (heat > .02) { c.globalAlpha = Math.min(1, heat * 1.3) * Math.min(1, i / 5); c.strokeStyle = NEON[((id % 5) + 5) % 5]; c.lineWidth = Math.max(1, r * .035); c.stroke(); c.globalAlpha = 1; }
          c.restore();
        }
        stars.forEach(q => { const r = 14 * (far / 10) ** q.r, l = 1 + heat * .55; c.strokeStyle = q.c; c.lineWidth = 1 + q.r * 2.6; c.globalAlpha = Math.min(1, q.r * 4) * .9; c.beginPath(); c.moveTo(Math.cos(q.a) * r, Math.sin(q.a) * r); c.lineTo(Math.cos(q.a) * r * l + .1, Math.sin(q.a) * r * l); c.stroke(); });
        c.globalAlpha = 1;
        const things = () => bits.forEach(b => { const r = 22 * (far / 9) ** b.t, z = .1 + b.t ** 2 * 2.1; c.save(); c.translate(Math.cos(b.a) * r, Math.sin(b.a) * r); c.rotate(b.s * b.t * 5 + b.a); c.scale(z, z); c.strokeStyle = '#111'; c.lineWidth = 6; b.draw(c); c.restore(); });
        things();
        // Every year is somewhere in the tunnel. The one we are at is full size, the ones to come are specks, the ones we passed fly over our heads.
        if ('fontStretch' in c) c.fontStretch = 'condensed'; if ('letterSpacing' in c) c.letterSpacing = '-3px'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = Math.min(n, Math.ceil(at + 3)); i >= Math.max(0, Math.floor(at - 1)); i--) {
          const a = at - i, z = 3.1 ** a * (i === n ? 1 + pop * .35 : 1), alpha = a > 0 ? 1 - a / .95 : Math.min(1, (a + 3) / 1.2); if (alpha <= 0 || (!trip && Math.abs(a) > .01)) continue;
          c.globalAlpha = alpha; c.save(); c.scale(z, z); c.font = `${HEAVY} ${big}px ${FACE}`; c.lineWidth = big * .13; c.strokeStyle = '#111'; c.strokeText(today - i, 0, 0);
          c.fillStyle = i === 0 || i === n ? NEON[0] : NEON[i % 5]; c.fillText(today - i, 0, 0); c.restore();
        }
        c.restore(); c.globalAlpha = 1;
        if (flash > .01) { c.globalAlpha = flash; c.fillStyle = '#fff6dc'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
      };
      const arrive = () => {
        trip = null; at = n; if (!calm) { flash = .85; pop = 1; }
        h.textContent = `it’s ${year}!`; spot.setAttribute('aria-label', year); sfx.good(); tone(120, .5, 'sine', .7, 0, 45); btn.textContent = 'again!';
        say.innerHTML = `“${esc(clip(v.song.toLowerCase(), 34))}”. ${full(days)} days ago.${tv.on ? '' : ` <a href="${watch(v.id)}" target="_blank" rel="noopener">watch it${OUT}</a>`}`;
        if (tv.on) tv.play(v);
      };
      const tick = now => {
        raf = 0; if (slides[cur]?.el !== el || document.hidden) return;
        const dt = Math.max(0, Math.min(.05, (now - (last || now)) / 1000)); last = now; let heat = 0;
        if (trip) {
          const p = Math.max(0, Math.min(1, (now - trip.t0) / trip.ms)), was = Math.floor(at); heat = Math.max(0, Math.sin(Math.PI * p)) ** .7;
          at = n * p * p * p * (p * (p * 6 - 15) + 10); if (Math.floor(at) !== was) tone(1100 - 700 * p, .06, 'square', .08);
          if (p === 1) arrive();
        }
        roll += dt * (.3 + heat * 5); turn += dt * (.05 + heat * .5); flash *= Math.exp(-dt * 6); pop *= Math.exp(-dt * 9);
        stars.forEach(q => { q.r += dt * (.05 + heat * .9); if (q.r > 1) { q.r -= 1; q.a = Math.random() * 6.283; } });
        owed += dt * (.4 + heat * 9); if (owed > 1) { owed = 0; bits.push({ t: 0, a: Math.random() * 6.283, s: Math.random() - .5, draw: pick(PROPS) }); }
        bits = bits.filter(b => (b.t += dt * (.11 + heat * .9)) < 1.15);
        paint(heat); raf = requestAnimationFrame(tick);
      };
      const run = () => { if (calm) return paint(0); if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
      s.fit = () => { if (W) { size(); if (calm) paint(0); } };
      document.addEventListener('visibilitychange', () => { if (!document.hidden && el.isConnected && slides[cur]?.el === el) run(); });
      btn.onclick = () => {
        if (trip) return; btn.classList.add('used'); at = 0;
        if (calm) { arrive(); return paint(0); }
        h.textContent = 'hold on tight!'; say.textContent = pick(['mind your head…', 'keep your arms inside the telly…', 'don’t touch anything back there…']);
        hiss(1.6, 500, .22, 0, 'bandpass'); tone(90, 2.2, 'sawtooth', .1, 0, 420);
        trip = { t0: performance.now(), ms: Math.min(3400, 1900 + n * 100) }; run();
      };
      return () => { size(); run(); };
    });
    return s;
  }

  /* 8. comments */
  function talk(d) {
    const cols = SKIN?.bubbles || ['#ff9fce', '#c9f53a', '#ffb81f', '#f6efe0', '#b9a0ff'];
    return slide('fan comments', 'var(--blue)', '#fff', `
      <h2>what the fans say.</h2>
      <div class="stage"><button class="talk" type="button" aria-live="polite"></button></div>
      <p class="say">${d.comments.length > 1 ? 'real youtube comments. tap for another.' : 'a real youtube comment.'}</p>`, el => {
      const box = $('.talk', el); let k = 0;
      const next = () => {
        const c = d.comments[k % d.comments.length], n = c.text.length, size = n < 45 ? 13 : n < 80 ? 10.5 : n < 120 ? 8.6 : 7.4;
        box.innerHTML = `<span class="bub" style="--c:${cols[k % cols.length]};--r:${[-2, 1.5, -1, 2][k % 4]}deg;font-size:min(${size}vw,calc(var(--v,1svh)*${size * (innerWidth > innerHeight ? 1 : .6)}),${size * 8}px)"></span><small></small>`;
        const bub = $('.bub', box); bub.textContent = c.text;
        $('small', box).textContent = `${c.likes ? plural(c.likes, 'like') + ', on ' : 'on '}${clip(c.song.toLowerCase(), 44)}`;
        // A long one on a short screen: bring it down until it fits.
        for (let f = parseFloat(getComputedStyle(bub).fontSize); f > 15 && box.clientHeight && bub.offsetHeight + $('small', box).offsetHeight + 14 > box.clientHeight; f--) bub.style.fontSize = f - 1 + 'px';
        k++;
      };
      next();
      box.onclick = () => { next(); sfx.pop(); };
    });
  }

  /* a glitter gel pen. ink(...) draws on one canvas and stays; hearts float off the nib on another, which only runs while there are any */
  const HEART = SKIN?.mark || 'M0 .3C0 .3-1-.32-1-.86-1-1.3-.68-1.6-.36-1.6-.16-1.6 0-1.46 0-1.26 0-1.46 .16-1.6 .36-1.6 .68-1.6 1-1.3 1-.86 1-.32 0 .3 0 .3Z';
  function glitter(cv, fx, pen, up) {
    const c = cv.getContext('2d'), f = fx.getContext('2d'), heart = new Path2D(HEART), k = Math.min(2, devicePixelRatio || 1);
    let bits = [], run = 0, far = 0, since = 0, fat = 7;
    const dot = () => { c.fillStyle = pick(SKIN?.glitter || ['#fff', '#fff', '#ffe27a', '#ffc3ec', '#dcc8ff']); };
    const loop = () => {
      f.setTransform(k, 0, 0, k, 0, 0); f.clearRect(0, 0, fx.width, fx.height);
      bits = bits.filter(b => (b.t += 1 / 60) < b.life);
      bits.forEach(b => {
        if (SKIN?.mark) { b.x += b.vx * 1.5; b.y += b.vy; b.vy += .2; } else { b.x += b.vx + Math.sin(b.t * 5 + b.s) * .7; b.y += b.vy; b.vy *= .985; }
        const z = b.r * Math.min(1, b.t * 9) * Math.min(1, (b.life - b.t) * 3.5);
        f.save(); f.translate(b.x, b.y + up); f.rotate(Math.sin(b.t * 4 + b.s) * .3); f.scale(z, z); f.fillStyle = b.c; f.fill(heart); f.fillStyle = 'rgba(255,255,255,.75)'; f.beginPath(); f.ellipse(-.48, -1.12, .2, .13, -.7, 0, 7); f.fill(); f.restore();
      });
      run = bits.length ? requestAnimationFrame(loop) : 0;
    };
    const g = {
      size(w, h, nib) { fat = nib; cv.width = w * k; cv.height = h * k; fx.width = fx.clientWidth * k; fx.height = fx.clientHeight * k; c.setTransform(k, 0, 0, k, 0, 0); c.lineCap = c.lineJoin = 'round'; },
      love(x, y, n = 1) {
        // A skin's own mark lands on the paper and stays there.
        if (SKIN?.mark && n > 1) for (let i = 0; i < 4; i++) { const z = i ? 3 + Math.random() * 5 : 13; c.save(); c.translate(x + (i ? Math.random() * 70 - 30 : 0), y + (i ? Math.random() * 36 - 18 : z * .6)); c.rotate(i ? Math.random() * 6 : 0); c.scale(z, z); c.fillStyle = SKIN.pen; c.fill(heart); c.restore(); }
        if (calm) return; while (n--) bits.push({ x, y, vx: Math.random() * 2.2 - 1.1, vy: -1.3 - Math.random() * 1.7, r: 6 + Math.random() * 8, t: 0, life: .9 + Math.random() * .7, s: rand(6), c: pick(SKIN?.hearts || ['#ff2e93', '#ff5db1', '#ff3b2f', '#ffb81f', '#b06bff']) }); if (!run) run = requestAnimationFrame(loop); },
      move(x, y, on) { pen.style.transform = `translate(${x}px,${y}px)`; pen.classList.toggle('busy', !!on); },
      ink(x0, y0, x, y, quiet) {
        const d = Math.hypot(x - x0, y - y0); far += d; since += d;
        c.strokeStyle = SKIN?.pen || `hsl(${318 + Math.sin(far / 70) * 26} 100% 58%)`; c.lineWidth = fat; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0 - 1.4, y0 - 1.6); c.lineTo(x - 1.4, y - 1.6); c.stroke();
        for (let i = 0; i < d * 1.1; i++) {
          const t = Math.random(), a = x0 + (x - x0) * t + Math.random() * 10 - 5, b = y0 + (y - y0) * t + (Math.random() - .5) * fat * 1.4; dot();
          if (rand(16)) { const z = .7 + Math.random() * 1.5; c.fillRect(a, b, z, z); }
          else { const z = 2.5 + Math.random() * 3; c.fillStyle = pick(SKIN?.glitter || ['#fff', '#ffd23e']); c.beginPath(); for (let q = 0; q < 8; q++) { const w = q * Math.PI / 4, m = q % 2 ? z * .28 : z; c.lineTo(a + Math.cos(w) * m, b + Math.sin(w) * m); } c.fill(); }
        }
        if (since > 24 && !quiet) { since = 0; g.love(x, y); tone(pick([1047, 1175, 1319, 1568, 1760, 2093]), .2, 'sine', .07); }
      },
      /** Draws a shape by itself: at(0..1) gives each point. */
      draw(at, ms, done) {
        let last = at(0), t0 = 0, off = false;
        if (calm || !ms) { for (let i = 1; i <= 60; i++) { const q = at(i / 60); g.ink(...last, ...q, true); last = q; } done?.(); return () => {}; }
        const step = now => {
          if (off) return; t0 = t0 || now; const t = Math.min(1, (now - t0) / ms);
          const q = at(t); g.ink(...last, ...q); last = q; g.move(...q, true);
          if (t < 1) requestAnimationFrame(step); else done?.();
        };
        requestAnimationFrame(step); return () => { off = true; };
      },
    };
    return g;
  }

  /* the fan letter: circle what you want with the glitter pen, or just tap it. The totals show for everyone, the artist included */
  function requests(d) {
    const cut = s => clip(s.toLowerCase().replace(/\s*[([].*$/, '') || s.toLowerCase(), 22), old = [...d.hits].sort((a, b) => (a.at < b.at ? -1 : 1)).find(v => v.id !== d.hits[0].id) || d.hits[0];
    // [saved as, on the button, in the comment]
    // Someone who has stopped, or died, is never asked for new music or a gig. Same keys, so the counts still line up.
    const WISHES = d.channel.past ? [
      ['live', 'more old live shows', 'more old live shows please'],
      ['like', `more from the “${cut(d.hits[0].song)}” days`, `more from the “${d.hits[0].song}” days please`],
      ['back', `“${cut(old.song)}” in better quality`, `“${old.song}” in better quality please`],
      ['new', 'songs we’ve never heard', 'songs we’ve never heard please'],
      ['tour', 'a whole concert', 'a whole concert please'],
      ['bts', 'behind the scenes', 'more behind the scenes'],
      ['shorts', 'short clips', 'more short clips'],
      ['wait', 'i still play them all the time', 'i still play them all the time'],
    ] : [
      ['live', 'more live videos', 'more live videos please'],
      ['like', `more like “${cut(d.hits[0].song)}”`, `more songs like “${d.hits[0].song}” please`],
      ['back', `“${cut(old.song)}” again`, `play “${old.song}” again`],
      ['new', 'new music!', 'new music please'],
      ['tour', 'a gig near me', 'come and play near me'],
      ['bts', 'behind the scenes', 'more behind the scenes'],
      ['shorts', 'more shorts', 'more shorts'],
      ['wait', 'can’t wait for what’s next', 'can’t wait for what’s next'],
    ];
    // A skin can put them its own way. The keys, and so the counts, stay the same.
    WISHES.forEach((w, i) => { if (SKIN?.wishes?.[w[0]]) WISHES[i] = [w[0], ...SKIN.wishes[w[0]]]; });
    // The latest video that takes comments is where a message is most likely to be seen.
    const post = [d.last, ...d.hits].find(v => v && v.comments !== null) || d.hits[0], picked = new Set();
    const s = slide('vote', 'var(--red)', 'var(--ink)', `
      <h2>${d.channel.past ? 'circle what you’d love to see.' : 'circle what you want!'}</h2>
      <div class="stage"><div class="letter"><p class="dear">${d.channel.past ? 'we’d love…' : `dear ${esc(clip(d.channel.name.toLowerCase(), 18))}, can we have…`}</p><div class="asks">${WISHES.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="false" aria-label="vote for: ${esc(t)}"><i aria-hidden="true"><svg viewBox="-1.3 -1.9 2.6 2.5"><path d="${HEART}"/></svg></i><span>${esc(t)}</span><b></b></button>`).join('')}</div>
        <canvas class="ink" aria-hidden="true"></canvas><canvas class="fx" aria-hidden="true"></canvas>
        <div class="pen" aria-hidden="true"><svg viewBox="0 0 90 90"><g stroke="#111" stroke-width="4" stroke-linejoin="round"><path d="M3 87L11 66 24 79Z" fill="#ffd23e"/><path d="M11 66L62 15 75 28 24 79Z" fill="#ff5db1"/><path d="M52 25L62 15 75 28 65 38Z" fill="#b06bff"/></g><path d="M20 66L54 32" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/><g transform="translate(75 20) rotate(45) scale(11)"><path d="${HEART}" fill="#ff3b2f" stroke="#111" stroke-width=".36"/></g></svg></div></div></div>
      <div class="tell"><p class="say" aria-live="polite">circle as many as you like, <br>or just tap them.</p><a class="pill" href="${watch(post.id)}" target="_blank" rel="noopener" hidden>comment on youtube${OUT}</a></div>`, el => {
      const btns = $$('.asks button', el), say = $('.say', el), paper = $('.letter', el), cv = $('.ink', el);
      const box = $('.asks', el), tellBtn = $('.pill', el), g = glitter(cv, $('.fx', el), $('.pen', el), 90);
      let W = 0, H = 0, stop = () => {}, queue = Promise.resolve();
      const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      const spot = n => { const a = paper.getBoundingClientRect(), b = n.getBoundingClientRect(); return { l: b.left - a.left, r: b.right - a.left, t: b.top - a.top, h: b.height, y: b.top - a.top + b.height / 2 }; };
      const rest = () => { const h = spot($('.dear', el)); g.move(W - 50, h.t + h.h * .8); };
      // A loop round the words, a bit wonky, the way you would do it by hand.
      const loop = (b, ms, done) => {
        const w = spot($('span', b)), row = spot(b), l = Math.max(row.l + 8, w.l - 13), r = Math.min(W - 6, w.r + 15), cx = (l + r) / 2, rx = (r - l) / 2, ry = Math.min(row.h * .6, 36), k = Math.random();
        return g.draw(t => { const a = -2.5 + t * Math.PI * 2.16, z = 1 + Math.sin(t * 5 + k * 6) * .035; return [cx + Math.cos(a) * rx * z, row.y + Math.sin(a) * ry * (z + t * .08)]; }, ms, done);
      };
      const size = () => {
        if (paper.clientWidth === W && paper.clientHeight === H) return;
        W = paper.clientWidth; H = paper.clientHeight; g.size(W, H, Math.max(4.5, Math.min(7, H / 9 * .17)));
        [...btns.map(b => $('span', b)), $('.dear', el)].forEach(n => { n.style.fontSize = ''; const room = n.parentElement === paper ? W - 146 : n.parentElement.clientWidth - 112; const wide = n.scrollWidth; if (wide > room) n.style.fontSize = parseFloat(getComputedStyle(n).fontSize) * room / wide + 'px'; });
        btns.filter(b => picked.has(b.dataset.k)).forEach(b => loop(b, 0)); rest();
      };
      s.fit = () => { if (W) size(); };
      // Like any poll: vote first, then see how everyone else voted.
      const paint = w => {
        const sum = Object.values(w).reduce((a, b) => a + b, 0);
        btns.forEach(b => { const pc = sum ? Math.round((w[b.dataset.k] || 0) / sum * 100) : 0; b.style.setProperty('--w', pc / 100); $('b', b).textContent = pc ? pc + '%' : ''; });
        box.classList.add('voted'); tellBtn.hidden = false;
        say.textContent = sum > 1 ? `you voted! ${plural(sum, 'vote')} so far.` : 'you voted! and you’re the first.';
      };
      const call = async opts => { const r = await (DRAFT ? fetch(`/api/wish?id=${encodeURIComponent(d.channel.id)}`) : fetch('/api/wish', opts)); if (!r.ok) throw new Error(); return (await r.json()).wishes; };
      const choose = b => {
        if (picked.has(b.dataset.k)) return;
        picked.add(b.dataset.k); b.setAttribute('aria-pressed', 'true');
        const h = spot($('i', b)), n = btns.indexOf(b); g.love((h.l + h.r) / 2, h.y, 7);
        [0, .08, .16].forEach((t, i) => tone(scale[Math.min(9, n + i * 2)] * 2, .3, 'triangle', .2, t));
        queue = queue.then(async () => {
          try { paint(await call({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: d.channel.id, wish: b.dataset.k }) })); }
          catch { picked.delete(b.dataset.k); b.setAttribute('aria-pressed', 'false'); say.textContent = 'that vote didn’t go through. try again?'; }
        });
      };
      const tap = b => { stop(); if (!picked.has(b.dataset.k)) stop = loop(b, 480, () => setTimeout(rest, 350)); choose(b); };
      btns.forEach(b => { b.onclick = () => tap(b); });
      let pts = null; const before = document.createElement('canvas');
      const undo = () => { const c = cv.getContext('2d'); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); if (before.width) c.drawImage(before, 0, 0); c.restore(); };
      cv.onpointerdown = e => {
        stop(); before.width = cv.width; before.height = cv.height; before.getContext('2d').drawImage(cv, 0, 0);
        pts = [at(e)]; g.move(...pts[0], true); try { cv.setPointerCapture(e.pointerId); } catch { /* fine without it */ }
      };
      cv.onpointermove = e => {
        if (!pts) return;
        const all = e.getCoalescedEvents?.() ?? [];
        (all.length ? all : [e]).forEach(x => { const q = at(x), l = pts[pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 1.5) return; g.ink(...l, ...q); pts.push(q); });
        g.move(...pts[pts.length - 1], true);
      };
      cv.onpointercancel = () => { if (pts) { undo(); pts = null; rest(); } };
      cv.onpointerup = () => {
        if (!pts) return;
        const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), top = Math.min(...ys), low = Math.max(...ys), wide = Math.max(...xs) - Math.min(...xs), dy = ys[ys.length - 1] - ys[0]; pts = null;
        const rows = btns.map(b => ({ b, ...spot(b) }));
        // Straight up or down is someone moving on, not drawing.
        if (Math.abs(dy) > 55 && wide < Math.abs(dy) * .4) { undo(); rest(); go(cur + (dy < 0 ? 1 : -1)); return; }
        const near = y => rows.reduce((a, r) => (Math.abs(r.y - y) < Math.abs(a.y - y) ? r : a));
        if (wide < 12 && low - top < 12) { undo(); if (ys[0] > rows[0].t) tap(near(ys[0]).b); else rest(); return; }
        setTimeout(rest, 500);
        // Round one line, or round a few. A line drawn under the words counts too.
        const h = rows[0].h, got = low - top > h * .8 ? rows.filter(r => r.y > top + h * .4 && r.y < low - h * .4) : [];
        if (low < rows[0].t) return; // a doodle at the top of the letter
        (got.length ? got : [near((top + low) / 2 - (low - top < h * .5 ? h * .2 : 0))]).forEach(r => choose(r.b));
      };
      $('.pill', el).onclick = async () => {
        const want = WISHES.filter(w => picked.has(w[0])).map(w => w[2]);
        const text = `${want.join('. ')}. ❤️`;
        // A plain link does the opening. Opened from code, the YouTube app can land on its own home page instead of the video.
        const copied = navigator.clipboard?.writeText(text);
        try { await copied; say.textContent = 'copied! paste it in the comments under their video.'; } catch { say.textContent = `leave this under their video: “${text}”`; }
      };
      return fresh => {
        size(); if (!fresh) return;
        // The pen shows what it does: it signs a little heart by the name.
        const h = spot($('.dear', el)), z = Math.min(h.h * .3, 14), x = W - 62, y = h.y;
        stop = SKIN?.sign ? g.draw(t => SKIN.sign(t, x, y, z), 1100, () => { g.love(x + z, y, 6); setTimeout(rest, 300); }) : g.draw(t => { const a = t * Math.PI * 2; return [x + z * Math.pow(Math.sin(a), 3) * 1.15, y - z * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 14]; }, 1100, () => setTimeout(rest, 300));
      };
    });
    return s;
  }

  /* 10. ideas */
  function slot(d) {
    // Their most watched songs, without the "(live at...)" on the end: nobody dreams of a live version of a live version.
    const tidy = v => clip(v.song.toLowerCase().replace(/\s*[([][^)\]]*\b(live|lyrics?|video|audio|version|acoustic|unplugged|remix|mix|edit|cut|unedited)\b[^)\]]*[)\]]/g, '').replace(/\s*[([]?\b(ft|feat|featuring)\b\.?\s.*$/, '').trim() || v.song.toLowerCase(), 34);
    // A DJ's biggest videos are often whole sets, and nobody wants the demo of a festival. Anything over ten minutes isn't a song, unless that's all there is.
    const short10 = d.hits.filter(v => v.dur <= 600), tunes = short10.length ? short10 : d.hits;
    const songs = [...new Set(tunes.map(tidy))].slice(0, 7), old = [...tunes].sort((a, b) => a.at < b.at ? -1 : 1)[0];
    const S = w => () => `${w} “${pick(songs)}”`;
    // Reads as one sentence down the three boxes. Each is something YouTube's artist guide recommends, put the way a fan would dream it. The first item is how a vote is saved.
    const ideas = d.channel.past ? [
      ['live', 'a whole concert', () => 'from the vaults', 'cleaned up and loud'],
      ['lyric', 'the first lyrics', S('to'), 'crossings-out and all'],
      ['demo', 'the very first demo', S('of'), 'rough bits and all'],
      ['making', 'the story', S('of'), 'by the people in the room'],
      ['fans', 'a fan video', S('for'), 'full of your stories'],
      ['party', 'a watch party', () => 'for an old concert', 'with fans in the chat'],
      ['words', 'a sing-along', S('to'), 'with the words on screen'],
    ] : [
      ['words', 'a sing-along', S('to'), 'with the words on screen'],
      ['live', 'a live version', S('of'), 'in one take'],
      ['lyric', 'a lyric video', S('for'), 'in their own handwriting'],
      ['demo', 'the very first demo', S('of'), 'rough bits and all'],
      ['remix', 'a silly remix', S('of'), 'way too fast'],
      ['reply', 'a video reply', () => 'to a fan’s comment', 'and it could be yours'],
      ['birthday', 'a birthday video', () => `for “${clip(old.song.toLowerCase(), 30)}”`, 'with actual cake'],
      ['fans', 'a fan video', S('for'), 'made from your clips'],
      ['party', 'a watch party', () => 'for the next video', 'with them in the chat'],
      ['making', 'the story', S('of'), 'from first idea to finished'],
    ];
    if (SKIN?.ideas) ideas.splice(0, ideas.length, ...SKIN.ideas(S));
    // What this artist's fans already like most, turned into something new. These come first.
    const more = {
      live: [['live', 'a live version', S('of'), 'in one take'], ['live', 'a tiny gig', () => 'in a fan’s kitchen', 'neighbours invited']],
      acoustic: [['acoustic', 'an acoustic version', S('of'), 'by candlelight']],
      lyric: [['lyric', 'a lyric video', S('for'), 'in their own handwriting'], ['words', 'a sing-along', S('to'), 'with the words on screen']],
      visualiser: [['visual', 'a dreamy visualiser', S('for'), 'to get lost in']],
      bts: [['making', 'the making', S('of'), 'bloopers and all'], ['making', 'a day behind the scenes', () => 'from breakfast to bedtime', 'nothing cut out']],
      documentary: [['making', 'a proper film', S('about'), 'popcorn ready']],
      interview: [['chat', 'a long chat', S('about'), 'with fans asking the questions']],
      audio: [['audio', 'a stripped-back version', S('of'), 'headphones on']],
      tour: [['making', 'a tour diary', () => 'city by city', 'snacks included']],
      vlog: [['vlog', 'a vlog', () => 'from the studio', 'snacks included'], ['vlog', 'a vlog', S('about making'), 'start to finish']],
      dance: [['dance', 'a dance video', S('for'), 'filmed in one go'], ['dance', 'a dance lesson', S('for'), 'nice and slow']],
      cover: [['cover', 'a surprise cover', () => 'of a song fans pick', 'no clues']],
      reaction: [['react', 'a reaction video', () => 'to fans singing along', 'tissues ready']],
    };
    const then = { live: 'live', acoustic: 'live', lyric: 'words', audio: 'demo', bts: 'making', documentary: 'making', interview: 'making', tour: 'making' };
    const loved = d.love.rows.filter(r => r.key !== 'omv' && called(r) && (!d.channel.past || then[r.key]) && r.per1000 >= d.love.rows[0].per1000 / 2).slice(0, 3).map((r, i) => {
      const x = r.key === 'series' ? ['series', `a new “${r.label}”`, () => 'extra long', 'just for fans'] : d.channel.past ? ideas.find(x => x[0] === then[r.key]) : pick(more[r.key]);
      return [...x, `fans ${i ? 'love' : 'adore'} ${called(r)}, so…`];
    });
    const watched = d.channel.past ? ['live', 'a lost performance', () => `of “${songs[0]}”`, 'never seen before', `“${songs[0]}” is their most watched, so…`] : ['next', 'part two', () => `of “${songs[0]}”`, 'what happens next?', `“${songs[0]}” is their most watched, so…`];
    const best = [loved[0], watched, ...loved.slice(1)].filter(Boolean).filter((x, i, a) => a.findIndex(y => y[1] === x[1]) === i);
    if (d.quiet > 60 && !d.channel.past) ideas.push(['hello', 'a quick hello', () => 'from the sofa', 'just because']);
    return slide('dream video', '#ffb9dd', 'var(--ink)', `
      <h2>dream up ${d.channel.past ? 'the' : 'their'} next video.</h2>
      <div class="stage"><div class="fruit"><div class="dream"><svg viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true"><path d="M58 186C20 190 2 160 14 134C-6 108 12 72 44 70C44 34 88 14 118 32C140 2 194 0 216 24C244 2 298 6 310 36C348 26 382 52 374 86C402 104 402 150 372 160C366 192 326 204 302 190C280 216 232 218 210 198C186 220 132 218 114 196C94 208 68 204 58 186Z"/></svg><div class="reels" aria-live="polite"><div></div><div>zzz…</div><div></div></div></div><span class="puffs" aria-hidden="true"><i></i><i></i><i></i></span><button class="pull" type="button">dream one up</button></div></div>
      <p class="say why" aria-live="polite">tap the button to dream up a video.</p>`, el => {
      const rs = $$('.reels div', el), btn = $('.pull', el), why = $('.why', el); let bag = [], rolling = false;
      btn.onclick = () => {
        if (rolling) return; rolling = true; btn.classList.add('used');
        if (!bag.length) bag = [...best, ...mix(ideas.filter(x => !best.some(y => y[1] === x[1])))];
        const [key, a, b, c, because] = bag.shift(), final = [a, b(), c]; why.textContent = because || worded('dreaming…'); $('.fruit', el).classList.add('asleep');
        const spin = rs.map((r, i) => { if (calm) return 0; r.classList.add('roll'); return setInterval(() => { const x = pick(ideas); r.textContent = [x[1], x[2](), x[3]][i]; if (!i) tone(pick(scale) * 2, .3, 'sine', .13); }, 90); });
        rs.forEach((r, i) => setTimeout(() => {
          clearInterval(spin[i]); r.classList.remove('roll'); r.textContent = final[i]; tone(scale[i * 2 + 2], .5, 'sine', .4); tone(scale[i * 2 + 2] * 2, .6, 'sine', .15, .06);
          if (i < 2) return;
          $('.fruit', el).classList.remove('asleep');
          why.innerHTML = '<span>would you watch it?</span><button class="pill" type="button">yes! vote for it</button>';
          $('button', why).onclick = () => { bank('idea', key); sfx.stamp(); sfx.good(); why.textContent = worded('you voted! dream up another?'); };
          btn.textContent = worded('dream up another'); rolling = false; sfx.good();
        }, calm ? 0 : (because ? 1000 : 600) + i * 450));
      };
    });
  }

  /* 11. the card, and a way to subscribe, which happens on YouTube itself. It leaves the site, so it waits for the end */
  function card(d) {
    const c = d.channel;
    // What gets shared is the site, not this artist: the picture shows who they surfed, the words invite a friend to pick their own.
    // The address is in the words and on the picture, because some apps drop a link sent beside a picture.
    const site = 'channel-surf.vercel.app', invite = SKIN ? SKIN.invite() : `${clip(c.name, 30)} got “${d.type.name}” on channel surf 📺 what will your favourite artist get? https://${site}`;
    const s = slide('share it', 'var(--lilac)', 'var(--ink)', `
      <div class="stage"><div class="end"><canvas width="1080" height="1350" role="img" aria-label="${esc(SKIN?.alt || `${c.name}: ${d.type.name}. ${d.type.line}`)}"></canvas>
      <div class="acts"><button class="pill share" type="button">share it</button><button class="pill save" type="button">save it</button><button class="pill more" type="button">pick another artist</button></div>
      <a class="pill join" href="${join(c.id)}" target="_blank" rel="noopener"><svg viewBox="-100 -100 200 200" aria-hidden="true"><path d="M-84 52C-62 30-62 6-58-20C-52-60-30-80 0-80S52-60 58-20C62 6 62 30 84 52Z"/><circle cy="70" r="22"/></svg>subscribe to ${esc(clip(c.name.toLowerCase(), 18))}${OUT}</a>
      <small>public numbers from youtube, ${new Date(d.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. made by leon diaper</small></div></div>`, el => {
      const cv = $('canvas', el), x = cv.getContext('2d');
      const font = n => `800 ${n}px "Bricolage Grotesque","Arial Narrow",Arial,sans-serif`;
      const text = (t, X, Y, max, big, small = 30) => { let n = big; do { x.font = font(n); n -= 2; } while (n > small && x.measureText(t).width > max); x.fillText(t, X, Y); return n; };
      const paint = img => {
        if (SKIN) return SKIN.card(x, d, short);
        if ('fontStretch' in x) x.fontStretch = 'condensed';
        if ('letterSpacing' in x) x.letterSpacing = '-1px';
        x.fillStyle = '#111'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, 1080, 1350, 70) : x.rect(0, 0, 1080, 1350); x.fill();
        x.fillStyle = '#ff3b2f'; x.beginPath(); x.roundRect ? x.roundRect(40, 40, 1000, 760, 44) : x.rect(40, 40, 1000, 760); x.fill();
        x.fillStyle = '#111'; text(c.name.toLowerCase(), 84, 130, 900, 74);
        x.save(); x.beginPath(); x.arc(540, 390, 215, 0, 7); x.fillStyle = '#111'; x.fill(); x.beginPath(); x.arc(540, 390, 198, 0, 7); x.clip();
        if (img) x.drawImage(img, 342, 192, 396, 396); else { x.fillStyle = '#c9f53a'; x.fillRect(342, 192, 396, 396); }
        x.restore();
        x.fillStyle = '#111'; x.textAlign = 'center'; text(d.type.name, 540, 728, 920, 150); x.textAlign = 'left';
        x.fillStyle = '#f6efe0';
        // The set-up on one line and the punchline under it, big enough to read in a chat.
        const cut = d.type.line.indexOf('. ') + 1, said = cut ? [d.type.line.slice(0, cut), d.type.line.slice(cut + 1)] : [d.type.line];
        said.forEach((t, i) => text(t, 64, said.length > 1 ? 868 + i * 66 : 890, 950, 62));
        const stats = [[short(c.views), 'views'], c.subs !== null ? [short(c.subs), 'subscribers'] : [full(c.uploads), 'uploads'], [short(d.hits[0].views), 'biggest video']];
        stats.forEach(([n, l], i) => { const X = 64 + i * 330; x.fillStyle = ['#c9f53a', '#ff9fce', '#ffb81f'][i]; text(n, X, 1080, 300, 142); x.fillStyle = '#f6efe0'; text(l, X, 1140, 300, 44); });
        x.fillStyle = '#f6efe0'; text(`biggest song: ${d.hits[0].song.toLowerCase()}`, 64, 1244, 950, 50, 34); x.fillStyle = '#c9f53a'; text(`pick yours at ${site}`, 64, 1306, 950, 44);
      };
      paint();
      if (c.avatar && !SKIN) { const im = new Image(); im.onload = () => paint(im); im.src = c.avatar; }
      const blob = () => new Promise(r => (SKIN?.framed?.(cv) || cv).toBlob(r, 'image/png'));
      const flash = (b, t) => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1600); };
      const save = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = SKIN ? 'i-confess.png' : `${(c.handle || c.name).replace(/[^\w.-]/g, '')}-channel-surf.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
      $('.save', el).onclick = () => { tally('save'); save(); };
      $('.join', el).onclick = () => bank('go', 'subscribe');
      $('.share', el).onclick = async e => {
        tally('share');
        const b = e.currentTarget, file = new File([await blob()], SKIN ? 'i-confess.png' : 'channel-surf.png', { type: 'image/png' });
        const data = { text: invite };
        try {
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
          else if (navigator.share) await navigator.share(data);
          else { await navigator.clipboard.writeText(invite); flash(b, 'copied!'); }
        } catch (err) { if (err.name !== 'AbortError') flash(b, 'try save instead'); }
      };
      $('.more', el).onclick = () => { home(); at.value = ''; history.replaceState(null, '', location.pathname); at.focus(); };
      return fresh => { if (SKIN) paint(); if (fresh) sfx.good(); };
    });
    return s;
  }

  tally('open');
  const start = SKIN?.who || new URLSearchParams(location.search).get('c');
  $('#intro h1').textContent = SKIN?.name || 'channel surf';
  if (start) { at.value = start; tune(start, false, true); } else lucky(true);
})();
