/**
 * When someone shares a link to one artist (/?c=@name), X, WhatsApp and the like send a robot to fetch its picture.
 * Only those robots get api/page.js, which has the artist's name and picture on it. People always get the page as it is.
 * Adding &card to a link shows what the robots see.
 * come play here (was never played here) has its own address, and its front page is the one in /never-played-here. vercel.json sends the old address to the new one.
 */
export const config = { matcher: '/' };
const ROBOTS = /twitterbot|facebookexternalhit|facebot|whatsapp|linkedinbot|slackbot|discordbot|telegrambot|redditbot|bluesky|cardyb|pinterestbot|skypeuripreview|iframely|embedly|mastodon/i;

export default function middleware(req) {
  const url = new URL(req.url), c = url.searchParams.get('c');
  if (url.hostname === 'comeplayhere.vercel.app') return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/never-played-here/index.html', url).href } });
  if (!c || !(url.searchParams.has('card') || ROBOTS.test(req.headers.get('user-agent') || ''))) return;
  const to = new URL('/api/page', url);
  to.searchParams.set('c', c.slice(0, 200));
  return new Response(null, { headers: { 'x-middleware-rewrite': to.href } });
}
