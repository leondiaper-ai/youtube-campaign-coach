import Link from 'next/link';
import { TEAMS, TEAM_SLUGS, teamUrl } from '@/lib/teams';
import { MARKETS } from '@/lib/market';
import { listEntries } from '@/lib/teamWatcherStore';
import { listPinned } from '@/lib/campaignStore';
import { getArtistsForMarket } from '@/lib/marketScope';
import { AppHeader, PageTitle } from '@/components/ui/AppHeader';
import { glow } from '@/components/ui/glows';
import '@/components/board.css';
import '@/components/briefing.css';

/* ═══════════════════════════════════════════════════════════════════════
   WORKSPACES

   Every regional board in one place, because the links were living in
   whatever message they were last sent in. This is the index: who has a
   board, how much is on it, and the three destinations each team uses.

   ── WHY THIS PAGE IS SENSITIVE ──────────────────────────────────────
   Each board is protected by an unguessable link rather than a login,
   and this page prints every one of those links together. That makes it
   the single most valuable URL in the product: whoever opens it can open
   every team's board.

   The app has no auth to put in front of it, so the mitigations are:
   noindex (below), and not linking it from anything public. If real
   access control ever arrives, this is the first page that needs it —
   and this comment is here so nobody later assumes it already has it.
   ═══════════════════════════════════════════════════════════════════════ */

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Workspaces — YouTube Campaign System',
  description: 'Every regional board, and what is on it.',
  robots: { index: false, follow: false },
};

const Counts = ({ channels, priority }: { channels: number; priority: number }) => (
  <dl className="figs sm"><div><dt>Channels</dt><dd>{channels}</dd></div><div><dt>Priorities</dt><dd>{priority}</dd></div></dl>
);

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ market?: string }> }) {
  const query = await searchParams;
  const currentMarket = query.market && MARKETS[query.market] ? query.market : 'uk';
  const marketSuffix = `?market=${currentMarket}`;
  /* The UK is not a team board — it has no entries store and no token. It
     is the default market, which is why an untagged artist lands there and
     why this view sees everything. Shown first and shown differently,
     because presenting it as a fourth region would misdescribe it. */
  const ukRoster = await getArtistsForMarket('uk');
  const ukPinned = await listPinned('uk');

  const teams = await Promise.all(
    TEAM_SLUGS.map(async (slug) => {
      const team = TEAMS[slug];
      const market = Object.values(MARKETS).find((m) => m.teamSlug === slug) ?? null;
      const entries = await listEntries(slug);
      /* ── COUNT THE SAME PINS THE BOARD COUNTS ────────────────────────
         This read listPinned(market.id), which is the market-level pinned
         CAMPAIGN list in campaignStore — a different store from the one the
         team board uses. The board's Priority tab counts team entries
         carrying a pinnedAt, and the Track channel button writes there, so
         the two numbers drifted apart: Australia showed 1 here and
         Priority (5) on its own board.

         `entries` is already loaded a line above, so counting from it is
         both correct and one KV read cheaper. */
      const pinnedCount = entries.filter((e) => e.pinnedAt != null).length;
      const lastTouched = entries.reduce<string | null>(
        (latest, e) => (!latest || e.updatedAt > latest ? e.updatedAt : latest),
        null,
      );
      return { team, market, count: entries.length, pinned: pinnedCount, lastTouched };
    }),
  );

  return (
    <main className="min-h-screen bg-paper text-ink">
      <AppHeader
        nav={[
          { href: `/growth${marketSuffix}`, label: 'Channel Health' },
          { href: `/campaigns${marketSuffix}`, label: 'Active Campaigns' },
          { href: `/coach${marketSuffix}`, label: 'Coach' },
          { href: `/teams${marketSuffix}`, label: 'Workspaces' },
          { href: `/resources${marketSuffix}`, label: 'Resources' },
        ]}
        workspace={MARKETS[currentMarket].orgName}
      />

      <div className="max-w-[1180px] mx-auto px-6">
        <PageTitle title="Workspaces" lede="Every territory has its own board. An artist added on any of them is checked every night." />
        <div className="ways">
          {/* The UK isn't a team board: it's where an artist with no territory lands, and it sees everyone. */}
          <Link href="/growth" className="way night" style={glow(0)}>
            <h3 className="bigtype">United Kingdom</h3>
            <p>Sees every artist, from every territory.</p>
            <div className="foot"><Counts channels={ukRoster.length} priority={ukPinned.length} /><span className="go">Open</span></div>
          </Link>
          {teams.map(({ team, market, count, pinned, lastTouched }, i) => (
            // The link carries the team's key, so opening it here is the same as being sent it.
            <a key={team.slug} href={teamUrl(team)} className="way night" style={glow(i + 1)}>
              <h3 className="bigtype">{market?.name ?? team.name.replace(/ — Campaign Board$/, '')}</h3>
              <p>{count === 0 ? 'Nobody added yet.' : lastTouched ? `Last changed ${new Date(lastTouched).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : ''}
                {!market && ' No territory is set, so its plans and briefings open the UK ones.'}</p>
              <div className="foot"><Counts channels={count} priority={pinned} /><span className="go">Open</span></div>
            </a>
          ))}
        </div>

        <p className="mt-8 mb-0 pb-14 text-[14px] text-[#5d574e] max-w-[64ch]">
          <b className="text-ink">Before you share this page:</b> each board opens with a private link and no password. Anyone who has the link can open that board and pass it on. We can change a link at any time, which switches off the old one.
        </p>
      </div>
    </main>
  );
}

