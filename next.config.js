/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {remotePatterns: [{protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**'}]},
  // Files these two read as they run, which a build wouldn't otherwise bring along.
  outputFileTracingIncludes: {
    '/api/deep-dive/page': ['./public/deep-dive/index.html'],
    '/api/deep-dive/card': ['./src/lib/deepdive/fonts/BricolageGrotesque-Bold.ttf'],
  },
  async headers() {
    // Out of Google on every address, decks and files included, without touching a deck. Links still show a preview when they're shared.
    return [{ source: '/:path*', headers: [
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }];
  },
  async redirects() {
    return [{ source: '/vaccines/station', destination: '/vaccines#station', permanent: false },
      // Channel Surf has its own site, built from /channel-surf.
      { source: '/surf', destination: 'https://channel-surf.vercel.app/', permanent: false }];
  },
  async rewrites() {
    return [
      // Self-serve deep dives: the questions, and each finished one at its own link.
      { source: '/deep-dive', destination: '/deep-dive/index.html' },
      // The same page, with the artist's name and picture on it for when it's shared.
      { source: '/deep-dive/:id([a-z0-9]+-[0-9a-f]{10})', destination: '/api/deep-dive/page?id=:id' },
      { source: '/deep-dive/:id([a-z0-9]+-[0-9a-f]{10})/card.jpg', destination: '/api/deep-dive/card?id=:id' },
      { source: '/fan-health', destination: '/fan-health/index.html' },
      // The Amyl signing deck is a self-contained static file in /public.
      // This rewrite gives it a clean shareable URL (/amyl) instead of /amyl/index.html.
      { source: '/amyl', destination: '/amyl/index.html' },
      { source: '/kol',  destination: '/kol/index.html' },
      { source: '/kol/post-album', destination: '/kol-post/index.html' },
      { source: '/chvrches', destination: '/chvrches/index.html' },
      { source: '/vaccines', destination: '/vaccines/index.html' },
      // Everything But The Girl — artist-facing deep dive, Blue Reservoir (Nov 2026).
      { source: '/ebtg', destination: '/ebtg/index.html' },
      { source: '/mwc', destination: '/mwc/index.html' },
      { source: '/nickelback', destination: '/nickelback/index.html' },
      { source: '/ktrap', destination: '/ktrap/index.html' },
      { source: '/palaye', destination: '/palaye/index.html' },
      { source: '/idles', destination: '/idles/index.html' },
      // Living Deep Dive experiment. A DUPLICATE of the Amyl deck — /amyl
      // is already shared with management and must stay byte-identical.
      { source: '/amyl-live', destination: '/amyl-live/index.html' },
      // Subtraction pass on the workspace. Kept alongside /amyl-live
      // rather than replacing it, so the two can be compared directly.
      { source: '/ws', destination: '/ws/index.html' },
      // The living deep dive: the decks' visual language, kept current by
      // Watcher and Grok. Sits alongside /ws and /amyl-live for comparison.
      { source: '/deck', destination: '/deck/index.html' },
      // The synthesis: live cockpit above, the existing K-Trap deep dive
      // below (embedded verbatim from /ktrap, not rebuilt).
      { source: '/ktrap-live', destination: '/ktrap-live/index.html' },
      // Create Music Group × YouTube: exploratory review of public channel data.
      { source: '/cmg-youtube', destination: '/cmg-youtube/index.html' },
      { source: '/sidepiece-can-i-ride', destination: '/sidepiece-can-i-ride/index.html' },
      // Defected Records × YouTube: label channel review, October 2026.
      { source: '/defected', destination: '/defected/index.html' },
      // Oden & Fatzo × YouTube: the Somehow It Flies album campaign deep dive.
      { source: '/odenfatzo', destination: '/odenfatzo/index.html' },
      // Insomniac × YouTube: channel review for the business review, October 2026.
      { source: '/insomniac', destination: '/insomniac/index.html' },
      { source: '/stevenwilson', destination: '/stevenwilson/index.html' },
      { source: '/tomasmith', destination: '/tomasmith/index.html' },
      { source: '/flightfacilities', destination: '/flightfacilities/index.html' },
      // YouTube: observations and ideas for the OKR discussion (internal, review version).
      { source: '/okr', destination: '/okr/index.html' },
    ];
  },
};
module.exports = nextConfig;
