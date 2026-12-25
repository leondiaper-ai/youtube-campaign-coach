/** Draws a deep dive. The data decides what is said; this decides how it looks. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = 'https://i.ytimg.com/vi/';

/** A plain still from inside the video where there is one. If a size is missing, step down rather than show a hole. */
export function pic(id, clip, alt = '', tall = false) {
  if (!id) return '';
  const n = clip?.frame ?? 0, hd = clip?.hd !== false;
  const order = clip?.short ? (n < 0 ? ['hqdefault'] : ['oardefault', 'hqdefault']) : hd ? [n ? `maxres${n}` : 'maxresdefault', 'maxresdefault', 'hqdefault'] : [n ? `hq${n}` : 'hqdefault', 'hqdefault'];
  const seen = [...new Set(order)];
  return `<span class="ph${tall ? ' tall' : ''}"><img src="${V}${esc(id)}/${seen[0]}.jpg" data-next="${seen.slice(1).join(',')}" class="${/^hq/.test(seen[0]) ? 'bars' : ''}"${clip?.zoom > 1 ? ` style="transform:scale(${Number(clip.zoom)})"` : ''} alt="${esc(alt)}" loading="lazy" decoding="async"></span>`;
}
/** YouTube answers a missing size with a tiny grey picture, not an error, so check what arrived. */
addEventListener('load', e => step(e.target, false), true);
addEventListener('error', e => step(e.target, true), true);
function step(img, failed) {
  if (!(img instanceof HTMLImageElement) || !img.dataset.next || (!failed && img.naturalWidth > 120)) return;
  const [next, ...rest] = img.dataset.next.split(',');
  img.dataset.next = rest.join(','); img.className = next.startsWith('hq') ? 'bars' : ''; img.src = img.src.replace(/[^/]+\.jpg$/, `${next}.jpg`);
}

const watch = (id, c) => `https://www.youtube.com/${c?.short ? 'shorts/' : 'watch?v='}${encodeURIComponent(id)}`;
const head = s => `<h2>${esc(String(s).replace(/(\w)-(?=\w)/g, '$1\u2011')).split('\n').filter(Boolean).map(l => `<span>${l}</span>`).join('')}</h2>`;
const top = s => `${s.kicker ? `<p class="kick">${esc(s.kicker)}</p>` : ''}${head(s.head)}`;
const body = s => (s.body ? `<p class="say">${esc(s.body)}</p>` : '');
const punch = s => (s.punch ? `<p class="punch">${esc(s.punch)}</p>` : '');
const beat = strip => `<div class="row" aria-hidden="true">${strip.map(d => `<i${d ? ` class="${d}"` : ''}></i>`).join('')}</div>`;
const KEY = '<p class="key"><span><i></i>Full-length</span><span><i class="s"></i>Short</span></p>';

/** Two years is too many ticks for a phone, so days are grouped until each one can be seen. */
function squash(strip, most) {
  const k = Math.ceil(strip.length / most);
  if (k < 2) return strip;
  const out = [];
  for (let i = 0; i < strip.length; i += k) { const g = strip.slice(i, i + k); out.push(g.includes('l') ? 'l' : g.includes('s') ? 's' : ''); }
  return out;
}

/** The next move, on every slide that shows something. Same job each time, so people learn where to look. */
const nextUp = s => (s.next ? `<aside class="next"><span class="nk">Next move<em>${esc(s.next.effort)}</em></span><div><h3>${esc(s.say.move ?? s.next.title)}</h3><p>${esc(s.next.do)}</p></div><p class="yts"><a href="${esc(s.next.link)}" target="_blank" rel="noopener">YouTube’s advice</a>: ${esc(s.next.guide)}</p></aside>` : '');
const beside = s => (s.beside ? `<p class="beside">${esc(s.beside)}</p>` : '');

const SCENE = {
  /** Arriving. The size of it, what's on the shelves, and whether anyone's in. */
  today(s, d) {
    const x = s.data;
    return `<div class="body v${x.v}"><div class="lead"><p class="kick">${esc(s.say.kicker)}</p><p class="huge">${esc(x.views)}</p><p class="of">views since ${esc(x.since)}</p><dl>${x.stats.map(q => `<div><dt>${esc(q.n)}</dt><dd>${esc(q.label)}</dd></div>`).join('')}</dl></div>
      <figure class="shelf" aria-label="${esc(x.note)}">${x.wall.map(c => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener" class="${c.short ? 'sh' : 'lo'}" aria-label="${esc(d.clips[c.id]?.title)}, ${esc(c.when)}">${pic(c.id, d.clips[c.id])}</a>`).join('')}<figcaption>${esc(x.note)}</figcaption></figure></div>
      <div class="feel">${head(s.say.head)}<div>${body(s.say)}${punch(s.say)}</div></div>`;
  },
  shorts(s, d) {
    return `${top(s.say)}<div class="reel">${s.data.clips.map((c, i) => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener" class="${i ? '' : 'first'}">${pic(c.id, d.clips[c.id], c.label, true)}<b>${esc(c.views)}</b><span class="n">${esc(c.label)}</span><span class="w">${esc(c.what)}</span></a>`).join('')}</div>${body(s.say)}${punch(s.say)}`;
  },
  /** Every move on one page, by when. */
  nexts(s) {
    const groups = [['This week', m => m.when === 'This week'], ['Then', m => m.when.startsWith('From')], ['Before the next release', m => m.when.startsWith('Before')]].map(([n, f]) => [n, s.data.moves.filter(f)]).filter(g => g[1].length);
    return `${top(s.say)}<div class="nexts n${groups.length}">${groups.map(([n, ms]) => `<section><h3>${esc(n)}</h3><ol>${ms.map(m => `<li><b>${esc(m.title)}</b><span>${esc(m.when.startsWith('From') ? `${m.when}. ${m.effort}` : m.effort === 'This week' || m.when.startsWith('Before') ? '' : m.effort)}</span></li>`).join('')}</ol></section>`).join('')}</div>`;
  },
  cover(s, d) {
    const x = s.data, from = Date.parse(x.from), span = Date.parse(x.to) - from;
    const names = x.eras.map(e => ({ n: e.name, at: Math.max(0, (Date.parse(e.from) - from) / span * 100) }));
    // The newest record gets its name first. An older one is named only where there is room for it.
    const wide = Math.min(innerWidth, 1300) * 0.9, taken = [];
    const fits = names.filter(e => e.at < 88).reverse().filter(e => { const w = (e.n.length * 8.5 + 24) / wide * 100, a = e.at > 72 ? e.at - w : e.at, b = a + w; const ok = a >= 0 && b <= 100 && !taken.some(([x, y]) => a < y && b > x); if (ok) taken.push([a, b]); return ok; });
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div>${top(s.say)}<div class="beat">${beat(squash(x.strip, innerWidth < 820 ? 122 : 365))}<div class="names">${fits.map(e => `<span${e.at > 72 ? ` class="end" style="right:${100 - e.at}%"` : ` style="left:${e.at}%"`}>${esc(e.n)}</span>`).join('')}</div></div>${body(s.say)}`;
  },
  strengths(s, d) {
    const [a, ...r] = s.data.facts;
    const f = q => `<span class="num">${esc(q.n)}</span><p>${esc(q.label)}</p>`;
    return `${top(s.say)}<div class="body"><div class="one">${pic(a.clip, d.clips[a.clip])}<div>${f(a)}</div></div><div class="two">${r.map(q => `<div>${f(q)}</div>`).join('')}</div></div>`;
  },
  playbook(s) {
    const w = { done: 'There', partly: 'Partly', missing: 'Not here' };
    return `${top(s.say)}<div class="stages">${s.data.stages.map(q => `<div class="stage ${q.verdict}"><div class="mark"><span>${w[q.verdict]}</span></div><h3>${esc(q.name)}</h3><p class="l">${esc(q.line)}</p><p class="p">${esc(q.proof)}</p></div>`).join('')}</div>${punch(s.say)}`;
  },
  versus(s) {
    return `${top(s.say)}<div class="pair">${s.data.rows.map(r => `<div><div class="who"><b>${esc(r.name)}<small>${esc(r.when)}</small></b><p class="st"><span><b>${esc(r.weeks)}</b>weeks active</span><span><b>${r.long}</b>full-length</span><span><b>${r.shorts}</b>Shorts</span></p></div><div class="beat">${beat(squash(r.strip, innerWidth < 820 ? 105 : 400))}<span class="drop" style="left:${r.drop / r.strip.length * 100}%"></span></div></div>`).join('')}</div><div style="display:flex;justify-content:space-between;gap:14px 40px;flex-wrap:wrap;margin-top:18px">${punch(s.say)}${KEY}</div>`;
  },
  showcase(s, d) {
    return `${top(s.say)}<div class="show${s.data.giant ? ' giant' : ''}${s.data.clips.length > 4 ? ' five' : ''}">${s.data.clips.map(c => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener" class="${c.mark ? 'mark' : ''}" style="--g:${Math.max(.34, Math.sqrt(c.share)).toFixed(2)}">${pic(c.id, d.clips[c.id], c.label)}<b>${esc(c.views)}</b><span class="n">${esc(c.label)}</span><span class="w">${esc(c.what)}</span></a>`).join('')}</div>${body(s.say)}${punch(s.say)}`;
  },
  standout(s, d) {
    const max = Math.max(...s.data.bars.map(b => b.v));
    return `<div class="body"><div class="left">${top(s.say)}<div class="bars" role="img" aria-label="Views on recent Shorts. One stands far above the rest.">${s.data.bars.map(b => `<i class="${b.hit ? 'hit' : ''}" style="--v:${(b.v / max * 100).toFixed(1)}%"></i>`).join('')}</div>${body(s.say)}${punch(s.say)}</div>${pic(s.art, d.clips[s.art], s.data.bars.find(b => b.hit)?.label, true)}</div>`;
  },
  noshorts(s, d) {
    return `${top(s.say)}<div class="crops">${s.data.clips.map(c => { const p = pic(c.id, d.clips[c.id], c.label); return `<div class="crop">${p.replace('</span>', `<span class="win">${p.match(/<img[^>]+>/)[0]}</span></span>`)}<p>${esc(c.label)}</p></div>`; }).join('')}</div>${body(s.say)}${punch(s.say)}`;
  },
  formats(s, d) {
    return `${top(s.say)}<div class="fmt">${s.data.rows.map(r => `<div class="${r.lead ? 'lead' : ''}">${pic(r.clip, d.clips[r.clip])}<b>${esc(r.name)}<small>best: ${esc(r.best)}</small></b><span class="b"><i style="--v:${r.share.toFixed(3)}"></i>${esc(r.mid)}</span></div>`).join('')}</div><div class="read">${body(s.say)}${punch(s.say)}</div>`;
  },
  fans(s, d) {
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div>${top(s.say)}<div class="quotes">${s.data.quotes.map(q => `<blockquote>“${esc(q.text)}”<cite>${esc(q.likes)} likes, on ${esc(q.label)}, ${esc(q.year)}</cite></blockquote>`).join('')}</div>${s.data.themes?.length > 1 ? `<div class="themes"><p>What comes up, in ${esc(s.data.read)} comments</p><ul>${s.data.themes.map(h => `<li style="--v:${h.share.toFixed(3)}"><b>${esc(h.name)}</b><i></i><em>${h.n}</em></li>`).join('')}</ul></div>` : ''}${punch(s.say)}`;
  },
  signs(s, d) {
    const x = s.data;
    return `${top(s.say)}<div class="body"><div class="yt">${pic(s.art, d.clips[s.art])}<p class="t">${esc(x.title)}</p><div class="d"><span>${esc(x.views)} views</span>${x.keep ? `<ins>${esc(x.now)}</ins><p>${esc(x.was)}</p>` : `<del>${esc(x.was)}</del><ins>${esc(x.now)}</ins>`}</div></div><div class="right">${body(s.say)}${x.more.length ? `<ul>${x.more.map(m => `<li><b>${esc(m.label)}</b><span>${esc(m.problem)}</span></li>`).join('')}</ul>` : ''}${punch(s.say)}</div></div>`;
  },
  moves(s, d) {
    return `${top(s.say)}<div class="moves">${s.data.moves.map(m => `<article class="move">${pic(m.clips[0], d.clips[m.clips[0]])}<span class="eff">${esc(m.effort)}</span><h3>${esc(m.title)}</h3><div style="display:grid;gap:10px;align-content:start"><p class="do">${esc(m.do)}</p><p class="why"><b>Why:</b> ${esc(m.why)}</p></div><p class="yts"><a href="${esc(m.link)}" target="_blank" rel="noopener">YouTube’s advice</a>: ${esc(m.guide)}</p></article>`).join('')}</div>`;
  },
  plan(s, d) {
    return `${top(s.say)}<div class="plan" style="--n:${s.data.steps.length}">${s.data.steps.map(q => `<div class="step"><span class="when">${esc(q.when)}</span>${q.clip ? pic(q.clip, d.clips[q.clip]) : ''}<h3>${esc(q.title)}</h3><p>${esc(q.what)}</p><span class="tag">${esc(q.tag)}</span></div>`).join('')}</div>${punch(s.say)}`;
  },
  /** Their own line, set as big as it deserves, beside the video it came from. */
  voice(s, d) {
    const c = d.clips[s.art], n = s.say.head.length;
    return `<div class="body${c?.short ? ' v' : ''}"><div><p class="kick">${esc(s.say.kicker)}</p><h2 style="--vs:${n <= 18 ? 13.5 : n <= 30 ? 10.6 : n <= 46 ? 8.4 : 6.2}"><span>${esc(s.say.head)}</span></h2></div><a href="${watch(s.art, c)}" target="_blank" rel="noopener">${pic(s.art, c, s.say.head, c?.short)}</a></div>`;
  },
  world(s, d) {
    return `${top(s.say)}<div class="things n${s.data.things.length}">${s.data.things.map(q => `<figure>${pic(q.clip, d.clips[q.clip])}<figcaption><b>${esc(q.name)}</b>${esc(q.note)}</figcaption></figure>`).join('')}</div>`;
  },
  power(s, d) {
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div><p class="kick">${esc(s.say.kicker)}</p>${head(s.say.head)}<div class="foot"><div>${body(s.say)}${punch(s.say)}</div><div class="cuts">${s.data.clips.map(c => `<a href="${watch(c.id, d.clips[c.id])}" target="_blank" rel="noopener">${pic(c.id, d.clips[c.id])}<b>${esc(c.views)}</b><span>${esc(c.label)}</span><small>${esc(c.note)}</small></a>`).join('')}</div></div>`;
  },
  number(s, d) {
    return `<p class="kick">${esc(s.say.kicker)}</p><div class="body"><div><p class="huge">${esc(s.data.big)}</p>${head(s.say.head.startsWith(s.data.big) ? s.say.head.slice(s.data.big.length).trim() : s.say.head)}${body(s.say)}</div><div class="bars2">${s.data.rows.map(r => `<div class="${r.good ? 'good' : ''}">${pic(r.id, d.clips[r.id])}<span class="t"><b>${esc(r.label)}</b><i style="--v:${Math.max(.02, r.share).toFixed(3)}"></i></span><em>${esc(r.value)}</em></div>`).join('')}</div></div>${punch(s.say)}`;
  },
  kit(s) {
    return `${top(s.say)}<table class="kit"><thead><tr><th></th>${s.data.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${s.data.rows.map(r => `<tr><th scope="row">${esc(r.song)}</th>${r.cells.map(c => `<td class="${c ? 'y' : 'n'}">${c ? esc(c) : '<span>Missing</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table>${punch(s.say)}`;
  },
  /** The whole campaign on one page: moments across, kinds of video down. On a phone it reads moment by moment. */
  map(s) {
    const x = s.data, item = q => `<li><b>${esc(q.when)}</b><strong>${esc(q.name)}</strong><span>${esc(q.what)}</span></li>`;
    return `${top(s.say)}<div class="map" style="--n:${x.cols.length}"><div class="corner"></div>${x.cols.map(c => `<div class="col${c.big ? ' big' : ''}"><b>${esc(c.name)}</b><small>${esc(c.when)}</small></div>`).join('')}${x.lanes.map(l => `<div class="lane${l.hot ? ' hot' : ''}">${esc(l.label)}</div>${l.cells.map((c, i) => `<ul class="${l.hot ? 'hot' : ''}${c.length ? '' : ' none'}${x.cols[i].big ? ' big' : ''}">${c.map(item).join('')}</ul>`).join('')}`).join('')}</div>
      <div class="mapm">${x.cols.map((c, i) => `<section class="${c.big ? 'big' : ''}"><h3>${esc(c.name)}<small>${esc(c.when)}</small></h3>${x.lanes.filter(l => l.cells[i].length).map(l => `<div class="${l.hot ? 'hot' : ''}"><em>${esc(l.label)}</em><ul>${l.cells[i].map(item).join('')}</ul></div>`).join('')}</section>`).join('')}</div>${punch(s.say)}`;
  },
  pack(s, d) {
    return `<div class="body"><div>${top(s.say)}${punch(s.say)}${pic(s.art, d.clips[s.art])}</div><ul class="pack">${s.data.rows.map(r => `<li><b>${esc(r.n)}</b><div><h3>${esc(r.what)}</h3><p>${esc(r.detail)}</p></div><span>${esc(r.by)}</span></li>`).join('')}</ul></div>`;
  },
  check(s) {
    return `${top(s.say)}<div class="check">${s.data.cols.map(c => `<div><h3>${esc(c.name)}</h3><ul>${c.items.map(q => `<li class="${q.seen ? 'seen' : ''}"><i></i><span>${esc(q.text)}${q.seen ? '<small>You did this last time</small>' : ''}</span></li>`).join('')}</ul><a href="${esc(c.link)}" target="_blank" rel="noopener">Read YouTube’s guide</a></div>`).join('')}</div>`;
  },
  close(s, d) {
    return `<div class="bleed">${pic(s.art, d.clips[s.art])}</div>${top(s.say)}${s.data?.then?.length ? `<ol>${s.data.then.map(q => `<li>Then: ${esc(q)}</li>`).join('')}</ol>` : ''}`;
  },
};

const lum = h => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return [1, 3, 5].map(i => f(parseInt(h.slice(i, i + 2), 16))).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** The accent as it needs to be on the flipped slide, where the page colour is the text colour. */
function onFlip(acc, on) { let c = acc; for (let k = 0; k < 14 && ratio(c, on) < 4.5; k++) { const to = lum(on) > .35 ? 0 : 255; c = `#${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .86 + to * .14).toString(16).padStart(2, '0')).join('')}`; } return c; }
export function dress(look) {
  return `color-scheme:${lum(look.bg) > .35 ? 'light' : 'dark'};--bg:${look.bg};--ink:${look.ink};--acc:${look.accent};--sec:${look.second};--font:'${look.font === 'Archivo Expanded' ? 'Archivo' : look.font}';--onacc:${ratio('#ffffff', look.accent) > ratio('#0b0b0b', look.accent) ? '#ffffff' : '#0b0b0b'};--accflip:${onFlip(look.accent, look.ink)}`;
}
const got = new Set(['Archivo', 'Archivo Expanded']);
export function font(name) {
  if (got.has(name)) return; got.add(name);
  const w = { 'Bricolage Grotesque': ':wght@800', 'Familjen Grotesk': ':wght@700', Syne: ':wght@800', Unbounded: ':wght@800', 'Big Shoulders Display': ':wght@900' }[name] ?? '';
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}${w}&display=swap`; document.head.append(l);
}
const weight = f => ({ 'Big Shoulders Display': 900, 'Archivo Expanded': 800, Unbounded: 800, Syne: 800, 'Bricolage Grotesque': 800, 'Familjen Grotesk': 700 }[f] ?? 400);

export function slideHtml(s, d, base) {
  const flip = s.scene === 'moves' || s.scene === 'nexts', look = { ...base, ...(s.tint?.[base.style] ?? {}) }, says = d.casing && d.casing !== 'mixed' ? ` says-${d.casing}` : '';
  return `<section class="slide ${look.style} s-${s.scene}${flip ? ' flip' : ''}${says}" id="${esc(s.id)}" style="${dress(look)}${flip ? `;--acc:${onFlip(look.accent, look.ink)}` : ''};--fw:${weight(look.font)}${look.font === 'Archivo Expanded' ? ';font-stretch:125%' : ''}${/Unbounded|Krona|Dela|Archivo Black|Archivo Expanded|Syne|Bowlby|Climate|Michroma|Rubik|Alfa|Chango/.test(look.font) ? ';--wide:.7' : /Anton|League|Big Shoulders/.test(look.font) ? ';--wide:1.12' : ''}${/Unbounded|Krona|Dela|Archivo Black|Archivo Expanded|Syne|Bowlby|Climate|Michroma|Rubik|Alfa|Chango/.test(look.font) ? ';--head:clamp(1.9rem,min(5.2vw,9.4vh),5.4rem)' : ''}">${SCENE[s.scene]?.(s, d) ?? top(s.say)}${beside(s)}${nextUp(s)}</section>`;
}

export function showDeck(root, d) {
  let look = d.look, at = 0;
  document.title = `${d.artist} on YouTube`;
  const drawn = l => l.filter(s => SCENE[s.scene]);
  // While the writing step is being tested, both versions travel with the deck.
  const plain = d.compare && d.plain ? drawn(d.plain.slides.map(id => { const s = [...d.slides, ...d.plain.cut].find(q => q.id === id); return s && { ...s, say: d.plain.say[id] ?? s.say }; }).filter(Boolean)) : null;
  let all = drawn(d.slides), after = true;
  const paint = () => {
    d.looks.forEach(l => font(l.font));
    root.className = `dd ${root.classList.contains('present') ? 'present' : ''}`; root.style.cssText = dress(look);
    document.documentElement.style.background = look.bg;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', look.bg);
    root.innerHTML = `<nav class="bar"><b>${esc(d.artist)}</b><div><button data-a="look">Look</button><button data-a="sheet">Analysis</button><button data-a="share">Share</button><button class="hot" data-a="present">Present</button></div></nav>
      <div class="pick" hidden>${d.looks.map(l => `<button data-look="${esc(l.id)}" aria-pressed="${l.id === look.id}"><i style="background:${l.bg};border-color:${l.accent}"></i>${esc(l.name)}</button>`).join('')}</div>
      ${all.map(s => slideHtml(s.id === 'cover' ? { ...s, art: look.cover } : s, d, look)).join('')}
      ${plain ? `<div class="swap" role="group" aria-label="Which words"><button data-swap="0" aria-pressed="${!after}">Before</button><button data-swap="1" aria-pressed="${after}">After</button></div>` : ''}
      <div class="count"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Analysis" hidden><div><button class="back" data-a="shut">Back to the deep dive</button><h2>Analysis</h2><p>${esc(d.artist)}. The working behind each slide.</p>${d.analysis.map(a => `<h3>${esc(a.heading)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ''}${a.rows ? `<table>${a.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${/^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">Read YouTube’s guide</a>` : esc(v)}</td></tr>`).join('')}</table>` : ''}`).join('')}<p style="margin-top:34px"><button class="back" data-a="shut">Back to the deep dive</button></p></div></div>`;
    mark();
  };
  const slides = () => [...root.querySelectorAll('.slide')];
  const mark = () => { slides().forEach((s, i) => { s.classList.toggle('now', i === at); }); root.querySelector('.count').textContent = `${at + 1} / ${all.length}`; if (root.classList.contains('present')) fit(slides()[at]); };
  /** On a projector or a small laptop, shrink a full slide a touch rather than cut it off. */
  /** Every artist gets their own font, and some are twice as wide. A long word shrinks its headline rather than leave the screen. */
  const snug = () => {
    const heads = Array.from(root.querySelectorAll('.slide h2')); heads.forEach(h => { h.style.fontSize = ''; });
    const long = heads.map(h => {
      const s = h.closest('.slide'), r = document.createRange(); r.selectNodeContents(h);
      const box = r.getBoundingClientRect(), room = Math.min(s.getBoundingClientRect().right - parseFloat(getComputedStyle(s).paddingRight), h.scrollWidth > h.clientWidth + 1 ? h.getBoundingClientRect().right : Infinity) - box.left;
      return [h, box.width ? room / Math.max(box.width, h.scrollWidth > h.clientWidth + 1 ? h.scrollWidth : 0) : 1, parseFloat(getComputedStyle(h).fontSize)];
    });
    long.forEach(([h, k, px]) => { if (k < .995 && k > 0) h.style.fontSize = `${(px * k * .98).toFixed(1)}px`; });
  };
  document.fonts?.addEventListener?.('loadingdone', () => { snug(); if (root.classList.contains('present')) mark(); });
  const fit = s => { s.style.zoom = 1; for (let z = 1; z > .55 && s.scrollHeight > s.clientHeight + 2; z -= .04) { s.style.zoom = z.toFixed(2); s.style.width = `${100 / z}vw`; s.style.height = `${100 / z}vh`; } };
  const go = n => { at = Math.max(0, Math.min(all.length - 1, n)); mark(); };
  const present = on => {
    if (on) { const y = innerHeight / 2; at = Math.max(0, slides().findIndex(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; })); root.classList.add('present'); document.documentElement.requestFullscreen?.().catch(() => {}); mark(); }
    else { root.classList.remove('present'); if (document.fullscreenElement) document.exitFullscreen(); slides().forEach(s => { s.style.zoom = ''; s.style.width = ''; s.style.height = ''; }); slides()[at]?.scrollIntoView(); }
  };
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'), a = b?.dataset.a;
    if (b?.dataset.look) { look = d.looks.find(l => l.id === b.dataset.look); const y = scrollY; paint(); snug(); scrollTo(0, y); return; }
    if (b?.dataset.swap) { const top = slides().find(s => s.getBoundingClientRect().bottom > innerHeight * .4)?.id; after = b.dataset.swap === '1'; all = after ? drawn(d.slides) : plain; paint(); snug(); (document.getElementById(top) ?? slides()[0]).scrollIntoView(); return; }
    if (a !== 'look') root.querySelector('.pick').hidden = true;
    if (a === 'look') { const p = root.querySelector('.pick'); p.hidden = !p.hidden; }
    else if (a === 'sheet') { root.querySelector('.sheet').hidden = false; document.body.style.overflow = 'hidden'; root.querySelector('.sheet .back').focus(); }
    else if (a === 'shut') { root.querySelector('.sheet').hidden = true; document.body.style.overflow = ''; }
    else if (a === 'present') present(true);
    else if (a === 'share') {
      const url = location.href.split('#')[0];
      if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: document.title, url }).catch(() => {});
      else { await navigator.clipboard?.writeText(url).catch(() => {}); toast('Link copied'); }
    } else if (root.classList.contains('present') && !e.target.closest('a')) go(at + (e.clientX < innerWidth * .3 ? -1 : 1));
  });
  addEventListener('keydown', e => {
    const sheet = root.querySelector('.sheet');
    if (e.key === 'Escape') { if (!sheet.hidden) { sheet.hidden = true; document.body.style.overflow = ''; } else if (root.classList.contains('present')) present(false); return; }
    if (!root.classList.contains('present')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(at + 1); } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(at - 1); }
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('present')) present(false); });
  addEventListener('resize', () => { snug(); if (root.classList.contains('present')) mark(); });
  paint(); snug(); scrollTo(0, 0);
}
export function toast(t) { document.querySelector('.toast')?.remove(); const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status'); n.textContent = t; document.body.append(n); setTimeout(() => n.remove(), 2600); }
