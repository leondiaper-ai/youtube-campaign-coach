import { coachUploadFormat, isReleaseVideo } from "./assetFormat";
import type { RecentUpload } from "../artists";
import type { GeneratedPlan } from "../planEngine";
import type { AssetLibrary } from "../driveAssets";
import type { ChannelAudit } from "../channelAudit";
import type { DeepDiveContext } from "../intelligence/types";
import {
  getFormatMeta,
  type UploadFormat,
} from "../formatClassifier";
import { songKey } from "../formatStack";

export type Decision = {
  status: "suggested" | "planned" | "ready" | "done" | "dismissed";
  targetDate?: string;
  shortsWeeklyTarget?: number | null;
};
export type Decisions = Record<string, Decision>;
export type RoadmapAction = {
  id: string;
  format: string;
  label: string;
  date: string;
  reason: string;
  basis: string;
  video?: { id: string; title: string; date: string };
  scheduled?: boolean;
  role?: 'launch' | 'follow-up' | 'short' | 'editorial';
  available?: { name: string; href?: string };
};
export type TrackRoadmap = {
  id: string;
  name: string;
  releaseDate: string;
  actions: RoadmapAction[];
};
export type CoachSummary = {
  assets?: (Pick<RecentUpload,"id"|"title"|"publishedAt"|"viewCount"|"durationSec"|"live"|"isCollab"> & {format:UploadFormat})[];
  status?: import("./status").CoachStatus;
  lastUploadAt?: string;
  audit: Pick<ChannelAudit, "catalogue" | "coverage" | "dataAt"> & {
    visuals: Pick<ChannelAudit["visuals"], "takeaway">;
  };
  dive: Pick<DeepDiveContext, "dataCapturedAt" | "deckUrl"> | null;
  artistSlug: string;
};
export type CoachEvidence = {
  fanResponse?: import("../intelligence/fanResponse").FanResponse | null;
  audit: ChannelAudit;
  dive: DeepDiveContext | null;
  artistSlug: string;
  uploads: RecentUpload[];
};
const DAY = 86400000;
export const key = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
export function trackMention(text: string, name: string): boolean {
  const words = name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return (
    words.length > 0 &&
    new RegExp("\\b" + words.join("[^a-z0-9]+") + "\\b", "i").test(text)
  );
}
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(iso + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);

/** Timeline descriptions are not YouTube titles. Extract identity before matching. */
export function isAlbumRelease(event: {kind: string; title: string}): boolean {
  return event.kind === 'albumRelease' || /\b(?:album\s*|lp\s+)(?:release|launch|out)\b/i.test(event.title);
}

export function isSingleRelease(event: {kind: string; title: string}): boolean {
  if (isAlbumRelease(event)) return false;
  return event.kind === 'singleRelease'
    || /^\s*(?:new\s+)?single\s*\d*\s*[:–—-]/i.test(event.title)
    || /\s[–—-]\s+(?:new\s+)?single\b/i.test(event.title)
    || /\bsingle\s+release\b/i.test(event.title)
    || /\bsingle\b/i.test(event.title);
}

/** Legacy name parse. Track ids, card anchors and saved decisions are keyed on it. */
function timelineTrackName(title: string): string {
  const clean = title.trim()
    .replace(/^(?:new\s+)?single\s*\d*\s*[:–—-]\s*/i, '')
    .replace(/(?:\s+[–—-]\s+|\s+)single\s+release\b.*$/i, '')
    .replace(/\s+(?:new\s+)?single\b(?:\s*$|\s*[,+/–—-].*$)/i, '');
  const quoted = clean.match(/^["“‘'](.+?)["”’'](?:\s+[–—-]|\s*\+|$)/);
  return (quoted ? quoted[1] : clean.split(/\s+[–—-]\s+|\s*[+/]\s*/)[0])
    .trim().replace(/^["'“‘]|["'”’]$/g, '');
}

// Planning words around a song name in a saved timeline line.
const NOTE_WORDS = new Set(('single singles release released new music video videos official lyric lyrics visualiser visualizer '
  + 'album lp ep announce announcement announcements pre order preorder presave pre-save save tour tbc tbd focus track fan choice '
  + 'instant grat ig out now and plus double a side aa vinyl cd cassette launch ex').split(' '));
const isNote = (text: string) => {
  const words = text.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9#"]+/g) ?? [];
  return words.every(word => NOTE_WORDS.has(word) || /^#?\d+"?$/.test(word));
};
const TRAILING_NOTE = /(?:\s+(?:new|single|release|music|official|video|lyric|visuali[sz]er|announce(?:ment)?|tbc))+\s*$/i;
const cleanName = (name: string) => name
  .replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring)\s[^)\]]*[)\]]/gi, '')
  .replace(/(?:^|\s+)(?:feat\.?|ft\.?|featuring)\s.*$/i, '')
  .replace(/^["'“‘]+|["'”’]+$/g, '')
  .replace(/[\s,.:;([–—-]+$/, '')
  .trim();

function quotedNames(title: string): string[] {
  const spans: string[] = [];
  const pattern = /(?:^|[\s([])(?:"([^"]+)"|“([^”]+)”|['‘](.+?)['’](?=$|[\s)\],.:;!?+/–—-]))/g;
  for (const match of Array.from(title.matchAll(pattern))) spans.push((match[1] ?? match[2] ?? match[3]).trim());
  return spans;
}

/**
 * Every song a saved timeline line releases. Timeline lines are planning notes,
 * not YouTube titles: drop year prefixes, single numbers and release notes.
 * A double single returns both songs, in the order the team wrote them.
 */
export function trackNames(title: string): string[] {
  const line = title.trim().replace(/^[,\s]*\d{4}\s*[–—-]\s*/, '');
  const quoted = quotedNames(line);
  const named = quoted.filter(span => !isNote(span));
  if (named.length > 1 && (/\bdouble\b|\baa\b/i.test(line) || /['’"”]\s*(?:and|&|\+)\s*['‘"“]/i.test(line))) return named.map(cleanName);
  if (named.length) return [cleanName(named[0])];

  const parts = line
    .replace(/\s*\((?:[^()]*\bsingle\b[^()]*|\s*\+[^()]*|[^()]*\btbc\b[^()]*)\)/gi, '')
    .replace(/^\[[^\]]*\]\s*/, '')
    .split(/\s+[–—-]\s+|\s*:\s+|\s+\+\s+|\s+&\s+(?=(?:lp|ep|album|tour)\b)|\s+\/\s+/i);
  for (const part of parts) {
    const name = cleanName(part
      .replace(/^(?:new\s+)?single\s*#?\d*\s*(?:release\s*)?/i, '')
      .split(/,\s+/).filter((piece, index) => index === 0 || !isNote(piece)).join(', ')
      .replace(TRAILING_NOTE, ''));
    if (name && !isNote(name)) return [name];
  }
  // No song name yet ("Single 2, TBC"): keep the team's wording as the card title.
  const placeholder = (quoted[0] ?? timelineTrackName(title)).replace(/^["'“‘]+|["'”’]+$/g, '').trim();
  return [placeholder || title.trim()];
}

export function trackName(title: string): string {
  return trackNames(title)[0];
}

/** "Single 2", "Single release (title TBC)": a slot without a song name to match. */
export const isPlaceholderName = (name: string) => isNote(name)
  || /^single\b[\s#\d,]*(?:release\b)?[\s,]*(?:\(?\s*(?:title\s+)?tbc\s*\)?)?\s*(?:(?:feat\.?|ft\.?)\s.*)?$/i.test(name.trim());

/** The focus track an album line names, e.g. 'Album Release + focus track "If I Don't Go"'. */
export function focusTrackName(title: string): string | undefined {
  const rest = title.match(/\bfocus\s+track\b\s*[-–—:]?\s*(.*)$/i)?.[1].trim()
    .replace(/^\((.*)\)$/, '$1').replace(/\s+album\s+version$/i, '');
  if (!rest || isNote(rest)) return undefined;
  const name = trackName(rest);
  return name && !isNote(name) ? name : undefined;
}

const BRACKET_TAG = /\s*[[(]\s*(?:official\s+)?(?:hd\s+)?(?:(?:music\s+)?video|lyrics?(?:\s+video)?|visuali[sz]er|audio|live\b[^)\]]*|acoustic[^)\]]*|stripped[^)\]]*|behind the scenes|bts|official|(?:feat\.?|ft\.?|featuring)\s[^)\]]*)\s*[)\]]\s*$/i;
const BARE_TAG = /\s+(?:[-–—|]\s*)?(?:official\s+(?:music\s+|lyric\s+)?video|official\s+(?:audio|visuali[sz]er)|(?:official\s+)?lyric\s+video|music\s+video|acoustic\s+version|visuali[sz]er)\s*$/i;

export function uploadTrack(title: string, artist: string): string {
  let out = songKey(title, artist);
  // Remove repeated trailing format tags: "(Lyric Video) (Official)", "[Official Video]", "Official Video".
  for (let i = 0; i < 4; i++) out = out.replace(BRACKET_TAG, "").replace(BARE_TAG, "").trim();
  out = out.replace(/\s+(?:feat\.?|ft\.?|featuring)\s.*$/i, "");
  return key(out);
}
const tags: Partial<Record<UploadFormat, string[]>> = {
  lyric: ["lyric_video"],
  live: ["archive_live", "live_performance"],
  acoustic: ["acoustic"],
  bts: ["bts_process"],
  visualiser: ["visualiser"],
};

export function followUpFormatsForChannel(audit: ChannelAudit, dive?: DeepDiveContext | null) {
  const followUpDirections = dive?.recommendedContentDirections.filter(point =>
    point.needTags.includes('follow_up_7_14')) ?? [];
  const supportedByDive = (format: string) => followUpDirections.some(point =>
    (tags[format as UploadFormat] ?? []).some(tag => point.needTags.some(need => need === tag)));
  return audit.visuals.formats
    .filter(format => ['lyric', 'visualiser', 'live', 'acoustic', 'bts'].includes(format.key)
      && format.count >= 3 && format.median > 0)
    .sort((a, b) => Number(supportedByDive(b.key)) - Number(supportedByDive(a.key)) || b.median - a.median);
}

/** Pure derivation: re-run against the newest cache, never mutate agreed dates. */
export function buildRoadmap(
  plan: GeneratedPlan,
  evidence: CoachEvidence,
  now = Date.now(),
  library?: AssetLibrary | null,
): TrackRoadmap[] {
  const inventory = Array.from(
    new Map(
      evidence.uploads
        .filter(
          (u) =>
            !u.isCollab &&
            u.live !== "upcoming" &&
            Date.parse(u.publishedAt) <= now,
        )
        .map((u) => [u.id, u]),
    ).values(),
  );
  const repeat = followUpFormatsForChannel(evidence.audit, evidence.dive);
  const points = evidence.dive
    ? [
        ...evidence.dive.channelStrengths,
        ...evidence.dive.recommendedContentDirections,
      ]
    : [];
  // Discover a release absent from the saved plan only when its canonical
  // artist–song upload is backed by a same-track launch promotion nearby.
  // Do not turn every catalogue video or performance into a new single.
  const firstPlanDate=plan.events.map(e=>e.dateISO).filter(Boolean).sort()[0];
  const recorded=new Set(plan.events.filter(isSingleRelease).flatMap(e=>trackNames(e.title).map(key)));
  const observed: GeneratedPlan['events']=[];
  for (const u of inventory) {
    const f=coachUploadFormat(u);
    if (!['omv','longform'].includes(f) || !isReleaseVideo(u, f) || !firstPlanDate || u.publishedAt.slice(0,10)<firstPlanDate) continue;
    if (now-Date.parse(u.publishedAt)>180*DAY) continue;
    const esc=plan.artist.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const match=new RegExp('^'+esc+'\\s*[-–—:]\\s*(.+)$','i').exec(u.title);
    if (!match || /\b(?:live|remaster|remix|trailer|acoustic|interview|behind|audio|lyric|visuali[sz]er)\b/i.test(match[1])) continue;
    const name=songKey(u.title,plan.artist), identity=key(name);
    if (recorded.has(identity)) continue;
    const launch=inventory.some(v=>coachUploadFormat(v)==='short'&&trackMention(v.title,name)
      && /out now|out everywhere|full (?:music )?video|new single/i.test(v.title)
      && Math.abs(Date.parse(v.publishedAt)-Date.parse(u.publishedAt))<=14*DAY);
    if (!launch) continue;
    recorded.add(identity);
    observed.push({dateISO:u.publishedAt.slice(0,10),title:name+' — single release',kind:'singleRelease',scale:'major'});
  }
  const identities = new Set<string>();
  // A double single is one timeline line with two songs: each gets its own
  // matching, coverage and actions. The first keeps the legacy id and anchor.
  const releases = [...plan.events,...observed]
    .filter(isSingleRelease)
    .slice().sort((a,b) => a.dateISO.localeCompare(b.dateISO))
    .flatMap(event => trackNames(event.title).map((name, index) => ({
      event, name, id: (index === 0 ? key(timelineTrackName(event.title)) : key(name)) + ":" + event.dateISO,
    })))
    .filter(release => { const id = key(release.name); if (!id || identities.has(id)) return false; identities.add(id); return true; });
  type Release = typeof releases[number];
  // A team link belongs to the song its video names, else to the line's first song.
  const ownsLink = (release: Release, title?: string) => {
    const siblings = releases.filter(other => other.event === release.event);
    return (siblings.find(other => title && trackMention(title, other.name)) ?? siblings[0]) === release;
  };
  const explicit = new Map<string, number>();
  for (const event of Array.from(new Set(releases.map(release => release.event)))) if (event.videoId) explicit.set(event.videoId, (explicit.get(event.videoId) ?? 0) + 1);
  const matched = new Map<string, RecentUpload[]>();
  const formats = new Map(inventory.map(u => [u.id, coachUploadFormat(u)]));
  for (const u of inventory) {
    const f = formats.get(u.id);
    const titleKey = uploadTrack(u.title, plan.artist);
    const matches = releases.filter(release => {
      const event = release.event;
      if (explicit.has(u.id)) return explicit.get(u.id) === 1 && event.videoId === u.id && ownsLink(release, u.title);
      const name = release.name;
      const identity = key(name);
      const age = (Date.parse(u.publishedAt.slice(0, 10)) - Date.parse(event.dateISO)) / DAY;
      if (identity.length < 3 || isPlaceholderName(name) || age < -21 || age > 120) return false;
      if (titleKey === identity) return true;
      if (age > 28) return false;
      const title = u.title.replace(/['‘’“”]/g, '"');
      const quoted = title.split('"').some((part, i) => i % 2 === 1 && key(part) === identity);
      if (f === 'interview') return quoted;
      if (f !== 'short') return false;
      return quoted
        || (trackMention(title, name) && /\b(?:single|song|premiere|chorus|vocals|video|out now|out everywhere|pre[- ]?save)\b/i.test(title))
        || trackMention(u.description ?? '', name) && /\b(?:single|song|out now|out everywhere|pre[- ]?save)\b/i.test(u.description ?? '');
    });
    if (matches.length === 1) {
      const id = matches[0].id;
      matched.set(id, [...(matched.get(id) ?? []), u]);
    }
  }

  return releases.map((release) => {
      const { event, name, id: trackId } = release;
      const family = matched.get(trackId) ?? [];
      const classified = family.map(u => ({ u, f: formats.get(u.id)! }));
      const actions: RoadmapAction[] = [];
      const push = (
        format: string,
        label: string,
        date: string,
        reason: string,
        basis: string,
        item?: RecentUpload,
        scheduled = false,
        role?: RoadmapAction['role'],
      ) => {
        actions.push({
          id: trackId + ":" + format,
          format,
          label,
          date,
          reason,
          basis,
          ...(item
            ? {
                video: {
                  id: item.id,
                  title: item.title,
                  date: item.publishedAt.slice(0, 10),
                },
              }
            : {}),
          scheduled,
          role,
        });
      };
      const destinations = classified.filter(({ f }) => f !== 'short');
      const eligible = destinations.filter(({ u, f }) => isReleaseVideo(u, f));
      const nearRelease = eligible.filter(({ u }) =>
        Math.abs(Date.parse(u.publishedAt.slice(0, 10)) - Date.parse(event.dateISO)) <= 21 * DAY);
      const core = nearRelease.filter(({ f }) => ['omv', 'lyric', 'visualiser', 'longform'].includes(f));
      const launch = eligible.find(({ u }) => u.id === event.videoId)
        ?? [...(core.length ? core : nearRelease)].sort((a, b) =>
          a.u.publishedAt.slice(0, 10).localeCompare(b.u.publishedAt.slice(0, 10))
          || Number(b.f === 'omv') - Number(a.f === 'omv')
          || a.u.publishedAt.localeCompare(b.u.publishedAt))[0];
      const companionFormats = new Set(['omv', 'lyric', 'visualiser', 'live', 'acoustic', 'bts']);
      for (const { u, f } of destinations) {
        const follow = launch && u.id !== launch.u.id && u.publishedAt.slice(0, 10) >= launch.u.publishedAt.slice(0, 10) && f !== launch.f
          && companionFormats.has(f) && (f === 'bts' || isReleaseVideo(u, f));
        push(f + ':' + u.id, getFormatMeta(f).label, u.publishedAt.slice(0, 10), u.title,
          u.id === event.videoId ? 'Linked to this release by the team.' : 'Exact song title matched within the release window.',
          u, false, u.id === launch?.u.id ? 'launch' : follow ? 'follow-up' : 'editorial');
      }
      const linked = event.videoId && ownsLink(release) && !family.some(u => u.id === event.videoId)
        && !releases.some(other => other !== release && other.event === event && matched.get(other.id)?.some(u => u.id === event.videoId));
      if (linked)
        push(
          "linked",
          "Linked release video — check visibility",
          event.dateISO,
          "The team linked this video. Publication is not confirmed in the current channel reading.",
          "Team-linked video; not counted as published.",
          {
            id: event.videoId!,
            title: name,
            publishedAt: event.dateISO,
          } as RecentUpload,
          true,
        );
      if (!launch && !linked) {
        const lyric = repeat.find((f) => f.key === "lyric");
        const historicLyric = points.find((p) =>
          p.needTags.includes("lyric_video"),
        );
        push(
          "hero",
          "Prepare the release video",
          event.dateISO,
          lyric
            ? `Lyric videos have ${lyric.count} examples in this channel reading (${Math.round(lyric.median).toLocaleString("en-GB")} median lifetime views). Confirm the creative and production plan.`
            : historicLyric
              ? historicLyric.point
              : "Choose the main visual destination with the team; an official video, performance, lyric video or visualiser can anchor a release.",
          lyric
            ? "Channel audit; upload ages differ. This does not establish the best format."
            : historicLyric
              ? `Deep dive · ${evidence.dive?.dataCapturedAt ?? "date unavailable"} · ${historicLyric.basis}`
              : "YouTube release strategy; no channel format winner established.",
        );
      }
      // Recommend ONE evidence-supported follow-up, rather than six generic assets.
      const candidate = repeat.find(
        (f) => !classified.some((x) => x.f === f.key),
      );
      if (candidate && !actions.some(a => a.role === 'follow-up')) {
        const example = candidate.examples[0];
        const tour = plan.events.find(
          (e) =>
            ["tourDate", "liveShow", "festival"].includes(e.kind) &&
            e.dateISO >= event.dateISO &&
            e.dateISO <= addDays(event.dateISO, 28),
        );
        const anchorDate = destinations.filter(x=>["omv","lyric","visualiser","live","acoustic"].includes(x.f)).map(x=>x.u.publishedAt.slice(0,10)).sort()[0] ?? event.dateISO;
        const nominal =
          candidate.key === "live" && tour
            ? addDays(tour.dateISO, 3)
            : addDays(anchorDate, 10);
        const nextRelease = plan.events
          .filter(
            (e) => e.kind === "singleRelease" && e.dateISO > event.dateISO,
          )
          .sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0];
        const date =
          nextRelease && nominal >= nextRelease.dateISO
            ? addDays(nextRelease.dateISO, -3)
            : nominal;
        push(
          candidate.key,
          `Plan ${/^[aeiou]/i.test(candidate.name)?'an':'a'} ${candidate.name.toLowerCase()} follow-up`,
          date,
          `${candidate.count} channel examples; ${Math.round(candidate.median).toLocaleString("en-GB")} median lifetime views.${example ? ` Review “${example.title}” for the creative approach.` : ""}${tour && candidate.key === "live" ? ` Check capture availability around ${tour.title}.` : " Confirm existing footage and rights before commissioning."}`,
          "Channel audit. Lifetime views are not age-adjusted. Target is a planning suggestion, not an optimal interval or a promise of growth.",
        );
      } else if (!actions.some(a => a.role === 'follow-up')) {
        const historical = points.find((p) =>
          Object.entries(tags).some(
            ([f, ts]) =>
              ts.some((t) => p.needTags.includes(t as never)) &&
              !classified.some((x) => x.f === f),
          ),
        );
        if (historical)
          push(
            "followup",
            "Choose a follow-up with the team",
            addDays(event.dateISO, 10),
            historical.point,
            `Historical deep dive · ${evidence.dive?.dataCapturedAt ?? "date unavailable"} · ${historical.basis} Reconfirm relevance for this campaign.`,
          );
        else
          push(
            "followup",
            "Choose a follow-up video",
            addDays(event.dateISO, 10),
            "Continue the release with a supporting video. Choose a performance, lyric video or making-of idea that fits the artist and available material.",
            "YouTube post-release guidance recommends continued visual storytelling. The format should be chosen using channel evidence and team input.",
          );
      }
      const shorts = classified.filter((x) => x.f === "short");
      if (shorts.length)
        shorts.forEach(({ u }) =>
          push(
            "short:" + u.id,
            "Short",
            u.publishedAt.slice(0, 10),
            u.title,
            "Title or description associates the Short with this track.",
            u, false, 'short',
          ),
        );
      else
        push(
          "short",
          "Share a Short linked to the release video",
          destinations.length
            ? addDays(destinations[0].u.publishedAt.slice(0, 10), 2)
            : event.dateISO,
          "Choose a performance, behind-the-scenes or song moment. Use the track’s official audio and add the release video as the related video in Studio.",
          "YouTube release strategy. No fixed campaign-wide Shorts quota.",
        );
      const classes: Record<string, string[]> = {
        hero: [
          "official_video",
          "visualiser",
          "lyric_video",
          "live_performance",
        ],
        lyric: ["lyric_video"],
        visualiser: ["visualiser"],
        live: ["live_performance"],
        acoustic: ["live_performance"],
        bts: ["bts"],
        short: ["shorts_cutdown"],
      };
      for (const action of actions) {
        if (action.video) continue;
        const file = library?.assets.find(
          (a) =>
            a.classConfidence === "high" &&
            (classes[action.format] ?? []).includes(a.assetClass) &&
            trackMention(a.name, name),
        );
        if (file)
          action.available = { name: file.name, href: file.webViewLink };
      }
      return { id: trackId, name, releaseDate: event.dateISO, actions };
    });
}
