/**
 * Passes a lookup to the data route and returns the answer, so the page only ever talks to its own address.
 * The YouTube key, the cache and the daily limits all live with the data route.
 */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf';

module.exports = async (req, res) => {
  const c = typeof req.query.c === 'string' ? req.query.c.slice(0, 200) : '';
  const visitor = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  try {
    const r = await fetch(`${SOURCE}?c=${encodeURIComponent(c)}`, { headers: { 'x-surf-visitor': visitor }, signal: AbortSignal.timeout(55000) });
    const body = await r.json();
    res.setHeader('Cache-Control', r.ok ? 'public, max-age=600' : 'no-store');
    res.status(r.status).json(body);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'broke' });
  }
};
