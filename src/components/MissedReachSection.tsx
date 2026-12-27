import MoreRow from './artist/MoreRow';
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
  const cards = [...priorityCards, ...secondaryCards, ...remainingCards];
  // What YouTube tells us about captions isn't sure enough to put in a headline.
  const gap = structuralGaps.find(g => !/caption/i.test(g.name));
  const some = cards.length === 1 ? '1 video has' : `${cards.length} videos have`;

  return <MoreRow name="When there’s time" says={gap ? `We can’t find a ${gap.name.toLowerCase().replace('visualizer', 'visualiser')} for ${gap.count} of the videos here` : `${some} something we can’t find or check yet`}>
    <div className="space-y-2.5">{cards.map(v => <MissedReachCard key={v.id} video={v} />)}</div>
  </MoreRow>;
}
