/** Shapes shared by the self-serve deep dive: what we read, what we found, and what goes on a slide. */

export type Format = 'omv' | 'lyric' | 'visualiser' | 'audio' | 'live' | 'acoustic' | 'bts' | 'interview' | 'documentary' | 'cover' | 'remix' | 'trailer' | 'short' | 'other';

export type Upload = {
  id: string; title: string; at: string; dur: number; short: boolean; views: number; likes: number; comments: number;
  desc: string;
  /** Scheduled ahead and then opened to everyone at once. */
  premiere: boolean;
  /** Twenty minutes or more that went out live: a stream, or a long film premiered. Older saved reads don't have it. */ stream?: boolean;
  /** Someone has added subtitles by hand. YouTube's automatic ones don't count. */ cc?: boolean;
  /** Has a full-size thumbnail, so it can fill a screen. */
  hd: boolean;
};

export type Remark = { text: string; likes: number; at: string; videoId: string; byArtist: boolean };

/** Everything read from YouTube for one channel. Saved for a day, so questions and answers use the same numbers. */
export type ChannelRead = {
  at: string;
  channel: { id: string; name: string; handle: string; avatar: string; banner: string; subs: number | null; views: number; since: string; about: string; trailer: boolean; genres: string[]; /** The video new visitors see first, when YouTube tells us. Older saved reads don't have it. */ featured?: string | null; /** How many shelves are on the home page. */ shelves?: number };
  uploads: Upload[];
  /** Null when YouTube did not give us a list, which is not the same as having none. */
  playlists: { title: string; count: number }[] | null;
  remarks: Remark[];
  /** Newest comments per video: how many we read, and how many of those are from the last 30 days. */
  pulse: Record<string, { read: number; last30: number }>;
};

export type Song = { key: string; name: string; versions: Clip[]; shorts: Clip[] };
export type Clip = Upload & { fmt: Format; song: string | null; label: string };

export type Era = {
  id: string; name: string; named: boolean; kind: 'album' | 'EP' | 'record' | 'singles';
  start: string; drop: string | null; end: string;
  clips: Clip[]; lead: Clip; cover: Clip;
};

export type Planned = 'omv' | 'lyric' | 'visualiser' | 'live' | 'bts' | 'shorts';
export type Answers = {
  /** Which videos they already plan to make. Missing when we didn't ask; empty when they said nothing yet. */ planned?: Planned[];
  who: 'artist' | 'manager' | 'label' | 'youtube';
  next: 'album' | 'single' | 'tour' | 'none';
  /** What they came for. Decides which pages are in the deck. */ job?: 'fix' | 'good' | 'fans' | 'audit' | 'plan' | 'after' | 'moment' | 'all'; /** The video that's taking off. */ clip?: string;
  /** The record's already out, so look back at it and forward from it. */ out?: boolean;
  nextName?: string; nextDate?: string;
  /** The thing they'd build on. Their view, so it shapes what we suggest and never what we say is true. */ asset?: 'song' | 'live' | 'people' | 'look' | 'fans';
  /** For a record: how many singles come first, and what the big moment is. */
  singles?: '0' | '1' | '2' | '3'; moment?: 'show' | 'film' | 'none';
  era?: string; eraName?: string;
  have: ('live' | 'bts' | 'phone' | 'archive' | 'none')[];
  focus?: string;
  look?: string;
};

/** One figure in the analysis. Yes and no get a colour, and an id links to the video. */
export type Cell = string | { v: string; tone?: 'yes' | 'no'; id?: string };
export type Table = { heading: string; big?: { n: string; label: string }[]; cols: string[]; rows: Cell[][]; note?: string; /** How it's drawn: big figures, a grid of dots, or bars (name, small line, figure, share out of 100). A plain table if it doesn't say. */ as?: 'tiles' | 'dots' | 'bars'; /** Its name on the row of buttons at the top. */ tab?: string };

export type Verdict = 'done' | 'partly' | 'missing';
export type StageCheck = { key: 'build' | 'hero' | 'extend' | 'release' | 'always'; name: string; job: string; verdict: Verdict; line: string; proof: string; practice: string };

export type Move = {
  key: string; title: string; do: string; why: string;
  /** What it takes, in the words a manager would use. */
  effort: 'This week' | 'Nothing new to film' | 'Uses what you have' | 'Needs a small shoot' | 'For the next release';
  practice: string; clips: string[]; score: number;
  /** The same move as a line in the diary, and as the one thing to start with. */
  diary: string; start: string; tag?: string;
};

/** The four colours a slide wears. */
export type Paint = { bg: string; ink: string; accent: string; second: string; /** Two colours at full strength for blocks, each with the ink that sits on it. */ pop?: string; onpop?: string; pop2?: string; onpop2?: string };
export type Look = { id: string; name: string; style: 'poster' | 'sleeve' | 'screen'; font: string; cover: string; /** How the cover is laid out, and the videos in it. */ cut?: 'face' | 'wall' | 'full' | 'slices' | 'rack' | 'card'; ids?: string[]; pal?: string[] } & Paint;

/** A clean still from inside a video: which of YouTube's own three to use, and its colours. 0 is the thumbnail. */
export type Frame = { n: 0 | 1 | 2 | 3; colours: string[]; light: number; /** How far to zoom in to lose cinema bars. 1 is not at all. */ zoom?: number };

/** What to do about the thing on this slide. Every finding has one. */
export type Next = { key: string; title: string; do: string; why: string; effort: Move['effort']; practice: string; guide: string; link: string; clips: string[]; score: number; start: string; /** Weeks from now, or before the next release. */ when: number | 'release'; /** The songs it names and what to make for each, so the calendar says the same. */ makes?: { song: string; name: string; fmt: Format }[]; /** The kind of video it asks for, when it's a habit and not a song. */ fmt?: Format };
/** A piece of advice, once, whichever pages it's on. */
export type Advice = Pick<Next, 'key' | 'title' | 'do' | 'practice' | 'makes' | 'fmt'>;
export type Say = { kicker: string; head: string; body?: string; punch?: string; };
export type Slide = { id: string; scene: string; say: Say; art?: string; data?: Record<string, unknown>; next?: Next; /** Colours from the video this slide is about, one set per look. */ tint?: Record<Look['style'], Paint> };
export type Deck = {
  /** Made since campaign mode came in. Decks shared before that keep the page people were sent. */ canGoLive?: boolean;
  /** What they came for, and what's on the way, so the end of the deck can offer something else. */ job?: string; next?: Answers['next'];
  id: string; made: string; readAt: string; artist: string; handle: string; channelId: string; avatar: string; banner?: string; look: Look; looks: Look[];
  title: string; slides: Slide[]; /** Pages left out to keep it short, one tap away at the end. */ more?: { name: string; /** The card that opens it. */ in?: 'good' | 'fans' | 'audit'; slide: Slide }[]; /** Ends on cards that open pages in place. Decks made before that keep the end people were sent. */ joined?: boolean;
  /** The words before the writing step, so the two can be compared. */ plain?: { say: Record<string, Say>; slides: string[]; cut: Slide[] }; compare?: boolean;
  /** What this deck saw and asked for, so the one after it can check. */ mark?: { id: string; at: string; views: number; subs: number | null; next: Answers['next']; nextName?: string; nextDate?: string; moves: { key: string; title: string }[]; era: string };
  /** Which half of the cycle this is, and the deck on the other side of it. */ phase?: 'before' | 'during' | 'after'; /** The campaign it looked back at, for the loop at the end. */ looked?: string; before?: string; after?: string;
  /** Lower case or capitals, the way they write. */ casing?: 'lower' | 'upper' | 'mixed';
  analysis: { heading: string; rows?: [string, string][]; text?: string }[]; /** The analysis as tables. Decks made before this have only the words above. */ numbers?: Table[]; /** What a finished campaign teaches the next one: verdicts only. Taken out before the deck is saved. */ learnt?: { era: string; stages: { key: string; verdict: string }[]; said: { key: string; verdict: 'done' | 'partly' | 'missing' }[] }; /** When someone added the release artwork. Kept beside the deck, not in it. */ artwork?: string;
  /** Everything it says to do, so a team can take one on. */ advice?: Advice[]; /** What a typical upload of each kind has had here. */ usual?: Partial<Record<Format | 'short', number>>;
  clips: Record<string, { title: string; label: string; views: number; at: string; short: boolean; hd: boolean; frame: number; zoom?: number }>;
};
