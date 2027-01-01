import { NextRequest, NextResponse } from 'next/server';
import { comeStore, GOOGLE_KEY, GoogleKeys, opens } from '@/lib/comeKeys';
import { pickModel } from '@/lib/comeGemini';

/**
 * GET: the map key for "never played here", if there is one. A map key is always visible to the page that draws the map. Never the Gemini one.
 * POST { t, gemini?, maps? }: Leon adds his keys. `t` is from his private link. A Gemini key is tried with Google before it's kept.
 * Test copies only, like the page.
 */
export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const off = () => process.env.VERCEL_ENV === 'production';

export async function GET() {
  const store = off() ? null : await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const k = await store.get<GoogleKeys>(GOOGLE_KEY);
  return reply({ maps: k?.maps ?? null, gemini: !!k?.gemini });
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
