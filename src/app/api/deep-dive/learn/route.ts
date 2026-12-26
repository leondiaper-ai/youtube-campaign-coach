import { after, NextRequest, NextResponse } from 'next/server';
import { ARTISTS, mergeArtistLists } from '@/lib/artists';
import { listCustomArtists } from '@/lib/artistStore';
import { advice, approved, banked, bankOld, cases, lookAgain, setApproved, tally } from '@/lib/deepdive/learn';
import { channels, facts, FEW, idOf, isApproved, keepFact, lines, marketText, real, sayYes, sizes, takeBack, theYes } from '@/lib/deepdive/market';
import { ours, tidyName, whois } from '@/lib/deepdive/people';
import { pulse } from '@/lib/deepdive/pulse';
import { load, mayFill, store } from '@/lib/deepdive/store';
import type { ChannelRead } from '@/lib/deepdive/types';
import { outOfQuota, readChannel } from '@/lib/deepdive/youtube';
import { resolveChannelId } from '@/lib/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });
const followed = async () => Array.from(new Set(mergeArtistLists(ARTISTS, await listCustomArtists().catch(() => [])).map(a => (a.channelHandle ?? '').trim().toLowerCase()).filter(Boolean)));
/** Whether we've been to a channel already, under the name it's followed by. */
const been = (handle: string) => idOf(`by:${handle}`);

/** GET → what the finished campaigns, the people using it and the market say so far. Only the owner sees it. */
export async function GET(req: NextRequest) {
  const { me } = await whois(req); if (!me?.owner) return json({ error: 'theirs' }, 403);
  await bankOld().catch(() => {});
  const yes = await isApproved(), used = await banked(), own = Object.entries(await channels()).map(([id, c]) => ({ id, ...c })).sort((p, q) => q.subs - p.subs), [rows, using, made, needs, who, all, list] = await Promise.all([cases(), approved(), store()?.zcard('dd:all'), pulse(), theYes(), yes ? facts() : {}, yes ? followed() : []]);
  const xs = real(all), market = { on: yes, yes: who, few: FEW, n: xs.length, banked: used.length, channels: own.slice(0, 300), left: list.filter(h => !(been(h) in all)).length + (yes ? used.filter(c => !(idOf(c) in all)).length : 0), lines: lines(xs), sizes: sizes(xs), summary: marketText(xs) };
  // Opening this page brings a few more up to date, so it's fuller next time.
  after(async () => { try { for (let i = 0; i < 3 && await lookAgain(readChannel, mayFill); i++); } catch (e) { console.error('[deep-dive/learn]', e instanceof Error ? e.message : e); } });
  return json({ made: made ?? 0, finished: rows.length, compared: rows.filter(r => r.went).length, advice: advice(rows), found: tally(rows), using, needs, market });
}
/**
 * POST { key, think } starts using a lesson, and { key, think: null } stops. { yes: { who, when } } records YouTube's
 * written approval, { yes: null } takes it back and deletes the market, and { fill: true } reads a few more channels.
 */
export async function POST(req: NextRequest) {
  const { me } = await whois(req); if (!ours(req) || !me?.owner) return json({ error: 'theirs' }, 403);
  const b = await req.json().catch(() => null) as { key?: string; think?: unknown; yes?: { who?: unknown; when?: unknown } | null; fill?: unknown } | null; if (!b) return json({ error: 'broke' }, 400);
  if (b.yes === null) { await takeBack(); return json({ on: false }); }
  if (b.yes) {
    const who = tidyName(b.yes.who, 80), when = String(b.yes.when ?? ''); if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(when) || !(Date.parse(when) <= Date.now())) return json({ error: 'name' }, 400);
    await sayYes({ who, when, by: me.name }); return json({ on: true });
  }
  if (b.fill === true) {
    if (!await isApproved()) return json({ error: 'theirs' }, 403);
    const all = await facts(), todo = [...(await banked()).filter(c => !(idOf(c) in all)), ...(await followed()).filter(h => !(been(h) in all))], from = Date.now(); let added = 0, tried = 0;
    try {
      for (const handle of todo) {
        if (tried >= 4 || Date.now() - from > 35_000) break;
        const own = handle.startsWith('UC') && handle.length === 24, id = own ? handle : await resolveChannelId(handle), had = id && await load<ChannelRead>(`dd:read:${id}`); if (id && !had && !await mayFill()) return json({ added, left: todo.length - added, rest: true });
        tried++; if (id) await keepFact(id, had || await readChannel(id)); if (!own) await keepFact(`by:${handle}`, null); added++;
      }
    } catch (e) { if (outOfQuota(e)) return json({ added, left: todo.length - added, rest: true }); console.error('[deep-dive/fill]', e instanceof Error ? e.message : e); }
    return json({ added, left: todo.length - added });
  }
  const key = b.key ?? '', using = await approved(); if (!['build', 'hero', 'extend', 'release', 'always'].includes(key)) return json({ error: 'broke' }, 400);
  const think = tidyName(b.think, 160); if (think) using[key] = { think, at: new Date().toISOString().slice(0, 10) }; else delete using[key];
  await setApproved(using); return json({ using });
}
