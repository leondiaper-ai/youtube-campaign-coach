'use client';

/* Priority Campaigns: the page we send to YouTube each week. What's coming, what we're backing, what's working. */

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { AppHeader, PageTitle } from './ui/AppHeader';
import { SectionHead } from './ui';
import { pulseNav } from './PulseNav';
import { daysUntilBriefingDate } from '@/lib/briefingDates';
import { ago, compact, count, inDays, madeLately, releaseKind, signed } from '@/lib/briefingWords';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import './board.css';
import './briefing.css';

type Video = { id: string; title: string; viewCount: number; durationSec: number; thumbnail: string; daysAgo: number };
type Channel = {
  slug: string; name: string; subs: number | null; views7d: number | null; subs7d: number | null;
  uploads30d: number; shorts30d: number; longform30d: number; lastUploadDaysAgo: number | null; thumbnail: string | null;
};
type Campaign = {
  channel: Channel; heroImage: string; look?: CampaignLook | null;
  nowLabel: string; nowDetail: string; nextLabel: string; nextDate: string | null; afterLabel: string; afterDate: string | null;
  channelUrl: string | null; coachPlanSlug: string | null; recentVideos: Video[]; tier: 1 | 2 | 3;
};
type Moment = { artist: string; moment: string; date: string | null; eventType: string; coachPlanSlug: string | null; channelUrl: string | null };
type Watching = { id: string; title: string; artistName: string; thumbnail: string; viewCount: number; daysAgo: number; durationSec: number };
type Briefing = {
  weekRange: string;
  market?: { id: string; name: string; orgName: string };
  readiness?: { artistCount: number; campaignCount: number; planCount: number; nextStep: string };
  focusCampaigns: Campaign[]; upcomingMoments: Moment[]; topShorts: Video[]; momentsWatching: Watching[];
};

const watch = (v: { id: string; durationSec: number }) => v.durationSec <= 62 ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
const away = { target: '_blank', rel: 'noopener noreferrer' };
const lit = (look?: CampaignLook | null) => look ? { '--lit': look.lit, '--lift': look.lift } as CSSProperties : undefined;
/* Thumbnails arrive letterboxed at 4:3. This size isn't. */
const wide = (url: string) => url.replace(/\/(hq|mq|sd)?default\.jpg/, '/mqdefault.jpg');

/** People outside the team open these, so a plan is always the YouTube version: nothing to edit, no Ask box and none of our notes. */
const planHref = (slug: string, market: string) => `/coach/${slug}?share=youtube${market === 'uk' ? '' : `&market=${market}`}`;
function whereTo(c: { coachPlanSlug: string | null; channelUrl: string | null }, market: string) {
  if (c.coachPlanSlug) return { href: planHref(c.coachPlanSlug, market), label: 'See the plan', props: {} };
  return c.channelUrl ? { href: c.channelUrl, label: 'Open on YouTube', props: away } : null;
}
const nextUp = (c: Campaign) => {
  for (const [title, date] of [[c.nextLabel, c.nextDate], [c.afterLabel, c.afterDate]] as const) {
    const days = daysUntilBriefingDate(date);
    if (date && days != null && days >= 0) return { title, date: date.replace(/ 20\d\d$/, ''), days };
  }
  return null;
};

function Out({ m, market }: { m: Moment; market: string }) {
  const to = whereTo(m, market), kind = releaseKind(m.moment, m.eventType);
  const inner = <><div><b>{m.artist}</b><span>{m.moment}</span></div>{kind && kind !== m.moment && <em>{kind}</em>}</>;
  return to ? <a href={to.href} {...to.props}>{inner}</a> : <div>{inner}</div>;
}

function Dates({ groups, market }: { groups: [string, Moment[]][]; market: string }) {
  return (
    <ol className="dates">
      {groups.map(([date, out]) => {
        const at = new Date(`${date}T00:00:00`), days = Math.round((at.getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5);
        return (
          <li key={date} className={out.length >= 3 ? 'big' : undefined}>
            <div className="when">
              <time dateTime={date} className="bigtype">{at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</time>
              <small>{inDays(days)}</small>
            </div>
            <div className="outs">{out.map((m, i) => <Out key={i} m={m} market={market} />)}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Featured({ c, market }: { c: Campaign; market: string }) {
  const next = nextUp(c), to = whereTo(c, market), made = madeLately(c.channel.shorts30d, c.channel.longform30d), { subs, views7d, subs7d } = c.channel;
  const figures = [
    subs != null && [compact(subs), 'Subscribers'],
    views7d != null && views7d > 0 && [compact(views7d), 'Views this week'],
    subs7d != null && subs7d > 0 && [signed(subs7d), 'Subscribers this week'],
  ].filter(Boolean) as [string, string][];
  return (
    <article className="cmp" style={lit(c.look)}>
      <div className="theirs night">
        <h3 className="bigtype name">{c.channel.name}</h3>
        {next ? <p className="next"><b className="bigtype">{next.date}</b>{next.title} <span className="text-[#d6cfc0]">{inDays(next.days)}</span></p>
          : made && <p className="what">{made}</p>}
        <dl className="figs" style={{ '--n': figures.length } as CSSProperties}>
          {figures.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {c.channel.thumbnail && <span className="door" aria-hidden="true">
          <svg viewBox="0 0 200 150" strokeWidth="8">{[60, 76, 92].map(r => <path key={r} d={`M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150`} />)}</svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.channel.thumbnail.replace(/=[^=/]*$/, '=s400')} alt="" loading="lazy" referrerPolicy="no-referrer" />
        </span>}
      </div>
      <div className="under">
        {next && made && <h4>{made}</h4>}
        <Trio videos={c.recentVideos.slice(0, 3).map(v => ({ ...v, views: v.viewCount }))} />
        {to && <div className="btns"><a className="btn solid" href={to.href} {...to.props}>{to.label}</a>{c.coachPlanSlug && c.channelUrl && <a className="btn" href={c.channelUrl} {...away}>Open on YouTube</a>}</div>}
      </div>
    </article>
  );
}

export function Trio({ videos }: { videos: { id: string; title: string; views: number; daysAgo: number; durationSec?: number; isShort?: boolean; by?: string }[] }) {
  if (!videos.length) return null;
  return (
    <div className="trio">
      {videos.map(v => {
        const short = v.isShort ?? (v.durationSec ?? 999) <= 62;
        return (
          <a key={v.id} href={watch({ id: v.id, durationSec: short ? 1 : 999 })} {...away}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
            <div className="min-w-0"><b>{v.title}</b><span>{v.by ? <><bdi>{v.by}</bdi>, </> : ''}{compact(v.views)} views{short ? ', Short' : ''}, {ago(v.daysAgo)}</span></div>
          </a>
        );
      })}
    </div>
  );
}

export function PulseFoot({ name }: { name: string }) {
  return <footer className="border-t border-black/10 mt-16 py-8 text-[14px] text-[#5d574e]">Prepared by {name}. Figures come from YouTube and update through the week.</footer>;
}

export default function PartnerBriefing({ showPulseNav = false, market = 'uk' }: { showPulseNav?: boolean; market?: string } = {}) {
  const pathname = usePathname();
  const [data, setData] = useState<Briefing | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(true);

  /* force rebuilds it on the server, so a date changed in a plan shows without waiting. */
  const load = useCallback(async (force: boolean) => {
    setBusy(true); setFailed(false);
    try {
      const res = await fetch(`/api/partner-briefing?${new URLSearchParams({ market, ...(force ? { refresh: '1' } : {}) })}`, { cache: 'no-store' });
      const next = await res.json();
      if (!res.ok || next?.error) throw new Error('not loaded');
      setData(next);
    } catch { setFailed(true); } finally { setBusy(false); }
  }, [market]);
  useEffect(() => { void load(new URLSearchParams(window.location.search).get('refresh') === '1'); }, [load]);

  const here = data?.market?.id ?? market, name = data?.market?.orgName ?? 'Virgin Music Group';
  const page = (title: string, lede: string, children: ReactNode, inBand?: ReactNode) => (
    <main className="min-h-screen bg-paper text-ink overflow-x-clip">
      <AppHeader hideAutoLabels workspace={data?.market?.orgName} nav={showPulseNav ? pulseNav(here, pathname) : []}
        actions={data ? <button type="button" onClick={() => void load(true)} disabled={busy} className="px-4 text-[14px] font-bold">{busy ? 'Updating' : 'Update'}</button> : undefined} />
      <div className="max-w-[1180px] mx-auto px-6">
        <div className={inBand ? 'titled' : undefined}><PageTitle title={title} lede={lede} /></div>
        {inBand && <div className="band night pb-10 mb-10">{inBand}</div>}
        {children}
      </div>
    </main>
  );

  if (!data) return page('Priority campaigns', busy ? 'Getting this week’s campaigns.' : 'This didn’t load.',
    busy ? null : <button type="button" className="btn solid" onClick={() => void load(false)}>Try again</button>);

  /* Nothing pinned yet: say how the page gets made, so it doesn't look broken. */
  if (data.readiness?.campaignCount === 0) return page('Priority campaigns', 'There are no campaigns here yet. Add artists and their dates, and this page builds itself every week.', <>
    <dl className="figs max-w-[420px]" style={{ '--n': 2 } as CSSProperties}>
      <div><dt>Artists added</dt><dd>{data.readiness.artistCount}</dd></div><div><dt>Campaigns planned</dt><dd>{data.readiness.planCount}</dd></div>
    </dl>
    <p className="mt-6 text-[17px] font-semibold max-w-[46ch]">{data.readiness.nextStep}</p>
    <div className="btns mt-6 pb-16"><a className="btn solid" href={`/coach?market=${here}`}>Add the first campaign</a><a className="btn" href={`/campaigns?market=${here}`}>Choose artists</a></div>
  </>);

  const byDate = new Map<string, Moment[]>();
  const today = new Date().setHours(0, 0, 0, 0);
  for (const m of [...data.upcomingMoments].filter(m => m.date && new Date(`${m.date}T00:00:00`).getTime() >= today).sort((a, b) => a.date!.localeCompare(b.date!)))
    byDate.set(m.date!, [...(byDate.get(m.date!) ?? []), m]);
  const dates = Array.from(byDate), soon = dates.slice(0, 5), later = dates.slice(5);
  const tier = (n: number) => data.focusCampaigns.filter(c => c.tier === n);
  const [featured, active, rest] = [tier(1), tier(2), tier(3)];
  const section = 'mt-[clamp(44px,6vw,72px)]';

  return page('Priority campaigns', `The releases we’re backing on YouTube, and where support would help most. ${data.weekRange}.`, <>
    {failed && <p role="alert" className="mb-6 text-[15px] font-semibold">That didn’t update. This is the last version we had.</p>}

    {dates.length > 0 && <section>
      <SectionHead title="Coming up" />
      <Dates groups={soon} market={here} />
      {later.length > 0 && <details className="later"><summary className="btn">Show {count(later.length, 'more date')}</summary><Dates groups={later} market={here} /></details>}
    </section>}

    {featured.length > 0 && <section className={section}>
      <SectionHead title="Our top priorities" />
      <div className="cards">{featured.map(c => <Featured key={c.channel.slug} c={c} market={here} />)}</div>
    </section>}

    {active.length > 0 && <section className={section}>
      <SectionHead title="Also active" />
      <div className="tiles">{active.map(c => {
        const next = nextUp(c), to = whereTo(c, here), Tag = to ? 'a' : 'div';
        return (
          <Tag key={c.channel.slug} {...(to ? { href: to.href, ...to.props } : {})} style={lit(c.look)}>
            <span className="pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={wide(c.heroImage)} alt="" loading="lazy" referrerPolicy="no-referrer" /><strong className="bigtype">{c.channel.name}</strong>
            </span>
            {next ? <><b>{next.date}</b><small>{next.title}</small></> : <><b>{count(c.channel.uploads30d, 'upload')} in 30 days</b><small>Latest: {c.nowLabel}</small></>}
          </Tag>
        );
      })}</div>
    </section>}

    {rest.length > 0 && <section className={section}>
      <SectionHead title="Everyone else" />
      <ul className="lines">{rest.map(c => {
        const next = nextUp(c), to = whereTo(c, here), Tag = to ? 'a' : 'div';
        const quiet = !c.recentVideos.length && c.channel.lastUploadDaysAgo != null;
        return (
          <li key={c.channel.slug}><Tag {...(to ? { href: to.href, ...to.props } : {})}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.channel.thumbnail ? <img src={c.channel.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i aria-hidden="true" />}
            <span className="min-w-0"><b>{c.channel.name}</b><span>{quiet ? `Last upload ${ago(c.channel.lastUploadDaysAgo!)}` : c.nowLabel}</span></span>
            {next && <em>{next.date}</em>}
          </Tag></li>
        );
      })}</ul>
    </section>}

    {data.momentsWatching?.length > 0 && <section className={section}>
      <SectionHead title="Videos doing well" />
      <Trio videos={data.momentsWatching.slice(0, 6).map(m => ({ ...m, views: m.viewCount, by: m.artistName }))} />
    </section>}
    <PulseFoot name={name} />
  </>, data.topShorts.length > 0 ? <>
    <h2 className="bigtype m-0 mb-4 text-[clamp(1.7rem,3vw,2.2rem)] leading-[.95]">This week’s Shorts</h2>
    <ul className="shorts-row">{data.topShorts.slice(0, 6).map(v => (
      <li key={v.id}><a href={watch(v)} {...away} title={v.title}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={v.thumbnail} alt={v.title} loading="lazy" /><span className="bigtype">{compact(v.viewCount)}<small>views</small></span>
      </a></li>
    ))}</ul>
  </> : undefined);
}
