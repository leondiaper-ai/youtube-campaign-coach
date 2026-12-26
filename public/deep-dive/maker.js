/** The way in: who, a few taps, a look, done. */
import { dress, esc, fitNames, font, hook, pic, showDeck, shrink, slideHtml, weight } from './deck.js';
import { reel } from './reel.js';
import { FLAT, cardHtml, flick, gate, glow, rackHtml, shine, sign, tint } from './rack.js';

const app = document.getElementById('app');
const API = '/api/deep-dive/';
const say = {
  empty: 'Type an artist’s name to start.', none: 'We couldn’t find that channel. Try the @ from their YouTube page, or paste a link.',
  slow: 'That’s a lot of deep dives in one go. Give it an hour.', full: 'We’ve used today’s YouTube allowance. It starts again at 8am, UK time.',
  thin: 'There isn’t enough on this channel yet to tell a proper story. It needs at least one release with a few videos around it.',
  older: 'This one was made before campaign mode. Make a new deep dive to use it.',
  picture: 'That picture didn’t work. Try a JPEG or PNG.',
  missing: 'That channel isn’t there any more.', broke: 'Something went wrong at our end. Try again in a minute.', soon: 'The new campaign isn’t on the channel yet. Come back once the first single’s up.', early: 'Nothing new has gone up since the first deep dive. Try again once it has.', stale: 'It’s been a while, so we need to read the channel again.',
};
const get = async (path, opts) => { const r = await fetch(API + path, opts); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'broke'), { info: j }); return j; };
const ticks = (on, n = 60) => `<div class="ticks" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`;
const fmt = n => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : n;

let brief, answers = {}, stepAt = 0, want = null, artwork = null;
const send = (path, body) => get(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Black until they've said what they need. After that the whole page is that colour. */
function coat([c, hi] = []) {
  document.body.style.cssText = c ? `--bg:${c};--up:${hi};--ink:#111;--dim:#111;--line:color-mix(in srgb,#111 26%,${c});--gb:#111;--gk:#f6efe0` : '';
  document.documentElement.style.background = c ?? ''; document.querySelector('meta[name=theme-color]').content = c ?? '#111111';
}

/* ── Who ── */
function start(message = '') {
  coat(); document.title = 'YouTube deep dive';
  app.className = 'mk front';
  app.innerHTML = `<div class="top"><span>YouTube deep dive</span></div>
    <div class="mid"><h1>Build a deep dive on any artist’s YouTube.</h1>
      <div class="go-row"><div class="ask"><form><input id="q" name="q" aria-label="Artist name, @ or YouTube link" placeholder="Artist, @ or link" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search"><button class="go">Start</button></form><p class="msg" role="status">${esc(message)}</p></div>
      <p class="does">We read the whole channel and check it against YouTube’s own advice. You get a deck: what’s working, what’s missing and what to do next. It takes about a minute.</p></div></div>
    ${rackHtml(want)}`;
  const q = app.querySelector('#q'), go = app.querySelector('.go'), msg = app.querySelector('.msg');
  const halt = flick(app.querySelector('.signs'), (job, name) => { want = job; msg.textContent = job ? `${name}${/[?]$/.test(name) ? '' : '.'} Now name the artist.` : ''; if (job) q.focus({ preventScroll: true }); });
  q.addEventListener('input', halt);
  app.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); if (!q.value.trim()) { msg.textContent = say.empty; return q.focus(); }
    go.disabled = true; msg.textContent = 'Looking…';
    try { const { found } = await get(`find?q=${encodeURIComponent(q.value.trim())}`); if (!found.length) throw new Error('none'); choose(found, q.value); }
    catch (err) { msg.textContent = say[err.message] ?? say.broke; go.disabled = false; }
  });
  if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true });
}
const door = src => gate(src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : '<img alt="">');
const flat = i => `--c:${FLAT[i % FLAT.length][0]};--k:${FLAT[i % FLAT.length][1]}`;
function choose(found, typed) {
  const one = found.length === 1, line = f => `${esc(f.handle)} · ${fmt(f.subs)} subscribers`;
  app.className = 'mk'; if (want) glow(app, want);
  app.innerHTML = `<div class="top"><button data-back>← Back</button></div>
    <div class="mid"><h1>${one ? 'Is this them?' : 'Which one?'}</h1>${one
    ? `<button class="hit" data-id="${esc(found[0].id)}">${door(found[0].avatar)}<span class="card${found[0].name.length <= 8 ? ' brief' : ''}"><b>${esc(found[0].name)}</b><small>${line(found[0])}</small><em>Yes</em></span></button>`
    : `<div class="opts">${found.map((f, i) => `<button data-id="${esc(f.id)}" style="${flat(i + 1)}">${f.avatar ? `<img class="face" src="${esc(f.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span class="txt"><b>${esc(f.name)}</b><small>${line(f)}</small></span></button>`).join('')}</div>`}
    <p class="help">Not here? Go back and paste the link to their YouTube channel.</p></div>`;
  shine(app);
  app.querySelector('[data-back]').onclick = () => { start(); const q = app.querySelector('#q'); q.value = typed; };
  app.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => readIt(found.find(f => f.id === b.dataset.id)); });
}

/* ── Read ── */
async function readIt(f) {
  app.className = 'mk'; coat();
  app.innerHTML = `<div class="top"><span></span></div><div class="mid making">${door(f.avatar)}<div><h1>Reading the channel.</h1><p class="help" role="status">${f.uploads ? `${f.uploads} videos by ${esc(f.name)}` : esc(f.name)}, and the comments. About ten seconds.</p></div></div>`; shine(app);
  try {
    brief = await get(`read?id=${encodeURIComponent(f.id)}`);
    answers = {}; stepAt = 0; artwork = null;
    ready();
    // They picked a panel on the first page, so that question's already answered.
    const job = want; want = null;
    if (job && brief.questions[0].options.some(o => o.value === job)) { answers = need(job); stepAt = 1; }
    ask();
  } catch (err) { start(say[err.message] ?? say.broke); }
}
function ready() {
    brief.clips = Object.fromEntries(brief.wall.map(c => [c.id, { ...c, frame: brief.frames[c.id]?.[0] ?? 0, zoom: brief.frames[c.id]?.[1] }]));
    brief.looks.forEach(l => font(l.font));
}
/** One press on a finished deck, once the record's out. Same channel, same look, nothing to fill in. */
async function again(d, b) {
  const note = b.parentElement.querySelector('[role=status]'); b.disabled = true; note.textContent = 'Reading the channel again…';
  try {
    brief = await get(`read?id=${encodeURIComponent(d.channelId)}&fresh=1`);
    if (!brief.last || brief.last <= d.mark.at) { note.textContent = 'Nothing new has gone up since this one was made. Press it again once it has.'; b.disabled = false; return; }
    ready(); answers = { job: 'after', next: 'none', out: true, look: d.look.id }; wear(brief.looks.find(l => l.id === d.look.id) ?? brief.looks[0]); make(d.before ?? d.id, d.id);
  } catch (err) { note.textContent = say[err.message] ?? say.broke; b.disabled = false; }
}
/** Once a look's picked, the page belongs to the artist. Until then it's ours. */
function wear(l) {
  const css = `${dress(l).split(';')[0]};--bg:${l.bg};--ink:${l.ink};--acc:${l.accent};--dim:color-mix(in srgb,${l.ink} 74%,${l.bg});--line:color-mix(in srgb,${l.ink} 24%,${l.bg})`;
  document.body.style.cssText = css; document.documentElement.style.background = l.bg; document.querySelector('meta[name=theme-color]').content = l.bg;
}
const still = id => pic(id, brief.clips[id] ?? { hd: true, frame: brief.frames[id]?.[0] ?? 0, zoom: brief.frames[id]?.[1] }).match(/<img[^>]+>/)?.[0] ?? '';

/* ── Ask ── */
const need = job => (job === 'after' ? { job, next: 'none', out: true } : { job });
const steps = () => [...brief.questions.filter(q => (!q.for || q.for.includes(answers.job)) && (!q.album || answers.next === 'album') && (q.release === undefined || q.release === ['album', 'single'].includes(answers.next))), { key: 'look', ask: 'Pick a look.', help: 'You can change it later.' }];
function frame(inner, at) {
  // Until they've said what they need we don't know how many there are, so it starts at one of four.
  const all = answers.job || at ? steps() : [1, 2, 3, 4];
  const on = at > 0 && tint(answers.job); coat(on || undefined); app.className = `mk${on ? ' in' : ''}`;
  app.innerHTML = `${on ? sign(answers.job) : ''}<div class="top"><button data-back>← Back</button><span class="who">${brief.avatar ? `<img src="${esc(brief.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}<span>${esc(brief.artist)}</span></span></div><div class="far" role="img" aria-label="Step ${at + 1} of ${all.length}">${all.map((_, i) => `<i class="${i <= at ? 'on' : ''}"></i>`).join('')}</div><div class="mid">${inner}</div>`;
  app.querySelector('[data-back]').onclick = () => { if (!stepAt) start(); else { stepAt--; ask(); } };
  shine(app, on ? answers.job : undefined); scrollTo(0, 0);
}
function ask() {
  const q = steps()[stepAt];
  if (!q) return make();
  if (q.key === 'look') return answers.job === 'after' ? (answers.look = brief.looks[0].id, make()) : looks(q);
  if (q.key === 'name') return called(q);
  if (q.key === 'job') glow(app, (q.options.find(o => o.why) ?? q.options[0]).value, 20);
  const picked = new Set([].concat(answers[q.key] ?? []));
  const card = (o, i) => q.key === 'job' ? cardHtml(o) : `<button data-v="${esc(o.value)}" ${q.many ? `aria-pressed="${picked.has(o.value)}"` : ''} style="${flat(i)}"><span class="txt"><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span>${o.clip ? `<span class="pic">${still(o.clip)}</span>` : q.many ? '<span class="box"></span>' : ''}</button>`;
  frame(`<div><h1>${esc(q.ask)}</h1>${q.help ? `<p class="help">${esc(q.help)}</p>` : ''}</div><div class="${q.key === 'job' ? 'opts squares' : `opts${q.many ? ' many' : ''}${q.options.length > 6 ? ' two' : ''}`}">${q.options.filter(o => !o.for || o.for.includes(answers.job)).map(card).join('')}</div>${q.many ? '<div class="end"><button class="go">Next</button></div>' : ''}`, stepAt);
  const next = () => { stepAt++; ask(); };
  app.querySelectorAll('.opts [data-v]').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.v;
      if (!q.many) {
        answers[q.key] = v;
        if (q.key === 'job') answers = need(v);
        if (q.key === 'next') { delete answers.nextName; delete answers.nextDate; }
        if (v === 'found') { answers.next = brief.coming.next; answers.nextName = brief.coming.name; if (brief.coming.date) answers.nextDate = brief.coming.date; return brief.coming.date ? next() : when(answers.next); }
        if (q.key === 'next' && v !== 'none') return when(v);
        return next();
      }
      if (v === 'none') picked.clear(); else picked.delete('none');
      picked.has(v) ? picked.delete(v) : picked.add(v);
      app.querySelectorAll('.opts [data-v]').forEach(x => x.setAttribute('aria-pressed', picked.has(x.dataset.v)));
    };
  });
  const go = app.querySelector('.go'); if (go) go.onclick = () => { answers[q.key] = [...picked].filter(v => v !== 'none' || q.key === 'have'); next(); };
}
/** We could see a record came out, but not what it's called. */
function called(q) {
  frame(`<div><h1>${esc(q.ask)}</h1></div><form class="more"><label>Title<input id="en" maxlength="60" autocomplete="off"></label><div class="end"><button class="go">Next</button><button type="button" class="skip">Skip</button></div></form>`, stepAt);
  app.querySelector('.skip').onclick = () => { delete answers.eraName; stepAt++; ask(); };
  app.querySelector('form').onsubmit = e => { e.preventDefault(); answers.eraName = app.querySelector('#en').value.trim(); stepAt++; ask(); };
}
function when(kind) {
  const word = { album: 'Album or EP', single: 'Single', tour: 'Tour' }[kind];
  frame(`<div><h1>Name and date?</h1></div><div class="more"><label>${word}<input id="nn" maxlength="60" autocomplete="off" value="${esc(answers.nextName ?? '')}"></label><label>${kind === 'tour' ? 'Starts' : 'Out'}<input id="nd" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${esc(answers.nextDate ?? '')}"></label>${kind === 'tour' ? '' : `<label class="file">Artwork, if you’ve got it<input id="na" type="file" accept="image/*"><span>${artwork ? 'Added. Tap to change it' : 'Add a picture'}</span><small>For the channel page mock-up. Anyone with the deck’s link will see it.</small></label>`}</div><div class="end"><button class="go">Next</button><button class="skip">Skip</button></div>`, stepAt);
  const back = app.querySelector('[data-back]'); back.onclick = ask;
  const file = app.querySelector('#na'); if (file) file.onchange = async () => { const say = file.parentElement.querySelector('span'); try { artwork = file.files[0] ? await shrink(file.files[0]) : null; say.textContent = artwork ? 'Added. Tap to change it' : 'Add a picture'; } catch { artwork = null; say.textContent = 'That one didn’t work. Try a JPEG or PNG'; } };
  app.querySelector('.go').onclick = () => { answers.nextName = app.querySelector('#nn').value.trim(); answers.nextDate = app.querySelector('#nd').value; stepAt++; ask(); };
  app.querySelector('.skip').onclick = () => { delete answers.nextName; delete answers.nextDate; stepAt++; ask(); };
}
function looks(q) {
  const s = l => ({ id: `m-${l.id}`, scene: 'cover', art: l.cover, say: { kicker: 'On YouTube', head: answers.nextName || answers.eraName || brief.questions[0].options.find(o => o.value === answers.job)?.label.replace(/\n/g, ' ') || 'Deep dive' } });
  const shot = id => brief.clips[id] ?? { hd: true, frame: brief.frames[id]?.[0] ?? 0, zoom: brief.frames[id]?.[1] };
  frame(`<div><h1>${esc(q.ask)}</h1><p class="help">Made from what’s on the channel. You can change it later.</p></div><div class="looks">${brief.looks.map(l => `<button data-look="${esc(l.id)}"><span class="mini"><iframe tabindex="-1" aria-hidden="true" title=""></iframe></span><b>${esc(l.name)}</b></button>`).join('')}</div>`, stepAt);
  const minis = [...app.querySelectorAll('.mini')];
  // Each one is the real cover at laptop size, shrunk, so what they pick is what they get.
  minis.forEach((m, i) => {
    const l = brief.looks[i], f = m.firstElementChild, doc = f.contentDocument, d = { artist: brief.artist, avatar: brief.avatar, banner: brief.banner, clips: Object.fromEntries([l.cover, ...(l.ids ?? [])].map(id => [id, shot(id)])) };
    doc.open(); hook(f.contentWindow); doc.write(`<!doctype html><html lang="en"><head>${[...document.querySelectorAll('link[rel=stylesheet]')].filter(x => !x.dataset.face || x.dataset.face === l.font).map(x => `<link rel="stylesheet" href="${esc(x.href)}">`).join('')}<style>html,body{margin:0;overflow:hidden}</style></head><body><div class="dd">${slideHtml(s(l), d, l)}</div></body></html>`); doc.close();
    const fit = () => fitNames(doc); 
    // Some of these fonts are twice as wide as the stand-in, so the name is measured again once the real one's here.
    const real = () => { fit(); doc.fonts?.load(`${weight(l.font)} 100px "${l.font}"`, brief.artist).then(fit).catch(() => {}); };
    f.onload = real; doc.fonts?.addEventListener?.('loadingdone', fit); [60, 500, 1200, 2500, 5000].forEach(ms => setTimeout(real, ms));
    f.fit = fit;
  });
  const size = () => minis.forEach(m => { const f = m.firstElementChild, k = m.clientWidth / 1280; f.style.transform = `scale(${k})`; f.style.height = `${m.clientHeight / k}px`; f.fit?.(); });
  size(); addEventListener('resize', size);
  app.querySelectorAll('[data-look]').forEach(b => { b.onclick = () => { removeEventListener('resize', size); answers.look = b.dataset.look; wear(brief.looks.find(l => l.id === answers.look)); make(); }; });
}

/* ── Make ── */
async function make(before, back) {
  const look = brief.looks.find(l => l.id === answers.look) ?? brief.looks[0], stop = (app.off?.abort(), wear(look), reel(app, brief, look));
  try {
    // Long enough to land one number, even when there's nothing to write.
    const [{ slug }] = await Promise.all([get('make', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: brief.id, answers, ...(before ? { before } : {}) }) }), new Promise(r => setTimeout(r, 4600))]);
    if (artwork && !before) { await send('art', { id: slug, image: artwork }).catch(() => {}); artwork = null; }
    stop(); history.pushState({}, '', `/deep-dive/${slug}`); await open(slug);
  } catch (err) { stop(); if (err.message === 'stale') return readIt({ id: brief.id, name: brief.artist, avatar: brief.avatar, uploads: '' });
    // A check-in that found nothing goes back to the deck it came from, with the reason beside the button.
    if (back) { await open(back); const n = app.querySelector('.ripe [role=status],.again [role=status]'); if (n) { n.textContent = say[err.message] ?? say.broke; n.scrollIntoView({ block: 'center' }); } return; }
    start(say[err.message] ?? say.broke); }
}

async function open(slug, goto, extra) {
  try {
    const id = encodeURIComponent(slug), [d, now] = await Promise.all([get(`deck?id=${id}`), get(`live?id=${id}&quick=1`).catch(() => ({}))]), plan = d.before ?? d.id;
    // Opening the post-campaign deck lands on the one page that holds all of it.
    if (now.on && d.phase === 'after' && plan !== d.id && d.stops?.after === d.id) { history.replaceState({}, '', `/deep-dive/${plan}`); return open(plan, 'after', d.id); }
    const last = extra ?? d.stops?.after, tail = now.on && last && last !== d.id ? await get(`deck?id=${encodeURIComponent(last)}`).catch(() => null) : null;
    document.body.style.cssText = ''; app.className = ''; app.removeAttribute('aria-live');
    showDeck(app, d, again, { camp: now.on ? now.camp : null, live: now.live, old: now.old, guess: now.guess, tail, goto,
      fetch: async p => get(`live?id=${encodeURIComponent(p)}`).catch(e => ({ sorry: say[e.message] ?? say.broke })),
      art: (p, image) => send('art', { id: p, image }).catch(e => { throw Object.assign(e, { words: say[e.message] }); }),
      set: (now.on || now.can) && ((p, v) => get('live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p, ...v }) }).catch(e => { throw Object.assign(e, { words: say[e.message] }); })) });
  }
  catch { start('That deep dive isn’t here. Make a new one?'); history.replaceState({}, '', '/deep-dive'); }
}
addEventListener('popstate', () => location.reload());

const slug = location.pathname.match(/^\/deep-dive\/([a-z0-9]+-[0-9a-f]{10})\/?$/)?.[1];
if (slug) open(slug);
else {
  // From the end of a finished campaign: same artist, straight into the next plan.
  const from = new URLSearchParams(location.search), name = (from.get('artist') ?? '').slice(0, 80), job = from.get('job');
  if (job === 'plan') want = job;
  start(); if (name) { app.querySelector('#q').value = name; app.querySelector('form').requestSubmit(); history.replaceState({}, '', '/deep-dive'); }
}
