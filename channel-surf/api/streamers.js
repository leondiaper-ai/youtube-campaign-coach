/**
 * The channels in "chat, am i cooked?" (/cooked), read through the same data route as Channel Surf and cut down to what that page shows.
 * One answer is shared by everyone for half a day, so however many people play it costs at most one lookup a channel a day.
 */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf';
const WHO = ['mrbeast', 'pewdiepie', 'markrober', 'ishowspeed', 'dudeperfect', 'markiplier', 'jacksepticeye', 'dantdm', 'sidemen',
  'ksi', 'caseoh_', 'kaicenat', 'jynxzi', 'ludwig', 'pokimane', 'valkyrae', 'ninja', 'typicalgamer',
  'benazelart', 'stokestwins', 'unspeakable', 'aphmau', 'alanchikinchow', 'jordanmatter', 'salishmatter', 'moriahelizabeth',
  'likenastyaofficial', 'vladandniki', 'kidsdianashow', 'ryansworld', 'blippi', 'msrachel', 'cocomelon'];
// Channels with children in them, or made for little ones. Their numbers and their own videos, nothing else: no comments, no jokes about their thumbnails, no matching.
const YOUNG = new Set(['alanchikinchow', 'jordanmatter', 'salishmatter', 'likenastyaofficial', 'vladandniki', 'kidsdianashow', 'ryansworld', 'blippi', 'msrachel', 'cocomelon']);

// Kids play this with their parents, so titles and comments are held to that.
const RUDE = /\b(b[i*]tch\w*|a[s$]s|asses|sh[i*]t\w*|f[u*]ck\w*|damn|hell|sex\w*|daddy|tinder|women|girls?|girlfriends?|dating|naked|kiss\w*|18\+|inappropriate|drunk|drink\w*|beer|weed|slurs?|blood|dead(ly)?|kill\w*|murder\w*|suicid\w*|guns?|prison|jail|perish|disstrack|african?|asian|only ?fans|start an of|cuddler|hood|corpse|slaves?|toe)\b/i;
const UNKIND = /\b(hung|hang(ed|ing)?|heart (failure|attack)|blood pressure|pimp\w*|black|white|asian|chinese|japanese|swedish|italian|loud|short(er)?|height|tall(er)?|fat\w*|big back|chair|weight|age|old|3\d|girl|swear\w*|gunshots?|malware|country|countries|wars?|ill|adin|butt|motion|tweaking|retirement)\b/i;

const tidy = v => ({ id: v.id, title: v.title.replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s*[|│]\s*(Dude Perfect|Pokimane|@?CoComelon.*|Alan.s Univ.*)\s*$/i, '').trim(), views: v.views, dur: v.dur, embed: v.embed !== false, year: +v.at.slice(0, 4) });
const slim = d => {
  const seen = new Set(), fine = v => v && !RUDE.test(v.title) && !seen.has(v.id) && seen.add(v.id);
  const key = d.channel.handle.replace('@', '').toLowerCase(), young = YOUNG.has(key);
  return {
    key, young, id: d.channel.id, name: d.channel.name, avatar: d.channel.avatar,
    subs: d.channel.subs || 0, views: d.channel.views, uploads: d.channel.uploads, since: +d.channel.since.slice(0, 4), quiet: d.quiet,
    big: d.hits[0] ? { views: d.hits[0].views, dur: d.hits[0].dur, title: RUDE.test(d.hits[0].title) ? '' : tidy(d.hits[0]).title } : null,
    top: d.hits.filter(fine).map(tidy), shorts: (d.shorts?.top || []).filter(fine).map(tidy), first: d.first && fine(d.first) ? tidy(d.first) : null,
    // Loved by a lot of people, which is the best sign of a joke that lands.
    comments: young ? [] : d.comments.filter(c => c.likes >= 1500 && c.text.length < 130 && !RUDE.test(c.text) && !UNKIND.test(c.text)).slice(0, 4).map(c => ({ text: c.text, likes: c.likes, video: c.videoId })),
  };
};

module.exports = async (req, res) => {
  const all = await Promise.all(WHO.map(async w => {
    try {
      const r = await fetch(`${SOURCE}?c=@${w}`, { headers: { 'x-surf-visitor': 'cooked' }, signal: AbortSignal.timeout(50000) });
      return r.ok ? slim(await r.json()) : null;
    } catch { return null; }
  }));
  const list = all.filter(Boolean);
  if (list.length < 8) { res.setHeader('Cache-Control', 'no-store'); return res.status(502).json({ error: 'broke' }); }
  // If a few are missing, try again soon rather than leaving them out all day.
  res.setHeader('Cache-Control', `public, max-age=300, s-maxage=${list.length === WHO.length ? 43200 : 300}, stale-while-revalidate=86400`);
  res.status(200).json({ at: new Date().toISOString(), list });
};
module.exports.slim = slim;
