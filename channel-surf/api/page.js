/** The front page with one artist's name and picture on it, for the robots that make link previews. See middleware.js. */
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { artist } = require('./_artist');

const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const dress = (html, a, host) => {
  const put = (what, value) => { html = html.replace(new RegExp(`(<meta (?:property|name)="${what}" content=")[^"]*`), (_, start) => start + esc(value)); };
  const says = `flip through ${a.name}’s youtube channel like it’s a telly. ${a.year ? `go all the way back to ${a.year}.` : 'with sound.'}`, q = encodeURIComponent(a.at);
  put('og:title', `${a.name} on channel surf`);
  put('description', says);
  put('og:description', says);
  put('og:url', `https://${host}/?c=${q}`);
  put('og:image', `https://${host}/api/card?c=${q}`);
  put('og:image:alt', `${a.name} on an old red telly`);
  return html.replace(/<title>[^<]*/, `<title>${esc(a.name)} on channel surf`.replace(/\$/g, '$$$$'));
};

module.exports = async (req, res) => {
  const html = readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const a = await artist(typeof req.query.c === 'string' ? req.query.c.slice(0, 200) : '');
  const host = process.env.VERCEL_ENV === 'production' ? 'channel-surf.vercel.app' : req.headers.host;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', a ? 'public, max-age=0, s-maxage=600' : 'no-store');
  res.status(200).send(a ? dress(html, a, host) : html);
};
module.exports.dress = dress;
