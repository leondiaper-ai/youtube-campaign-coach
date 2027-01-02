import { NextRequest, NextResponse } from 'next/server';
import { accessOf, canEdit, member, ours, SLUG, whois, type Access } from '@/lib/deepdive/people';
import { load, mayEdit, save, store, visitor } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** POST { id, shown } says who sees the dates and artwork. { id, remove: true } takes the deep dive and everything added to it away for good. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as { id?: string; shown?: unknown; remove?: unknown } | null, id = b?.id ?? '';
  if (!ours(req) || !SLUG.test(id)) return json({ error: 'broke' }, 400);
  if (!await mayEdit(visitor(req.headers))) return json({ error: 'slow' }, 429);
  const [a, y, deck] = await Promise.all([accessOf(id), whois(req), load<Deck>(`dd:deck:${id}`)]); if (!a || !deck) return json({ error: 'missing' }, 404);
  if (b!.remove === true) {
    if (a.old || !canEdit(a, y)) return json({ error: 'theirs' }, 403);
    const s = store()!, plan = deck.before ?? id, own = deck.before ? [] : (await Promise.all([load<string>(`dd:live:${id}`), load<string>(`dd:after:${id}`)])).filter((x): x is string => !!x);
    for (const slug of [id, ...own]) await s.del(...['deck', 'own', 'card', 'art', 'artat', 'camp', 'now', 'ideas'].map(k => `dd:${k}:${slug}`));
    if (deck.before) await s.del(...['live', 'after'].filter((_, i) => (i === 0) === (deck.phase === 'during')).map(k => `dd:${k}:${plan}`)); else await s.del(`dd:live:${id}`, `dd:after:${id}`);
    await s.zrem('dd:all', id, ...own);
    return json({ gone: true });
  }
  if (!member(a, y.me)) return json({ error: 'theirs' }, 403);
  const { shown: _, ...rest } = a, now: Access = b!.shown === true ? { ...rest, shown: true } : rest; await save(`dd:own:${id}`, now, 365 * 86_400);
  return json({ shown: !!now.shown });
}
