import type { CampaignSignal } from './youtubeGrowthOS';

/** The short lines on a campaign card. Each one has to sit beside the verdict without arguing with it. */
export type CardFacts = { campaignSignal: CampaignSignal; subs7Delta: number | null; views7Shown: boolean; stale: boolean; lastKnownGoodDaysAgo?: number | null; hasLastKnownGood: boolean; limited: boolean };

/** What the week shows. Nothing when all we know is that YouTube's rounding hides the subscriber change. */
export function weekLine(c: CardFacts): string {
  if (c.campaignSignal === 'STRONG_MOMENTUM') return 'Views and subscribers are both growing.';
  if (c.campaignSignal === 'CONVERTING') return 'Views are turning into subscribers.';
  if (c.campaignSignal === 'WEAK_CONVERSION') return 'Lots of views, but few new subscribers.';
  if (c.campaignSignal === 'UNDERFED') return 'People are watching, but there’s not much new.';
  if (c.campaignSignal === 'NEEDS_SUPPORT' && c.subs7Delta != null && c.subs7Delta < 0) return 'It lost a few subscribers this week.';
  return '';
}

/** Said only when a figure above it is missing or old. */
export function freshLine(c: CardFacts): string {
  if (c.stale) {
    if (!c.hasLastKnownGood) return 'YouTube is slow updating views for this channel.';
    if (c.lastKnownGoodDaysAgo === 0) return c.views7Shown ? '' : 'This week’s views aren’t in yet.';
    return `YouTube is slow updating views. Last confirmed ${c.lastKnownGoodDaysAgo === 1 ? 'yesterday' : `${c.lastKnownGoodDaysAgo ?? 'a few'} days ago`}.`;
  }
  return c.limited ? 'We’ve only just started following this channel, so weekly changes are still filling in.' : '';
}

const HELD: Record<string, string> = {
  CADENCE_GAP: 'not enough is going up', CONVERSION_GAP: 'views aren’t turning into subscribers yet', AUDIENCE_CONNECTION_GAP: 'views aren’t turning into subscribers yet',
  FORMAT_GAP: 'too few kinds of video', MOMENTUM_GAP: 'views have gone flat', ASSET_GAP: 'the videos aren’t ready', CAMPAIGN_ALIGNMENT_GAP: 'the uploads aren’t about the release',
};
const GROWING: CampaignSignal[] = ['STRONG_MOMENTUM', 'CONVERTING'];

/** The one thing holding back two or more campaigns in a group. A campaign that's gaining subscribers is never listed as failing to. */
export function heldBack(cards: { name: string; blocker: string; campaignSignal: CampaignSignal }[]): string | null {
  const groups: Record<string, string[]> = {};
  for (const c of cards) {
    const why = HELD[c.blocker];
    if (!why || (/subscribers/.test(why) && GROWING.includes(c.campaignSignal))) continue;
    (groups[why] ??= []).push(c.name);
  }
  const [why, names] = Object.entries(groups).sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  return why && names && names.length >= 2 ? `Holding a few back: ${why}. ${names.join(', ')}.` : null;
}
