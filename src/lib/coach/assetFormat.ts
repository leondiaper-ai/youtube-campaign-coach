import type { RecentUpload } from '../artists';
import { classifyUploadFormat, type UploadFormat } from '../formatClassifier';
import { likelyMusicVideo } from '../channelAudit';
import { qualifiesAsAnchor, toCampaignUploads } from '../intelligence/campaignWindow';

/** Shared Coach classification: use explicit titles first, then the upload's
 * own description/production credits. Promotional Shorts never prove that a
 * separate long-form asset exists. */
export function coachUploadFormat(u: RecentUpload): UploadFormat {
  if (toCampaignUploads([u])[0]?.kind === 'short') return 'short';
  const named = classifyUploadFormat({...u, description:''});
  if (named !== 'longform' && named !== 'short') return named;
  if (/\b(?:chatt(?:ed|ing)|talk(?:ed|ing)|spoke|speaking)\s+(?:to|with)\b[^.!?]{0,90}\babout\b/i.test(u.title)) return 'interview';
  const intro=(u.description??'').slice(0,700);
  if (/\b(?:create|created|creat[ei]|official|the)\b[^.\n]{0,100}\blyric video\b/i.test(intro)) return 'lyric';
  if (likelyMusicVideo(u) || (/\bDirector\s*[-–—:]\s*[^\n]{2,}/i.test(intro) && /Production Company|Director of Photography|Cinematograph/i.test(intro))) return 'omv';
  return 'longform';
}

// Generic long-form titles that describe the making of a song rather than release it.
const SUPPORTING_CLIP = /\b(?:behind\s+the\s+(?:scenes|song)|making\s+of|from\s+the\s+studio|in\s+the\s+studio|interview|q\s*&\s*a|reaction)\b|#behindthesong|#shorts?\b/i;

export function isReleaseVideo(u: RecentUpload, format = coachUploadFormat(u)): boolean {
  return ['omv', 'lyric', 'visualiser', 'live', 'acoustic', 'longform'].includes(format)
    && !(format === 'longform' && SUPPORTING_CLIP.test(u.title))
    && qualifiesAsAnchor({ title: u.title, publishedAt: u.publishedAt, durationSec: u.durationSec });
}
