'use client';

/* Channel Spotlight: the few channels doing best this week and what's behind it. Sent to YouTube with Priority Campaigns. */

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AppHeader, PageTitle } from './ui/AppHeader';
import { pulseNav } from './PulseNav';
import { PulseFoot } from './PartnerBriefing';
import WeeklySpotlight, { type SpotlightChannel } from './WeeklySpotlight';
import { getMarket } from '@/lib/market';

type Spotlight = { channels: SpotlightChannel[]; weekRange: string };

export default function ChannelSpotlightPage({ market = 'uk' }: { market?: string } = {}) {
  const pathname = usePathname(), name = getMarket(market)?.orgName ?? 'Virgin Music UK';
  const [data, setData] = useState<Spotlight | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    fetch(`/api/channel-spotlight?market=${market}`).then(r => r.ok ? r.json() : Promise.reject()).then(setData).catch(() => setFailed(true));
  }, [market]);
  useEffect(load, [load]);

  const lede = failed ? 'This didn’t load.' : !data ? 'Finding this week’s best channels.'
    : data.channels.length ? `The channels doing best this week, and what’s behind it. ${data.weekRange}.` : 'No channel stands out this week.';
  return (
    <main className="min-h-screen bg-paper text-ink overflow-x-clip">
      <AppHeader hideAutoLabels workspace={name} nav={pulseNav(market, pathname)} />
      <div className="max-w-[1180px] mx-auto px-6">
        <PageTitle title="Channel spotlight" lede={lede} />
        {failed && <button type="button" className="btn solid" onClick={load}>Try again</button>}
        {data && <><WeeklySpotlight channels={data.channels} /><PulseFoot name={name} /></>}
      </div>
    </main>
  );
}
