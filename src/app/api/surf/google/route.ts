import { NextRequest, NextResponse } from 'next/server';
import { comeStore, GOOGLE_KEY, GoogleKeys, opens, turn } from '@/lib/comeKeys';
import { pickModel } from '@/lib/comeGemini';

/**
 * GET: whether "never played here" can fly and read today. GET ?go=1: the map key, as somebody sets off. A map key is always visible to the page
 * that draws the map, so each one handed out is counted, and when the day's are gone the page flies without Google's map. Never the Gemini one.
 * POST { t, gemini?, maps? }: Leon adds his keys. `t` is from his private link. A Gemini key is tried with Google before it's kept.
 * Adding keys works on a test copy only.
 */
export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const off = () => process.env.VERCEL_ENV === 'production';

/** Google allows this key about 100 maps a day. One visit uses one, however many places they fly to. */
const DAILY_MAPS = 90, HOURLY_PER_VISITOR = 12;
export async function GET(req: NextRequest) {
  const store = await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const k = await store.get<GoogleKeys>(GOOGLE_KEY);
  if (req.nextUrl.searchParams.get('go') !== '1') return reply({ maps: !!k?.maps, gemini: !!k?.gemini });
  if (!k?.maps || await turn(store, 'maps', req.headers, HOURLY_PER_VISITOR, DAILY_MAPS) !== 'ok') return reply({ maps: null });
  return reply({ maps: k.maps });
}

export async function POST(req: NextRequest) {
  const store = off() ? null : await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const b = await req.json().catch(() => null);
  if (!opens(b?.t)) return reply({ error: 'link' }, 403);
  const had = (await store.get<GoogleKeys>(GOOGLE_KEY)) ?? {}, clean = (v: unknown) => typeof v === 'string' && /^[\w.\-]{20,200}$/.test(v.trim()) ? v.trim() : null;
  if (b.gemini) {
    const key = clean(b.gemini), model = key ? await pickModel(key).catch(() => null) : null;
    if (!key || !model) return reply({ error: 'gemini' }, 400);
    await store.set(GOOGLE_KEY, { ...had, gemini: key, model });
    return reply({ ok: true, model });
  }
  const key = clean(b.maps);
  if (!key) return reply({ error: 'maps' }, 400);
  await store.set(GOOGLE_KEY, { ...had, maps: key });
  return reply({ ok: true });
}
