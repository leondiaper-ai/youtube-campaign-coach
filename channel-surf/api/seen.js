/**
 * Counts a visit, or shows the counts to whoever holds the private link. See surf.js and numbers.html.
 * Opening that link leaves a cookie on the owner's phone, which is how their own visits are left out. Nobody else gets a cookie.
 */
const SOURCE = 'https://youtube-campaign-coach.vercel.app/api/surf/seen';

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const cookie = (/(?:^|;\s*)surf_owner=([\w-]{20,60})/.exec(req.headers.cookie || '') || [])[1];
  const typed = String(req.headers['x-surf-key'] || ''), key = /^[\w-]{20,60}$/.test(typed) ? typed : cookie || '';
  const post = req.method === 'POST';
  // Test copies of the site are not visits.
  if (post && process.env.VERCEL_ENV !== 'production') return res.status(200).json({ counted: false });
  try {
    const { site, what, from } = (post && req.body) || {};
    const r = await fetch(SOURCE, {
      method: post ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
      headers: {
        'content-type': 'application/json', 'x-surf-key': key, 'x-surf-agent': String(req.headers['user-agent'] || '').replace(/[^\x20-\x7e]/g, '').slice(0, 300),
        'x-surf-visitor': String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim(),
      },
      ...(post && { body: JSON.stringify({ site: site === 'cook' ? 'cook' : 'surf', what: String(what || '').slice(0, 30), from: String(from || '').slice(0, 12) }) }),
    });
    const body = await r.json();
    if (!post && r.ok) res.setHeader('Set-Cookie', `surf_owner=${key}; Path=/; Max-Age=34560000; HttpOnly; Secure; SameSite=Lax`);
    res.status(r.status).json(body);
  } catch {
    res.status(502).json({ error: 'broke' });
  }
};
