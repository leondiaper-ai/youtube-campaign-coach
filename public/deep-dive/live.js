/** Campaign mode: the live page above a deep dive. Counts come from the server; this only lays them out. */
const DAY = 864e5, M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const t = s => Date.parse(s), nf = n => Number(n).toLocaleString('en-GB');
const day = s => { const d = new Date(s.length === 10 ? `${s}T12:00:00Z` : s); return `${d.getUTCDate()} ${M[d.getUTCMonth()]}`; };
const short = n => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K` : String(n));
const many = (n, w) => `${nf(n)} ${w}${n === 1 ? '' : 's'}`;
const ago = ms => { const h = ms / 36e5; return h < 1 ? 'a moment ago' : h < 24 ? `${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'} ago` : `${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'} ago`; };
const away = n => (n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 21 ? `${n} days` : `${Math.round(n / 7)} weeks`);
export const WORD = { first: 'First single', single: 'Single', album: 'Album', other: 'Date' };

/** What this person saw last time, kept in their own browser. Some browsers won't allow it, and then there's just no line. */
export function sinceLast(plan, l) {
  const key = `dd-seen:${plan}`; let was = null;
  try { was = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch {}
  const now = { at: l.checked, views: l.views, total: l.total, from: l.window.from, mode: l.window.mode };
  // The same visit, or a page that's only been refreshed, keeps the older mark so the news stays up.
  const old = was && t(now.at) - t(was.at) > 6 * 36e5;
  try { if (!was || old || was.from !== now.from && now.mode === 'campaign') localStorage.setItem(key, JSON.stringify({ ...now, prev: old ? was : null })); } catch {}
  const p = old ? was : was?.prev; if (!p || p.mode !== now.mode || now.mode !== 'campaign' || p.from !== now.from) return null;
  const views = now.views - p.views, ups = now.total - p.total; return views > 0 || ups > 0 ? { when: ago(t(now.at) - t(p.at)), views, ups } : null;
}

/** Everything that's gone up, day by day, with the dates that matter. */
function track(l, esc) {
  const all = [l.focus, ...l.assets].filter(a => a && t(a.at) >= l.window.from), last = l.dates.length ? t(l.dates[l.dates.length - 1].date) : 0, a = l.window.from, now = t(l.checked), b = Math.max(now + 2 * DAY, last + 4 * DAY), x = v => `${Math.max(0, Math.min(100, (v - a) / (b - a) * 100)).toFixed(2)}%`, top = Math.max(1, ...all.map(q => q.views));
  // Two rows of labels, so close dates don't sit on each other.
  const spots = l.dates.map(d => ({ ...d, p: (t(d.date) - a) / (b - a), row: 0 })); spots.forEach((d, i) => { if (i && d.p - spots[i - 1].p < .34) d.row = 1 - spots[i - 1].row; });
  return `<div class="tkr" role="img" aria-label="The campaign so far. ${all.length} uploads, taller means more views."><div class="tb">${all.map(q => `<i class="${q.short ? '' : 'lg'}" style="--x:${x(t(q.at))};--h:${(14 + 86 * Math.sqrt(q.views / top)).toFixed(0)}%"></i>`).join('')}<u class="${(now - a) / (b - a) > .88 ? 'rt' : ''}" style="--x:${x(now)}"><b>Today</b></u></div><div class="tkl">${spots.map(d => `<span class="${d.row ? 'r2' : ''}${d.p > .66 ? ' rt' : ''}${t(d.date) <= now ? ' gone1' : ''}" style="--x:${x(t(d.date))}"><b>${esc(d.name || WORD[d.kind])}</b><em>${day(d.date)}</em></span>`).join('')}</div></div>`;
}

/** An upload that came from the plan wears a tick. */
const HABIT = { done: 'On track', partly: 'Nearly', missing: 'Slipping' };
const VERDICT = { done: ['✓', 'Done'], partly: ['~', 'Started'], missing: ['✕', 'Not yet'] };
/** `x` carries the pieces the deck already knows how to draw. */
export function liveHtml(l, d, plan, x) {
  const { esc, pic, news, made, after } = x, w = l.window, week = w.mode === 'week', f = l.focus, link = a => `https://www.youtube.com/${a.short ? 'shorts/' : 'watch?v='}${encodeURIComponent(a.id)}`, clip = a => ({ short: a.short, hd: a.hd, frame: 0 });
  const state = { week: 'Last 7 days', soon: 'Last 7 days', warm: 'Warm-up', running: 'Live campaign', out: 'It’s out', done: 'After release' }[w.stage], checked = `Checked ${new Date(l.checked).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}, ${day(l.checked)}`;
  const mix = [l.shorts && many(l.shorts, 'Short'), l.long && many(l.long, 'video')].filter(Boolean).join(' and '), g = l.channel.gained, s = l.channel.subsUp;
  const nums = week
    ? [g ? [`+${short(g.n)}`, 'views', `whole channel, ${g.days} day${g.days === 1 ? '' : 's'}`] : [short(l.channel.views), 'views', 'whole channel, all time'], [String(l.total), l.total === 1 ? 'upload' : 'uploads', l.total ? mix : 'in 7 days'], l.total ? [short(l.views), 'views', 'on what’s new'] : s ? [`+${short(s.n)}`, 'subscribers', `${s.days} days`] : null]
    : [[l.views < 1e7 ? nf(l.views) : short(l.views), 'campaign views', l.week ? `+${short(l.week.n)} in the last ${l.week.days === 1 ? 'day' : `${l.week.days} days`}` : `on everything since ${day(w.start)}`], [String(l.total), l.total === 1 ? 'upload' : 'uploads', mix || 'Nothing up yet'], s ? [`+${short(s.n)}`, 'subscribers', `${s.days} days`] : [String(w.day), w.day === 1 ? 'day in' : 'days in', w.out && t(w.out) > t(l.checked) ? `${away(Math.ceil((t(w.out) - t(l.checked)) / DAY)).toLowerCase()} to the album` : 'since the warm-up']];
  const next = [...(w.stage === 'soon' ? [{ in: Math.ceil((t(w.start) - t(l.checked)) / DAY), date: w.start, what: 'Warm-up starts', name: 'We start counting' }] : []), ...l.next.map(q => ({ in: q.in, date: q.date, what: q.kind === 'other' ? q.name || 'Next date' : WORD[q.kind], name: q.kind === 'other' ? '' : q.name || (q.kind === 'album' ? l.name : '') })), ...(!after && w.stage === 'out' ? [{ in: Math.ceil((t(w.out ?? l.dates[l.dates.length - 1].date) + 14 * DAY - t(l.checked)) / DAY), date: new Date(t(w.out ?? l.dates[l.dates.length - 1].date) + 14 * DAY).toISOString().slice(0, 10), what: 'The full read', name: 'What worked, against last time' }] : [])].filter(q => q.in >= 0).slice(0, 4);
  // A deep dive made once it was all over already is the look back.
  const end = l.dates.length ? t(w.out ?? l.dates[l.dates.length - 1].date) + 14 * DAY : 0, full = !after && (w.stage === 'done' && t(made) < end || w.stage === 'week' && t(l.checked) - t(made) > 28 * DAY), rest = l.assets, SHOW = 14;
  const title = l.name || d.artist, todo = l.todo.find(m => m.verdict !== 'done'), own = l.todo.filter(m => m.mine), jobs = own.filter(m => !m.habit), did = jobs.filter(m => m.verdict === 'done').length, up = own.find(m => m.verdict !== 'done' && !m.habit), from = new Map(own.filter(m => m.clip).map(m => [m.clip.id, m.title])), tag = a => (from.has(a.id) ? '<u class="fp" title="From your plan">✓</u>' : '');
  return `<section class="slide ${x.style} s-live in" id="live">
    ${f ? `<div class="lbg" aria-hidden="true">${pic(f.id, clip(f))}</div>` : ''}
    <header class="lh"><div><p class="lk"><i></i><b>${state}</b><span>${title === d.artist ? '' : `${esc(d.artist)} on YouTube. `}${checked}</span></p><h2><span>${esc(title)}</span></h2></div>${news ? `<p class="lnew"><b>Since you looked, ${news.when}</b>${[news.views > 0 && `+${short(news.views)} views`, news.ups > 0 && `${news.ups} new upload${news.ups === 1 ? '' : 's'}`].filter(Boolean).join(', ')}</p>` : ''}</header>
    <div class="lg2"><div class="lf">${f ? `<a class="lmain" href="${link(f)}" target="_blank" rel="noopener">${pic(f.id, clip(f), '')}<span><b>${esc(f.name)}</b><em>${esc(f.what)}, ${day(f.at)}${from.has(f.id) ? '. From the plan ✓' : ''}</em><strong>${short(f.views)} views</strong></span></a>${l.stale ? `<p class="lq">Nothing new ${week ? 'in 7 days' : 'yet'}. This was the last one.</p>` : ''}` : ''}
      ${rest.length ? `<div class="lt${rest.length > SHOW ? ' cut' : ''}">${rest.map((a, i) => `<a href="${link(a)}" target="_blank" rel="noopener" class="${i >= SHOW - 1 && rest.length > SHOW ? 'x' : ''}" title="${esc(a.name)}">${pic(a.id, clip(a), a.name)}${tag(a)}<em>${short(a.views)}</em></a>`).join('')}${rest.length > SHOW ? `<button data-a="more">+${l.total - 1 - (SHOW - 1)}</button>` : ''}</div>` : ''}</div>
      <div class="lr">
        <dl>${nums.filter(Boolean).map(([n, k, u]) => `<div><dt>${esc(n)}</dt><dd><b>${esc(k)}</b>${esc(u)}</dd></div>`).join('')}</dl>
        <div class="lx"><h3>What’s next</h3>${next.length ? `<ul>${next.map(q => `<li><b>${away(q.in)}</b><span>${esc(q.what)}${q.name ? `<em>${esc(q.name)}</em>` : ''}</span><i>${day(q.date)}</i></li>`).join('')}</ul>` : l.dates.length ? `<p>${todo ? `No dates left. From the deep dive: <b>${esc(todo.title)}.</b> ${esc(todo.do)}` : 'That’s every date we’ve got. Add the next one.'}</p>` : '<p>Add the release dates and this page follows the whole campaign.</p>'}${up && l.dates.length ? `<p class="lnudge"><b>Still on the plan:</b> ${esc(up.title)}</p>` : ''}${x.edit ? `<button data-a="camp">${l.dates.length ? 'Change dates' : 'Add dates'}</button>` : ''}</div></div></div>
    ${week ? '' : track(l, esc)}
  </section>
  ${full ? `<section class="again ripe"><div><h2>${w.stage === 'done' ? 'It’s been out two weeks.<br>Time for the full read.' : 'It’s been a month.<br>See what changed.'}</h2><p>We check the campaign against the plan and against last time, then add it to the end of this page.</p></div><button data-a="again">Add the ${w.stage === 'done' ? 'post-campaign' : 'next'} deep dive</button><p role="status"></p></section>` : ''}
  ${l.quotes.length || l.todo.length ? `<section class="slide ${x.style} s-live2" id="live2"><div class="l2${l.quotes.length ? '' : ' one'}">${l.quotes.length ? `<div><p class="kick">What fans are saying</p>${l.quotes.slice(0, 3).map(q => `<blockquote>“${esc(q.text)}”<cite>${q.likes ? `${short(q.likes)} like${q.likes === 1 ? '' : 's'}, ` : ''}on ${esc(q.on)}, ${day(q.at)}${q.from ? `. Translated from ${esc(q.from)}` : ''}</cite></blockquote>`).join('')}</div>` : ''}
    ${l.todo.length ? `<div><p class="kick">${own.length ? `The plan${jobs.length ? `. ${did} of ${jobs.length} done` : ''}` : 'What the deep dive said to do'}</p><ol>${l.todo.map((m, i) => `<li class="${m.verdict ?? ''}${own.length && !m.mine ? ' spare' : ''}"><i>${m.verdict ? VERDICT[m.verdict][0] : i + 1}</i><div><h3>${esc(m.title)}</h3><p>${esc(m.proof || m.do)}</p>${m.clip ? `<a class="tkclip" href="${link(m.clip)}" target="_blank" rel="noopener">${pic(m.clip.id, clip(m.clip), '')}<span>${m.habit ? `<b>${esc(m.clip.name)}</b>` : ''}${esc(m.how)}</span></a>` : ''}${x.bank && m.key && m.practice ? (m.mine ? (m.habit || m.clip ? '' : `<button class="doing sm" data-done="${esc(m.key)}" aria-pressed="${m.verdict === 'done'}">${m.verdict === 'done' ? 'Undo' : 'We’ve done it'}</button>`) : `<button class="doing sm" data-do="${esc(m.practice)}" data-n="${esc(m.key)}" aria-pressed="false">We’ll do this</button>`) : ''}</div>${m.verdict ? `<em>${m.habit ? HABIT[m.verdict] : VERDICT[m.verdict][1]}</em>` : ''}</li>`).join('')}</ol></div>` : ''}</div></section>` : ''}`;
}
/** While the first read of the day is on its way. */
export const waitHtml = (d, x, camp, sorry) => `<section class="slide ${x.style} s-live wait" id="live"><header class="lh"><p class="lk"><i></i><b>${sorry ? 'Couldn’t update' : 'Checking the channel'}</b></p><h2><span>${x.esc(camp?.name || d.artist)}</span></h2><p class="lw">${sorry ? x.esc(sorry) : 'Getting today’s numbers.'}</p></header></section>`;

/* ── Turning it on ── One box. Paste whatever there is, see what we read, press the button. */
const KIND = { first: 'First single', single: 'Single', album: 'Album', other: 'Something else' }, SAYS = { first: 'first single', single: 'single', album: 'album', other: '' };
/** A plan as a list anybody can edit, in words the reader reads back the same. */
export const asText = (dates, name = '') => dates.map(d => { const n = d.name || (d.kind === 'album' ? name : ''), [y] = d.date.split('-'); return `${day(d.date)} ${y} - ${n ? `${n}${SAYS[d.kind] ? ` (${SAYS[d.kind]})` : ''}` : SAYS[d.kind] || 'Date'}`; }).join('\n');
const full = s => new Date(`${s}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export function campSheet(camp, guess, esc, you) {
  const g = camp ? null : guess, had = camp?.dates?.length ? camp : g?.dates?.length ? g : null;
  return { plan: had ? { name: had.name ?? '', dates: had.dates.map(d => ({ ...d })), left: [], over: 0 } : null, html: `<form class="camp" role="dialog" aria-modal="true" aria-label="Campaign mode"><div class="cb"><button type="button" class="cx" data-a="campshut">Close</button><h2>Campaign mode</h2><p>A live page above the deep dive. It’s up to date every time someone opens this link.</p>
    <label>${g?.dates?.length ? 'We found these on the channel. Change anything, or paste over them' : 'Paste your dates'}<textarea data-plan rows="5" maxlength="12000" spellcheck="false" autocomplete="off" placeholder="15 Jan - Signal, first single&#10;19 Feb - Lantern, single&#10;5 March - Night Bus, album">${had ? esc(asText(had.dates, had.name)) : ''}</textarea></label>
    <p class="cnote">An email, a plan, a few cells from a sheet. However you’ve got it.</p>
    <div class="got" aria-live="polite"></div>
    <button class="cgo">${camp ? 'Save' : 'Turn it on'}</button>${camp ? '<button type="button" class="cs" data-a="campoff">Turn campaign mode off</button>' : '<button type="button" class="cs" data-a="campweek">No dates yet? Just show the last 7 days</button>'}
    <p role="status"></p><p class="cnote">${you?.shown || camp && !camp.priv && camp.dates.length ? 'Anyone with this link can see the dates.' : 'Dates you add are only seen by you and your team, until you choose to show them.'}</p></div></form>` };
}
/** What we made of it, so a wrong one is caught here and not on the live page. */
const readBack = (p, esc) => (!p ? '' : `${p.dates.length ? `<h3>${p.name ? esc(p.name) : 'Here’s what we read'}</h3><ul>${p.dates.map((d, i) => `<li><b>${full(d.date)}</b><span>${esc(d.name || (d.kind === 'album' && p.name) || '')}</span><select data-k="${i}" aria-label="What ${full(d.date)} is">${Object.entries(KIND).map(([k, w]) => `<option value="${k}"${k === d.kind ? ' selected' : ''}>${w}</option>`).join('')}</select><button type="button" data-x="${i}" aria-label="Leave out ${full(d.date)}">×</button></li>`).join('')}</ul>${p.dates.some(d => d.kind === 'first') ? '<p class="cnote">We count from two weeks before the first single, so the warm-up is in.</p>' : ''}` : '<p class="gotx">We can’t see a date in that. Try one like “5 March - Night Bus, album”.</p>'}${p.left?.length ? `<p class="gotx">These need a day: ${p.left.map(l => `“${esc(l)}”`).join(', ')}</p>` : ''}${p.over ? `<p class="gotx">We kept the ${p.dates.length} that matter most and left out ${p.over}.</p>` : ''}`);
/** Reads as they type. `f.plan` is always what's on the screen. */
export function campWire(f, plan, esc) {
  const box = f.querySelector('[data-plan]'), out = f.querySelector('.got'); let wait, turn = 0; f.plan = plan;
  const show = () => { out.innerHTML = box.value.trim() ? readBack(f.plan, esc) : ''; }; show();
  const read = () => { clearTimeout(wait); const text = box.value, n = ++turn; if (!text.trim()) { f.plan = null; f.busy = null; return show(); }
    return f.busy = fetch('/api/deep-dive/dates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then(r => (r.ok ? r.json() : Promise.reject())).then(p => { if (n === turn) { f.plan = p; f.busy = null; show(); } }).catch(() => { if (n === turn) { f.busy = null; out.innerHTML = '<p class="gotx">We couldn’t read that just now. Try again in a minute.</p>'; f.plan = null; } }); };
  box.addEventListener('input', e => { clearTimeout(wait); turn++; f.busy = new Promise(r => { wait = setTimeout(() => r(read()), /paste|drop/i.test(e.inputType) ? 0 : 450); }); });
  out.addEventListener('change', e => { const i = e.target.dataset.k; if (i === undefined) return; const k = e.target.value; if (k === 'first' || k === 'album') f.plan.dates.forEach(d => { if (d.kind === k) d.kind = k === 'first' ? 'single' : 'other'; }); const d = f.plan.dates[i]; d.kind = k; f.plan.name = k === 'album' && d.name ? d.name : f.plan.name; show(); out.querySelector(`[data-k="${i}"]`)?.focus(); });
  out.addEventListener('click', e => { const i = e.target.dataset?.x; if (i === undefined) return; f.plan.dates.splice(i, 1); show(); (out.querySelector('[data-x]') ?? box).focus(); });
}
/** What to save, or why not yet. */
export async function campFrom(f) {
  while (f.busy) await f.busy;
  if (!f.querySelector('[data-plan]').value.trim()) return { name: '', dates: [] };
  return f.plan?.dates.length ? { name: f.plan.name, dates: f.plan.dates } : null;
}
