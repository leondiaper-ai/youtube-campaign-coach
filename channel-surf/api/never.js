/**
 * "come play here" (was "never played here") asks for its data here, and this passes it on to the data site. Only these five things, and only to read them.
 * The keys, the saved copies and the daily limits all live with the data routes.
 */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf/', WHAT = new Set(['come', 'live', 'google', 'faces', 'feel']);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { what, c, go, pool } = req.query;
  if (req.method !== 'GET' || !WHAT.has(what)) return res.status(404).json({ error: 'missing' });
  const q = new URLSearchParams();
  if (typeof c === 'string') q.set('c', c.slice(0, 60));
  if (go === '1') q.set('go', '1');
  if (pool === '1') q.set('pool', '1');
  const visitor = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  try {
    const r = await fetch(`${SOURCE}${what}?${q}`, { headers: { 'x-surf-visitor': visitor }, signal: AbortSignal.timeout(115000) });
    const body = await r.json();
    if (r.ok && (what === 'faces' || what === 'live' || what === 'feel' || pool === '1')) res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(r.status).json(body);
  } catch {
    res.status(502).json({ error: 'broke' });
  }
};
