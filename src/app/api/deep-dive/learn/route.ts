import { NextRequest, NextResponse } from 'next/server';
import { advice, approved, cases, setApproved, tally } from '@/lib/deepdive/learn';
import { ours, tidyName, whois } from '@/lib/deepdive/people';
import { pulse } from '@/lib/deepdive/pulse';
import { store } from '@/lib/deepdive/store';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** GET → what the finished campaigns say so far. Only the owner sees it. */
export async function GET(req: NextRequest) {
  const { me } = await whois(req); if (!me?.owner) return json({ error: 'theirs' }, 403);
  const [rows, yes, made, needs] = await Promise.all([cases(), approved(), store()?.zcard('dd:all'), pulse()]);
  return json({ made: made ?? 0, finished: rows.length, compared: rows.filter(r => r.went).length, advice: advice(rows), found: tally(rows), using: yes, needs });
}
/** POST { key, think } starts using a lesson. { key, think: null } stops. */
export async function POST(req: NextRequest) {
  const { me } = await whois(req); if (!ours(req) || !me?.owner) return json({ error: 'theirs' }, 403);
  const b = await req.json().catch(() => null) as { key?: string; think?: unknown } | null, key = b?.key ?? '', yes = await approved(); if (!['build', 'hero', 'extend', 'release', 'always'].includes(key)) return json({ error: 'broke' }, 400);
  const think = tidyName(b!.think, 160); if (think) yes[key] = { think, at: new Date().toISOString().slice(0, 10) }; else delete yes[key];
  await setApproved(yes); return json({ using: yes });
}
