import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ASK_BRIEF, ASK_BUDGET, ASK_HOLD, ASK_MODEL, askCost, askFacts, askOn, QUESTION_MAX, unbacked } from '@/lib/coach/ask';
import { readCampaign } from '@/lib/coach/readCampaign';
import { upcomingUploadDays } from '@/lib/coach/uploadSchedule';
import { store } from '@/lib/deepdive/store';
import { loadPlan } from '@/lib/planStore';

/** Lives under /coach so a label's campaign asks for the label's sign-in here too. */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SPENT = 'coach:ask:spent', micro = (dollars: number) => Math.round(dollars * 1e6);
const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

/** The same prepaid credit the deep dive writer uses. Vercel gives each request its own token, so there's no key to keep. */
async function claude(headers: Headers, system: string, user: string) {
  const key = process.env.ANTHROPIC_API_KEY, token = headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN;
  if (!key && !token) throw new Error('nothing to pay with');
  const signal = AbortSignal.timeout(50_000), max_tokens = 3500, json = { 'Content-Type': 'application/json' };
  const r = key
    ? await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { ...json, 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: ASK_MODEL, max_tokens, system, messages: [{ role: 'user', content: user }] }) })
    : await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', { method: 'POST', signal, headers: { ...json, Authorization: `Bearer ${token}` }, body: JSON.stringify({ model: `anthropic/${ASK_MODEL.replace(/-(\d+)-(\d+)$/, '-$1.$2')}`, max_tokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
  if (!r.ok) throw Object.assign(new Error(`claude ${r.status}`), { status: r.status });
  const j = await r.json() as { content?: { type: string; text?: string }[]; choices?: { message?: { content?: string } }[]; usage?: { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number } };
  return {
    text: (j.content?.filter(c => c.type === 'text').map(c => c.text ?? '').join('') ?? j.choices?.[0]?.message?.content ?? '').trim(),
    cost: askCost(j.usage?.input_tokens ?? j.usage?.prompt_tokens ?? 0, j.usage?.output_tokens ?? j.usage?.completion_tokens ?? 0),
  };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!askOn()) return say('Asking is switched off for now.', 503);
  // Only our own pages can spend the money.
  if (req.headers.get('sec-fetch-site') !== 'same-origin') return say('Not from here.', 403);
  const { slug } = await params;
  const question = String((await req.json().catch(() => null))?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
  if (question.length < 3) return say('Type a question first.', 400);
  const db = store();
  if (!db) return say('Asking isn’t set up here.', 503);
  const saved = await loadPlan(slug);
  if (!saved) return say('We can’t find that campaign.', 404);

  const { model, evidence, channelActivity, uploadSchedule, tracks } = await readCampaign(saved);
  const facts = JSON.stringify(askFacts(model, evidence.uploads, channelActivity && { lastUploadDaysAgo: channelActivity.lastUploadDaysAgo, uploads30d: channelActivity.uploads30d },
    model.completed ? [] : upcomingUploadDays(uploadSchedule.days, tracks, model.today)));
  const user = `${facts}\n\nQUESTION\n${question}`;
  // The same question about the same figures is only paid for once.
  const seen = `coach:ask:a:${createHash('sha256').update(ASK_MODEL + ASK_BRIEF + user.toLowerCase()).digest('hex').slice(0, 32)}`;
  const before = await db.get<{ answer: string; check: string[] }>(seen).catch(() => null);
  if (before?.answer) return NextResponse.json(before, { headers: { 'Cache-Control': 'no-store' } });

  const who = createHash('sha256').update((req.headers.get('x-forwarded-for') ?? '').split(',')[0]).digest('hex').slice(0, 16);
  const hour = `coach:ask:n:${who}:${Math.floor(Date.now() / 3_600_000)}`, asked = await db.incr(hour);
  if (asked === 1) await db.expire(hour, 3600);
  if (asked > 20) return say('That’s a lot of questions in an hour. Give it a little while.', 429);

  const hold = micro(ASK_HOLD), spent = await db.incrby(SPENT, hold);
  if (spent > micro(ASK_BUDGET)) { await db.decrby(SPENT, hold); return say('We’ve used up the credit for questions. Leon can top it up.', 402); }
  let cost = 0;
  try {
    const reply = await claude(req.headers, ASK_BRIEF, user);
    cost = reply.cost;
    if (!reply.text) return say('No answer came back. Try asking it another way.', 502);
    const result = { answer: reply.text, check: unbacked(reply.text, user) };
    await db.set(seen, result, { ex: 6 * 3600 });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = (error as { status?: number }).status;
    console.error('ask', (error as Error).message);
    // Timed out after Claude started: assume it was charged.
    if (!status && (error as Error).name === 'TimeoutError') cost = ASK_HOLD;
    return status === 402 || status === 403 ? say('We’ve used up the credit for questions. Leon can top it up.', 402) : say('That didn’t work. Try again in a minute.', 502);
  } finally { await db.incrby(SPENT, micro(cost) - hold); }
}
