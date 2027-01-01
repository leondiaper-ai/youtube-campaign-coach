import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ASK_A_DAY, ASK_BUDGET, ASK_HOLD, ASK_MODEL, askCost, askOn, QUESTION_MAX, unbacked } from '@/lib/coach/ask';
import { tidyTold } from './angles';
import { SNAPSHOT_QUESTION } from './channels';
import { tidyLead } from './lead';
import { lookFor, type LookIn } from './look';
import { store } from '@/lib/deepdive/store';

/** The one place a question is paid for. Every page that has the box comes through here and shares the same credit. */
const SPENT = 'coach:ask:spent', micro = (dollars: number) => Math.round(dollars * 1e6);
export const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const USED_UP = 'The credit for questions has run out. It needs topping up before you can ask more.';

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

/** What to read before answering: null when there's nothing there for this person. */
type Reading = { brief: string; facts: unknown; workspace: string; /** Somewhere on the site that takes it further. Ours, never Claude's. */ link?: { href: string; label: string; line: string }; /** Where the videos and artists it names can be found. */ look?: LookIn } | null;

export async function answer(req: NextRequest, read: (question: string, job?: 'snapshot') => Promise<Reading>, missing: string) {
  if (!askOn()) return say('Asking is switched off for now.', 503);
  // Only our own pages can spend the money.
  if (req.headers.get('sec-fetch-site') !== 'same-origin') return say('Not from here.', 403);
  const sent = await req.json().catch(() => null), lead = tidyLead(sent?.lead), told = tidyTold(sent?.told);
  const job = sent?.job === 'snapshot' ? 'snapshot' as const : undefined;
  const question = String(job ? SNAPSHOT_QUESTION : sent?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
  if (question.length < 3) return say('Type a question first.', 400);
  const db = store();
  if (!db) return say('Asking isn’t set up here.', 503);
  const reading = await read(question, job);
  if (!reading) return say(missing, 404);
  const extras = (text: string) => ({ link: reading.link, look: reading.look && !job ? lookFor(text, reading.look) : undefined });

  const user = `${JSON.stringify({ ...(lead ? { on_their_screen: lead } : {}), ...(told ? { already_told: told } : {}), ...(reading.facts as object) })}\n\nQUESTION\n${question}`;
  // The same question about the same figures is only paid for once.
  const seen = `coach:ask:a:${createHash('sha256').update(ASK_MODEL + reading.brief + user.toLowerCase()).digest('hex').slice(0, 32)}`;
  const before = await db.get<{ answer: string; check: string[] }>(seen).catch(() => null);
  if (before?.answer) return NextResponse.json({ ...before, ...extras(before.answer) }, { headers: { 'Cache-Control': 'no-store' } });

  const count = async (key: string, seconds: number) => { const n = await db.incr(key); if (n === 1) await db.expire(key, seconds); return n; };
  const who = createHash('sha256').update((req.headers.get('x-forwarded-for') ?? '').split(',')[0]).digest('hex').slice(0, 16);
  if (await count(`coach:ask:n:${who}:${Math.floor(Date.now() / 3_600_000)}`, 3600) > 20) return say('That’s a lot of questions in an hour. Give it a little while.', 429);
  if (await count(`coach:ask:w:${reading.workspace}:${new Date().toISOString().slice(0, 10)}`, 172_800) > ASK_A_DAY) return say('Your team has asked all its questions for today. You can ask more tomorrow.', 429);

  const hold = micro(ASK_HOLD), spent = await db.incrby(SPENT, hold);
  if (spent > micro(ASK_BUDGET)) { await db.decrby(SPENT, hold); return say(USED_UP, 402); }
  let cost = 0;
  try {
    const reply = await claude(req.headers, reading.brief, user);
    cost = reply.cost;
    if (!reply.text) return say('No answer came back. Try asking it another way.', 502);
    const result = { answer: reply.text, check: unbacked(reply.text, user) };
    await db.set(seen, result, { ex: 6 * 3600 });
    return NextResponse.json({ ...result, ...extras(reply.text) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = (error as { status?: number }).status;
    console.error('ask', (error as Error).message);
    // Timed out after Claude started: assume it was charged.
    if (!status && (error as Error).name === 'TimeoutError') cost = ASK_HOLD;
    return status === 402 || status === 403 ? say(USED_UP, 402) : say('That didn’t work. Try again in a minute.', 502);
  } finally { await db.incrby(SPENT, micro(cost) - hold); }
}
