'use client';

import type { CSSProperties } from 'react';
import { compact, signed } from '@/lib/briefingWords';
import type { CampaignLook } from '@/lib/coach/campaignLook';
import { Trio } from './PartnerBriefing';
import './board.css';
import './briefing.css';

export type SpotlightVideo = { id: string; title: string; views: number; velocity: number; daysAgo: number; format: string; isShort: boolean; thumbnail?: string };
export type SpotlightChannel = {
  slug: string; name: string; subs: number | null; subs7d: number | null; views7d: number | null; uploads30d: number;
  headline: string; whatsWorking: string[]; recentVideos: SpotlightVideo[];
  currentMoment: string | null; thumbnail?: string | null; channelHandle?: string | null; look?: CampaignLook | null;
};

/** The channels in this week's spotlight, each lit in their own colour. */
export default function WeeklySpotlight({ channels }: { channels: SpotlightChannel[] }) {
  return (
    <div className="cards">
      {channels.map(c => {
        const figures = [
          c.subs != null && [compact(c.subs), 'Subscribers'],
          c.views7d != null && c.views7d > 0 && [compact(c.views7d), 'Views this week'],
          c.subs7d != null && c.subs7d > 0 && [signed(c.subs7d), 'Subscribers this week'],
        ].filter(Boolean) as [string, string][];
        const handle = c.channelHandle && `https://www.youtube.com/${c.channelHandle.startsWith('@') ? '' : '@'}${c.channelHandle}`;
        return (
          <article key={c.slug} className="cmp" style={c.look ? { '--lit': c.look.lit, '--lift': c.look.lift } as CSSProperties : undefined}>
            <div className="theirs night">
              <h2 className="bigtype m-0 text-[clamp(2.7rem,6.4vw,4.8rem)] leading-[.86] max-w-[12ch] text-balance">{c.name}</h2>
              <p className="what">{c.headline}</p>
              <dl className="figs" style={{ '--n': figures.length } as CSSProperties}>
                {figures.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              {c.thumbnail && <span className="door" aria-hidden="true">
                <svg viewBox="0 0 200 150" strokeWidth="8">{[60, 76, 92].map(r => <path key={r} d={`M${100 - r} 150V96a${r} ${r} 0 0 1 ${2 * r} 0V150`} />)}</svg>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.thumbnail.replace(/=[^=/]*$/, '=s400')} alt="" loading="lazy" referrerPolicy="no-referrer" />
              </span>}
            </div>
            <div className="under">
              {c.whatsWorking.length > 0 && <><h3 className="m-0 mb-3 text-[15px] font-bold">What’s working</h3><ul className="working">{c.whatsWorking.map(line => <li key={line}>{line}</li>)}</ul></>}
              <Trio videos={c.recentVideos.slice(0, 3)} />
              {c.currentMoment && <p className="mt-6 mb-0 text-[16px]"><b>Coming up:</b> {c.currentMoment.replace(' — ', ', ')}</p>}
              {handle && <div className="btns"><a className="btn solid" href={handle} target="_blank" rel="noopener noreferrer">Open on YouTube</a></div>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
