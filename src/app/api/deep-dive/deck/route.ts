import { NextRequest, NextResponse } from 'next/server';
import type { Idea } from '@/lib/deepdive/ideas';
import { accessOf, canEdit, canOpen, canSee, holds, madeIt, member, whois, type Team } from '@/lib/deepdive/people';
import { load } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';

/** GET ?id=slug → a finished deep dive. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const deck = /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(id) ? await load<Deck>(`dd:deck:${id}`) : null;
  const [a, y] = deck ? await Promise.all([accessOf(id), whois(req)]) : [null, { me: null, device: null }];
  if (deck && !canOpen(a, y)) return NextResponse.json({ error: 'private', signed: !!y.me }, { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
  // Every stop on the loop hangs off the plan.
  const plan = deck ? deck.before ?? id : null, [live, after] = plan ? await Promise.all([load<string>(`dd:live:${plan}`), load<string>(`dd:after:${plan}`)]) : [null, null];
  const [art, camp, team] = deck ? await Promise.all([load<string | { at: string; priv?: boolean }>(`dd:artat:${id}`), load<{ priv?: boolean }>(`dd:camp:${plan}`), a?.team && member(a, y.me) ? load<Team>(`dd:team:${a.team}`) : null]) : [null, null, null];
  const priv = typeof art === 'object' && !!art?.priv, artwork = art && canSee(a, y, priv) ? (typeof art === 'string' ? art : art.at) : null;
  // What this person can do here. It isn't part of the deck, so it's never saved with it.
  const made = madeIt(a, y), ideas = made && deck?.advice ? await load<Idea[]>(`dd:ideas:${plan}`) ?? [] : null, you = { signed: !!y.me, some: !!(y.me || y.device), made, ...(ideas ? { ideas: Object.fromEntries(ideas.map(i => [i.key, i.done ? 'done' : 'on'])) } : {}), kept: !made && !!deck && await holds(id, y), edit: canEdit(a, y), ...(team ? { team: team.name } : {}), ...(a ? { own: canEdit(a, y) } : {}), shown: !!a?.shown, openArt: !!art && !priv, ...(a?.typed ? { typed: true } : {}), ...(a?.old ? { old: true } : {}), private: !!a?.typed || priv || !!camp?.priv };
  return deck ? NextResponse.json({ ...deck, you, ...(artwork ? { artwork } : {}), ...(live || after || deck.before ? { stops: { plan, live, after } } : {}) }, { headers: { 'Cache-Control': 'private, no-store' } }) : NextResponse.json({ error: 'missing' }, { status: 404 });
}
