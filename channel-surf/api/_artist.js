/** The few things a shared link needs to know about an artist, or null, in which case the ordinary Channel Surf picture is used. */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf';
// The lettering only has these. A name in another alphabet uses the @ instead.
const CAN_DRAW = /^[\u0020-\u007e\u00a0-\u017f\u2018\u2019\u201c\u201d\u2013\u2014\u2026]+$/;

exports.artist = async c => {
  if (!c) return null;
  try {
    // One shared name for all robots, so between them they can only use a few of the day's lookups.
    const r = await fetch(`${SOURCE}?c=${encodeURIComponent(c)}`, { headers: { 'x-surf-visitor': 'link-previews' }, signal: AbortSignal.timeout(9000) });
    return r.ok ? exports.slim(await r.json()) : null;
  } catch { return null; }
};
exports.slim = d => {
  const { name, handle, id, avatar } = d.channel, at = handle || id;
  const show = [name, handle].find(n => n && CAN_DRAW.test(n));
  return show ? { name, show: show.toLowerCase(), at, avatar, year: d.first ? +d.first.at.slice(0, 4) : null } : null;
};
