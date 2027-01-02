/** Draws a deep dive. The data decides what is said; this decides how it looks. */
import { NAME, credit, onwardHtml, beyond, beyondHtml, keptHtml, nextHtml, sign, tint } from './rack.js';
import { pour } from './metal.js';
import { feltHtml, instead, watch as pagesRead, whys, WHYS } from './ask.js';
import { campFrom, campSheet, campWire, liveHtml, sinceLast, waitHtml } from './live.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = 'https://i.ytimg.com/vi/';

/** A plain still from inside the video where there is one. If a size is missing, step down rather than show a hole. */
export function pic(id, clip, alt = '', tall = false) {
  if (!id) return '';
  const n = clip?.frame ?? 0, hd = clip?.hd !== false;
  const order = clip?.short ? ['oardefault', 'hqdefault'] : hd ? [n ? `maxres${n}` : 'maxresdefault', 'maxresdefault', 'hqdefault'] : [n ? `hq${n}` : 'hqdefault', 'hqdefault'];
  const seen = [...new Set(order)];
  return `<span class="ph${tall ? ' tall' : ''}"><img src="${V}${esc(id)}/${seen[0]}.jpg" data-next="${seen.slice(1).join(',')}" class="${/^hq/.test(seen[0]) ? 'bars' : ''}"${clip?.short ? ' data-short' : ''}${clip?.zoom > 1 ? ` style="transform:scale(${Number(clip.zoom)})"` : ''} alt="${esc(alt)}" loading="lazy" decoding="async"></span>`;
}
/** YouTube answers a missing size with a tiny grey picture, not an error, so check what arrived. */
// A picture's load event stops at the document and never reaches the window, so listen there.
export const hook = w => { w.document.addEventListener('load', e => step(e.target, false), true); w.document.addEventListener('error', e => step(e.target, true), true); };
hook(window);
function step(img, failed) {
  if (img?.tagName !== 'IMG' || !img.dataset.next || (!failed && img.naturalWidth > 120)) return;
  const [next, ...rest] = img.dataset.next.split(',');
  img.dataset.next = rest.join(','); img.className = next.startsWith('hq') ? ('short' in img.dataset ? 'sh' : 'bars') : ''; img.src = img.src.replace(/[^/]+\.jpg$/, `${next}.jpg`);
}

const watch = (id, c) => `https://www.youtube.com/${c?.short ? 'shorts/' : 'watch?v='}${encodeURIComponent(id)}`;
const head = s => `<h2>${esc(String(s).replace(/(\w)-(?=\w)/g, '$1\u2011')).split('\n').filter(Boolean).map(l => `<span>${l}</span>`).join('')}</h2>`;
const top = s => `${s.kicker ? `<p class="kick">${esc(s.kicker)}</p>` : ''}${head(s.head)}`;
const body = s => (s.body ? `<p class="say">${esc(s.body)}</p>` : '');
const punch = s => (s.punch ? `<p class="punch">${esc(s.punch)}</p>` : '');
/** Their own artwork from the channel page, at the size we need it. */
const own = (url, w) => `<span class="ph"><img src="${esc(/(googleusercontent|ggpht)\.com\//.test(url) ? `${url.replace(/=[^=/]*$/, '')}=${w > 1000 ? 'w' : 's'}${w}` : url)}" alt="" referrerpolicy="no-referrer" decoding="async"></span>`;
const aname = d => `<p class="aname" data-name="${esc(d.artist)}"><span>${esc(d.artist)}</span></p>`;
const words = s => `<div class="words"><p class="kick">${esc(s.say.kicker)}</p>${head(s.say.head)}</div>`;
/** Pictures with blocks of their colours dropped in, never two blocks together. */
const tiles = (ids, d, n) => { const out = []; let k = 0; for (let i = 0; i < n; i++) out.push([1, 5, 9, 11, 14].includes(i) && i < n ? `<span class="flat b${[1, 5, 9, 11, 14].indexOf(i) % 4 + 1}" style="--k:${i}"></span>` : `<span style="--k:${i}">${pic(ids[k++ % ids.length], d.clips[ids[(k - 1) % ids.length]])}</span>`); return out.join(''); };
/** Six ways to lay a cover out. Which ones an artist gets depends on what they have to show. */
const CUT = {
  face: (s, d) => `<div class="cv face">${words(s)}<div class="shot">${own(d.avatar, 900)}</div>${aname(d)}</div>`,
  wall: (s, d, l) => `<div class="cv wall"><div class="side">${aname(d)}${words(s)}</div><div class="tiles" aria-hidden="true">${tiles(l.ids, d, 15)}</div></div>`,
  full: (s, d) => `<div class="cv full"><div class="bleed">${d.banner ? own(d.banner, 2120) : pic(s.art, d.clips[s.art])}</div><div class="foot2">${aname(d)}${words(s)}</div></div>`,
  slices: (s, d, l) => `<div class="cv slices"><div class="cuts" aria-hidden="true">${l.ids.slice(0, 5).map((v, k) => `<span style="--k:${k + 1}">${pic(v, d.clips[v])}</span>`).join('')}</div><div class="foot2">${aname(d)}${words(s)}</div></div>`,
  rack: (s, d, l) => `<div class="cv rack">${aname(d)}<div class="row2" aria-hidden="true">${l.ids.map((v, k) => pic(v, d.clips[v]).replace('class="ph"', `class="ph" style="--k:${k + 1};--r:${[-2, 1.5, -1, 2.5, -1.5, 1][k % 6]}deg"`)).join('')}</div>${words(s)}</div>`,
  card: (s, d) => `<div class="cv card"><div class="side">${aname(d)}${words(s)}</div><div class="shot">${own(d.avatar, 900)}</div></div>`,
};
/** Sets the name like a gig poster: broken where it lands best, every line as wide as the last. */
export function fitNames(root) {
  root.querySelectorAll('.aname').forEach(p => {
    const say = p.dataset.name.split(/\s+/).filter(Boolean).slice(0, 6), W = p.clientWidth, S = p.closest('.slide').clientHeight, narrow = p.ownerDocument.defaultView.innerWidth <= 820, tall = p.closest('.wall,.card') ? .5 : p.closest('.face') ? .27 : .32, H = S * (narrow ? .3 : tall);
    if (!W) return;
    // Capitals can sit tight. Tails on a g or a y need room before the next line.
    const caps = p.ownerDocument.defaultView.getComputedStyle(p).textTransform === 'uppercase' || p.dataset.name === p.dataset.name.toUpperCase(), tight = n => (caps || n < 2 ? .86 : 1.04);
    p.innerHTML = '<span></span>'; const m = p.firstChild; m.style.fontSize = '100px';
    const wide = t => { m.textContent = t; return m.offsetWidth; }, ways = [];
    for (let b = 0; b < 1 << Math.max(0, say.length - 1); b++) { const lines = [[say[0] ?? '']]; say.slice(1).forEach((x, i) => (b >> i & 1 ? lines.push([x]) : lines[lines.length - 1].push(x))); if (lines.length < 4) ways.push(lines.map(l => l.join(' '))); }
    const best = ways.map(ls => { const f = ls.map(l => W / wide(l) * 100), h = f.reduce((a, x) => a + x * tight(ls.length), 0), k = Math.min(1, H / h); return { ls, f: f.map(x => x * k), size: (k * W) ** 1.6 * Math.min(h * k, H) }; }).sort((a, b) => b.size - a.size)[0];
    p.style.lineHeight = tight(best.ls.length) > 1 ? '1.02' : '';
    p.innerHTML = best.ls.map((l, i) => `<span style="font-size:${best.f[i].toFixed(1)}px">${esc(l)}</span>`).join('');
  });
}

/** One table of the analysis. The big figures on top are the point of it, and the rows are the proof. */
const table = x => {
  const cell = (c, i) => { const v = typeof c === 'string' ? { v: c } : c, inner = v.id ? `<a href="${watch(v.id)}" target="_blank" rel="noopener">${esc(v.v)}</a>` : esc(v.v); return `<td class="${i ? 'r' : ''}">${v.tone ? `<span class="${v.tone}">${inner}</span>` : inner}</td>`; };
  return `<section><h3>${esc(x.heading)}</h3>${x.big ? `<ul class="bigs">${x.big.map(b => `<li><b>${esc(b.n)}</b>${esc(b.label)}</li>`).join('')}</ul>` : ''}<div class="tw" tabindex="0"><table>${x.cols.some(Boolean) ? `<thead><tr>${x.cols.map((c, i) => `<th class="${i ? 'r' : ''}">${esc(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${x.rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table></div>${x.note ? `<p class="nt">${esc(x.note)}</p>` : ''}</section>`;
};

/* ── The Analysis page, drawn and not listed. Decks made before this keep their plain tables. ── */
const val = c => (typeof c === 'string' ? { v: c } : c), linked = c => (c.id ? `<a href="${watch(c.id)}" target="_blank" rel="noopener">${esc(c.v)}</a>` : esc(c.v)), width = s => Math.max(1.5, Math.min(100, parseFloat(val(s).v) || 0));
const DRAW = {
  tiles: x => `<dl class="nt4">${x.rows.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(val(r[1]).v)}</dd></div>`).join('')}</dl>`,
  bars: x => `<ol class="nb">${x.rows.map(r => `<li><b>${linked(val(r[0]))}</b><strong>${esc(val(r[2]).v)}</strong><small>${esc(val(r[1]).v)}</small><em>${esc(val(r[3]).v)}</em><i aria-hidden="true"><u style="width:${width(r[3])}%"></u></i></li>`).join('')}</ol>`,
  // A dot for what's there, a ring for what isn't. How many have it sits on top of each column.
  dots: x => { const cols = x.cols.map((c, i) => ({ c, i })).slice(2).filter(q => q.c !== 'Missing'), n = x.rows.length; return `<div class="nd" role="table" aria-label="${esc(x.heading)}" style="--c:${cols.length}"><div class="nh" role="row"><span role="columnheader">${esc(x.cols[0])}</span>${cols.map(q => `<span role="columnheader"><b>${x.rows.filter(r => val(r[q.i]).tone === 'yes').length}<small>/${n}</small></b>${esc(q.c)}</span>`).join('')}</div>${x.rows.map(r => `<div role="row"><span role="rowheader"><b>${linked(val(r[0]))}</b><small>${esc(val(r[1]).v)}</small></span>${cols.map(q => { const v = val(r[q.i]), yes = v.tone === 'yes'; return `<span role="cell">${yes ? `<i class="y">${v.id ? `<a href="${watch(v.id)}" target="_blank" rel="noopener" aria-label="${esc(v.v)}">${esc(v.v.split(' ')[0] === 'Yes' ? '✓' : v.v.split(' ')[0])}</a>` : '<span aria-label="Yes">✓</span>'}</i>` : `<i class="${v.tone === 'no' ? 'n' : 'u'}" aria-label="${esc(v.v)}"></i>`}</span>`; }).join('')}</div>`).join('')}</div>`; },
};
const drawnSheet = d => {
  const long = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const xs = [...d.numbers.filter(x => x.as === 'tiles'), ...d.numbers.filter(x => x.as !== 'tiles')];
  return `<header><button class="back" data-a="shut">← Back</button><nav aria-label="Jump to">${xs.map((x, i) => `<button data-jump="${i}">${esc(x.tab ?? x.heading)}</button>`).join('')}</nav></header><h2>The numbers.</h2><p class="nr">${esc(d.artist)}, read ${long(d.readAt)}.</p>${xs.map((x, i) => `<section id="nx${i}"><h3>${esc(x.heading)}</h3>${x.as ? DRAW[x.as](x) : table({ ...x, heading: '', note: '' }).replace('<section><h3></h3>', '').replace(/<\/section>$/, '')}${x.note ? `<p class="nn">${esc(x.note)}</p>` : ''}</section>`).join('')}`;
};

/** What to do about it. Same place each time, so people learn where to look. */
/** One tap puts it on their plan. Only whoever made the deep dive, or their team, gets the button. */
const takeIt = (d, key, practice) => (d.bank && key && practice && d.advice.some(a => a.key === key) ? `<button class="doing" data-do="${esc(practice)}" data-n="${esc(key)}" aria-pressed="false">We’ll do this</button>` : '');
const nextUp = (s, d) => (s.next ? `<aside class="next"><span class="nk">Do this<em>${esc(s.next.effort)}</em></span><div><h3>${esc(s.say.move ?? s.next.title)}</h3><p>${esc(s.next.do)}</p>${takeIt(d, s.next.key, s.next.practice)}</div><p class="yts"><a href="${esc(s.next.link)}" target="_blank" rel="noopener">YouTube’s advice</a>: ${esc(s.next.guide)}</p></aside>` : '');

const SCENE = {
  /** Two stacks: what goes up, and what gets watched. The gap between them is the whole point. */
  effort(s, d) {
    const x = s.data, stack = (k, label) => `<div class="es" role="img" aria-label="${esc(label)}: ${x.rows.map(r => `${esc(r.name)} ${r[k]}%`).join(', ')}"><p>${label}</p>${x.rows.map(r => `<div class="${r.hot ? 'hot' : ''}${r[k] < 14 ? ' thin' : ''}" style="flex-grow:${Math.max(r[k], 1)}">${k === 'v' && r[k] >= 14 ? pic(r.id, d.clips[r.id]) : ''}<b>${r[k] || '<1'}%</b><span>${esc(r.name)}</span></div>`).join('')}</div>`;
    return `${top(s.say)}<div class="eff">${stack('up', 'What goes up')}${stack('v', 'What gets watched')}</div><dl class="etyp"><dt>Typical views</dt>${x.rows.map(r => `<dd><b>${esc(r.mid)}</b> ${esc(r.name)}</dd>`).join('')}</dl>${punch(s.say)}`;
  },
  /** Where they are. Everything on the shelves, and the size of it. */
  today(s, d) {
    const x = s.data, wall = Array.from({ length: 24 }, (_, i) => x.wall[i % x.wall.length]);
    return `<div class="sheetwall">${wall.map((c, k) => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener" style="--k:${(k * 7) % 24}"${k >= x.wall.length ? ' aria-hidden="true" tabindex="-1"' : ` aria-label="${esc(d.clips[c.id]?.title)}, ${esc(c.when)}"`}>${pic(c.id, d.clips[c.id])}</a>`).join('')}</div>
      <div class="arrive"><div><p class="huge">${esc(x.views)}</p><p class="of">views since ${esc(x.since)}</p></div><div class="tell"><p class="kick">${esc(s.say.kicker)}</p>${head(s.say.head)}</div><dl>${x.stats.map(q => `<div><dt>${esc(q.n)}</dt><dd>${esc(q.label)}</dd></div>`).join('')}</dl></div>`;
  },
  /** Twelve months of uploads, stacked in the month they went up. */
  rhythm(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="yr">${x.months.map((m, k) => `<div class="mo${m.n ? '' : ' nil'}" style="--k:${k}"><strong>${m.n}</strong>${m.n ? `<div class="stack" aria-hidden="true">${m.shorts.map(v => pic(v, d.clips[v])).join('')}${m.long.map(v => pic(v, d.clips[v]).replace('class="ph"', 'class="ph lg"')).join('')}</div>` : '<div class="none"></div>'}<small>${esc(m.name)}</small></div>`).join('')}</div>
      <div class="pace">${x.facts.map(f => `<div class="${f.ok ? 'ok' : 'miss'}"><strong>${esc(f.big)}</strong><span>${esc(f.label)}</span><em>${esc(f.ask)}</em></div>`).join('')}</div>`;
  },
  /** One idea, one picture, one number. What's happening, why, what to do. */
  idea(s, d) {
    const x = s.data, q = x.does, word = /[a-z]{3}/i.test(x.big);
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div><div class="say1"><p class="kick">${esc(s.say.kicker)}</p><p class="mega${word ? ' word' : ''}">${esc(x.big)}</p>${head(s.say.head)}</div>
      <div class="wwd"><div><h3>What’s happening</h3><p>${esc(s.say.body)}</p></div><div><h3>Why it matters</h3><p>${esc(s.say.punch)}</p></div><div class="do"><h3>Do this</h3><b>${esc(q.title)}</b><p>${esc(q.act)}</p>${takeIt(d, q.key, q.practice)}<a href="${esc(q.link)}" target="_blank" rel="noopener">YouTube’s guide</a></div></div>`;
  },
  /** A campaign as a pattern: formats down, weeks across. Lit is something new. The gaps do the talking. */
  seq(s, d) {
    const x = s.data, W = x.weeks, pct = w => `${(w / W * 100).toFixed(2)}%`, names = x.names.map(q => ({ ...q, row: 0, flip: q.at > W * .84 }));
    // Read from the right: a name moves up a row only if a later one would stand in its words.
    for (let i = names.length - 1; i >= 0; i--) { const q = names[i], to = q.at + q.name.length * W * .0088 + 1.2; q.row = q.flip ? 0 : Math.max(0, ...names.slice(i + 1).filter(p => p.at < to).map(p => p.row + 1)); }
    const M = { done: ['✓', 'done'], partly: ['~', 'partly'], missing: ['✕', 'missing'] };
    return `${top(s.say)}<div class="seq${x.plan ? ' plan' : ''}${W > 24 ? ' dense' : ''}" style="--rows:${Math.max(1, ...names.map(q => q.row + 1))}"><div class="sn">${names.map(q => `<span class="${q.flip ? 'flip' : ''}" style="${q.flip ? `right:${(100 - (q.at + 1) / W * 100).toFixed(2)}%` : `left:${pct(q.at)}`};--row:${q.row}">${esc(q.name)}</span>`).join('')}</div>
      ${x.lanes.map(l => `<div class="ln ${l.key}"><b>${esc(l.label)}</b><div>${l.cells.map((c, w) => `<i class="${c ? 'on' : ''}${c > 3 ? ' lots' : ''}" style="--w:${w}"></i>`).join('')}</div></div>`).join('')}
      <div class="over">${x.quiet && x.quiet.n >= 5 ? `<div class="hush" style="left:${pct(x.quiet.from)};width:${pct(x.quiet.n)}"><span>${x.quiet.real || x.quiet.n} weeks, no full&nbsp;video</span></div>` : ''}${x.out != null ? `<div class="out" style="left:${pct(x.out)}"><span>${x.plan ? 'Release' : 'Out'}</span></div>` : ''}</div></div>
      ${x.stages ? `<ul class="marks">${x.stages.map(q => `<li class="${q.verdict}"><i aria-hidden="true">${M[q.verdict][0]}</i><b>${esc(q.name)}</b><span>${M[q.verdict][1]}</span></li>`).join('')}</ul>` : ''}${x.cards ? `<div class="cards n${x.cards.length}">${x.cards.map(c => `<div class="${c.hot ? 'hot' : ''}">${c.clip ? pic(c.clip, d.clips[c.clip], '') : ''}<span>${esc(c.when)}</span><b>${esc(c.name)}</b><p>${esc(c.what)}</p></div>`).join('')}</div>` : ''}${punch(s.say)}`;
  },
  /** The biggest songs and every way in to them. A missing version is a hole you can see. */
  holes(s, d) {
    const x = s.data, say = [['Video', 'No video'], ['Lyric', 'No lyric'], ['Live', 'No live'], ['Shorts', 'No Shorts']], want = ['', 'Needs the words', 'Needs a live version', 'Needs Shorts'];
    return `${top(s.say)}<div class="pans n${x.rows.length}">${x.rows.map((r, k) => { const gone = !r.slots[x.hole]; return `<div class="pan${gone ? ' lacks' : ''}" style="--k:${k}">${pic(r.id, d.clips[r.id], '')}${gone ? `<span class="flag">${want[x.hole]}</span>` : ''}<div class="pm"><b>${esc(r.song)}</b><strong>${esc(r.views)}</strong><div class="ways"${x.off ? ' style="grid-template-columns:1fr 1fr"' : ''}>${[1, 2, 3].filter(i => i !== x.off).map(i => { const c = r.slots[i]; return c ? `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener">${pic(c.id, d.clips[c.id], '')}<em>${say[i][0]}</em></a>` : `<span class="${i === x.hole ? 'hot' : ''}"><em>${say[i][1]}</em></span>`; }).join('')}</div></div></div>`; }).join('')}</div>`;
  },
  /** The last campaign as pictures on a line: as tall as its views, with the silences left as space. */
  rise(s, d) {
    const x = s.data, M = { done: ['✓', 'done'], partly: ['~', 'partly'], missing: ['✕', 'missing'] };
    return `${top(s.say)}<div class="rise" tabindex="0" aria-label="Every main upload in order. Taller means more views.">${x.steps.map((q, k) => (q.gap ? `<div class="space${q.end ? ' end' : ''}" style="--k:${k}"><span><b>${q.gap}</b> weeks${q.end ? ', no full video' : ' quiet'}</span></div>` : `<a href="${watch(q.id, d.clips[q.id])}" target="_blank" rel="noopener" class="${q.short ? 's' : 'l'}${q.main ? ' main' : ''}" style="--k:${k};--v:${q.v.toFixed(3)}"><strong>${esc(q.views)}</strong><div class="up">${pic(q.id, d.clips[q.id], '')}</div><small><b>${esc(q.when)}</b>${esc(q.fmt)}</small></a>`)).join('')}</div>
      ${x.stages.length ? `<ul class="marks">${x.stages.map(q => `<li class="${q.verdict}"><i aria-hidden="true">${M[q.verdict][0]}</i><b>${esc(q.name)}</b><span>${M[q.verdict][1]}</span></li>`).join('')}</ul>` : ''}${punch(s.say)}`;
  },
  /** YouTube's own tools, each with what this channel says about it. */
  tools(s, d) {
    return `${top(s.say)}<div class="tools">${s.data.rows.map((r, k) => `<div style="--k:${k}">${pic(r.clip, d.clips[r.clip], '')}<strong>${esc(r.big)}</strong><div class="ts"><b>${esc(r.tool)}</b><p>${esc(r.says)}</p></div><div class="td"><em>${esc(r.tag)}</em><p>${esc(r.do)}</p><a href="${esc(r.link)}" target="_blank" rel="noopener">YouTube’s guide</a></div></div>`).join('')}</div>`;
  },
  /** Single against single, by their place in the campaign. */
  pairs(s, d) {
    const side = (x, c) => `<a class="ps ${c}" href="${watch(x.id, d.clips[x.id])}" target="_blank" rel="noopener">${pic(x.id, d.clips[x.id], '')}<div><b>${esc(x.name)}</b><strong>${esc(x.views)}</strong><i style="--w:${x.w}%"></i><p>in ${esc(x.up)}</p></div></a>`;
    return `${top(s.say)}<div class="prs">${s.data.rows.map((r, k) => `<div class="pr" style="--k:${k}">${side(r.now, `new${r.ahead ? ' up' : ''}`)}${side(r.then, 'old')}</div>`).join('')}</div>${punch(s.say)}`;
  },
  /** What to do again, and what to do better. */
  lessons(s, d) {
    const x = s.data, side = (h, xs, cls, id) => `<div class="${cls}">${pic(id, d.clips[id], '')}<h3>${h}</h3><ol>${xs.map((l, k) => `<li style="--k:${k}"><b>${esc(l.title)}</b><p>${esc(l.proof)}</p></li>`).join('')}</ol></div>`;
    return `${top(s.say)}<div class="les">${side('Do it again', x.well, 'well', x.art[0])}${side('Do it better', x.better, 'better', x.art[1])}</div>`;
  },
  /** The last campaign against this one, one kind of video at a time. */
  compare(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="cmp"><div class="ch"><span></span><span>${esc(x.last)}</span><span>${esc(x.now)}</span><span></span></div>${x.rows.map((r, k) => `<div class="cr ${r.tone}" style="--k:${k}"><div class="cn">${pic(r.clip, d.clips[r.clip], '')}<b>${esc(r.name)}</b>${r.mid ? `<small>${esc(r.mid)} typical here</small>` : ''}</div><strong>${esc(r.last)}</strong><span class="cp">${r.planned ? '<i class="yes">✓</i>Planned' : '<i></i>Not planned'}</span><div class="cd"><em>${esc(r.tag)}</em><p>${esc(r.do)}</p></div></div>`).join('')}</div>`;
  },
  /** The songs people react to hardest. */
  faves(s, d) {
    return `${top(s.say)}<div class="pans n${s.data.rows.length} faves">${s.data.rows.map((r, k) => `<a class="pan" href="${watch(r.id, d.clips[r.id])}" target="_blank" rel="noopener" style="--k:${k}">${pic(r.id, d.clips[r.id], '')}<div class="pm"><b>${esc(r.song)}</b><strong>${esc(r.love)}</strong><p>likes for every 100 views<br>${esc(r.views)} views</p></div></a>`).join('')}</div>`;
  },
  /** Every version of the biggest songs, and every hole. */
  audit(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="audit" style="--n:${x.cols.length}"><div class="ah"><span></span>${x.cols.map(c => `<span><b>${esc(c.n)}</b>${esc(c.label)}</span>`).join('')}</div>${x.rows.map((r, k) => `<div class="ar" style="--k:${k}"><b>${esc(r.song)}</b>${r.slots.map(c => (c ? `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener">${pic(c.id, d.clips[c.id], '')}<em>${esc(c.views)}</em></a>` : '<i></i>')).join('')}${r.shorts ? `<span class="n">${esc(r.shorts)}</span>` : '<i></i>'}</div>`).join('')}</div>`;
  },
  /** The biggest videos against YouTube's advice. A cross is a fix. */
  tune(s, d) {
    const x = s.data, M = { true: ['y', '✓', 'Yes'], false: ['n', '✕', 'No'], null: ['u', '–', 'Couldn’t tell'] };
    return `${top(s.say)}<div class="tn" style="--c:${x.cols.length}"><div class="th"><span></span>${x.cols.map(c => `<span><b>${c.n}<i>/${c.of}</i></b>${esc(c.name)}</span>`).join('')}</div>${x.rows.map((r, k) => `<div class="tl" style="--k:${k}"><a href="${watch(r.id, d.clips[r.id])}" target="_blank" rel="noopener">${pic(r.id, d.clips[r.id], '')}<b>${esc(r.label)}</b><small>${esc(r.views)}</small></a>${r.ok.map(o => `<i class="${M[o][0]}" role="img" aria-label="${M[o][2]}">${M[o][1]}</i>`).join('')}</div>`).join('')}</div>`;
  },
  /** The channel page as it could look. Tags mark what's proposed, so nobody takes it for the real one. */
  home(s, d) {
    const x = s.data, art = d.artwork ? `/api/deep-dive/art?id=${encodeURIComponent(d.id)}&v=${encodeURIComponent(d.artwork)}` : '', shot = v => pic(v, d.clips[v], ''), tag = t => (t ? `<em class="tg">${esc(t)}</em>` : '');
    const S = { done: ['✓', 'Already there'], todo: ['→', ''], check: ['?', 'Check it’s this'] };
    return `${top(s.say)}<div class="hp"><div class="mock" role="img" aria-label="A mock-up of the channel page"><div class="mb${art ? ' art' : ''}">${art ? `<img class="wash" src="${art}" alt=""><img class="sq" src="${art}" alt="">` : shot(x.lead.id)}<div><small>${esc(d.artist)}</small><strong>${esc(x.release)}</strong>${x.when ? `<b>${esc(x.when)}</b>` : ''}</div>${tag('New banner')}</div>
      <div class="mt"><div class="mi">${d.avatar ? own(d.avatar, 240) : '<span class="ph"></span>'}<div><h3>${esc(d.artist)}</h3><p>${esc(d.handle)}${x.subs ? ` · ${esc(x.subs)} subscribers` : ''}</p><p class="ln">${esc(x.line)}${tag(x.bioOk ? '' : 'New line')}</p></div></div>
      <div class="mfe"><div>${shot(x.lead.id)}${tag(x.lead.ok ? '' : 'Top video')}</div><p><b>${esc(x.lead.label)}</b>${esc(x.lead.views)} views<br>${esc(x.lead.when)}</p></div></div>
      ${x.shelves.map(q => `<div class="ms"><h4>${esc(q.title)}${tag(q.tag)}</h4><div>${q.ids.map(v => `<span>${shot(v)}<small>${esc(d.clips[v]?.label ?? '')}</small></span>`).join('')}</div></div>`).join('')}</div>
      <ol class="mc">${x.changes.map(c => `<li class="is-${c.state}"><i aria-hidden="true">${S[c.state][0]}</i><div><em>${esc(c.what)}</em><b>${esc(c.to)}</b>${c.what === 'Banner' && d.banner ? `<span class="was">Now ${own(d.banner, 1060)}</span>` : c.now ? `<span class="was">Now: ${esc(c.now)}</span>` : ''}${S[c.state][1] ? `<small>${S[c.state][1]}</small>` : ''}</div></li>`).join('')}<li class="aa" data-art hidden><label><input type="file" accept="image/*">${art ? 'Change the artwork' : 'Add the artwork'}</label>${art ? '<button type="button" data-a="noart">Take it off</button>' : ''}<span role="status">${d.you?.openArt || d.you?.shown ? 'Anyone with this link can see it.' : d.you?.team ? 'Only you and your team can see it.' : 'Only you and your team will see it, until you choose to show it.'}</span></li></ol></div>`;
  },
  /** The campaign part by part: what landed, what half landed, what never came. */
  score(s, d) {
    const x = s.data, M = { done: ['✓', 'Landed'], partly: ['~', 'Partly'], missing: ['✕', 'Missing'], next: ['→', 'Still to come'] };
    return `${top(s.say)}<div class="pans n${x.cols.length} score">${x.cols.map((c, k) => `<div class="pan ${c.verdict}" style="--k:${k}">${c.clip ? pic(c.clip, d.clips[c.clip], '') : ''}<i class="tick" aria-hidden="true">${M[c.verdict][0]}</i><div class="pm"><em>${esc(c.tag ?? M[c.verdict][1])}</em><b>${esc(c.name)}</b><p>${esc(c.proof)}</p></div></div>`).join('')}</div>${x.said.length ? `<div class="said"><h3>${x.took ? 'What you took on' : 'What we said to do'}</h3><ul>${x.said.map(q => `<li class="${q.verdict}"><i aria-hidden="true">${M[q.verdict][0]}</i><div><b>${esc(q.title)}</b><p>${esc(q.proof)}</p></div></li>`).join('')}</ul></div>` : ''}`;
  },
  /** Is the channel ready for the people arriving? One number, then the list to work down. */
  ready(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="rdy"><p class="rn"><strong>${esc(x.big)}</strong><span>${esc(x.line)}</span></p><ul>${x.rows.map((r, k) => `<li class="${r.ok ? 'ok' : 'fix'}" style="--k:${k}"><i role="img" aria-label="${r.ok ? 'In place' : 'To fix'}">${r.ok ? '✓' : '✕'}</i><b>${esc(r.name)}</b><p>${esc(r.text)}</p></li>`).join('')}</ul></div>`;
  },
  /** Last time and this time, half a screen each. */
  versus(s, d) {
    return `<div class="halves">${s.data.cols.map((c, k) => `<div class="${k ? 'now' : 'then'}">${pic(c.clip, d.clips[c.clip], '')}<div class="hm"><p class="kick">${esc(c.name)} · ${esc(c.year)}</p><strong>${esc(c.views)}</strong><p class="of">${esc(c.of)}</p>${c.beat ? `<div class="beat" role="img" aria-label="Weeks with something new">${c.beat.map((on, w) => `<i class="${on ? 'on' : ''}${w === c.drop ? ' rel' : ''}"></i>`).join('')}</div>` : ''}<dl>${c.facts.map(f => `<div><dt>${esc(f.n)}</dt><dd>${esc(f.label)}</dd></div>`).join('')}</dl></div></div>`).join('')}</div><div class="vh">${top(s.say)}${punch(s.say)}</div>`;
  },
  /** What the channel has added since the first deck. */
  moved(s, d) {
    const x = s.data;
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div><div class="say1"><p class="kick">${esc(s.say.kicker)}</p><p class="mega">${esc(x.big)}</p><p class="of">${esc(x.line)}</p>${head(s.say.head)}</div><dl class="mf">${x.facts.map(f => `<div><dt>${esc(f.n)}</dt><dd>${esc(f.label)}</dd></div>`).join('')}</dl>`;
  },
  /** What works, said as loud as it is. */
  loud(s) {
    const x = s.data;
    return `${top(s.say)}<div class="loud">${x.rows.map((r, k) => `<div class="${r.tone}" style="--z:${Math.max(.2, r.size).toFixed(3)};--k:${k}${r.clip ? `;--img:url(${V}${esc(r.clip)}/hqdefault.jpg)` : ''}"><b>${esc(r.name)}</b><span><strong>${esc(r.mid)}</strong><em>${esc(r.tag)}</em></span></div>`).join('')}${x.untried.slice(0, 2).map((n, k) => `<div class="ghost" style="--z:.36;--k:${x.rows.length + k}"><b>${esc(n)}</b><span><em>${esc(x.asks?.[k] || 'Not tried yet')}</em></span></div>`).join('')}</div>`;
  },
  /** One song, from day one to week six. */
  roll(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="roll${x.steps.some(q => q.know) ? ' tight' : ''}">${x.steps.map((q, k) => `<div class="${q.tone === 'new' || q.tone === 'few' ? 'new' : ''}" style="--k:${k}"><span class="rw">${esc(q.when)}</span>${q.clip ? pic(q.clip, d.clips[q.clip]) : `<div class="blank">${esc(q.tag)}</div>`}<h3>${esc(q.name)}</h3><p>${esc(q.how)}</p><em${q.know && !q.clip ? ' hidden' : ''}>${esc(q.tag)}${q.views ? `<small>${esc(q.views)}</small>` : ''}</em>${q.know ? `<p class="kn"><b>It worked if</b> ${esc(q.know)}</p>` : ''}</div>`).join('')}</div><div class="rf">${punch(s.say)}<p class="yts"><a href="${esc(x.link)}" target="_blank" rel="noopener">YouTube’s advice</a>: ${esc(x.guide)}</p></div>`;
  },
  /** The page to screenshot. */
  three(s, d) {
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div>${top(s.say)}<ol class="tri">${s.data.moves.map((m, i) => `<li style="--k:${i}"><i>${i + 1}</i><div><span>${esc(m.when)}</span><h3>${esc(m.title)}</h3><p>${esc(m.do)}</p>${d.you && m.practice ? `<div class="pick2"><button class="doing" data-do="${esc(m.practice)}" data-n="${esc(m.key)}" aria-pressed="false">We’ll do this</button>${d.canGoLive ? `<button class="doing later" data-no="${esc(m.practice)}" data-n="${esc(m.key)}" aria-pressed="false" aria-expanded="false">Not right now</button>` : ''}</div>${d.canGoLive ? '<div class="why" hidden></div>' : ''}` : ''}</div><p class="yts"><a href="${esc(m.link)}" target="_blank" rel="noopener">YouTube’s advice</a>: ${esc(m.guide)}</p></li>`).join('')}</ol>`;
  },
  shorts(s, d) {
    return `<div class="sh2"><div>${top(s.say)}${body(s.say)}<div class="sky" role="img" aria-label="Recent Shorts, oldest to newest. Taller means more views.">${s.data.bars.map((b, k) => `<i class="${b.hit ? 'hit' : ''}" style="--v:${(b.v * 100).toFixed(1)}%;--w:${k}"></i>`).join('')}</div></div><div class="reel">${s.data.clips.map((c, i) => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener" class="${i ? '' : 'first'}">${pic(c.id, d.clips[c.id], c.label, true)}<b>${esc(c.views)}</b><span class="n">${esc(c.label)}</span></a>`).join('')}</div></div>`;
  },
  cover(s, d, look) { const has = { face: d.avatar, card: d.avatar, wall: look.ids?.length, slices: look.ids?.length, rack: look.ids?.length }; return CUT[has[look.cut] ? look.cut : 'full'](s, d, look); },
  noshorts(s, d) {
    return `${top(s.say)}<div class="crops">${s.data.clips.map(c => { const p = pic(c.id, d.clips[c.id], c.label); return `<div class="crop">${p.replace('</span>', `<span class="win">${p.match(/<img[^>]+>/)[0]}</span></span>`)}<p>${esc(c.label)}</p></div>`; }).join('')}</div>${body(s.say)}${punch(s.say)}`;
  },
  fans(s, d) {
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div>${top(s.say)}<div class="quotes">${s.data.quotes.map(q => `<blockquote>“${esc(q.text)}”<cite>${esc(q.likes)} likes, on ${esc(q.label)}, ${esc(q.year)}</cite>${q.from ? `<small>Translated from ${esc(q.from)}. <bdi>${esc(q.was)}</bdi></small>` : ''}</blockquote>`).join('')}</div>${s.data.themes?.length > 1 ? `<div class="themes"><p>What comes up, in ${esc(s.data.read)} comments</p><ul>${s.data.themes.map(h => `<li style="--v:${h.share.toFixed(3)}"><b>${esc(h.name)}</b><i></i><em>${h.n}</em></li>`).join('')}</ul></div>` : ''}${punch(s.say)}`;
  },
  signs(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="body"><div class="yt">${pic(s.art, d.clips[s.art])}<p class="t">${esc(x.title)}</p><div class="d"><span>${esc(x.views)} views</span>${x.keep ? `<ins>${esc(x.now)}</ins><p>${esc(x.was)}</p>` : `<del>${esc(x.was)}</del><ins>${esc(x.now)}</ins>`}</div></div><div class="right">${body(s.say)}${x.more.length ? `<ul>${x.more.map(m => `<li><b>${esc(m.label)}</b><span>${esc(m.problem)}</span></li>`).join('')}</ul>` : ''}${punch(s.say)}</div></div>`;
  },
  world(s, d) {
    return `${top(s.say)}<div class="things n${s.data.things.length}">${s.data.things.map(q => `<figure>${pic(q.clip, d.clips[q.clip])}<figcaption><b>${esc(q.name)}</b>${esc(q.note)}</figcaption></figure>`).join('')}</div>`;
  },
  check(s) {
    return `${top(s.say)}<div class="check">${s.data.cols.map(c => `<div><h3>${esc(c.name)}</h3><ul>${c.items.map(q => `<li class="${q.seen ? 'seen' : ''}"><i></i><span>${esc(q.text)}${q.seen ? '<small>You did this last time</small>' : ''}</span></li>`).join('')}</ul><a href="${esc(c.link)}" target="_blank" rel="noopener">Read YouTube’s guide</a></div>`).join('')}</div>`;
  },
};

const lum = h => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return [1, 3, 5].map(i => f(parseInt(h.slice(i, i + 2), 16))).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** The accent as it needs to be on the flipped slide, where the page colour is the text colour. */
function onFlip(acc, on) { let c = acc; for (let k = 0; k < 14 && ratio(c, on) < 4.5; k++) { const to = lum(on) > .35 ? 0 : 255; c = `#${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .86 + to * .14).toString(16).padStart(2, '0')).join('')}`; } return c; }
export function dress(look) {
  return `color-scheme:${lum(look.bg) > .35 ? 'light' : 'dark'};--bg:${look.bg};--ink:${look.ink};--acc:${look.accent};--sec:${look.second};--font:'${look.font === 'Archivo Expanded' ? 'Archivo' : look.font}';--onacc:${ratio('#ffffff', look.accent) > ratio('#0b0b0b', look.accent) ? '#ffffff' : '#0b0b0b'};--accflip:${onFlip(look.accent, look.ink)};--pop:${look.pop ?? look.accent};--onpop:${look.onpop ?? (ratio('#ffffff', look.accent) > ratio('#0b0b0b', look.accent) ? '#ffffff' : '#0b0b0b')};--pop2:${look.pop2 ?? look.second};--onpop2:${look.onpop2 ?? '#0b0b0c'};--p3:${look.pal?.[2] ?? look.ink};--p4:${look.pal?.[3] ?? look.pop2 ?? look.second};--lit:${onFlip(look.pop && ratio(look.pop, '#0b0b0c') > ratio(look.pop2, '#0b0b0c') ? look.pop : look.pop2 ?? look.accent, '#0b0b0c')}`;
}
const got = new Set(['Archivo', 'Archivo Expanded']);
export function font(name) {
  if (got.has(name)) return; got.add(name);
  const w = { 'Bricolage Grotesque': ':wght@800', 'Familjen Grotesk': ':wght@700', Syne: ':wght@800', Unbounded: ':wght@800', 'Big Shoulders Display': ':wght@900', 'Londrina Solid': ':wght@900' }[name] ?? '';
  // The little covers live in their own frames, so they need the address too.
  const l = document.createElement('link'); l.dataset.face = name; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}${w}&display=swap`; document.head.append(l);
}
export const weight = f => ({ 'Big Shoulders Display': 900, 'Londrina Solid': 900, 'Archivo Expanded': 800, Unbounded: 800, Syne: 800, 'Bricolage Grotesque': 800, 'Familjen Grotesk': 700 }[f] ?? 400);

export const FINE = '2026-12-26T20:52';
/** Pages that already have a picture filling them. The rest get a glow of theirs. */
const FULL = new Set(['cover', 'idea', 'fans', 'three', 'today', 'versus', 'moved', 'rhythm']);
export function slideHtml(s, d, base) {
  const flip = false, look = { ...base, ...(s.tint?.[base.style] ?? {}) }, says = d.casing && d.casing !== 'mixed' ? ` says-${d.casing}` : '';
  return `<section class="slide ${look.style} s-${s.scene}${flip ? ' flip' : ''}${ratio('#ffffff', look.bg) < 9 && ratio('#0b0b0c', look.bg) < 15 ? ' bright' : ''}${says}" id="${esc(s.id)}" style="${dress(look)}${flip ? `;--acc:${onFlip(look.accent, look.ink)}` : ''};--fw:${weight(look.font)}${look.font === 'Archivo Expanded' ? ';font-stretch:125%' : ''}${/Unbounded|Krona|Dela|Archivo Black|Archivo Expanded|Syne|Bowlby|Climate|Michroma|Rubik|Alfa|Chango|Caprasimo|Bagel/.test(look.font) ? ';--wide:.7' : /Anton|League|Big Shoulders|Londrina/.test(look.font) ? ';--wide:1.12' : ''}${/Unbounded|Krona|Dela|Archivo Black|Archivo Expanded|Syne|Bowlby|Climate|Michroma|Rubik|Alfa|Chango|Caprasimo|Bagel/.test(look.font) ? ';--head:clamp(1.9rem,min(5.2vw,9.4vh),5.4rem)' : ''}">${s.art && !FULL.has(s.scene) && ratio('#ffffff', look.bg) > 11 ? `<div class="amb" aria-hidden="true">${pic(s.art, d.clips[s.art])}</div>` : ''}${SCENE[s.scene]?.(s, d, look) ?? top(s.say)}${nextUp(s, d)}</section>`;
}

/** `on` is campaign mode: the dates, the live page when it's in, the post-campaign deck when there is one, and how to change them. */
export function showDeck(root, d, make, on = {}) {
  // One deck at a time: opening the next one lets go of the last one's clicks and keys.
  root.off?.abort(); const off = root.off = new AbortController(), only = { signal: off.signal };
  // Decks made before this keep the finish people were sent.
  let look = d.look, at = 0; const fine = d.made > FINE, drawn_ = d.numbers?.some(x => x.as);
  d.bank = !!(on.idea && d.you?.made && d.advice?.length);
  document.title = `${d.artist} on YouTube`;
  /** The two halves of the cycle. Linked when both exist; until then, the way to make the second one. */
  const OUT = { tour: ['See what changed', 'Come back after the tour.'], none: ['See what changed', 'Come back in a few weeks.'] };
  const big = /album|single/.test(d.mark?.next ?? ''), at0 = { before: 0, during: 1, after: 2 }[d.phase] ?? 0, st = d.stops;
  const pill = () => camp && home ? `<nav class="cycle" aria-label="On this page"><button data-go="live">Live</button><button data-go="dive">Deep dive</button>${tail ? '<button data-go="after">After</button>' : ''}</nav>` : st ? `<nav class="cycle" aria-label="The campaign, from plan to result">${[['Plan', st.plan], ['Live', st.live], ['After', st.after]].filter(([, id]) => id).map(([n, id]) => `<a href="/deep-dive/${esc(id)}"${id === d.id ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>` : '';
  /** Plan it, follow it, read it. Shows where this deck sits, and the way to the next stop. */
  const loop = at => `<ol class="loop">${[['The plan', at ? '' : d.looked ? `Built on ${d.looked}` : ''], ['Live campaign', at === 1 ? 'You’re here' : at ? '' : 'Check in any time'], ['After', at === 2 ? 'You’re here' : 'What worked, against last time']].map(([h, x], i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><b>${h}</b><span>${esc(x)}</span></li>`).join('')}</ol>`;
  const press = (h, p, b, strip) => `<section class="again"><div>${strip ? loop(at0) : ''}<h2>${h}</h2><p>${p}</p></div><button data-a="again">${b}</button><p role="status"></p></section>`;
  const plan = d.before ?? d.id, home = !d.phase || d.phase === 'before' || !d.before; let camp = on.camp ?? null, live = on.live ?? null, sorry = '', news = live ? sinceLast(plan, live) : null, tail = on.tail ?? null;
  /** The pages that didn't make the cut. Shut until someone asks, so the deck stays short. */
  const opened = new Set(), extra = () => (d.joined ? (d.more?.length ? `${beyondHtml(d.more, opened)}${drawn(beyond(d.more).flatMap(g => g.pages).map(m => m.slide)).filter(s => opened.has(s.id)).map(s => slideHtml(s, d, look)).join('')}` : '') : d.more?.length ? `<section class="beyond"><h2>There’s more, if you want it.</h2><div class="chips">${d.more.map(m => `<button data-more="${esc(m.slide.id)}" aria-expanded="${opened.has(m.slide.id)}" aria-pressed="${opened.has(m.slide.id)}">${esc(m.name)}</button>`).join('')}</div></section>${drawn(d.more.map(m => m.slide)).filter(s => opened.has(s.id)).map(s => slideHtml(s, d, look)).join('')}` : '');
  /** Only once there's something to feel something about. */
  const felt = () => (d.you && (tail ?? d).canGoLive && (camp && home ? tail : d.phase === 'after') ? feltHtml() : '');
  /** What they've taken on, by key: on, or done. Kept with the plan, so the whole team sees the same ticks. */
  const plans = new Map(Object.entries(d.you?.ideas ?? {})), count_ = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? String(n);
  const cta = () => (plans.size ? `You’ve taken on ${count_(plans.size)} idea${plans.size === 1 ? '' : 's'}. Turn on campaign mode to see ${plans.size === 1 ? 'it' : 'them'} through: we tick off what goes up, and show you how it’s doing.` : 'Turn on campaign mode and this becomes a page to come back to: what’s gone up, how it’s doing and what’s next. The deep dive stays underneath.');
  const cycle = () => {
    if (camp && home) return tail ? `<section class="again"><div>${loop(2)}<h2>That’s the loop.<br>Now plan the next one.</h2><p>What worked here goes straight into the next plan.</p></div><a class="btn" href="/deep-dive?artist=${encodeURIComponent(d.handle || d.artist)}&job=plan">Plan the next one</a></section>` : '';
    if (home && on.set && !st?.live && !st?.after) return `<section class="again"><div>${loop(0)}<h2>Now keep it live.</h2><p data-cta>${cta()}</p></div><button data-a="camp">Turn on campaign mode</button><p role="status"></p></section>`;
    if (!make || !d.mark) return '';
    if (d.phase === 'after') return `<section class="again"><div>${loop(2)}<h2>That’s the loop.<br>Now plan the next one.</h2><p>What worked here goes straight into the next plan.</p></div><a class="btn" href="/deep-dive?artist=${encodeURIComponent(d.handle || d.artist)}&job=plan">Plan the next one</a></section>`;
    if (d.phase === 'during') return st?.after ? '' : press('That’s where it’s at.<br>Check in again next week.', 'Same press, any time. Once it’s out, you get the full read: the plan against what happened, and this campaign against the last one.', 'Check again', true);
    if (st?.live || st?.after) return '';
    if (big) return press('That’s the plan.<br>Now follow it live.', 'Press this once the first single’s up. We read the channel again and tell you what’s landed, what’s late and what to do this week.', 'Check the live campaign', true);
    const [b, w] = OUT[d.mark.next] ?? OUT.none;
    return press('Did it work?<br>Come back and find out.', `${w} Press this and we read the channel again, check it against this plan, and tell you what worked and what to do next. No questions.`, b, false);
  };
  const drawn = l => l.filter(s => SCENE[s.scene]);
  const all = drawn(d.slides);
  const long = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const kit = () => ({ esc, pic, style: look.style, news, made: d.made ?? d.readAt, after: !!tail, edit: !!on.set, bank: d.bank });
  const above = () => (live ? liveHtml(live, d, plan, kit()) : waitHtml(d, kit(), camp, sorry));
  /** Only the live part changes, so nobody loses their place in the deck. */
  const redraw = () => { const w = root.querySelector('.lwrap'); if (!w) return; w.innerHTML = above(); w.querySelectorAll('.slide').forEach(dressLive); marked(); snug(); };
  const dressLive = s => { s.style.cssText = `${dress(look)};--fw:${weight(look.font)}${look.font === 'Archivo Expanded' ? ';font-stretch:125%' : ''}`; if (ratio('#ffffff', look.bg) < 9 && ratio('#0b0b0c', look.bg) < 15) s.classList.add('bright'); s.classList.add('in'); };
  const refresh = async () => { const r = await on.fetch?.(plan); if (off.signal.aborted || !r) return; if (r.live) { live = r.live; news = sinceLast(plan, live); sorry = ''; } else if (!live) sorry = r.sorry ?? 'Try again in a minute.'; redraw(); };
  const sheet = (guess = on.guess) => { root.querySelector('.camp')?.remove(); const s = campSheet(camp, guess, esc, d.you); root.insertAdjacentHTML('beforeend', s.html); document.body.style.overflow = 'hidden'; const f = root.querySelector('.camp'); campWire(f, s.plan, esc); f.insertAdjacentHTML('afterbegin', sign('plan')); pour(f, tint('plan'), { calm: 2, big: .95 }); f.onsubmit = async e => { e.preventDefault(); const v = await campFrom(f); if (v) store(v); else f.querySelector('[role=status]').textContent = 'Add a date first, or leave the box empty for the last 7 days.'; }; f.querySelector('[data-plan]').focus({ preventScroll: true }); };
  const shut = () => { root.querySelector('.camp')?.remove(); document.body.style.overflow = ''; };
  const store = async v => { const f = root.querySelector('.camp'), note = f.querySelector('[role=status]'); note.textContent = 'Saving…'; try { const r = await on.set(plan, v); shut(); if (r.on && !camp) tick('live'); camp = r.on ? r.camp : null; live = null; news = null; paint(); snug(); watchIn(); scrollTo(0, 0); if (camp) refresh(); } catch (err) { note.textContent = err.words ?? 'That didn’t save. Try again.'; } };
  const paint = () => {
    d.looks.forEach(l => font(l.font));
    root.className = `dd${fine ? ' fine' : ''} ${root.classList.contains('present') ? 'present' : ''}`; root.style.cssText = dress(look);
    document.documentElement.style.background = look.bg;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', look.bg);
    root.innerHTML = `<div class="bar${pill() ? ' two' : ''}">${on.mine && d.you?.some ? '<button class="mn" data-a="mine" aria-label="Your deep dives"><i aria-hidden="true">←</i><span>Your deep dives</span></button>' : ''}<b>${esc(d.artist)}</b>${pill()}<div>${!camp && home && on.set && !st?.live && !st?.after ? '<button class="gol" data-a="camp">Go live</button>' : ''}<button data-a="look">Look</button><button data-a="sheet">Analysis</button><button data-a="share">Share</button><button class="hot" data-a="present">Present</button></div></div>
      <div class="pick" hidden>${d.looks.map(l => `<button data-look="${esc(l.id)}" aria-pressed="${l.id === look.id}"><i style="background:${l.bg};border-color:${l.pop ?? l.accent}"></i>${esc(l.name)}</button>`).join('')}</div>
      ${camp && home ? `<div class="lwrap">${above()}</div><section class="part" id="dive"><h2>The deep dive</h2><p>Made ${long(d.made ?? d.readAt)}. The thinking behind the campaign.</p></section>` : ''}
      ${all.map(s => slideHtml(s.id === 'cover' ? { ...s, art: look.cover } : s, d, look)).join('')}
      ${extra()}${fine && on.onward ? (d.joined ? nextHtml : onwardHtml)(d.artist, d.job, d.next) : ''}
      ${camp && home && tail ? `<section class="part" id="after"><h2>How it went</h2><p>Made ${long(tail.made ?? tail.readAt)}. The plan against what happened.</p></section>${drawn(tail.slides).map(s => { const l = tail.looks.find(q => q.id === look.id) ?? tail.look; return slideHtml(s.id === 'cover' ? { ...s, id: 'a-cover', art: l.cover } : { ...s, id: `a-${s.id}` }, tail, l); }).join('')}` : ''}
      ${felt()}${cycle()}${on.mine && d.you && (d.joined || d.you.made) ? keptHtml(d.you) : ''}${d.more || d.made > '2026-12-26T20:30' ? `<footer class="madeby">${credit(`Made with ${NAME}`)}</footer>` : ''}
      <div class="count"></div>
      <div class="sheet${drawn_ ? ' drawn' : d.numbers ? ' nums' : ''}" style="--fw:${weight(look.font)}${look.font === 'Archivo Expanded' ? ';--fs:125%' : ''}" role="dialog" aria-modal="true" aria-label="Analysis" hidden><div${drawn_ ? ' class="nx"' : ''}>${drawn_ ? drawnSheet(d) : `<button class="back" data-a="shut">Back to the deep dive</button><h2>Analysis</h2><p>${esc(d.artist)}. ${d.numbers ? `The numbers, read ${long(d.readAt)}.` : 'The working behind each slide.'}</p>${(d.numbers ?? []).map(table).join('')}`}${d.analysis.map(a => `<h3>${esc(a.heading)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ''}${a.rows ? `<table>${a.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${/^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">Read YouTube’s guide</a>` : esc(v)}</td></tr>`).join('')}</table>` : ''}`).join('')}<p style="margin-top:34px">To make this better, we count which pages get read, which advice gets used and what gets in the way, and keep public figures on the channels people look up. Never who looked, or anything they added.</p><p style="margin-top:14px"><button class="back" data-a="shut">Back to the deep dive</button></p></div></div>`;
    root.querySelectorAll('.lwrap .slide').forEach(dressLive);
    root.querySelectorAll('[data-art]').forEach(n => { n.hidden = !on.art || !d.canGoLive; });
    marked(); whyNot();
    mark();
  };
  /** The release artwork goes on the mock-up. It's kept beside the deck, so the deck itself never changes. */
  const hang = async image => {
    const say = root.querySelector('[data-art] [role=status]'); say.textContent = image ? 'Adding it…' : 'Taking it off…';
    try { d.artwork = (await on.art(d.id, image && await shrink(image))).artwork; paint(); snug(); watchIn(); root.querySelector('#home')?.scrollIntoView(); }
    catch (e) { say.textContent = e.words ?? 'That picture didn’t work. Try a JPEG or PNG.'; }
  };
  root.addEventListener('change', e => { if (e.target.matches('[data-art] input') && e.target.files[0]) hang(e.target.files[0]); }, only);
  /** Adds one to a tally. What was pressed, never who pressed it. */
  const tick = e => { try { fetch('/api/deep-dive/count', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e }) }).catch(() => {}); } catch {} };
  /** Changing your mind is fine. It's only ever counted the first time. */
  const kept = (k, was) => { try { return JSON.parse(localStorage.getItem(`${k}:${d.id}`)) ?? was; } catch { return was; } }, keepIt = (k, v) => { try { localStorage.setItem(`${k}:${d.id}`, JSON.stringify(v)); } catch {} };
  const no = kept('dd-no', {}), feel = new Set(kept('dd-felt', [])), sent = new Set(kept('dd-sent', []));
  const once = (e, n = '', as = e) => { const k = `${as}|${n}`; if (sent.has(k)) return; sent.add(k); keepIt('dd-sent', [...sent]); tick(e); };
  const doing = `dd-do:${d.id}`; let did = new Set(); try { did = new Set(JSON.parse(localStorage.getItem(doing) ?? '[]')); } catch {}
  const hold = () => { try { localStorage.setItem(doing, JSON.stringify([...did])); } catch {} };
  if (d.bank) did = new Set(plans.keys());
  const marked = () => { root.querySelectorAll('[data-do]').forEach(n => { const k = n.dataset.n, on = did.has(k), got = on && (plans.get(k) === 'done' || live?.todo.some(q => q.key === k && q.mine && q.verdict === 'done' && !q.habit)); n.setAttribute('aria-pressed', on); n.textContent = got ? '✓ Done' : on ? d.bank ? '✓ On your plan' : 'On it' : 'We’ll do this'; }); const p = root.querySelector('[data-cta]'); if (p) p.textContent = cta(); };
  /** Puts an idea on the plan, takes it off, or ticks it. The button changes at once, and goes back if it didn't save. */
  let line = Promise.resolve();
  const plan_ = async (k, v) => {
    const was = new Map(plans), put = m => { plans.clear(); m.forEach((x, q) => plans.set(q, x)); did = new Set(plans.keys()); marked(); };
    if (v.on === false) plans.delete(k); else plans.set(k, v.done ? 'done' : 'on'); put(new Map(plans));
    // One at a time, so two quick taps both count. Only the last answer redraws, so a button never flickers back.
    const turn = line = line.catch(() => {}).then(() => on.idea(d.id, k, v));
    try { const r = await turn; if (turn !== line) return; put(new Map(Object.entries(r.ideas))); if (v.on) toast(camp ? 'On your plan. It’s on the live page too.' : 'On your plan'); if (camp && home) refresh(); }
    catch (e) { if (turn === line) put(was); toast(e.words ?? 'That didn’t save. Try again.'); }
  };
  const whyNot = () => { root.querySelectorAll('[data-no]').forEach(n => {
    const k = n.dataset.n, p = n.dataset.no, open = k in no, box = n.parentNode.nextElementSibling; n.setAttribute('aria-pressed', open); n.setAttribute('aria-expanded', open); box.hidden = !open; if (!open) { box.innerHTML = ''; return; }
    box.innerHTML = `<p>What’s in the way?</p><div class="chips">${whys(p).map(w => `<button data-why="${w}" aria-pressed="${no[k] === w}">${WHYS[w]}</button>`).join('')}</div><p class="ins" role="status">${no[k] ? `${esc(instead(p, no[k]))}${no[k] === 'signoff' ? ' <button data-a="share">Share it</button>' : ''}` : ''}</p>`;
  }); root.querySelectorAll('[data-felt]').forEach(n => n.setAttribute('aria-pressed', feel.has(n.dataset.felt))); };
  const slides = () => [...root.querySelectorAll('.slide')];
  const mark = () => { slides().forEach((s, i) => { s.classList.toggle('now', i === at); }); root.querySelector('.count').textContent = `${at + 1} / ${slides().length}`; if (root.classList.contains('present')) fit(slides()[at]); };
  /** On a projector or a small laptop, shrink a full slide a touch rather than cut it off. */
  /** Every artist gets their own font, and some are twice as wide. A long word shrinks its headline rather than leave the screen. */
  const snug = () => {
    fitNames(root);
    const heads = Array.from(root.querySelectorAll('.slide h2,.s-live dt,.mega,.loud b,.tools strong,.hm strong,.huge,.pm strong,.pace strong,.arrive dt')); heads.forEach(h => { h.style.fontSize = ''; });
    const long = heads.map(h => {
      const s = h.closest('.slide'), r = document.createRange(); r.selectNodeContents(h);
      const box = r.getBoundingClientRect(), room = Math.min(s.getBoundingClientRect().right - parseFloat(getComputedStyle(s).paddingRight), h.matches('.hm strong,.huge,.pm strong,.loud b,.pace strong,.arrive dt') ? h.parentElement.getBoundingClientRect().right - parseFloat(getComputedStyle(h.parentElement).paddingRight) : Infinity, h.scrollWidth > h.clientWidth + 1 ? h.getBoundingClientRect().right : Infinity) - box.left;
      return [h, box.width ? room / Math.max(box.width, h.scrollWidth > h.clientWidth + 1 ? h.scrollWidth : 0) : 1, parseFloat(getComputedStyle(h).fontSize)];
    });
    long.forEach(([h, k, px]) => { if (k < .995 && k > 0) h.style.fontSize = `${(px * k * .98).toFixed(1)}px`; });
  };
  document.fonts?.addEventListener?.('loadingdone', () => { snug(); if (root.classList.contains('present')) mark(); }, only);
  const fit = s => { s.style.zoom = 1; for (let z = 1; z > .55 && s.scrollHeight > s.clientHeight + 2; z -= .04) { s.style.zoom = z.toFixed(2); s.style.width = `${100 / z}vw`; s.style.height = `${100 / z}vh`; } };
  /** Each picture draws itself once, when its page arrives. Skipped for anyone who has asked for less motion. */
  const eye = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion:reduce)').matches ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); eye.unobserve(e.target); } }), { threshold: .22 }) : null;
  const watchIn = () => { if (!eye) return; root.classList.add('anim'); slides().forEach(s => eye.observe(s)); };
  const go = n => { at = Math.max(0, Math.min(slides().length - 1, n)); mark(); };
  const present = on => {
    if (on) { const y = innerHeight / 2; at = Math.max(0, slides().findIndex(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; })); root.classList.add('present'); document.documentElement.requestFullscreen?.().catch(() => {}); mark(); }
    else { root.classList.remove('present'); if (document.fullscreenElement) document.exitFullscreen(); slides().forEach(s => { s.style.zoom = ''; s.style.width = ''; s.style.height = ''; }); slides()[at]?.scrollIntoView(); }
  };
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'), a = b?.dataset.a;
    if (b?.dataset.jump) return root.querySelector(`#nx${b.dataset.jump}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    if (b?.dataset.look) { look = d.looks.find(l => l.id === b.dataset.look); const y = scrollY; paint(); snug(); scrollTo(0, y); watchIn(); return; }
    const guide = e.target.closest('a[href*="artists.youtube/resources/"]')?.href.match(/resources\/([a-z-]+)/)?.[1]; if (guide) tick(`guide:${guide}`);
    if (b?.dataset.done) return plan_(b.dataset.done, { done: b.getAttribute('aria-pressed') !== 'true' });
    if (b?.dataset.do && d.bank) { const k = b.dataset.n, on = !did.has(k); if (on) { once(`do:${b.dataset.do}`, k); delete no[k]; keepIt('dd-no', no); whyNot(); } return plan_(k, { on }); }
    if (b?.dataset.do) { if (b.getAttribute('aria-pressed') === 'false') { once(`do:${b.dataset.do}`, b.dataset.n); did.add(b.dataset.n); hold(); marked(); delete no[b.dataset.n]; keepIt('dd-no', no); whyNot(); } return; }
    if (b?.dataset.no) { const k = b.dataset.n; if (k in no) delete no[k]; else { no[k] = ''; if (d.bank) { if (did.has(k)) plan_(k, { on: false }); } else { did.delete(k); hold(); marked(); } once(`no:${b.dataset.no}`, k); } keepIt('dd-no', no); whyNot(); return; }
    if (b?.dataset.why) { const w = b.dataset.why, box = b.closest('.why'), to = box.previousElementSibling.querySelector('[data-no]'), k = to.dataset.n; once(`why:${to.dataset.no}:${w}`, k, 'why'); no[k] = w; keepIt('dd-no', no); whyNot(); box.querySelector(`[data-why=${w}]`)?.focus({ preventScroll: true }); box.querySelector('.ins').scrollIntoView({ block: 'nearest' }); return; }
    if (b?.dataset.more) { const k = b.dataset.more, y = scrollY, on = !opened.has(k); if (on) { opened.add(k); once(`more:${d.more.find(m => m.slide.id === k).slide.scene}`); } else opened.delete(k); paint(); snug(); watchIn(); scrollTo(0, y); (on ? root.querySelector(`#${k}`) : null)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); root.querySelector(`[data-more="${k}"]`)?.focus({ preventScroll: true }); return; }
    if (b?.dataset.beyond) {
      const g = beyond(d.more).find(q => q.o[3] === b.dataset.beyond), ids = g.pages.map(m => m.slide.id), open = !ids.every(k => opened.has(k)), y = scrollY;
      for (const m of g.pages) if (open) { opened.add(m.slide.id); once(`more:${m.slide.scene}`); } else opened.delete(m.slide.id);
      paint(); snug(); watchIn(); scrollTo(0, y); if (open) root.querySelector(`#${ids[0]}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); root.querySelector(`[data-beyond="${b.dataset.beyond}"]`)?.focus({ preventScroll: true }); return;
    }
    if (['mine', 'another', 'keep', 'unkeep', 'signin'].includes(a)) return on[a]?.(b);
    if (b?.dataset.felt) { const f = b.dataset.felt; if (feel.has(f)) feel.delete(f); else { feel.add(f); once(f); } keepIt('dd-felt', [...feel]); whyNot(); return; }
    if (a === 'sheet') tick('numbers'); if (a === 'present') tick('present'); if (a === 'share') tick('share');
    if (a !== 'look') root.querySelector('.pick').hidden = true;
    if (a === 'look') { const p = root.querySelector('.pick'); p.hidden = !p.hidden; }
    else if (a === 'noart') hang(null);
    else if (a === 'sheet') { root.querySelector('.sheet').hidden = false; document.body.style.overflow = 'hidden'; root.querySelector('.sheet .back').focus(); }
    else if (a === 'shut') { root.querySelector('.sheet').hidden = true; document.body.style.overflow = ''; }
    else if (a === 'present') present(true);
    else if (b?.dataset.onward) on.onward(d, b.dataset.onward, b.dataset.next);
    else if (a === 'again') make(d, b);
    else if (b?.dataset.go) root.querySelector(`#${b.dataset.go}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    else if (a === 'more') { b.closest('.lt').classList.remove('cut'); b.remove(); }
    else if (a === 'camp') sheet();
    else if (a === 'campshut') shut();
    else if (a === 'campweek') store({ name: '', dates: [] });
    else if (a === 'campoff') store({ off: true });
    else if (a === 'share') {
      if (on.share && await on.share() !== 'link') return;
      const url = location.href.split('#')[0];
      if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: document.title, url }).catch(() => {});
      else { await navigator.clipboard?.writeText(url).catch(() => {}); toast('Link copied'); }
    } else if (root.classList.contains('present') && !e.target.closest('a')) go(at + (e.clientX < innerWidth * .3 ? -1 : 1));
  }, only);
  addEventListener('keydown', e => {
    const sheet = root.querySelector('.sheet');
    if (e.key === 'Escape' && root.querySelector('.camp')) return shut();
    if (e.key === 'Escape') { if (!sheet.hidden) { sheet.hidden = true; document.body.style.overflow = ''; } else if (root.classList.contains('present')) present(false); return; }
    if (!root.classList.contains('present')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(at + 1); } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(at - 1); }
  }, only);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('present')) present(false); }, only);
  addEventListener('resize', () => { snug(); if (root.classList.contains('present')) mark(); }, only);
  paint(); snug(); scrollTo(0, 0); watchIn(); tick('open');
  pagesRead({ signal: off.signal, send: tick, busy: () => !root.querySelector('.sheet')?.hidden || !!root.querySelector('.camp') || !!document.querySelector('.kb'), page: () => { if (root.classList.contains('present')) return slides()[at]; const y = innerHeight / 2; return slides().find(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); } });
  if (camp && home) { if (!live || on.old) refresh(); document.addEventListener('visibilitychange', () => { if (!document.hidden && live && Date.now() - Date.parse(live.checked) > 18e5) refresh(); }, only); }
  if (on.goto) root.querySelector(`#${on.goto}`)?.scrollIntoView();
  document.fonts?.load?.(`${weight(look.font)} 100px "${look.font}"`, d.artist).then(() => { if (!off.signal.aborted) snug(); }).catch(() => {}); [600, 1800, 4000].forEach(ms => setTimeout(() => { if (!off.signal.aborted && !root.classList.contains('present')) snug(); }, ms));
}
/** Any picture, made small enough to send and turned into a JPEG, which also drops anything hidden in the file. */
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .86);
  } finally { URL.revokeObjectURL(url); }
}
export function toast(t) { document.querySelector('.toast')?.remove(); const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status'); n.textContent = t; document.body.append(n); setTimeout(() => n.remove(), 2600); }
