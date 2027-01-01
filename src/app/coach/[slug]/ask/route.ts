import { NextRequest } from 'next/server';
import { answer } from '@/lib/ask/pay';
import { labelRefused } from '@/lib/labelAccess';
import { ASK_BRIEF, askFacts } from '@/lib/coach/ask';
import { readCampaign } from '@/lib/coach/readCampaign';
import { upcomingUploadDays } from '@/lib/coach/uploadSchedule';
import { loadPlan } from '@/lib/planStore';

/** Lives under /coach so a label's campaign asks for the label's sign-in here too. */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, refused = await labelRefused(req, { markets: [(await loadPlan(slug))?.market], records: [slug] });
  if (refused) return refused;
  return answer(req, async () => {
    const saved = await loadPlan(slug);
    if (!saved) return null;
    const { model, evidence, channelActivity, uploadSchedule, tracks } = await readCampaign(saved);
    return {
      brief: ASK_BRIEF, workspace: saved.market ?? 'uk', look: { videos: [{ artist: model.artist, uploads: evidence.uploads }] },
      facts: askFacts(model, evidence.uploads, channelActivity && { lastUploadDaysAgo: channelActivity.lastUploadDaysAgo, uploads30d: channelActivity.uploads30d },
        model.completed ? [] : upcomingUploadDays(uploadSchedule.days, tracks, model.today)),
    };
  }, 'We can’t find that campaign.');
}
