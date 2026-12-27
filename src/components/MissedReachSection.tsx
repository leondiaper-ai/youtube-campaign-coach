'use client';

import { useState } from 'react';
import MissedReachCard, { type MissedReachVideo } from './MissedReachCard';

type Props = {
  priorityCards: MissedReachVideo[];
  secondaryCards: MissedReachVideo[];
  remainingCards: MissedReachVideo[];
  /** Something three or more videos don't seem to have. */
  structuralGaps: { name: string; count: number }[];
};

/** Older videos with a version we can't find. A list for later: it never competes with the one next move at the top. */
export default function MissedReachSection({ priorityCards, secondaryCards, remainingCards, structuralGaps }: Props) {
  const [open, setOpen] = useState(false);
  const cards = [...priorityCards, ...secondaryCards, ...remainingCards];
  // What YouTube tells us about captions isn't sure enough to put in a headline.
  const gap = structuralGaps.find(g => !/caption/i.test(g.name));
  const some = cards.length === 1 ? '1 video has' : `${cards.length} videos have`;

  return <section className="mt-12">
    <h2 className="bigtype m-0 text-[clamp(1.8rem,3.6vw,2.4rem)] leading-[.95]">When there’s time</h2>
    <p className="m-0 mt-2 max-w-[52ch] text-[16px] leading-snug">
      {gap ? `We can’t find a ${gap.name.toLowerCase().replace('visualizer', 'visualiser')} for ${gap.count} of the videos here.` : `${some} something we can’t find or check yet.`} None of it is urgent.
    </p>
    <button type="button" className="btn mt-4" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the videos' : `See the ${cards.length === 1 ? 'video' : `${cards.length} videos`}`}</button>
    {open && <div className="mt-5 space-y-2.5">{cards.map(v => <MissedReachCard key={v.id} video={v} />)}</div>}
  </section>;
}
