/* channel surf: one YouTube channel, one screen at a time. Data comes from /api/surf. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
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
    stopVideo(); stopDrums();
    if (v.embed === false) { open(watch(v.id), '_blank', 'noopener'); return; }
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
    let p, list = [], bad = 0, held = false, nudged = 0, timer, api;
    const getApi = () => api ||= new Promise((ok, no) => {
      window.onYouTubeIframeAPIReady = ok;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.append(s);
      setTimeout(no, 5000);
    });
    const state = () => p?.getPlayerState?.() ?? -1;
    const check = () => { clearTimeout(timer); t.nudge = false; timer = setTimeout(() => { if (t.on && !held && ![1, 3].includes(state())) { t.nudge = true; label(); } }, 2600); };
    const events = {
      onStateChange: e => {
        if (e.data === 1) { t.unlocked = true; t.nudge = false; bad = 0; clearTimeout(timer); if (pending) launch(); label(); }
        if (e.data === 0) t.next();
        // Paused, but not by us (a call, a tab change, a stray tap): say how to get it going again.
        if (e.data === 2 && !held && t.on && !pending) {
          // A pause straight after a tap on our own page is a sound effect cutting in, not the viewer. Carry on, once.
          if (performance.now() - tapped < 1200 && nudged !== tapped) { nudged = tapped; setTimeout(() => p.playVideo(), 250); }
          check();
        }
      },
      onAutoplayBlocked: () => { t.nudge = true; label(); },
      onError: () => { if (++bad >= Math.min(4, list.length)) t.off(); else if (pending) { step(); p.cueVideoById(t.now.id); } else t.next(); },
    };
    const step = () => { const i = list.findIndex(v => v.id === t.now?.id); t.now = list[(i + 1) % list.length]; };
    t.load = async d => {
      const seen = new Set();
      list = d.hits.filter(v => v.embed !== false && !seen.has(v.song) && seen.add(v.song));
      t.on = false; bad = 0; held = false;
      if (!list.length || innerHeight < 600) return false;
      t.now = list[0];
      try {
        await getApi();
        if (!p) {
          await new Promise((ok, no) => {
            el.hidden = false; el.className = 'away';
            const made = new YT.Player('tvp', { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: t.now.id, playerVars: { playsinline: 1, rel: 0, controls: 0, disablekb: 1, fs: 0, origin: location.origin }, events: { ...events, onReady: () => { p = made; ok(); } } });
            setTimeout(no, 6000);
          });
        } else if (!t.unlocked) p.cueVideoById(t.now.id);
        t.on = true;
      } catch { el.hidden = true; }
      return t.on;
    };
    const spot = r => { ['left', 'top', 'width', 'height'].forEach(k => { el.style[k] = r ? r[k] + 'px' : ''; }); };
    t.inGlass = () => { el.hidden = false; el.className = ''; spot($('.glass').getBoundingClientRect()); };
    t.dock = () => { share(true); el.hidden = false; root.classList.add('tunes'); el.className = 'dock'; spot(null); };
    t.away = () => { root.classList.remove('tunes'); el.className = 'away'; spot(null); clearTimeout(timer); held = false; p?.pauseVideo?.(); };
    t.off = () => { t.on = false; share(false); t.away(); el.hidden = true; slides.forEach(s => s.fit?.()); if (pending) standby(pending); label(); };
    t.start = () => { if (t.on) { p.playVideo(); check(); } };
    t.play = v => { t.now = v; held = false; p.loadVideoById(v.id); check(); label(); };
    t.next = () => { step(); t.play(t.now); };
    t.hold = () => { if (t.on && !held) { held = true; clearTimeout(timer); p.pauseVideo(); share(false); } };
    t.resume = () => { if (t.on && held) { held = false; share(true); p.playVideo(); check(); } };
    t.mute = m => { if (p) m ? p.mute() : p.unMute(); };
    let was = false;
    document.addEventListener('visibilitychange', () => { if (!t.on) return; if (document.hidden) { was = state() === 1; if (was) p.pauseVideo(); } else if (was) { p.playVideo(); check(); } });
    return t;
  })();

  /* ---------- sound, all made on the spot ---------- */
  let ac, out, loud = true, justWoke = false;
  const wake = () => {
    if (!ac) {
      // An iPhone on silent mutes website sound unless the page says it is playing media.
      if (navigator.audioSession) share(tv.on);
      else if (/iP(hone|ad|od)/.test(navigator.userAgent)) hush = new Audio(silence());
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = new A(); out = ac.createGain(); out.gain.value = .85;
      // Loud enough for a phone speaker, with a limiter so nothing distorts.
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .12;
      out.connect(lim).connect(ac.destination);
      ac.addEventListener('statechange', woken);
    }
    if (hush?.paused && loud && !tv.on) { hush.loop = true; hush.play().catch(() => {}); }
    if (ac.state !== 'running') ac.resume().then(woken).catch(() => {});
    woken();
  };
  let awake = false, hush = null;
  // iPhones give one sound source priority. While a video plays, our effects have to mix in quietly or they stop it.
  const share = mix => { hush?.pause(); if (navigator.audioSession) { try { navigator.audioSession.type = mix ? 'ambient' : 'playback'; } catch { /* not supported */ } } };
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
  const under = () => (tv.on && !root.classList.contains('beat') ? .4 : 1);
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
  const scale = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880];
  const sfx = {
    on: () => { hiss(.35, 900, .3); tone(180, .5, 'triangle', .35, 0, 900); tone(1047, .3, 'square', .1, .42); },
    tick: () => tone(700, .05, 'square', .08),
    good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, 'square', .13, i * .07)),
    nope: () => { tone(330, .16, 'triangle', .3); tone(262, .26, 'triangle', .3, .14); },
    zap: () => hiss(.13, 1400, .16),
    pop: () => tone(260, .09, 'sine', .4, 0, 760),
    // Phone speakers cannot play a deep kick, so it gets a knock on top.
    kick: (v = 1) => { tone(150, .24, 'sine', .9 * v, 0, 42); tone(420, .09, 'triangle', .55 * v, 0, 110); hiss(.012, 2500, .3 * v); },
    clap: (v = 1) => { hiss(.03, 1300, .4 * v, 0, 'bandpass'); hiss(.17, 1500, .5 * v, .025, 'bandpass'); },
    hat: (v = 1) => hiss(.06, 7500, .32 * v),
  };

  /* ---------- telly static ---------- */
  const snow = (cv, light) => {
    const c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height), px = new Uint32Array(im.data.buffer);
    for (let i = 0; i < px.length; i++) { const v = Math.random() < .5 ? 17 : light; px[i] = 0xff000000 | v << 16 | v << 8 | v; }
    c.putImageData(im, 0, 0);
  };
  const zap = () => {
    if (calm) return;
    const z = $('#zap'); let n = 0;
    const go = () => { snow(z, 246); z.style.opacity = n < 5 ? .75 : 0; if (n++ < 5) setTimeout(go, 28); };
    go();
  };

  /* ---------- intro ---------- */
  const form = $('#form'), at = $('#at'), status = $('#status');
  const LUCKY = ['@gorillaz', '@arcticmonkeys', '@LittleSimz', '@officialcharlixcx', '@fontainesdc', '@thevaccinesuk', '@ezracollective', '@wetlegband'];
  const WAIT = ['warming up the telly', 'counting your views. there are a few', 'reading the comments so you don’t have to', 'finding your biggest fan', 'asking the algorithm nicely', 'dusting the shelves'];
  const OOPS = {
    handle: 'can’t read that one. try the artist’s name?',
    missing: 'couldn’t find that one. got their @?',
    empty: 'found you! but no public videos yet. a blank canvas. lovely.',
    slow: 'steady on. give it an hour, then surf some more.',
    full: 'so many people surfing today. back tomorrow!',
    off: 'the telly’s unplugged right now. try again later.',
    broke: 'lost the signal for a second. try again?',
  };
  let snowing, chatter;
  const busy = on => {
    form.classList.toggle('busy', on); $('#tune').disabled = on; at.readOnly = on;
    clearInterval(snowing); clearInterval(chatter);
    $('#tonight').textContent = on ? 'one sec…' : 'type an artist, or drop an @.';
    if (!on) return;
    snow($('#snow'), 246);
    if (!calm) snowing = setInterval(() => snow($('#snow'), 246), 70);
    let i = 0; status.textContent = WAIT[0];
    chatter = setInterval(() => { status.textContent = WAIT[++i % WAIT.length]; sfx.tick(); }, 1500);
  };
  let demo = false, pending = null;
  // Phones only allow sound after a real tap (swiping does not count), so the first screen waits to be switched on.
  const standby = d => {
    pending = d; form.classList.toggle('standby', !!d); form.classList.toggle('video', !!d && tv.on);
    $('#tonight').textContent = d && tv.on ? `tonight: ${clip(d.channel.name.toLowerCase(), 30)}. press play.` : d ? 'your telly’s warm.' : 'type an artist, or drop an @.';
    $('#tonight').style.setProperty('--n', $('#tonight').textContent.length || 1);
    $('#tune span').textContent = d ? 'switch on' : 'tune in';
    $('#lucky').textContent = d ? 'or pick your own artist' : 'no idea? surprise me';
    $('#intro h1').textContent = d ? 'channel surf' : 'who’s on?';
    status.style.setProperty('--n', d ? Math.max(7, ...clip(d.channel.name, 30).split(/\s+/).map(w => w.length)) : 7);
    status.innerHTML = d ? `<span><small>tonight</small>${esc(clip(d.channel.name.toLowerCase(), 30))}</span>` : '';
    if (d && tv.on) tv.inGlass();
  };
  const launch = () => { const d = pending; standby(null); show(d); zap(); };
  const home = () => { stopDrums(); stopVideo(); tv.away(); feed.hidden = true; bar.hidden = true; $('#intro').hidden = false; $('#intro h1').textContent = 'who’s on?'; };
  const tune = async (who, isDemo = false, arriving = false) => {
    who = who.trim();
    if (!who) { status.textContent = 'pop a name in first'; at.focus(); return; }
    if (form.classList.contains('busy')) return;
    busy(true); sfx.zap(); $('#maybe').innerHTML = '';
    let d, maybe = [], why = 'broke';
    try {
      const r = await fetch('/api/surf?c=' + encodeURIComponent(who));
      const j = await r.json();
      if (r.ok) d = j; else { why = j.error; maybe = j.maybe || []; }
    } catch { /* offline: the message below covers it */ }
    const music = !!d && await tv.load(d);
    busy(false);
    // A random artist is only the welcome. If it will not load, go straight to the question.
    if (!d && isDemo) { at.value = ''; $('#intro h1').textContent = 'who’s on?'; return; }
    if (!d) {
      sfx.nope();
      $('#intro h1').textContent = 'who’s on?';
      status.textContent = maybe.length ? (why === 'which' ? 'ooh, which one?' : 'not quite. one of these?') : OOPS[why] || OOPS.broke;
      $('#maybe').innerHTML = maybe.map(m => `<button class="pill" type="button" data-at="${esc(m.handle)}">${esc(m.name.toLowerCase())} <small>${short(m.subs)}</small></button>`).join('');
      $$('#maybe button').forEach(b => { b.onclick = () => { at.value = b.dataset.at; tune(b.dataset.at); }; });
      return;
    }
    status.textContent = '';
    demo = isDemo;
    history.replaceState(null, '', demo ? location.pathname : '?c=' + encodeURIComponent(d.channel.handle || d.channel.id));
    if (document.fonts) await Promise.race([document.fonts.load('800 80px "Bricolage Grotesque"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
    // The first video needs a tap on it. After that the same player can carry on by itself.
    if (music ? !tv.unlocked : arriving && !awake) standby(d);
    else { show(d); if (music) tv.play(tv.now); }
  };
  form.addEventListener('submit', e => {
    e.preventDefault(); at.blur();
    if (!pending) return tune(at.value);
    launch(); tv.start();
  });
  $('.glass').onclick = () => { if (pending) form.requestSubmit(); };
  addEventListener('resize', () => { if (pending && tv.on) tv.inGlass(); });
  let lastLucky;
  const lucky = arriving => { lastLucky = pick(LUCKY.filter(x => x !== lastLucky)); at.value = lastLucky; tune(lastLucky, true, arriving === true); };
  $('#lucky').onclick = () => { if (!pending) return lucky(); standby(null); tv.away(); at.value = ''; at.focus(); };
  at.addEventListener('input', () => {
    status.textContent = '';
    const a = (rand(2) ? 1 : -1) * (5 + rand(9));
    if (!calm) { $('.ear.l').style.transform = `rotate(${a}deg)`; $('.ear.r').style.transform = `rotate(${-a / 2}deg)`; }
    tone(pick(scale), .06, 'square', .07);
  });

  /* ---------- the feed ---------- */
  let D, slides = [], cur = -1, stopDrums = () => {};
  const feed = $('#feed'), bar = $('#bar');
  const slide = (name, bg, fg, html, setup) => ({ name, bg, fg, html, setup });

  function show(d) {
    D = d; stopDrums(); stopVideo(); cur = -1;
    slides = [title, number, d.hits.length >= 3 && duel, d.hits.length >= 3 && skyline, demo && yours, d.trophies.length >= 2 && awards, d.love && (d.love.rows.length > 1 || (d.love.rows.length && d.love.video)) && clapometer, d.shorts && washing, drums, d.last && dust, d.comments.length && talk, requests, stickers, slot, card].filter(Boolean).map(f => f(d));
    feed.innerHTML = slides.map((s, i) => `<section class="s wait" data-i="${i}" aria-label="${esc(s.name)}" style="--bg:${s.bg};--fg:${s.fg}">${s.html}</section>`).join('');
    if (tv.on) tv.dock();
    $('#mine').hidden = !demo;
    $('#intro').hidden = true; feed.hidden = false; bar.hidden = false; feed.scrollTop = 0;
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
    if (slides[cur]) $('#chan').innerHTML = !awake && cur === 0 ? 'tap for sound' : `ch ${cur + 1}<span>. ${esc(slides[cur].name)}</span>`;
  };
  function enter(i) {
    if (i === cur || !slides[i]) return;
    stopDrums(); stopVideo();
    if (cur >= 0) { sfx.zap(); zap(); }
    cur = i;
    const s = slides[i], fresh = s.el.classList.contains('wait');
    s.el.classList.remove('wait'); s.el.classList.add('on');
    bar.style.setProperty('--bg', s.bg); bar.style.setProperty('--fg', s.fg); $('#tv').style.setProperty('--case', s.bg === 'var(--red)' ? 'var(--ink)' : 'var(--red)'); $('#tv').style.setProperty('--knob', s.bg === 'var(--red)' ? 'var(--cream)' : 'var(--ink)');
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(s.el).backgroundColor;
    $('#chan').textContent = ''; label();
    const end = i === slides.length - 1;
    $('#next span').textContent = end ? 'again' : 'next channel';
    $('#next').setAttribute('aria-label', end ? 'back to the first channel' : 'next channel');
    $('#next').classList.toggle('last', end);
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
  $('#mine').onclick = () => { home(); at.value = ''; at.focus(); };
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

  /* 1. name in lights */
  function title(d) {
    const c = d.channel, words = c.name.toLowerCase().split(/\s+/).filter(Boolean);
    while (words.length > 4) { let k = 0; for (let i = 1; i < words.length - 1; i++) if ((words[i] + words[i + 1]).length < (words[k] + words[k + 1]).length) k = i; words.splice(k, 2, words[k] + ' ' + words[k + 1]); }
    const letters = w => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(w)].map(x => x.segment) : [...w]).map(l => `<b>${l === ' ' ? '&nbsp;' : esc(l)}</b>`).join('');
    const s = slide('tonight', 'var(--red)', 'var(--ink)', `
      <p class="say">${demo ? 'tonight, you are' : 'tonight on youtube'}</p>
      <div class="stage"><div class="name" role="img" aria-label="${esc(c.name)}">${words.map(w => `<div>${letters(w)}</div>`).join('')}</div></div>
      <div class="who">${c.avatar ? `<div class="disc"><img alt="" src="${esc(c.avatar)}"></div>` : ''}<p class="say">${c.subs !== null ? `${short(c.subs)} subscribers.<br>` : ''}on air since ${c.since.slice(0, 4)}.<br>tap your name. it’s an instrument.</p></div>`, el => {
      const box = $('.name', el), hop = (b, n, hush) => { b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); if (!hush) tone(scale[n % scale.length], .3, 'triangle', .35); };
      s.fit = () => fit(box, $$('.name>div', el), true, .86);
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
      [500, x => `that’s a sold-out 500-cap venue, ${round(x)} nights running.`],
      [87, x => `that’s ${round(x)} completely full double-decker buses.`],
    ].filter(([n]) => v / n >= 1.5 && v / n <= 20000).map(([n, f]) => f(v / n));
    if (!facts.length) facts.push('and every one of them chose you.');
    let k = 0;
    const s = slide('the big number', 'var(--lime)', 'var(--ink)', `
      <h2>views. all time.</h2>
      <div class="stage"><div class="big" role="img" aria-label="${full(v)} views"></div></div>
      <p class="say fact" aria-live="polite"></p>
      <div><button class="pill" type="button">put it another way</button></div>`, el => {
      const box = $('.big', el), str = full(v);
      // Break the number at its commas in whichever way fills the space best.
      const parts = str.split(/(?<=,)/);
      const draw = n => {
        const lines = Array(n).fill(''); parts.forEach((x, i) => { lines[Math.min(n - 1, Math.floor((i + (n - parts.length % n) % n) * n / (parts.length + (n - parts.length % n) % n)))] += x; });
        box.innerHTML = lines.map(x => `<span>${x}</span>`).join(''); fit(box, $$('span', box), false, .79); return parseFloat(box.firstChild.style.fontSize);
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
    const s = slide('play your cards', 'var(--lilac)', 'var(--ink)', `
      <h2>which one’s bigger?</h2>
      <div class="stage"><div class="duel"></div></div>
      <p class="say" aria-live="polite">tap the video with more views.</p>`, el => {
      const box = $('.duel', el), say = $('.say', el);
      const pairs = [], h = d.hits;
      for (let a = 0; a < h.length; a++) for (let b = a + 1; b < h.length; b++) if (h[a].views > h[b].views * 1.05 && h[a].song !== h[b].song) pairs.push([h[a], h[b]]);
      let deck = mix(pairs), n = 0, right = 0;
      const deal = () => {
        if (n === 3 || !deck.length) {
          say.innerHTML = `${['nobody knows their own numbers. that’s what we’re here for.', 'one right. you were being modest.', 'two right. that’s a proper fan.', 'three from three. do you work here?'][right] || ''} <button class="pill" type="button">go again</button>`;
          $('button', say).onclick = () => { n = 0; right = 0; if (deck.length < 3) deck = mix(pairs); say.textContent = 'tap the video with more views.'; deal(); };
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
            say.textContent = ok ? pick(['correct. you’ve been watching.', 'yes! ears of gold.', 'right you are.']) : pick(['ooh, close. they’re all winners.', 'nope! but great taste.', 'the other one. sneaky.']);
            ok ? sfx.good() : sfx.nope();
            setTimeout(deal, 2000);
          };
        });
      };
      if (pairs.length) deal(); else { box.innerHTML = ''; say.textContent = 'they’re all neck and neck. very fair of you.'; }
    });
    return s;
  }

  /* 4. skyline: bar heights are to scale */
  function skyline(d) {
    const top = d.hits.slice(0, 5), order = [3, 1, 0, 2, 4].filter(i => top[i]), p = d.share === null ? 0 : Math.round(d.share * 100);
    const head = p >= 15 ? `one song is ${p}% of all your views. what a unit.` : 'look at that skyline.';
    return slide('top of the pops', 'var(--gold)', 'var(--ink)', `
      <h2>${head}</h2>
      <div class="stage"><div class="city"><div class="bill"><div class="tv"></div><p></p></div><div class="row">${order.map((i, n) =>
        `<button type="button" data-i="${i}" style="--n:${n}" aria-label="${esc(top[i].song)}, ${full(top[i].views)} views">${short(top[i].views)}<i style="--h:${(top[i].views / top[0].views * 86).toFixed(1)}%"></i></button>`).join('')}</div></div></div>
      <p class="say">your five biggest, to scale. ${tv.on ? 'tap a building to play it.' : 'tap a building, press play.'}</p>`, el => {
      const set = i => {
        const v = top[i], box = $('.tv', el);
        stopVideo();
        box.innerHTML = press(v);
        box.onclick = () => { if (!box.classList.contains('playing')) playVideo(box, v); };
        $('.bill p', el).innerHTML = `${esc(clip(v.song.toLowerCase(), 48))}<small>${full(v.views)} views. ${v.at.slice(0, 4)}. <a href="${watch(v.id)}" target="_blank" rel="noopener">youtube ↗</a></small>`;
        $$('.row button', el).forEach(x => x.classList.toggle('sel', +x.dataset.i === i));
      };
      $$('.row button', el).forEach(b => { b.onclick = () => { const v = top[b.dataset.i]; set(+b.dataset.i); if (tv.on && v.embed !== false) tv.play(v); tone(scale[8 - b.dataset.i * 2], .3, 'triangle', .4); }; });
      set(0);
      return fresh => { if (fresh) order.forEach((i, n) => tone(scale[8 - i * 2], .25, 'triangle', .3, .25 + n * .09)); };
    });
  }

  /* ad break: only when we picked the artist */
  function yours(d) {
    return slide('ad break', '#7fd0ff', 'var(--ink)', `
      <h2>wait. you’re not ${esc(clip(d.channel.name.toLowerCase(), 24))}?</h2>
      <div class="stage"><form class="swap"><label class="say" for="swap">type a name or an @ and we’ll change the channel.</label>
      <input id="swap" type="text" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="artist" maxlength="200"><button class="pill" type="submit">do mine</button></form></div>
      <p class="say">or keep surfing. more ${esc(clip(d.channel.name.toLowerCase(), 24))} after this.</p>`, el => {
      $('form', el).onsubmit = e => { e.preventDefault(); const v = $('input', el).value.trim(); if (!v) return $('input', el).focus(); home(); at.value = v; tune(v); };
      $('input', el).oninput = () => tone(pick(scale), .06, 'square', .07);
    });
  }

  /* 5. the surfies: a small awards show. The trophy is our own telly, in gold. */
  function awards(d) {
    const all = d.trophies, asked = `you’re up for ${all.length === 2 ? 'both' : 'all of them'}. pick an envelope.`;
    return slide('the surfies', 'var(--forest)', 'var(--cream)', `
      <h2>welcome to the surfies.</h2>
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
        scene(() => { pod.hidden = true; env.hidden = false; h.textContent = sweep ? 'a clean sweep. take a bow.' : 'and the next award…'; }, 120, () => {
          say.textContent = sweep ? `${all.length} surfies. you’re going to need a bigger shelf.` : `${all.length - won.size} to go. pick an envelope.`;
          if (sweep) { sfx.applause(2.6); confetti($('.conf', el), 160); }
        });
      };
      const present = i => {
        if (busy) return;
        const t = all[i], v = t.video, on = tv.on && v.embed !== false;
        h.textContent = 'and the award goes to…'; say.textContent = '…';
        for (let k = 0; k < 22; k++) sfx.clapSoft(k * .045);
        scene(() => {
          won.add(i);
          const b = env.children[i]; b.classList.add('open'); b.setAttribute('aria-label', `${t.name}: ${v.song}. see it again`);
          env.hidden = true; pod.hidden = false;
          pod.innerHTML = `<i class="beam"></i><div class="prize"><svg viewBox="0 0 80 22" aria-hidden="true"><path d="M40 22L20 3M40 22L60 3"/></svg><div class="gold">${still(v.id)}<span><b></b><b></b></span></div><i class="neck"></i><div class="plinth">${esc(t.name)}</div></div>
            <p class="to"><b>${esc(clip(v.song.toLowerCase(), 46))}</b><small>${esc(t.line)}</small></p>`;
        }, 620, () => {
          sfx.good(); sfx.applause(1.8); confetti($('.conf', el), 90);
          if (on) tv.play(v); // walk-on music
          say.innerHTML = `<button class="pill" type="button">${won.size === all.length ? 'take a bow' : 'next award'}</button>${on ? '' : ` <a href="${watch(v.id)}" target="_blank" rel="noopener">watch it ↗</a>`}`;
          $('button', say).onclick = back;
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
    const W = cv.width = cv.clientWidth, H = cv.height = cv.clientHeight, c = cv.getContext('2d'), cols = ['#ffb81f', '#ff3b2f', '#c9f53a', '#ff9fce', '#7fd0ff', '#f6efe0'];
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

  /* the clapometer: which format gets the most likes per view, once the music videos are out of the running */
  function clapometer(d) {
    const NAMES = {
      live: ['live', 'they love you live.', 'live ones'], lyric: ['lyric videos', 'they love a singalong.', 'lyric videos'],
      visualiser: ['visualisers', 'they love a visualiser.', 'visualisers'], acoustic: ['acoustic', 'they love you unplugged.', 'acoustic ones'],
      bts: ['behind the scenes', 'they love a nose around.', 'peeks behind the curtain'], documentary: ['documentaries', 'they love a good story.', 'documentaries'],
      interview: ['interviews', 'they love hearing you talk.', 'interviews'], audio: ['just the audio', 'they love just the song.', 'audio ones'], tour: ['tour films', 'they love you on tour.', 'tour films'],
    };
    const rows = d.love.rows.filter(r => NAMES[r.key]), mv = d.love.video, top = Math.max(rows[0].per1000, mv || 0), turn = n => -84 + 168 * .94 * n / top, num = n => (n >= 10 ? Math.round(n) : +n.toFixed(1));
    const close = rows[1] && rows[1].per1000 > rows[0].per1000 * .93;
    return slide('the clapometer', '#7fd0ff', 'var(--ink)', `
      <h2>music videos aside, what do fans love?</h2>
      <div class="stage"><div class="clap"><svg viewBox="-10 -16 320 186" role="img" aria-label="${rows.map(r => `${NAMES[r.key][0]}: ${num(r.per1000)} likes for every 1,000 views`).join('. ')}">
        ${['#f6efe0', '#c9f53a', '#ffb81f', '#ff7b1c', '#ff3b2f'].map((c, i) => { const a = Math.PI * (1 - i / 5), b = Math.PI * (1 - (i + 1) / 5), p = (r, t) => `${(150 + r * Math.cos(t)).toFixed(1)} ${(152 - r * Math.sin(t)).toFixed(1)}`; return `<path fill="${c}" stroke="#111" stroke-width="5" stroke-linejoin="round" d="M${p(140, a)}A140 140 0 0 1 ${p(140, b)}L${p(78, b)}A78 78 0 0 0 ${p(78, a)}Z"/>`; }).join('')}
        ${mv ? `<g transform="rotate(${turn(mv).toFixed(1)} 150 152)"><path d="M139 -14h22l-11 20z" fill="#111"/></g>` : ''}
        <g class="needle"><path d="M143 152L150 26L157 152Z" fill="#111"/></g><circle cx="150" cy="152" r="15" fill="#111"/></svg>
      <div class="acts4">${rows.map((r, i) => `<button type="button" data-i="${i}"><span>${NAMES[r.key][0]}</span><b>${num(r.per1000)}</b></button>`).join('')}</div></div></div>
      <p class="say" aria-live="polite">hands ready…</p>`, el => {
      const needle = $('.needle', el), btns = $$('.acts4 button', el), say = $('.say', el);
      const swing = i => { needle.style.transform = `rotate(${turn(rows[i].per1000)}deg)`; btns.forEach((b, k) => b.classList.toggle('sel', k === i)); };
      const show = i => {
        const r = rows[i]; swing(i);
        const vs = mv ? (r.per1000 > mv ? ` that beats the music videos, on ${num(mv)}.` : ` the little arrow is music videos.`) : '';
        say.textContent = i ? `${NAMES[r.key][0]}: ${num(r.per1000)} likes for every 1,000 views. very respectable.` : `${num(r.per1000)} likes for every 1,000 views${close ? ', by a whisker' : ''}.${vs} more ${NAMES[r.key][2]}, please.`;
        if (!i) $('h2', el).textContent = NAMES[r.key][1];
        sfx.applause(.5 + 1.4 * r.per1000 / top);
      };
      btns.forEach((b, i) => { b.onclick = () => { clearTimeout(el.roll); show(i); if (tv.on && rows[i].best.embed !== false) tv.play(rows[i].best); }; });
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
    const top = d.shorts.top, n = d.shorts.month, peak = top[0]?.views || 1;
    const more = n ? `${plural(n, 'fresh pair')} this month. keep the washing coming.` : 'line’s been quiet this month. peg another one up?';
    const pair = (v, i) => `<button type="button" data-i="${i}" style="--k:${(.72 + .28 * Math.sqrt(v.views / peak)).toFixed(2)};--d:${-i * .7}s" aria-label="play the short ${esc(v.song)}, ${full(v.views)} views"><i>${still(v.id)}</i><b>${short(v.views)}</b></button>`;
    const bare = '<span class="bare"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 3H86L97 91L61 97L50 48L39 97L3 91ZM13 15H87"/></svg></span>';
    return slide('washing day', 'var(--gold)', 'var(--ink)', `
      <h2>${top.length ? 'nice shorts.' : 'not a pair of shorts in sight.'}</h2>
      <div class="stage"><div class="wash${top.length > 3 || !top.length ? '' : ' one'}"><div>${top.length ? top.slice(0, 3).map(pair).join('') : bare.repeat(3)}</div>${top.length > 3 ? `<div>${top.slice(3).map((v, i) => pair(v, i + 3)).join('')}</div>` : ''}</div></div>
      <p class="say" aria-live="polite">${top.length ? `your most-watched, on the line. tap a pair to play it. ${more}` : 'fifteen seconds of anything will do. peg one up and see who stops to look.'}</p>`, el => {
      $$('.wash button', el).forEach((b, i) => {
        b.onclick = () => {
          const v = top[i]; sfx.pop(); $$('.wash button', el).forEach(x => x.classList.toggle('sel', x === b));
          $('.say', el).innerHTML = `“${esc(clip(v.song.toLowerCase(), 44))}”. ${full(v.views)} views. ${tv.on && v.embed !== false ? esc(more) : `<a href="${watch(v.id)}" target="_blank" rel="noopener">watch it ↗</a>`}`;
          if (tv.on && v.embed !== false) tv.play(v);
        };
      });
      return fresh => { if (fresh) top.forEach((_, i) => setTimeout(() => sfx.pop(), 250 + i * 110)); };
    });
  }

  /* 6. the last 16 weeks of uploads, as a drum loop */
  function drums(d) {
    const rows = [['video', 'videos', 'var(--red)', 'kick'], ['short', 'shorts', 'var(--lime)', 'clap'], ['live', 'live bits', 'var(--lilac)', 'hat']];
    const total = rows.reduce((a, [k]) => a + d.weeks[k].reduce((x, y) => x + y, 0), 0);
    // Nothing in 16 weeks: that part of the machine has frozen over. A tap warms it up.
    const COLD = { video: ['brrr. put a video on.', 'a video'], short: ['shorts? in this weather?', 'a short'], live: ['snowed in. play us one live?', 'a live one'] };
    const cold = rows.filter(([k]) => !d.weeks[k].some(Boolean)).map(r => r[0]);
    const nudge = !total ? 'one upload and the heating’s back on.' : cold.length ? `we’d love ${cold.map(k => COLD[k][1]).join(' or ')}. it’s cold out here.` : total < 40 ? 'more of this, please. tap the gaps to fill it out.' : 'absolute rave. get this person a glass of water.';
    return slide('the drum machine', 'var(--ink)', 'var(--cream)', `
      <h2>${total ? 'your uploads are a beat.' : 'is it cold in here?'}</h2>
      <div class="stage"><div class="drum"><div class="keys">${rows.map(r => `<b style="color:${r[2]}">${r[1]}</b>`).join('')}</div>
      <div class="pads">${Array.from({ length: 16 }, (_, w) => rows.map(([k, label, c]) => { const n = d.weeks[k][w], ago = 15 - w; return `<button type="button" data-w="${w}" data-k="${k}" style="--c:${c}" class="${n ? 'hit' : ''}" aria-label="${ago ? plural(ago, 'week') + ' ago' : 'this week'}, ${label}: ${n}">${n > 1 ? n : ''}</button>`; }).join('')).join('')}${cold.map(k => `<div class="ice" data-k="${k}" style="--at:${rows.findIndex(r => r[0] === k) + 1};--to:${rows.findIndex(r => r[0] === k) + 2}"><span>${COLD[k][0]}</span></div>`).join('')}</div>
      <div class="drumfoot"><button class="pill play" type="button">play it</button><p class="say">${nudge}<small>16 weeks, newest last.</small></p></div></div></div>`, el => {
      const btn = $('.play', el), pads = $$('.pads button', el); let timer, step = 0;
      const stop = () => { clearInterval(timer); timer = 0; btn.textContent = 'play it'; pads.forEach(p => p.classList.remove('now')); root.classList.remove('beat'); tv.resume(); };
      const beat = () => {
        pads.forEach(p => {
          const on = +p.dataset.w === step; p.classList.toggle('now', on);
          if (on && (p.classList.contains('hit') || p.classList.contains('mine'))) sfx[rows.find(r => r[0] === p.dataset.k)[3]](Math.min(1, .65 + .12 * (+p.textContent || 1)));
        });
        step = (step + 1) % 16;
      };
      btn.onclick = () => { if (timer) return stop(); step = 0; btn.textContent = 'stop'; tv.hold(); root.classList.add('beat'); beat(); timer = setInterval(beat, 210); stopDrums = stop; };
      pads.forEach(p => { p.onclick = () => { if (!p.classList.contains('hit')) p.classList.toggle('mine'); $(`.ice[data-k=${p.dataset.k}]`, el)?.classList.add('melt'); sfx[rows.find(r => r[0] === p.dataset.k)[3]](); }; });
      return fresh => { if (fresh && !calm) setTimeout(() => { if (slides[cur]?.el === el && !timer) btn.onclick(); }, 700); };
    });
  }

  /* 7. last upload, under however much dust it has earned */
  function dust(d) {
    const q = d.quiet, v = d.last, fans = d.channel.subs, crowd = fans ? `${short(fans)} people` : 'your people';
    const t = q <= 14
      ? { h: q === 0 ? 'uploaded today. still steaming.' : `${plural(q, 'day')} old. still steaming.`, ask: 'wipe the steam off.', done: 'fresh out the oven. keep the kitchen open.', a: .8, tint: [255, 255, 255] }
      : q <= 60 ? { h: `last upload: ${full(q)} days ago.`, ask: 'light dusting. give it a wipe.', done: `good as new. ${crowd} would love another.`, a: .84, tint: [214, 205, 190] }
      : q <= 365 ? { h: `${full(q)} days since the last upload.`, ask: 'somebody grab a cloth. get wiping.', done: `there it is! ${crowd} are still here. go and say hello.`, a: .95, tint: [172, 160, 142] }
      : { h: `${full(q)} days. we found this under the sofa.`, ask: 'careful, it’s an antique. get wiping.', done: `museum quality. ${crowd} are one upload away from a reunion.`, a: .98, tint: [146, 134, 116] };
    const spider = q > 60 ? '<svg class="spider" viewBox="0 0 46 130" aria-hidden="true"><path d="M23 0v88" stroke="#111" stroke-width="2"/><path d="M23 100L4 86M23 104L2 104M23 108L6 124M23 100L42 86M23 104L44 104M23 108L40 124" stroke="#111" stroke-width="3" fill="none"/><circle cx="23" cy="103" r="12" fill="#111"/><circle cx="19" cy="101" r="3" fill="#fff"/><circle cx="27" cy="101" r="3" fill="#fff"/></svg>' : '';
    const s = slide('last seen', 'var(--pink)', 'var(--ink)', `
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
      const finish = () => { if (fr.classList.contains('clean')) return; fr.classList.add('clean'); $('.say', el).textContent = `${clip(v.song.toLowerCase(), 40)}. ${t.done}`; sfx.good(); setTimeout(() => { if (slides[cur]?.el === el && !playing && v.embed !== false) roll(); }, 650); };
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

  /* 8. comments */
  function talk(d) {
    const cols = ['#ff9fce', '#c9f53a', '#ffb81f', '#f6efe0', '#b9a0ff'];
    return slide('the comments', 'var(--blue)', '#fff', `
      <h2>you’ve got the best fans.</h2>
      <div class="stage"><button class="talk" type="button" aria-live="polite"></button></div>
      <p class="say">${d.comments.length > 1 ? 'real comments. tap for the next one.' : 'a real comment, from a real legend.'}</p>`, el => {
      const box = $('.talk', el); let k = 0;
      const next = () => {
        const c = d.comments[k % d.comments.length], n = c.text.length, size = n < 45 ? 13 : n < 80 ? 10.5 : n < 120 ? 8.6 : 7.4;
        box.innerHTML = `<span class="bub" style="--c:${cols[k % cols.length]};--r:${[-2, 1.5, -1, 2][k % 4]}deg;font-size:min(${size}vw,${size * (innerWidth > innerHeight ? 1 : .6)}svh,${size * 8}px)"></span><small></small>`;
        $('.bub', box).textContent = c.text;
        $('small', box).textContent = `${c.likes ? plural(c.likes, 'like') + ', on ' : 'on '}${clip(c.song.toLowerCase(), 44)}`;
        k++;
      };
      next();
      box.onclick = () => { next(); sfx.pop(); };
    });
  }

  /* the request line: fans tap what they want, and the totals show for everyone, the artist included */
  function requests(d) {
    const cut = s => clip(s.toLowerCase(), 22), old = [...d.hits].sort((a, b) => (a.at < b.at ? -1 : 1)).find(v => v.id !== d.hits[0].id) || d.hits[0];
    // [saved as, on the button, in the comment]
    const WISHES = [
      ['live', 'more live', 'more live please'],
      ['like', `more like “${cut(d.hits[0].song)}”`, `more like “${d.hits[0].song}” please`],
      ['back', `bring back “${cut(old.song)}”`, `bring back “${old.song}”`],
      ['new', 'new music. now.', 'new music please'],
      ['tour', 'come to my town', 'come and play my town'],
      ['bts', 'behind the scenes', 'more behind the scenes'],
      ['shorts', 'more shorts', 'more shorts'],
      ['wait', 'can’t wait for what’s next', 'can’t wait for what’s next'],
    ];
    // The latest video that takes comments is where a message is most likely to be seen.
    const post = [d.last, ...d.hits].find(v => v && v.comments !== null) || d.hits[0], picked = new Set();
    return slide('the request line', 'var(--red)', 'var(--ink)', `
      <h2>fans! the request line is open.</h2>
      <div class="stage"><div class="asks">${WISHES.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="false"><span>${esc(t)}</span><b></b></button>`).join('')}</div></div>
      <div class="tell"><button class="pill" type="button">tell them on youtube ↗</button><p class="say" aria-live="polite">tap what you want more of.</p></div>`, el => {
      const btns = $$('.asks button', el), say = $('.say', el);
      const paint = w => {
        const max = Math.max(1, ...Object.values(w)), sum = Object.values(w).reduce((a, b) => a + b, 0);
        btns.forEach(b => { const n = w[b.dataset.k] || 0; b.style.setProperty('--w', n / max * 100 + '%'); $('b', b).textContent = n ? short(n) : ''; });
        if (sum) say.textContent = `${plural(sum, 'request')} so far. artists, this is your to-do list.`;
      };
      const call = async opts => { const r = await fetch('/api/wish' + (opts ? '' : '?id=' + encodeURIComponent(d.channel.id)), opts); if (!r.ok) throw new Error(); return (await r.json()).wishes; };
      btns.forEach((b, i) => {
        b.onclick = async () => {
          tone(scale[i + 1], .3, 'triangle', .4); tone(scale[i + 1] * 1.5, .3, 'triangle', .25, .09);
          if (picked.has(b.dataset.k)) return;
          picked.add(b.dataset.k); b.setAttribute('aria-pressed', 'true');
          try { paint(await call({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: d.channel.id, wish: b.dataset.k }) })); }
          catch { picked.delete(b.dataset.k); b.setAttribute('aria-pressed', 'false'); say.textContent = 'line’s busy. try that one again?'; }
        };
      });
      $('.pill', el).onclick = async () => {
        const want = WISHES.filter(w => picked.has(w[0])).map(w => w[2]);
        if (!want.length) { say.textContent = 'pick a request first, then we’ll write it for you.'; sfx.nope(); return; }
        const text = `${want.join('. ')}. ❤️`;
        // Opened before copying finishes, because browsers only allow a new tab straight after a tap.
        const copied = navigator.clipboard?.writeText(text);
        open(watch(post.id), '_blank', 'noopener');
        try { await copied; say.textContent = 'copied! paste it in the comments under their video.'; } catch { say.textContent = `leave this under their video: “${text}”`; }
      };
      return fresh => { if (fresh) call().then(paint).catch(() => {}); };
    });
  }

  /* 9. best practice, as stickers */
  function stickers(d) {
    const cols = ['#ff3b2f', '#c9f53a', '#b9a0ff', '#ffb81f', '#ff9fce', '#7fd0ff', '#ff7b1c', '#6fe0a5'], got = d.stickers.filter(s => s.got).length, n = d.stickers.length;
    return slide('sticker book', 'var(--cream)', 'var(--ink)', `
      <h2>${got === n ? 'full set. show-off.' : got ? `${got} stickers earned already.` : 'a whole sheet to collect.'}</h2>
      <div class="stage"><div class="sheet"><div class="stk">${d.stickers.map((s, i) => `<button type="button" class="${s.got ? 'got' : 'todo'}" style="--c:${cols[i]};--r:${[-4, 3, 2, -3, -2, 4, 3, -3][i]}deg" aria-label="${s.name}, ${s.got ? 'earned' : 'up for grabs'}">${s.name}</button>`).join('')}</div>
      <div class="tip" aria-live="polite">${got === n ? 'straight from youtube’s artist guide. tap one to see what it’s for.' : 'straight from youtube’s artist guide. dotted ones are up for grabs, tap to see how.'}</div></div></div>`, el => {
      $$('.stk button', el).forEach((b, i) => {
        b.onclick = () => { $$('.stk button', el).forEach(x => x.classList.toggle('sel', x === b)); $('.tip', el).innerHTML = `<span>${esc(d.stickers[i].line)} <a href="${esc(d.stickers[i].guide)}" target="_blank" rel="noopener">how to ↗</a></span>`; d.stickers[i].got ? sfx.good() : sfx.pop(); };
      });
    });
  }

  /* 10. ideas */
  function slot(d) {
    const songs = d.hits.map(v => clip(v.song.toLowerCase(), 34)), old = [...d.hits].sort((a, b) => a.at < b.at ? -1 : 1)[0];
    const S = () => pick(songs);
    const P = 'post-release-strategy', G = 'growing-your-fanbase', C = 'channel-optimization', R = 'release-day-strategy', H = 'shorts-for-artists';
    // Every idea here is something YouTube's artist guide recommends. The last item is the page it comes from.
    const ideas = [
      ['a short', S, 'words on screen', 'plenty of people watch with the sound off. rude, but true.', H],
      ['a short', S, 'link the full video', 'use “related video” so the short points at the real thing.', H],
      ['a live take', S, 'one room, one mic', 'a song people already love gets a brand new reason to press play.', P],
      ['a lyric video', S, 'your own handwriting', 'people sing louder when they know the words.', P],
      ['the demo', S, 'first terrible version', 'people love seeing the magic before it was magic.', P],
      ['a remix short', S, 'sped up. or very slow', 'someone’s doing it anyway. do your own.', P],
      ['reply with a short', S, 'to the funniest comment', 'they’ll tell everyone they know. so would we.', G],
      ['a birthday post', () => clip(old.song.toLowerCase(), 34), `out since ${old.at.slice(0, 4)}`, 'anniversaries are a great excuse to bring an old one back out.', G],
      ['a playlist', () => 'fan shorts', 'top of your channel', 'your fans are making videos with your songs. put them on the wall.', P],
      ['a poll', S, 'best line in the song?', 'community posts keep things warm between releases. the replies will be gold.', R],
      ['a premiere', () => 'your next video', 'you, in the live chat', 'turn upload day into a small party.', R],
      ['a new first line', S, 'tickets, merch, new song', 'your old hits still get visitors. update their descriptions.', C],
      ['a thank you', () => 'top fans only', 'exclusive video', 'youtube lets you share a video with just your top fans. they’ll be unbearable about it.', G],
    ];
    if (d.quiet > 60) ideas.push(['a hello', () => 'no song needed', '“remember us?”', 'ten seconds, phone camera. the hardest upload is the first one back.', H]);
    return slide('the idea machine', 'var(--orange)', 'var(--ink)', `
      <h2>stuck? pull the lever.</h2>
      <div class="stage"><div class="fruit"><div class="reels" aria-live="polite"><div>your next</div><div>great</div><div>idea</div></div><button class="pull" type="button">pull</button></div></div>
      <p class="say why">your songs, ideas from <a href="https://artists.youtube/resources/" target="_blank" rel="noopener">youtube’s artist guide</a>. unlimited goes.</p>`, el => {
      const rs = $$('.reels div', el), btn = $('.pull', el), why = $('.why', el); let bag = [], rolling = false;
      btn.onclick = () => {
        if (rolling) return; rolling = true;
        if (!bag.length) bag = mix(ideas);
        const [a, b, c, w, page] = bag.pop(), final = [a, b(), c]; why.textContent = '…'; hiss(.2, 600, .3, 0, 'bandpass');
        const spin = rs.map((r, i) => { if (calm) return 0; r.classList.add('roll'); return setInterval(() => { const x = pick(ideas); r.textContent = [x[0], S(), x[2]][i]; if (!i) sfx.tick(); }, 70); });
        rs.forEach((r, i) => setTimeout(() => { clearInterval(spin[i]); r.classList.remove('roll'); r.textContent = final[i]; tone(scale[i * 2 + 2], .2, 'square', .16); if (i === 2) { why.innerHTML = `${esc(w)} <a href="https://artists.youtube/resources/${page}/" target="_blank" rel="noopener">youtube’s guide ↗</a>`; rolling = false; sfx.good(); } }, calm ? 0 : 600 + i * 450));
      };
    });
  }

  /* 11. the card */
  function card(d) {
    const c = d.channel, link = `${location.origin}${location.pathname}?c=${encodeURIComponent(c.handle || c.id)}`;
    const s = slide('that’s you', 'var(--lilac)', 'var(--ink)', `
      <div class="stage"><div class="end"><canvas width="1080" height="1350" role="img" aria-label="${esc(`${c.name} is ${d.type.name}: ${d.type.line}`)}"></canvas>
      <div class="acts"><button class="pill share" type="button">share it</button><button class="pill save" type="button">save it</button><button class="pill more" type="button">${demo ? 'now do mine' : 'surf another'}</button></div>
      <small>public numbers from youtube, ${new Date(d.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. made by leon diaper</small></div></div>`, el => {
      const cv = $('canvas', el), x = cv.getContext('2d');
      const font = n => `800 ${n}px "Bricolage Grotesque","Arial Narrow",Arial,sans-serif`;
      const text = (t, X, Y, max, big, small = 30) => { let n = big; do { x.font = font(n); n -= 2; } while (n > small && x.measureText(t).width > max); x.fillText(t, X, Y); return n; };
      const paint = img => {
        if ('fontStretch' in x) x.fontStretch = 'condensed';
        if ('letterSpacing' in x) x.letterSpacing = '-1px';
        x.fillStyle = '#111'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, 1080, 1350, 70) : x.rect(0, 0, 1080, 1350); x.fill();
        x.fillStyle = '#ff3b2f'; x.beginPath(); x.roundRect ? x.roundRect(40, 40, 1000, 760, 44) : x.rect(40, 40, 1000, 760); x.fill();
        x.fillStyle = '#111'; text(c.name.toLowerCase(), 84, 130, 900, 74);
        x.save(); x.beginPath(); x.arc(540, 390, 215, 0, 7); x.fillStyle = '#111'; x.fill(); x.beginPath(); x.arc(540, 390, 198, 0, 7); x.clip();
        if (img) x.drawImage(img, 342, 192, 396, 396); else { x.fillStyle = '#c9f53a'; x.fillRect(342, 192, 396, 396); }
        x.restore();
        x.fillStyle = '#111'; x.textAlign = 'center'; text(d.type.name, 540, 728, 920, 150); x.textAlign = 'left';
        x.fillStyle = '#f6efe0'; text(d.type.line, 64, 884, 950, 60);
        const stats = [[short(c.views), 'views'], c.subs !== null ? [short(c.subs), 'subscribers'] : [full(c.uploads), 'uploads'], [short(d.hits[0].views), 'biggest video']];
        stats.forEach(([n, l], i) => { const X = 64 + i * 330; x.fillStyle = ['#c9f53a', '#ff9fce', '#ffb81f'][i]; text(n, X, 1080, 300, 142); x.fillStyle = '#f6efe0'; text(l, X, 1140, 300, 44); });
        x.fillStyle = '#f6efe0'; text(`top tune: ${d.hits[0].song.toLowerCase()}`, 64, 1244, 950, 50, 34); x.globalAlpha = .6; text('channel surf', 64, 1300, 600, 36); x.globalAlpha = 1;
      };
      paint();
      if (c.avatar) { const im = new Image(); im.onload = () => paint(im); im.src = c.avatar; }
      const blob = () => new Promise(r => cv.toBlob(r, 'image/png'));
      const flash = (b, t) => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1600); };
      const save = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = `${(c.handle || c.name).replace(/[^\w.-]/g, '')}-channel-surf.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
      $('.save', el).onclick = save;
      $('.share', el).onclick = async e => {
        const b = e.currentTarget, file = new File([await blob()], 'channel-surf.png', { type: 'image/png' });
        const data = { text: `${c.name} is ${d.type.name}`, url: link };
        try {
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
          else if (navigator.share) await navigator.share(data);
          else { await navigator.clipboard.writeText(link); flash(b, 'link copied'); }
        } catch (err) { if (err.name !== 'AbortError') flash(b, 'try save instead'); }
      };
      $('.more', el).onclick = () => { home(); at.value = ''; history.replaceState(null, '', location.pathname); at.focus(); };
      return fresh => { if (fresh) sfx.good(); };
    });
    return s;
  }

  const start = new URLSearchParams(location.search).get('c');
  $('#intro h1').textContent = 'channel surf';
  if (start) { at.value = start; tune(start, false, true); } else lucky(true);
})();
