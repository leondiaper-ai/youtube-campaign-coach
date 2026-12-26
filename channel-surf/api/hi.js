/**
 * Where "say hi" goes. The address is a setting on Vercel (CONTACT_EMAIL), not in the code, because this repository is public
 * and robots collect addresses from pages.
 */
module.exports = (req, res) => {
  const to = process.env.CONTACT_EMAIL;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.status(to ? 200 : 503).json(to ? { to } : { error: 'off' });
};
