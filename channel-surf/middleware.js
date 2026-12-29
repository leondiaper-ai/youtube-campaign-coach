/**
 * When someone shares a link to one artist (/?c=@name), X, WhatsApp and the like send a robot to fetch its picture.
 * Only those robots get api/page.js, which has the artist's name and picture on it. People always get the page as it is.
 * Adding &card to a link shows what the robots see.
 */
export const config = { matcher: '/' };
const ROBOTS = /twitterbot|facebookexternalhit|facebot|whatsapp|linkedinbot|slackbot|discordbot|telegrambot|redditbot|bluesky|cardyb|pinterestbot|skypeuripreview|iframely|embedly|mastodon/i;

export default function middleware(req) {
  const url = new URL(req.url), c = url.searchParams.get('c');
  if (!c || !(url.searchParams.has('card') || ROBOTS.test(req.headers.get('user-agent') || ''))) return;
  const to = new URL('/api/page', url);
  to.searchParams.set('c', c.slice(0, 200));
  return new Response(null, { headers: { 'x-middleware-rewrite': to.href } });
}
