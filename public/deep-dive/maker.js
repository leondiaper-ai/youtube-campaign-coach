/** The way in: who, a few taps, a look, done. */
import { dress, esc, fitNames, font, hook, pic, showDeck, shrink, slideHtml, weight } from './deck.js';
import { reel } from './reel.js';
import { askIn, current, join, peek, shareSheet, signIn, signOut, useTeam, who, why } from './key.js';
import { FLAT, cardHtml, credit, flick, NAME, gate, glow, rackHtml, shine, sign, tint } from './rack.js';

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
  coat(); document.title = NAME;
  app.className = 'mk front';
  app.innerHTML = `<div class="top"><span class="nm">${NAME}</span><button data-mine hidden>Your deep dives</button></div>
    <div class="mid"><h1>Build a deep dive on any artist’s YouTube.</h1>
      <div class="go-row"><div class="ask"><form><input id="q" name="q" type="search" aria-label="Artist, @ or YouTube link" placeholder="Artist, @ or link" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search"><button class="go">Start</button></form><p class="msg" role="status">${esc(message)}</p></div>
      <p class="does">What’s working, what’s missing and what to do next, in about a minute.</p>${credit()}</div></div>
    ${rackHtml(want)}<p class="help" style="margin:0;padding-top:10px"><a href="/deep-dive/privacy.html" style="color:inherit">Privacy and terms</a></p>`;
  const own = app.querySelector('[data-mine]'); own.onclick = () => { history.pushState({}, '', '/deep-dive#mine'); mineView(); }; who().then(w => { own.hidden = !w.me && !w.some; });
  const q = app.querySelector('#q'), go = app.querySelector('.go'), msg = app.querySelector('.msg');
  // On a phone the keyboard covers the line under the box, so what they picked goes above it. Never the word "name": it makes an iPhone offer their own contact card.
  const does = app.querySelector('.does'), about = does.textContent, phone = matchMedia('(max-width:760px)');
  const halt = flick(app.querySelector('.signs'), (job, name) => { want = job; const t = job ? `${name}${/[?]$/.test(name) ? '' : '.'} Now type the artist.` : ''; if (phone.matches) { does.style.minHeight ||= `${does.offsetHeight}px`; does.classList.toggle('picked', !!job); does.textContent = t || about; msg.textContent = ''; } else msg.textContent = t; if (job) q.focus({ preventScroll: true }); });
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
async function readIt(f, next) {
  app.className = 'mk'; coat();
  app.innerHTML = `<div class="top"><span></span></div><div class="mid making">${door(f.avatar)}<div><h1>Reading the channel.</h1><p class="help" role="status">${f.uploads ? `${f.uploads} videos by ${esc(f.name)}` : esc(f.name)}, and the comments. About ten seconds.</p></div></div>`; shine(app);
  try {
    brief = await get(`read?id=${encodeURIComponent(f.id)}`);
    answers = {}; stepAt = 0; artwork = null;
    ready();
    // They picked a panel on the first page, so that question's already answered.
    const job = want; want = null;
    if (job && brief.questions[0].options.some(o => o.value === job)) { answers = need(job); stepAt = 1; }
    // Straight to the name and date, unless the channel already says what's coming.
    if (next && answers.job === 'plan') { stepAt = steps().findIndex(q => q.key === 'next'); if (brief.coming?.next !== next) { answers.next = next; return when(next); } }
    ask();
  } catch (err) { start(say[err.message] ?? say.broke); }
}
function ready() {
    brief.clips = Object.fromEntries(brief.wall.map(c => [c.id, { ...c, frame: brief.frames[c.id]?.[0] ?? 0, zoom: brief.frames[c.id]?.[1] }]));
    brief.looks.forEach(l => font(l.font));
}
/** Leaving a deck for the next one. It takes the artist's colours off the page first, or they'd follow us. */
function shed() { app.off?.abort(); app.removeAttribute('style'); app.removeAttribute('aria-live'); document.body.style.overflow = ''; }
/** Off the deck and on to one of our own pages. */
const away = (hash, view) => { shed(); document.documentElement.style.background = ''; history.pushState({}, '', `/deep-dive${hash}`); scrollTo(0, 0); view(); };
/** Keep one somebody sent, or take it off again. Nothing to fill in. */
async function keepOne(d, on, b) {
  const say_ = b.closest('.keep').querySelector('[role=status]'); b.disabled = true;
  try { d.you.kept = (await send('me', { do: 'keep', id: d.id, on })).kept; d.you.some = true; await open(d.id, 'kept'); } catch (e) { say_.textContent = say[e.message] ?? say.broke; b.disabled = false; }
}
function onward(d, job, next) { shed(); history.pushState({}, '', '/deep-dive'); document.title = NAME; want = job; scrollTo(0, 0); readIt({ id: d.channelId, name: d.artist, avatar: d.avatar, uploads: '' }, next); }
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
  // Nobody has to answer anything. A plan does need to know what it's for.
  const picked = new Set([].concat(answers[q.key] ?? [])), jump = !['job', 'clip'].includes(q.key) && !(q.key === 'next' && answers.job === 'plan');
  const card = (o, i) => q.key === 'job' ? cardHtml(o) : `<button data-v="${esc(o.value)}" ${q.many ? `aria-pressed="${picked.has(o.value)}"` : ''} style="${flat(i)}"><span class="txt"><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span>${o.clip ? `<span class="pic">${still(o.clip)}</span>` : q.many ? '<span class="box"></span>' : ''}</button>`;
  frame(`<div><h1>${esc(q.ask)}</h1>${q.help ? `<p class="help">${esc(q.help)}</p>` : ''}</div><div class="${q.key === 'job' ? 'opts squares' : `opts${q.many ? ' many' : ''}${q.options.length > 6 ? ' two' : ''}`}">${q.options.filter(o => !o.for || o.for.includes(answers.job)).map(card).join('')}</div>${q.many ? `<div class="end"><button class="go">Next</button>${jump ? '<button class="skip">Skip the rest</button>' : ''}</div>` : jump ? '<div class="end just"><button class="skip">Skip the questions</button></div>' : ''}`, stepAt);
  const next = () => { stepAt++; ask(); }, over = app.querySelector('.skip'); if (over) over.onclick = () => { stepAt = steps().length - 1; ask(); };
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
  frame(`<div><h1>${esc(q.ask)}</h1>${q.help ? `<p class="help">${esc(q.help)}</p>` : ''}</div><form class="more"><label>Title<input id="en" maxlength="60" autocomplete="off"></label><div class="end"><button class="go">Next</button><button type="button" class="skip">Skip</button></div></form>`, stepAt);
  app.querySelector('.skip').onclick = () => { delete answers.eraName; stepAt++; ask(); };
  app.querySelector('form').onsubmit = e => { e.preventDefault(); answers.eraName = app.querySelector('#en').value.trim(); stepAt++; ask(); };
}
function when(kind) {
  const word = { album: 'Album or EP', single: 'Single', tour: 'Tour' }[kind];
  frame(`<div><h1>Name and date?</h1></div><div class="more"><label>${word}<input id="nn" maxlength="60" autocomplete="off" value="${esc(answers.nextName ?? '')}"></label><label>${kind === 'tour' ? 'Starts' : 'Out'}<input id="nd" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${esc(answers.nextDate ?? '')}"></label>${kind === 'tour' ? '' : `<label class="file">Artwork, if you’ve got it<input id="na" type="file" accept="image/*"><span>${artwork ? 'Added. Tap to change it' : 'Add a picture'}</span><small>For the channel page mock-up.</small></label>`}</div><p class="help safe">${current() ? 'Only you and your team will see what you add, until you choose to show it.' : 'Adding something? A five-second sign-in keeps it private to you. Or skip, and the plan works without it.'}</p><div class="end"><button class="go">Next</button><button class="skip">Skip</button></div>`, stepAt);
  const back = app.querySelector('[data-back]'); back.onclick = ask;
  const file = app.querySelector('#na'); if (file) file.onchange = async () => { const say = file.parentElement.querySelector('span'); try { artwork = file.files[0] ? await shrink(file.files[0]) : null; say.textContent = artwork ? 'Added. Tap to change it' : 'Add a picture'; } catch { artwork = null; say.textContent = 'That one didn’t work. Try a JPEG or PNG'; } };
  app.querySelector('.go').onclick = async () => {
    const name = app.querySelector('#nn').value.trim(), date = app.querySelector('#nd').value;
    // Only what they've added needs a name on it. Nothing added, nothing asked.
    const own = name && name !== brief.coming?.name || date && date !== brief.coming?.date?.slice(0, 10) || artwork;
    if (own && !await signIn({ no: 'Go back' })) return;
    answers.nextName = name; answers.nextDate = date; stepAt++; ask();
  };
  app.querySelector('.skip').onclick = () => { delete answers.nextName; delete answers.nextDate; artwork = null; stepAt++; ask(); };
}
function looks(q) {
  const s = l => ({ id: `m-${l.id}`, scene: 'cover', art: l.cover, say: { kicker: 'On YouTube', head: answers.nextName || answers.eraName || brief.questions[0].options.find(o => o.value === answers.job)?.label.replace(/\n/g, ' ') || 'Deep dive' } });
  const shot = id => brief.clips[id] ?? { hd: true, frame: brief.frames[id]?.[0] ?? 0, zoom: brief.frames[id]?.[1] };
  frame(`<div><h1>${esc(q.ask)}</h1><p class="help">Made from what’s on the channel. You can change it later.</p></div><div class="looks">${brief.looks.map(l => `<button data-look="${esc(l.id)}"><span class="mini"><iframe tabindex="-1" aria-hidden="true" title=""></iframe></span><b>${esc(l.name)}</b></button>`).join('')}</div>`, stepAt);
  const minis = [...app.querySelectorAll('.mini')];
  // Each one is the real cover at laptop size, shrunk, so what they pick is what they get.
  minis.forEach((m, i) => {
    const l = brief.looks[i], f = m.firstElementChild, doc = f.contentDocument, d = { artist: brief.artist, avatar: brief.avatar, banner: brief.banner, clips: Object.fromEntries([l.cover, ...(l.ids ?? [])].map(id => [id, shot(id)])) };
    doc.open(); hook(f.contentWindow); doc.write(`<!doctype html><html lang="en"><head>${[...document.querySelectorAll('link[rel=stylesheet]')].filter(x => !x.dataset.face || x.dataset.face === l.font).map(x => `<link rel="stylesheet" href="${esc(x.href)}">`).join('')}<style>html,body{margin:0;overflow:hidden}</style></head><body><div class="dd fine">${slideHtml(s(l), d, l)}</div></body></html>`); doc.close();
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
  const look = brief.looks.find(l => l.id === answers.look) ?? brief.looks[0], stop = (shed(), wear(look), coat(tint(answers.job)), reel(app, brief));
  shine(app, answers.job);
  try {
    // Long enough to land one number, even when there's nothing to write.
    const [{ slug }] = await Promise.all([get('make', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: brief.id, answers, ...(before ? { before } : {}) }) }), new Promise(r => setTimeout(r, 4600))]);
    if (artwork && !before) { await send('art', { id: slug, image: artwork }).catch(() => {}); artwork = null; }
    stop(); history.pushState({}, '', `/deep-dive/${slug}`); await open(slug);
  } catch (err) { stop();
    // Signed out along the way. Sign in, and carry on from here.
    if (err.message === 'sign') { if (await signIn()) return make(before, back); delete answers.nextName; delete answers.nextDate; artwork = null; return make(before, back); }
    if (err.message === 'stale') return readIt({ id: brief.id, name: brief.artist, avatar: brief.avatar, uploads: '' });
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
    showDeck(app, d, again, { onward, mine: () => away('#mine', mineView), another: () => away('', start), keep: b => keepOne(d, true, b), unkeep: b => keepOne(d, false, b),
      signin: async () => { await who(); if (await signIn({ title: 'Keep them together', text: 'Your deep dives, on any device.' })) open(d.id, 'kept'); }, camp: now.on ? now.camp : null, live: now.live, old: now.old, guess: now.guess, tail, goto,
      idea: (p, key, v) => send('idea', { id: p, key, ...v }).catch(e => { throw Object.assign(e, { words: e.message === 'many' ? 'That’s twelve already. Finish one first.' : undefined }); }),
      fetch: async p => get(`live?id=${encodeURIComponent(p)}`).catch(e => ({ sorry: say[e.message] ?? say.broke })),
      art: d.you?.edit !== false && ((p, image) => trust(d, () => send('art', { id: p, image }), 'Sign in to add artwork', 'home')),
      share: d.you?.team && (() => shareSheet(d, v => send('share', v)).then(r => { if (r === 'gone') { history.replaceState({}, '', '/deep-dive#mine'); mineView(); } return r; })),
      set: (now.on || now.can) && d.you?.edit !== false && ((p, v) => trust(d, () => send('live', { id: p, ...v }), 'Sign in to add your dates')) });
  }
  catch (e) { if (e.message === 'private') return shutView(slug); start('That deep dive isn’t here. Make a new one?'); history.replaceState({}, '', '/deep-dive'); }
}
/** Try it. If it turns out to need a name, ask for one, then carry on from the same press. */
async function trust(d, go, title, goto) {
  // Once it's theirs, the page is drawn again so Share knows it.
  const again = r => { if (!d.you?.team && current()) setTimeout(() => open(slugNow(), goto), 0); return r; };
  try { try { return again(await go()); } catch (e) { if (e.message !== 'sign' || !await signIn({ title })) throw e; return again(await go()); } }
  catch (e) { throw Object.assign(e, { words: e.message === 'sign' ? 'Not saved. It needs a sign-in, so it stays private to you.' : say[e.message] }); }
}
const slugNow = () => location.pathname.match(/^\/deep-dive\/([a-z0-9]+-[0-9a-f]{10})\/?$/)?.[1];

/* ── Their own pages ── */
function page(inner, back = 'New deep dive') { coat(); app.className = 'mk plain'; app.innerHTML = `<div class="top"><button data-back>← ${back}</button></div><div class="mid">${inner}</div>`; app.querySelector('[data-back]').onclick = () => { history.pushState({}, '', '/deep-dive'); start(); }; scrollTo(0, 0); }
const when_ = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
async function mineView() {
  document.title = 'Your deep dives'; page('<h1>Your deep dives</h1>'); const { me, decks = [] } = await who(true);
  page(`<h1>Your deep dives</h1>${decks.length ? `<ul class="mine">${decks.map(c => `<li><a href="/deep-dive/${esc(c.slug)}">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer">` : '<i></i>'}<span><b>${esc(c.artist)}</b><small>${esc(c.what)}, ${when_(c.made)}</small></span>${c.private ? '<em>Private</em>' : ''}</a></li>`).join('')}</ul>` : '<p class="help">Nothing here yet. The ones you make will show up here.</p>'}
    <div class="acts">${me ? `${me.teams.length > 1 ? `<label>Working in<select data-team>${me.teams.map(t => `<option value="${esc(t.id)}">${t.name === me.name ? 'Just mine' : esc(t.name)}</option>`).join('')}</select></label>` : ''}<button data-m="ask">Invite a teammate</button>${me.owner ? '<button data-m="learn">What we’ve learned</button>' : ''}<button data-m="out">Sign out, ${esc(me.name)}</button>` : `<p class="help">These are the ones made or kept in this browser. Sign in to see them anywhere, and share them with your team.</p><button data-m="in">Sign in</button>`}</div>`);
  const on = { ask: askIn, in: async () => { if (await signIn({ title: 'Sign in', text: 'See your deep dives on any device, and keep your dates and artwork private.' })) mineView(); }, out: async () => { await signOut().catch(() => {}); mineView(); }, learn: () => { history.pushState({}, '', '/deep-dive#learned'); learnView(); } };
  app.querySelectorAll('[data-m]').forEach(b => { b.onclick = on[b.dataset.m]; }); const pick = app.querySelector('[data-team]'); if (pick) pick.onchange = async () => { await useTeam(pick.value).catch(() => {}); mineView(); };
}
function shutView(slug) {
  page(`<h1>This one’s private.</h1><p class="help">It has dates or artwork in it that aren’t out yet. Ask whoever sent it to open it up, or sign in if you’re on their team.</p><div class="end"><button class="go">Sign in</button></div><p class="msg" role="status"></p>`);
  app.querySelector('.go').onclick = async () => { const had = current(); if (had) { app.querySelector('.msg').textContent = `You’re signed in as ${had.name}, but this belongs to another team. Ask them for an invite.`; return; } if (await signIn({ title: 'Sign in' })) open(slug); }; who();
}
async function joinView(token) {
  page('<h1>One moment.</h1>'); let i; try { [i] = await Promise.all([peek(token), who()]); } catch (e) { return page(`<h1>That link’s finished.</h1><p class="help">${esc(why(e))}</p>`); }
  page(`<h1>${i.owner ? 'This tool is yours.' : `Join ${esc(i.by)}’s team`}</h1><p class="help">${i.owner ? 'Set up your sign-in and you’ll see what every finished campaign teaches the next one.' : `${esc(i.by)} has asked you in. You’ll see the team’s deep dives, dates and artwork.`}</p><div class="end"><button class="go">${current() ? 'Join' : 'Set up my sign-in'}</button></div><p class="msg" role="status"></p>`);
  app.querySelector('.go').onclick = async () => { try { const me = current() ? await join(token) : await signIn({ title: i.owner ? 'Set up your sign-in' : `Join ${i.by}’s team`, text: 'It’s only for this tool. Your phone keeps the key.', token }); if (me) { history.replaceState({}, '', '/deep-dive#mine'); mineView(); } } catch (e) { app.querySelector('.msg').textContent = why(e); } };
}
/** What channels do and don't do, added up. Locked until YouTube has said yes. */
function marketHtml(m) {
  const big = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
  // A table where there's room for one. On a phone, each channel is its own block and the headings become the labels.
  const heads = ['Channel', 'Subscribers', 'Full videos a year', 'Shorts a year', 'Longest wait', 'With a lyric or visualiser', 'With a live version', 'With a Short'];
  const list = m.channels.length ? `<label class="sortby">Sort by<select data-sortby>${heads.map((h, i) => `<option value="${i}"${i === 1 ? ' selected' : ''}>${i ? h : 'Name'}</option>`).join('')}</select></label><table class="szs chs"><thead><tr>${heads.map((h, i) => `<th${i ? '' : ''}><button data-sort="${i}">${h}</button></th>`).join('')}</tr></thead><tbody>${m.channels.map(c => `<tr>${[[c.name, `<a href="https://www.youtube.com/channel/${esc(c.id)}" target="_blank" rel="noopener">${esc(c.name)}</a>`], [c.subs, big(c.subs)], [c.full, c.full], [c.shorts, c.shorts], [c.wait, `<span>${c.wait}<small> days</small></span>`], ...['words', 'live', 'short'].map(k => [c[k] / c.of, `${c[k]}/${c.of}`])].map(([v, x], i) => `<td data-v="${esc(String(v))}" data-h="${heads[i]}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="help"><span class="tapto">Tap a heading to sort. </span>The last three count each channel’s five biggest songs. Public figures, read again before 30 days are up.</p>` : '';
  const head = `<dl class="tot"><div><dt>${m.banked}</dt><dd>channel${m.banked === 1 ? '' : 's'} banked</dd></div><div><dt>${m.channels.length}</dt><dd>with figures up to date</dd></div></dl><p class="help">Every channel anyone looks up is collected here by itself.${m.banked > m.channels.length ? ' The older ones fill in as people make decks.' : ''}</p>${list}`;
  if (!m.on) return `${head}
    <details class="when"><summary>Switch on the totals</summary><p class="help">What a typical channel does, by size, and what most are missing. This adds up figures from different owners, so it needs YouTube’s yes in writing.</p>
    <form class="more yes"><label>Who at YouTube said yes?<input name="who" maxlength="80" autocomplete="off" required></label><label>Date<input name="when" type="date" max="${new Date().toISOString().slice(0, 10)}" required></label><label class="tickb"><input type="checkbox" required><span>I have YouTube’s approval in writing</span></label><div class="end"><button class="go">Turn it on</button></div></form><p class="msg" role="status"></p></details>`;
  const more = m.left ? `<div class="end"><button class="go" data-fill>Read more channels</button></div><p class="help" role="status" data-left>${m.left} you already follow are still to read. It does up to 30 a day, so there’s always room for deep dives.</p>` : '';
  return `${head}${m.lines.length ? `<p class="help">All together, from ${m.n} channels.</p><dl class="tot mkt">${m.lines.map(q => `<div><dt>${esc(q.n)}</dt><dd>${esc(q.says)}</dd></div>`).join('')}</dl>${m.sizes.length ? `<div class="wide"><table class="szs"><tr><th>Subscribers</th><th>Channels</th><th>Full videos a year</th><th>Shorts a year</th><th>Longest wait</th></tr>${m.sizes.map(s => `<tr><td>${esc(s.name)}</td><td>${s.n}</td><td>${s.full}</td><td>${s.shorts}</td><td>${s.wait} days</td></tr>`).join('')}</table></div>` : ''}<div class="end"><button class="go" data-mkt>Copy the market summary</button></div>` : `<p class="help">${m.n} of the ${m.few} channels it needs before it says anything.</p>`}${more}
    <div class="acts"><p class="help">${m.yes ? `Approved by ${esc(m.yes.who)}, ${when_(m.yes.when)}.` : ''}</p><button data-off>Turn it off and delete these figures</button></div>`;
}
function marketOn(m) {
  app.querySelectorAll('[data-sort]').forEach(b => { b.onclick = () => {
    const i = +b.dataset.sort, th = b.parentNode, up = th.getAttribute('aria-sort') === 'descending' || (!i && th.getAttribute('aria-sort') !== 'ascending'), body = b.closest('table').tBodies[0], val = r => r.cells[i].dataset.v;
    b.closest('tr').querySelectorAll('th').forEach(t => t.removeAttribute('aria-sort')); th.setAttribute('aria-sort', up ? 'ascending' : 'descending');
    body.append(...[...body.rows].sort((p, q) => (i ? val(p) - val(q) : val(p).localeCompare(val(q))) * (up ? 1 : -1)));
  }; });
  const by = app.querySelector('[data-sortby]'); if (by) by.onchange = () => app.querySelector(`[data-sort="${by.value}"]`).click();
  const $ = s => app.querySelector(s), form = $('.yes'), msg = $('.yes + .msg');
  if (form) form.onsubmit = async e => { e.preventDefault(); const v = new FormData(form); try { await send('learn', { yes: { who: v.get('who'), when: v.get('when') } }); learnView(); } catch { msg.textContent = 'That didn’t save. Check the name and the date.'; } };
  const copy = $('[data-mkt]'); if (copy) copy.onclick = async () => { await navigator.clipboard?.writeText(m.summary).catch(() => {}); copy.textContent = 'Copied'; };
  const off = $('[data-off]'); if (off) off.onclick = async () => { if (!off.dataset.sure) { off.dataset.sure = 1; off.textContent = 'This deletes the market figures. Press again'; return; } await send('learn', { yes: null }).catch(() => {}); learnView(); };
  const fill = $('[data-fill]'); if (fill) fill.onclick = async () => {
    const say = $('[data-left]'); fill.disabled = true;
    // A few at a time, for as long as the page is open.
    for (let r = { left: m.left }; r.left && say.isConnected;) { say.textContent = `Reading. ${r.left} to go.`; try { r = await send('learn', { fill: true }); } catch { say.textContent = say.isConnected ? 'It stopped. Try again in a minute.' : ''; fill.disabled = false; return; } if (r.rest) { say.textContent = `That’s today’s lot. ${r.left} left for another day.`; return; } if (!r.added) break; }
    if (say.isConnected) learnView();
  };
}
/** For the owner: what teams and fans tell us first, public figures last. Nothing changes a deep dive until they say so. */
async function learnView() {
  document.title = 'What we’ve learned'; let l; try { l = await get('learn'); } catch { return start(); }
  const p = l.needs, L = p?.lens, left = Math.max(0, 10 - l.compared), pc = (n, of) => (of ? Math.round(n / of * 100) : 0), none = t => `<p class="help">Nothing yet. ${t}</p>`;
  const bars = (h, rows, max = 7) => (rows.length ? `<section><h3>${esc(h)}</h3><ul>${rows.slice(0, max).map(r => `<li style="--v:${(r.n / rows[0].n).toFixed(3)}"><span>${esc(r.name)}</span><b>${r.n}</b></li>`).join('')}</ul></section>` : '');
  const part = (h, html) => `<section class="lens"><h2 class="hh">${h}</h2>${html}</section>`, ends = (xs, n) => (xs.length > n * 2 ? [xs.slice(0, n), xs.slice(-n)] : [xs, []]);
  const [held, lost] = ends(L?.pages ?? [], 5), pages = (h, xs) => (xs.length ? `<section><h3>${h}</h3><ul>${xs.map(q => `<li style="--v:${(q.read / q.seen).toFixed(3)}"><span>${esc(q.name)}</span><b>${pc(q.read, q.seen)}%</b></li>`).join('')}</ul></section>` : '');
  page(`<h1>What we’ve learned</h1><dl class="tot"><div><dt>${l.made}</dt><dd>deep dive${l.made === 1 ? '' : 's'} made</dd></div><div><dt>${p?.opens ?? 0}</dt><dd>time${p?.opens === 1 ? '' : 's'} one was opened</dd></div><div><dt>${l.finished}</dt><dd>finished campaign${l.finished === 1 ? '' : 's'}</dd></div></dl>
    ${L?.says.length ? `<ul class="says">${L.says.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<p class="help">What teams and fans tell us by tapping. Only counts, never who or which artist.</p>${p?.summary ? '<div class="end"><button class="go" data-sum>Copy the summary</button></div>' : ''}
    ${part('What stops teams', L?.why.length || L?.advice.length ? `${L.why.length ? `<div class="need">${bars('What’s in the way', L.why)}</div>` : ''}${L.advice.length ? `<ul class="adv">${L.advice.map(a => `<li><b>${esc(a.name)}</b><span>${a.no} not right now, ${a.yes} will do it</span>${a.why ? `<em>Mostly: ${esc(a.why.toLowerCase())}</em>` : ''}</li>`).join('')}</ul>` : ''}` : none('This fills up as teams tap “We’ll do this” or “Not right now” on their three things to do.'))}
    ${part('What grips them', L?.pages.length ? `<p class="help">Of the people who got to each page, how many stayed long enough to read it.</p><div class="need">${pages(lost.length ? 'Read the most' : 'How many read it', held)}${pages('Read the least', lost)}${bars('What they ask for more of', L.more)}</div>` : none('This fills up as people read their deep dives.'))}
    ${part('What fans want', L?.sides.length ? `<p class="help">What fans tap on Channel Surf, next to what teams plan to make. Each side is a share of its own taps: ${L.said.fans} from fans, ${L.said.teams} from teams.</p><ul class="sides">${L.sides.map(q => `<li><b>${esc(q.name)}</b><span style="--v:${(L.said.fans ? q.fans / L.said.fans : 0).toFixed(3)}"><i></i>Fans ${pc(q.fans, L.said.fans)}%</span><span class="t" style="--v:${(L.said.teams ? q.teams / L.said.teams : 0).toFixed(3)}"><i></i>Teams ${pc(q.teams, L.said.teams)}%</span></li>`).join('')}</ul>` : none('This fills up as fans tap what they want more of.'))}
    ${part('How it felt', L?.again.length || L?.change.length ? `<div class="need">${bars('They’d do again', L.again)}${bars('They’d change', L.change)}</div>` : none('Teams are asked at the end of a campaign.'))}
    ${part('What they come for', p?.needs.length ? `${p.made ? `<p class="help">${p.back} of ${p.made} came back to check on a campaign.</p>` : ''}<div class="need">${p.needs.filter(g => g.heading !== 'What they say they’ll do').map(g => bars(g.heading, g.rows, 6)).join('')}</div>` : none('This fills up as people use the live site.'))}
    ${part('Does our advice work?', `${l.advice.given ? `<p class="help">Teams did ${l.advice.done} of the ${l.advice.given} things we suggested, checked against what went up.</p>` : ''}${l.found.length ? `<ul class="less">${l.found.map(f => `<li><b>${esc(l.using[f.key]?.think ?? f.think)}</b><p>${esc(f.proof)}</p><button data-key="${esc(f.key)}" aria-pressed="${!!l.using[f.key]}">${l.using[f.key] ? 'In use. Stop using it' : 'Use this in new deep dives'}</button></li>`).join('')}</ul><p class="help">These happened together. It doesn’t prove one caused the other, so nothing’s used until you say so.</p>` : `<p class="help">No lessons yet. ${left ? `It needs at least ${left} more finished ${left === 1 ? 'campaign' : 'campaigns'} it can compare with a last one, some that did a thing and some that didn’t.` : 'Nothing’s made a clear enough difference to call.'}</p>`}`)}
    <details class="when chan"><summary>The channels people look up</summary>${marketHtml(l.market)}</details>`, 'Your deep dives');
  marketOn(l.market);
  const sum = app.querySelector('[data-sum]'); if (sum) sum.onclick = async () => { await navigator.clipboard?.writeText(p.summary).catch(() => {}); sum.textContent = 'Copied'; };
  app.querySelector('[data-back]').onclick = () => { history.pushState({}, '', '/deep-dive#mine'); mineView(); };
  app.querySelectorAll('[data-key]').forEach(b => { b.onclick = async () => { const f = l.found.find(q => q.key === b.dataset.key); b.disabled = true; await send('learn', { key: f.key, think: l.using[f.key] ? null : f.think }).catch(() => {}); learnView(); }; });
}

addEventListener('popstate', () => location.reload());

const slug = location.pathname.match(/^\/deep-dive\/([a-z0-9]+-[0-9a-f]{10})\/?$/)?.[1];
const hash = location.hash.slice(1);
if (slug) open(slug);
else if (hash === 'mine') mineView();
else if (hash === 'learned') learnView();
// The invite is taken out of the address straight away, so it isn't left in anyone's history.
else if (hash.startsWith('join=')) { history.replaceState({}, '', '/deep-dive'); joinView(hash.slice(5)); }
else {
  // From the end of a finished campaign: same artist, straight into the next plan.
  const from = new URLSearchParams(location.search), name = (from.get('artist') ?? '').slice(0, 80), job = from.get('job');
  if (job === 'plan') want = job;
  start(); if (name) { app.querySelector('#q').value = name; app.querySelector('form').requestSubmit(); history.replaceState({}, '', '/deep-dive'); }
}
