import { NextRequest, NextResponse } from 'next/server';
import { MOST, type Idea } from '@/lib/deepdive/ideas';
import { accessOf, madeIt, ours, SLUG, whois } from '@/lib/deepdive/people';
import { load, mayCount, save, visitor } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * POST { id, key, on } puts a piece of advice on the team's plan, or takes it off. { id, key, done } ticks it, or unticks it.
 * Only whoever made the deep dive, or their team. Only the key is sent: the words come from the deck, so nothing typed is kept.
 */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as { id?: unknown; key?: unknown; on?: unknown; done?: unknown } | null, id = String(b?.id ?? ''), key = String(b?.key ?? '');
  if (!ours(req) || !SLUG.test(id) || !/^[a-z]{2,16}$/.test(key)) return json({ error: 'broke' }, 400);
  if (!await mayCount(visitor(req.headers))) return json({ error: 'slow' }, 429);
  const deck = await load<Deck>(`dd:deck:${id}`), plan = deck?.before ?? id, [a, y] = await Promise.all([accessOf(plan), whois(req)]);
  if (!deck) return json({ error: 'missing' }, 404); if (!madeIt(a, y)) return json({ error: 'theirs' }, 403);
  const at = new Date().toISOString(), ideas = await load<Idea[]>(`dd:ideas:${plan}`) ?? [], had = ideas.find(i => i.key === key);
  let now = ideas;
  if (typeof b!.done === 'boolean') { if (!had) return json({ error: 'missing' }, 404); now = ideas.map(i => (i.key === key ? { ...i, done: b!.done ? at : undefined } : i)); }
  else if (b!.on === false) now = ideas.filter(i => i.key !== key);
  else if (!had) {
    const advice = deck.advice?.find(q => q.key === key); if (!advice) return json({ error: 'missing' }, 404);
    if (ideas.length >= MOST) return json({ error: 'many' }, 409);
    now = [...ideas, { ...advice, at, since: deck.readAt }];
  }
  await save(`dd:ideas:${plan}`, now, 365 * 86_400);
  return json({ ideas: Object.fromEntries(now.map(i => [i.key, i.done ? 'done' : 'on'])) });
}
