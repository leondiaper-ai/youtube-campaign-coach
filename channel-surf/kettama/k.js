/**
 * KETTAMA: the crypt. One artist's own version of Channel Surf, made as a concept.
 * One thing to do on each screen: the door, the drop, the graves, confession, penance, candles, the card.
 * Every figure and title is YouTube's, read when the page opens. The video is YouTube's own player, never covered or cut.
 * Nothing here flashes more than once per tap.
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s), stage = $('#stage'), body = document.body, now = $('#now');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, WHO = '@kettamag-town';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const short = n => n >= 1e6 ? `${(Math.floor(n / 1e5) / 10)}M` : n >= 1e3 ? `${Math.floor(n / 1e3)}K` : String(n);
  const mins = s => { const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m} min`; };
  const tune = v => v.title.split('|')[0].replace(/^kettama\s*[-–,&@x]*\s*/i, '').replace(/^(interplanetary criminal|prospa)\s*[-–]\s*/i, '').replace(/\s*\(.*?\)/g, '').trim();
  const mix = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  let D = null, sin = null;

  /* ---------- the wall: it cracks a little more every time something happens ---------- */
  const wall = (() => {
    const cv = $('#wall'), c = cv.getContext('2d'); let W, H, cracks = [], hot = 0, live = null;
    const bolt = (x, y, a, len, w) => {
      const p = [[x, y]], kids = [];
      for (let i = 0; i < len; i++) { a += (Math.random() - .5) * 1.1; x += Math.cos(a) * 15; y += Math.sin(a) * 15; p.push([x, y]); if (Math.random() < .13 && w > .8) kids.push(...bolt(x, y, a + (Math.random() < .5 ? -.8 : .8), len / 2.4 | 0, w * .55)); }
      return [{ p, w }, ...kids];
    };
    const line = (b, col, k) => { c.strokeStyle = col; c.lineWidth = b.w * k; c.beginPath(); b.p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); };
    const draw = () => {
      c.clearRect(0, 0, W, H); const g = c.createRadialGradient(W / 2, H * .3, 0, W / 2, H * .3, H * .8); g.addColorStop(0, '#3a060b'); g.addColorStop(1, '#070405'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      cracks.forEach(k => k.forEach(b => line(b, '#ece6da2e', 1)));
      if (live && hot > 0) { c.globalAlpha = hot; live.forEach(b => { line(b, '#e5121f88', 7); line(b, '#fff', 1.8); }); c.globalAlpha = 1; hot -= .035; requestAnimationFrame(draw); }
    };
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); draw(); };
    addEventListener('resize', size); size();
    return () => { const left = Math.random() < .5; live = bolt(left ? W * .08 : W * .92, 0, Math.PI / 2, H / 13 | 0, 2); cracks.push(live); if (cracks.length > 9) cracks.shift(); hot = calm ? 0 : 1; draw(); };
  })();
  wall();
  $('#arches').innerHTML = Array.from({ length: 12 }, (_, i) => `<path d="M${i * 30} 34V22Q${i * 30 + 2} 8 ${i * 30 + 15} 0Q${i * 30 + 28} 8 ${i * 30 + 30} 22V34z" fill="#17080a"/><path d="M${i * 30 + 5} 34V24Q${i * 30 + 7} 13 ${i * 30 + 15} 7Q${i * 30 + 23} 13 ${i * 30 + 25} 24V34z" fill="#e5121f"/>`).join('');

  /* ---------- noises, all made here ---------- */
  let A = null, out = null;
  const noisy = () => { if (A) return; try { A = new (window.AudioContext || window.webkitAudioContext)(); out = A.createGain(); out.gain.value = .5; out.connect(A.destination); } catch { A = null; } };
  const hit = (f0, f1, len, type = 'sine', vol = 1, wait = 0) => { if (!A) return; const t = A.currentTime + wait, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
  const S = { kick: (w = 0) => hit(150, 38, .34, 'sine', 1, w), bell: () => [1, 2.4, 3.9].forEach((k, i) => hit(196 * k, 194 * k, 1.8 - i * .4, 'sine', .3 / (i + 1))), no: () => hit(120, 60, .3, 'sawtooth', .25), drop: () => { [0, .4, .8, 1.2].forEach(S.kick); hit(900, 40, .7, 'sawtooth', .2); } };
  const riser = () => { if (!A) return () => {}; const o = A.createOscillator(), g = A.createGain(), t = A.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(900, t + 2.6); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.16, t + 2.6); o.connect(g).connect(out); o.start(); return () => { try { g.gain.cancelScheduledValues(A.currentTime); g.gain.setTargetAtTime(0, A.currentTime, .03); o.stop(A.currentTime + .2); } catch { /* already off */ } }; };

  /* ---------- the video: on from the start with no sound, turned up by the first tap ---------- */
  const tv = (() => {
    let p = null, vid = null, on = false, tapped = 0, nudged = 0, timer = 0, was = false; const t = {};
    addEventListener('pointerdown', () => { tapped = performance.now(); }, true);
    const label = () => { body.classList.remove('poke'); now.textContent = vid ? tune(vid) : ''; if (vid) now.href = `https://www.youtube.com/watch?v=${encodeURIComponent(vid.id)}`; };
    const check = () => { clearTimeout(timer); timer = setTimeout(() => { if (on && ![1, 3].includes(p?.getPlayerState?.())) { body.classList.add('poke'); now.textContent = 'tap the video'; } }, 3500); };
    t.ready = v => {
      vid = v; label();
      window.onYouTubeIframeAPIReady = () => { const m = new YT.Player('tvp', { host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: vid.id, playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: {
        onReady: () => { p = m; p.setVolume?.(70); if (on) t.play(vid); else if (!calm) { p.mute(); p.playVideo(); } },
        onStateChange: e => {
          if (e.data === 1) { clearTimeout(timer); label(); }
          if (e.data === 0) p.playVideo();
          // Tapping the video on the first page counts as coming in.
          if (e.data === 2 && !on && !document.hidden && document.activeElement?.tagName === 'IFRAME') $('#in')?.click();
          // On an iPhone one of our noises can stop the video. If it does, carry on, once.
          if (e.data === 2 && on && !document.hidden && performance.now() - tapped < 3500 && nudged !== tapped) { nudged = tapped; setTimeout(() => p.playVideo(), 250); }
        },
        onError: () => { now.textContent = 'watch this one on youtube'; },
      } }); };
      const api = document.createElement('script'); api.src = 'https://www.youtube.com/iframe_api'; document.head.append(api);
    };
    now.addEventListener('click', e => { if (body.classList.contains('poke')) e.preventDefault(); });
    t.start = () => { on = true; if (p) { p.unMute(); p.playVideo(); check(); } };
    t.play = v => { if (!v) return; vid = v; label(); if (p) { p.unMute(); p.loadVideoById(v.id); check(); } };
    document.addEventListener('visibilitychange', () => { if (!p) return; if (document.hidden) { was = p.getPlayerState() === 1; p.pauseVideo(); } else if (was) p.playVideo(); });
    return t;
  })();

  // Only the real address counts votes: a draft shown to somebody doesn't.
  const HOME = 'channel-surf.vercel.app', bank = (ask, wish) => location.host !== HOME ? null : fetch('/api/wish', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: D.channel.id, ask, wish }) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const slam = () => { wall(); if (calm) return; const f = $('#flood'), a = $('#app'); f.classList.remove('go1'); a.classList.remove('quake'); void a.offsetWidth; f.classList.add('go1'); a.classList.add('quake'); };
  const show = (name, html) => { body.dataset.at = name; stage.innerHTML = html; };
  const next = (go, label = 'next') => { const b = document.createElement('button'); b.className = 'go'; b.type = 'button'; b.textContent = label; b.onclick = () => { S.kick(); wall(); go(); }; stage.append(b); return b; };

  /* ---------- the night ---------- */
  const door = () => {
    show('door', `<h2>It’s 3am. The crypt’s <em>open.</em></h2><button id="in" class="go" type="button">let me in</button><p class="small">a concept. not an official KETTAMA site. <a href="/privacy.html">privacy</a></p>`);
    $('#in').onclick = () => { noisy(); A?.resume?.(); tv.start(); if (!D) { $('#in').textContent = 'one sec'; const w = setInterval(() => { if (D) { clearInterval(w); $('#in')?.click(); } }, 200); $('#in').onclick = () => { if (D) { S.bell(); wall(); drop(); } }; return; } S.bell(); wall(); drop(); };
  };

  const drop = () => {
    show('drop', `<h2>Hold for the <em>drop</em></h2><b id="count" aria-live="off">0</b><button id="hold" type="button">hold</button>`);
    const b = $('#hold'), n = $('#count'), total = D.channel.views; let p = 0, held = false, last = 0, stop = null, done = false;
    const put = () => { b.style.setProperty('--p', p); n.textContent = Math.floor(total * p ** 2.4).toLocaleString('en-GB'); };
    const tick = t => {
      if (done || !b.isConnected) return; const dt = Math.min(.05, (t - last) / 1000); last = t; p = Math.max(0, Math.min(1, p + dt * (held ? 1 / 2.6 : -1.4))); put();
      if (p >= 1) { done = true; stop?.(); S.drop(); slam(); n.textContent = total.toLocaleString('en-GB'); $('h2').innerHTML = 'views. <em>Massive.</em>'; n.after($('h2')); b.remove(); navigator.vibrate?.([60, 80, 120]); next(graves); return; }
      if (held || p > 0) requestAnimationFrame(tick);
    };
    const press = e => { if (held || done) return; e.preventDefault(); held = true; b.classList.add('on'); b.textContent = 'hold it'; stop = riser(); last = performance.now(); try { b.setPointerCapture?.(e.pointerId); } catch { /* keyboard */ } requestAnimationFrame(tick); };
    const lift = () => { if (!held || done) return; held = false; b.classList.remove('on'); b.textContent = 'don’t let go'; stop?.(); };
    b.addEventListener('pointerdown', press); ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(k => b.addEventListener(k, lift));
    b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') press(e); }); b.addEventListener('keyup', lift); b.addEventListener('contextmenu', e => e.preventDefault());
  };

  const graves = () => {
    const songs = D.hits.filter(v => v.dur < 420 && v.embed !== false).sort((a, b) => b.views - a.views).slice(0, 3), best = songs[0];
    if (songs.length < 3) return confess();
    show('graves', `<h2>Which one’s the <em>biggest?</em></h2><div class="graves">${mix(songs).map(v => `<button class="grave" type="button" data-id="${esc(v.id)}"><b>${esc(tune(v))}</b><i>${short(v.views)}</i></button>`).join('')}</div>`);
    const box = $('.graves'); box.onclick = e => {
      const g = e.target.closest('.grave'); if (!g || box.classList.contains('done')) return; box.classList.add('done'); const right = g.dataset.id === best.id; box.querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('win', b.dataset.id === best.id); });
      right ? (S.drop(), slam()) : (S.no(), wall()); $('h2').innerHTML = right ? 'You <em>know.</em>' : 'Dig <em>deeper.</em>'; tv.play(best); next(confess);
    };
  };

  // What you did, and which of his videos you watch to make up for it. If one's gone, his longest set stands in.
  const SINS = [
    { did: 'filmed the whole set', find: /silo dublin/i, pay: 'Phone away. All of it.' },
    { did: 'asked for a request', find: /comes and goes/i, pay: 'Three times. No skipping.' },
    { did: 'left before the last tune', find: /yuma stage/i, pay: 'Right to the end.' },
    { did: 'stood still at the front', find: /yosemite/i, pay: 'Arms up. Whole thing.' },
  ];
  const confess = () => {
    show('confess', `<h2><em>Confess.</em> What did you do?</h2><div class="sins">${SINS.map((s, i) => `<button class="sin" type="button" data-i="${i}">${s.did}</button>`).join('')}</div>`);
    $('.sins').onclick = e => { const b = e.target.closest('.sin'); if (!b) return; const s = SINS[b.dataset.i], v = D.hits.find(x => s.find.test(x.title)) || [...D.hits].sort((a, c) => c.dur - a.dur)[0]; sin = { ...s, v }; S.bell(); slam(); tv.play(v); penance(); };
  };
  const penance = () => {
    show('penance', `<p class="small">your penance</p><h2>${esc(tune(sin.v))}</h2><b id="count">${mins(sin.v.dur)}</b><p>${sin.pay}</p>`); next(candles, 'I’m sorry');
  };

  const WANT = [['new', 'new tunes'], ['live', 'full sets'], ['tour', 'more shows'], ['bts', 'daft vlogs']];
  const candles = () => {
    show('candles', `<h2>Light one for what you want <em>next</em></h2><div class="candles">${WANT.map(([k, t]) => `<button class="candle" type="button" data-k="${k}"><span>${t}</span></button>`).join('')}</div>`);
    const box = $('.candles'); let lit = false;
    box.onclick = e => { const b = e.target.closest('.candle'); if (!b || lit) return; lit = true; b.classList.add('lit'); S.bell(); wall(); bank('wish', b.dataset.k); $('h2').innerHTML = 'Heard. <em>You’re forgiven.</em>'; next(end, 'get my card'); };
  };

  const paint = async () => {
    try { await Promise.all([document.fonts.load('200px "Pirata One"'), document.fonts.load('60px Anton')]); } catch { /* falls back */ }
    const cv = document.createElement('canvas'), W = cv.width = 1080, H = cv.height = 1350, c = cv.getContext('2d'); const g = c.createRadialGradient(540, 420, 0, 540, 420, 1000); g.addColorStop(0, '#6a0710'); g.addColorStop(1, '#070405'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // an arch, and one crack down it
    c.lineWidth = 10; c.strokeStyle = '#e5121f'; c.beginPath(); c.moveTo(60, H - 60); c.lineTo(60, 470); c.quadraticCurveTo(110, 190, 540, 50); c.quadraticCurveTo(970, 190, 1020, 470); c.lineTo(1020, H - 60); c.closePath(); c.stroke();
    c.lineWidth = 4; c.strokeStyle = '#ece6da55'; for (const x0 of [170, 905]) { let x = x0, y = 330; c.beginPath(); c.moveTo(x, y); while (y < H - 70) { x += (Math.random() - .5) * 64; x = Math.max(80, Math.min(1000, x)); y += 18 + Math.random() * 26; c.lineTo(x, y); } c.stroke(); }
    c.textAlign = 'center'; const put = (t, y, max, size, face, col) => { let s = size; do c.font = `${s}px ${face}`; while (c.measureText(t).width > max && (s -= 4) > 24); c.fillStyle = col; c.fillText(t, 540, y); };
    put('Kettama', 440, 800, 280, '"Pirata One",serif', '#ece6da'); put('I CONFESS', 560, 700, 62, 'Anton,Impact,sans-serif', '#ece6da');
    c.fillStyle = '#e5121f'; c.beginPath(); c.moveTo(96, 612); c.lineTo(984, 600); c.lineTo(990, 744); c.lineTo(90, 752); c.fill(); put(`I ${sin.did}`.toUpperCase(), 712, 820, 92, 'Anton,Impact,sans-serif', '#fff');
    put('MY PENANCE', 846, 700, 44, 'Anton,Impact,sans-serif', '#b9aca2'); put(tune(sin.v), 960, 850, 128, '"Pirata One",serif', '#ece6da'); put(mins(sin.v.dur).toUpperCase(), 1066, 800, 84, 'Anton,Impact,sans-serif', '#e5121f');
    put('WHAT DID YOU DO?', 1190, 800, 52, 'Anton,Impact,sans-serif', '#ece6da'); put(`${HOME}/kettama`, 1246, 800, 34, 'Anton,Impact,sans-serif', '#b9aca2');
    return cv;
  };
  const end = async () => {
    show('end', `<div class="last"><canvas id="card" role="img" aria-label="I confess: I ${esc(sin.did)}. My penance: ${esc(tune(sin.v))}."></canvas><div><button id="send" class="go" type="button">make a mate confess</button><a class="go pale" id="sub" target="_blank" rel="noopener" href="https://www.youtube.com/channel/${encodeURIComponent(D.channel.id)}?sub_confirmation=1">subscribe</a><button id="again" class="go pale" type="button">sin again</button></div></div>`);
    const cv = await paint(), c = $('#card'); if (!c) return; c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    $('#send').onclick = async () => {
      S.kick(); const link = `https://${HOME}/kettama`, file = new File([blob], 'i-confess.png', { type: 'image/png' }), text = `I ${sin.did}. what did you do? ${link}`;
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch { /* changed their mind */ } return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); try { await navigator.clipboard.writeText(text); $('#send').textContent = 'saved. link copied'; } catch { $('#send').textContent = 'saved'; }
    };
    $('#sub').onclick = () => bank('go', 'subscribe'); $('#again').onclick = () => { S.kick(); wall(); confess(); };
  };

  door();
  fetch(`/api/surf?c=${encodeURIComponent(WHO)}`).then(r => r.ok ? r.json() : Promise.reject()).then(d => {
    const newest = d.hits.filter(v => v.dur < 420 && v.embed !== false).sort((a, b) => b.at.localeCompare(a.at))[0] || d.hits[0]; D = d; tv.ready(newest);
    // For checking one screen: /kettama?s=graves, confess, penance, candles or end.
    const go = { graves, confess, penance, candles, end }[new URLSearchParams(location.search).get('s')]; if (go) { sin = { ...SINS[0], v: d.hits.find(x => SINS[0].find.test(x.title)) || d.hits[0] }; go(); }
  }).catch(() => { stage.innerHTML = '<h2>The crypt’s <em>shut.</em></h2><button class="go" type="button" onclick="location.reload()">knock again</button>'; });
})();
