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
const key = (s: string) =>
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
  return event.kind === 'albumRelease' || /\balbum\s*(?:release|launch|out)\b/i.test(event.title);
}

export function isSingleRelease(event: {kind: string; title: string}): boolean {
  if (isAlbumRelease(event)) return false;
  return event.kind === 'singleRelease'
    || /^\s*(?:new\s+)?single\s*\d*\s*[:–—-]/i.test(event.title)
    || /\s[–—-]\s+(?:new\s+)?single\b/i.test(event.title)
    || /\bsingle\s+release\b/i.test(event.title)
    || /\bsingle\b/i.test(event.title);
}

function timelineTrackName(title: string): string {
  const clean = title.trim()
    .replace(/^(?:new\s+)?single\s*\d*\s*[:–—-]\s*/i, '')
    .replace(/(?:\s+[–—-]\s+|\s+)single\s+release\b.*$/i, '')
    .replace(/\s+(?:new\s+)?single\b(?:\s*$|\s*[,+/–—-].*$)/i, '');
  const quoted = clean.match(/^["“‘'](.+?)["”’'](?:\s+[–—-]|\s*\+|$)/);
  return (quoted ? quoted[1] : clean.split(/\s+[–—-]\s+|\s*[+/]\s*/)[0])
    .trim().replace(/^["'“‘]|["'”’]$/g, '');
}
export function trackName(title: string): string {
  return timelineTrackName(title.replace(/^\s*(?:new\s+)?single\s+\d+\s+(?=[^:–—-])/i, ''));
}

export function uploadTrack(title: string, artist: string): string {
  let out = songKey(title, artist);
  // Remove repeated trailing format tags (some distributor titles contain two).
  for (let i = 0; i < 4; i++)
    out = out
      .replace(
        /\s*[[(](?:official\s+)?(?:music\s+)?(?:video|lyric(?:s|\s+video)?|visuali[sz]er|audio|live[^)\]]*|acoustic[^)\]]*|behind the scenes|bts)[)\]]\s*$/i,
        "",
      )
      .trim();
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
  const recorded=new Set(plan.events.filter(isSingleRelease).map(e=>key(trackName(e.title))));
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
  const releases = [...plan.events,...observed]
    .filter(isSingleRelease)
    .slice().sort((a,b) => a.dateISO.localeCompare(b.dateISO))
    .filter(event => { const id = key(trackName(event.title)); if (!id || identities.has(id)) return false; identities.add(id); return true; });
  const explicit = new Map<string, number>();
  for (const event of releases) if (event.videoId) explicit.set(event.videoId, (explicit.get(event.videoId) ?? 0) + 1);
  const matched = new Map<string, RecentUpload[]>();
  const formats = new Map(inventory.map(u => [u.id, coachUploadFormat(u)]));
  for (const u of inventory) {
    const f = formats.get(u.id);
    const titleKey = uploadTrack(u.title, plan.artist);
    const matches = releases.filter(event => {
      if (explicit.has(u.id)) return explicit.get(u.id) === 1 && event.videoId === u.id;
      const name = trackName(event.title);
      const identity = key(name);
      const age = (Date.parse(u.publishedAt.slice(0, 10)) - Date.parse(event.dateISO)) / DAY;
      if (identity.length < 3 || age < -21 || age > 120) return false;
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
      const release = matches[0];
      const id = release.dateISO + ':' + release.title;
      matched.set(id, [...(matched.get(id) ?? []), u]);
    }
  }

  return releases.map((event) => {
      const name = trackName(event.title);
      const family = matched.get(event.dateISO + ':' + event.title) ?? [];
      const classified = family.map(u => ({ u, f: formats.get(u.id)! }));
      const trackId = key(timelineTrackName(event.title)) + ":" + event.dateISO;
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
      const linked = event.videoId && !family.some(u => u.id === event.videoId);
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
