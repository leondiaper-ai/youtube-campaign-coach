import type { CoachStatus, LaunchComparison } from './status';

export type UploadRef = {
  id: string;
  title: string;
  publishedAt: string;
  views: number | null;
  shape: 'long' | 'short';
  format: string;
};

export type Phase = 'warm-up' | 'release' | 'follow-up' | 'between';

export function releasePhase(date: string, anchor: string): Exclude<Phase, 'between'> {
  return date < anchor ? 'warm-up' : date === anchor ? 'release' : 'follow-up';
}
export const PHASE_LABEL: Record<Phase, string> = {
  'warm-up': 'Warm-up',
  release: 'Release',
  'follow-up': 'Follow-up',
  between: 'Between releases',
};

export type SlotState = 'published' | 'overdue' | 'due' | 'future' | 'unverified' | 'not-applicable' | 'planned' | 'done';
export const SLOT_LABEL: Record<SlotState, string> = {
  published: 'Published', overdue: 'Overdue in guide', due: 'Due now', future: 'Not due yet',
  unverified: 'Coverage to verify', 'not-applicable': 'Not applicable', planned: 'In plan', done: 'Team marked done',
};

export type LandingAction = {
  id: string;
  slotId: string;
  label: string;
  context: string;
  contextLabel?: string;
  timingLabel?: string;
  /** One factual line about the window, e.g. "The 7–14 day window closed on 2 Dec." */
  timingLine?: string;
  state: SlotState;
  reason: string;
  window: string;
  targetDate: string;
  canPlan: boolean;
  inPlan: boolean;
  unplannedState: SlotState;
  related?: UploadRef;
  videoId?: string;
  file?: { name: string; href?: string };
  evidence: { heading: string; body: string; href?: string }[];
};

export type TimelinePhase = {
  phase: Phase;
  guidance: string;
  label?: string;
  uploads: UploadRef[];
  channelUploads?: UploadRef[];
  action?: LandingAction;
  note?: { label: string; state: SlotState };
};

/** Whether what's coming has a Premiere. Worked out in premiere.ts. */
export type Premiere = {
  state: 'set' | 'prepare' | 'due' | 'late';
  days: number; setBy: string; /** Today's reading is good enough to say there isn't one. */ sure: boolean;
  videoId?: string; when?: string; /** Days from release day. */ off?: number; /** Day the channel was read. */ checked?: string;
};

export type TimelineItem = {
  id: string;
  title: string;
  date: string;
  end?: string;
  releaseAnchor?: string;
  releaseVideoId?: string;
  /** Album line names no focus track and has no team link: there is no specific upload to match. */
  unnamedFocus?: boolean;
  state: 'past' | 'today' | 'upcoming' | 'current';
  kind: 'single' | 'album' | 'post-album' | 'milestone' | 'uploads' | 'now';
  phases: TimelinePhase[];
  note?: string;
  premiere?: Premiere;
};

export type CoverageMetric = {
  id: string;
  label: string;
  full: { observed: number; target: number };
  due: { observed: number; target: number };
  review: LandingAction[];
  pending: number;
  unverified: number;
  observedNote?: string;
};

export type LandingModel = {
  completed: boolean;
  artist: string;
  project: string;
  today: string;
  phase: Phase | null;
  health: string;
  healthDetail: string;
  nextMoment: { name: string; date: string; kind?: 'single' | 'album'; id: string } | null;
  figures: { value: string; label: string; period: string }[];
  metrics: CoverageMetric[];
  actions: LandingAction[];
  timeline: TimelineItem[];
  assets: UploadRef[];
  historical: UploadRef[];
  leading: UploadRef | null;
  launch: { upload: UploadRef; comparison: LaunchComparison } | null;
  fan: CoachStatus['audience'];
  coverage: string;
  /** A fresh, complete catalogue reading: absence of an upload is evidence it was not posted. */
  trackingComplete: boolean;
  deepDive?: string;
  channelHome?: string;
};

const number = new Intl.NumberFormat('en-GB');
const compactNumber = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });
/** 1.2M, whichever way this version of Node writes it. */
export const compact = (n: number) => compactNumber.format(n).toUpperCase();
export const exact = (n: number) => number.format(n);
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const shortDate = (iso: string) => dateLabel.format(new Date(iso));
export const fullDate = (iso: string) => fullDateLabel.format(new Date(iso));
export const actionAnchor = (id: string) => 'action-' + id;
export const slotAnchor = (id: string) => 'slot-' + id;
