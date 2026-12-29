/** The picture that comes up when someone shares a link to one artist: their channel picture on the old red telly, and their name. */
const path = require('node:path');
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { artist } = require('./_artist');

GlobalFonts.registerFromPath(path.join(__dirname, '_bricolage.ttf'), 'Surf');
const INK = '#111', CREAM = '#f6efe0', RED = '#ff3b2f', LIME = '#c9f53a', NARROW = .78;

const draw = async a => {
  const cv = createCanvas(1200, 630), x = cv.getContext('2d');
  const box = (X, Y, w, h, r, fill) => { x.fillStyle = fill; x.beginPath(); x.roundRect(X, Y, w, h, r); x.fill(); };
  // The site's lettering is a narrow cut. This squeezes the ordinary one to match, and thickens it a touch.
  const font = n => { x.font = `${n}px Surf`; x.letterSpacing = `${-n * .03}px`; };
  const wide = (t, n) => { font(n); return x.measureText(t).width * NARROW; };
  const write = (t, X, Y, n, fill) => { font(n); x.save(); x.translate(X, Y); x.scale(NARROW, 1); x.fillStyle = x.strokeStyle = fill; x.lineJoin = 'round'; x.lineWidth = n * .02; x.fillText(t, 0, 0); x.strokeText(t, 0, 0); x.restore(); };

  x.fillStyle = INK; x.fillRect(0, 0, 1200, 630);
  // The telly.
  x.strokeStyle = RED; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(218, 38); x.lineTo(272, 98); x.lineTo(326, 38); x.stroke();
  x.fillStyle = RED; [[122, 14], [394, -14]].forEach(([X, lean]) => { x.beginPath(); x.moveTo(X, 555); x.lineTo(X + 28, 555); x.lineTo(X + 28 + lean / 2, 592); x.lineTo(X + lean / 2, 592); x.fill(); });
  box(72, 92, 400, 474, 52, RED);
  box(96, 116, 352, 352, 26, CREAM);
  const face = a.avatar ? await loadImage(Buffer.from(a.avatar.split(',')[1], 'base64')).catch(() => null) : null;
  if (face) { x.save(); x.beginPath(); x.roundRect(96, 116, 352, 352, 26); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(face, 96, 116, 352, 352); x.restore(); }
  x.fillStyle = INK; x.beginPath(); x.arc(146, 517, 28, 0, 7); x.fill();
  x.strokeStyle = CREAM; x.lineWidth = 5; x.beginPath(); x.moveTo(149, 514); x.lineTo(161, 502); x.stroke();
  write('channel surf', 194, 529, 38, INK);

  // Their name, as big as it goes: every way of splitting it over one to three lines, and the one that comes out largest.
  const words = a.show.split(/\s+/), W = 620, ways = [];
  const split = (rest, lines) => { if (!rest.length) return ways.push(lines); if (lines.length < 3) for (let i = 1; i <= rest.length; i++) split(rest.slice(i), [...lines, rest.slice(0, i).join(' ')]); };
  split(words.slice(0, 9), []);
  const { lines, size } = ways.map(lines => ({ lines, size: Math.min(250, 330 / (lines.length * .95), ...lines.map(l => 100 * W / wide(l, 100))) })).sort((p, q) => q.size - p.size)[0];
  const say = ['their youtube channel,', 'on an old telly.', a.year ? `go back to ${a.year}` : ''].filter(Boolean);
  const step = size * .95, tall = lines.length * step + 34 + say.length * 54, top = (630 - tall) / 2;
  lines.forEach((l, i) => write(l, 528, top + step * (i + .78), size, CREAM));
  say.forEach((l, i) => write(l, 530, top + lines.length * step + 34 + 40 + i * 54, 50, i === 2 ? LIME : CREAM));
  // WhatsApp ignores big pictures. This comes out well under its limit.
  return cv.encode('jpeg', 88);
};

module.exports = async (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, noimageindex');
  try {
    const a = await artist(typeof req.query.c === 'string' ? req.query.c.slice(0, 200) : '');
    if (a) {
      const jpg = await draw(a);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      return res.status(200).send(jpg);
    }
  } catch (e) { console.error('card', e); }
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, '/share.jpg');
};
module.exports.draw = draw;
