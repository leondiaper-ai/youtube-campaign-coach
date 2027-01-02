import { NextRequest, NextResponse } from 'next/server';
import { accessOf, answered, bring, canOpen, challenge, enter, hold, invite, invited, leave, mine, newId, newKey, ours, signed, SLUG, sound, stamp, tidyName, useInvite, whois, madeIt, type Card, type Person, type Team } from '@/lib/deepdive/people';
import { load, mayKnock, save, visitor } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';
const YEARS = 3 * 365 * 86_400;
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });
const teamsOf = async (me: Person) => (await Promise.all(me.teams.map(t => load<Team>(`dd:team:${t}`)))).filter((t): t is Team => !!t);
const card = async (me: Person | null) => (me ? { name: me.name, teams: await teamsOf(me), ...(me.owner ? { owner: true } : {}) } : null);

/** GET → who's here. GET ?list=1 → the deep dives they've made too. */
export async function GET(req: NextRequest) {
  const y = await whois(req), decks = req.nextUrl.searchParams.get('list') ? await mine(y, y.me?.teams[0]) : undefined;
  return json({ me: await card(y.me), some: !!y.device, ...(decks ? { decks } : {}) });
}

/** POST { do } . Signing in takes two steps: we ask the phone a question, and it answers once someone has looked at it. */
export async function POST(req: NextRequest) {
  if (!ours(req)) return json({ error: 'broke' }, 403);
  const b = await req.json().catch(() => null) as Record<string, unknown> | null, y = await whois(req); if (!b) return json({ error: 'broke' }, 400);
  if (!await mayKnock(visitor(req.headers))) return json({ error: 'slow' }, 429);
  const origin = req.headers.get('origin')!, host = new URL(origin).hostname;
  switch (b.do) {
    case 'peek': { const i = await invited(b.token, host); if (!i) return json({ error: 'spent' }, 404); return json(i.owner ? { owner: true } : { by: i.by }); }
    case 'new': {
      const name = tidyName(b.name), i = b.token ? await invited(b.token, host) : null;
      if (!name) return json({ error: 'name' }, 400); if (b.token && !i) return json({ error: 'spent' }, 404);
      const pid = newId('p'), q = await challenge({ kind: 'new', host, pid, name, ...(b.token ? { invite: String(b.token) } : {}) });
      return json({ ...q, host, id: Buffer.from(pid).toString('base64url'), name });
    }
    case 'made': {
      const a = await answered(b.ask), got = a?.kind === 'new' ? sound(a, origin, 'webauthn.create', b.client, b.auth) : null, key = got && newKey(got.auth, b.id, b.key); if (!a || !key) return json({ error: 'face' }, 400);
      if (await load(`dd:key:${key.id}`)) return json({ error: 'face' }, 409);
      let me: Person = { id: a.pid!, name: a.name!, teams: [] };
      if (a.invite) { const into = await useInvite(a.invite, host, me); if (!into) return json({ error: 'spent' }, 404); me = into; }
      // We only ask for a name. A team of one takes theirs, and grows if they invite someone.
      if (!me.teams.length) { const t: Team = { id: newId('t'), name: a.team || a.name! }; await save(`dd:team:${t.id}`, t, YEARS); me = { ...me, teams: [t.id] }; }
      await save(`dd:key:${key.id}`, { pid: me.id, key: key.key }, YEARS);
      const res = json({ me: await card(me) }); await enter(res, me); await bring(y, me); return res;
    }
    case 'in': return json({ ...await challenge({ kind: 'in', host }), host });
    case 'back': {
      const a = await answered(b.ask), got = a?.kind === 'in' ? sound(a, origin, 'webauthn.get', b.client, b.auth) : null, k = got && typeof b.id === 'string' && /^[\w-]{1,1400}$/.test(b.id) ? await load<{ pid: string; key: string }>(`dd:key:${b.id}`) : null;
      const me = k && signed(got!, k.key, b.sig) ? await load<Person>(`dd:who:${k.pid}`) : null; if (!k || !me) return json({ error: 'unknown' }, 401);
      await save(`dd:key:${b.id}`, k, YEARS); await Promise.all(me.teams.map(async t => { const v = await load<Team>(`dd:team:${t}`); if (v) await save(`dd:team:${t}`, v, YEARS); }));
      const res = json({ me: await card(me) }); await enter(res, me); await bring(y, me); return res;
    }
    // Keeping one somebody sent needs no sign-in. It only ever goes on this person's own list.
    case 'keep': {
      const id = String(b.id ?? ''), [deck, a] = SLUG.test(id) ? await Promise.all([load<Deck>(`dd:deck:${id}`), accessOf(id)]) : [null, null];
      if (!deck || !canOpen(a, y)) return json({ error: 'broke' }, 404);
      if (madeIt(a, y)) return json({ kept: true });
      const on = b.on !== false, res = json({ kept: on }), device = y.me || !on ? y.device : stamp(res, y);
      if (on && !await load(`dd:card:${id}`)) await save(`dd:card:${id}`, { slug: id, artist: deck.artist, avatar: deck.avatar, what: deck.slides[0].say.kicker.split(' · ')[1] ?? 'Deep dive', made: deck.made ?? deck.readAt } satisfies Card, 365 * 86_400);
      await hold(id, { me: y.me, device }, on); return res;
    }
    case 'out': { const res = json({ me: null }); await leave(req, res); return res; }
  }
  if (!y.me) return json({ error: 'sign' }, 401);
  switch (b.do) {
    case 'invite': return json({ token: await invite(y.me) });
    case 'join': { const me = await useInvite(String(b.token), host, y.me); if (!me) return json({ error: 'spent' }, 404); await save(`dd:who:${me.id}`, me, YEARS); return json({ me: await card(me) }); }
    case 'use': { const t = String(b.team); if (!y.me.teams.includes(t)) return json({ error: 'broke' }, 404); const me = { ...y.me, teams: [t, ...y.me.teams.filter(x => x !== t)] }; await save(`dd:who:${me.id}`, me, YEARS); return json({ me: await card(me) }); }
  }
  return json({ error: 'broke' }, 400);
}
