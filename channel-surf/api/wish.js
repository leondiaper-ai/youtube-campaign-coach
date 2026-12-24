/** Passes a fan's request, or a look at the totals, to the data route. See surf.js. */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf/wish';

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const visitor = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const headers = { 'x-surf-visitor': visitor, 'content-type': 'application/json' };
  try {
    const post = req.method === 'POST';
    const { id, ask, wish } = (post ? req.body : req.query) || {};
    const r = await fetch(post ? SOURCE : `${SOURCE}?id=${encodeURIComponent(String(id || '').slice(0, 40))}`, {
      method: post ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(15000),
      ...(post && { body: JSON.stringify({ id: String(id || '').slice(0, 40), ask: String(ask || 'wish').slice(0, 20), wish: String(wish || '').slice(0, 20) }) }),
    });
    res.status(r.status).json(await r.json());
  } catch {
    res.status(502).json({ error: 'broke' });
  }
};
