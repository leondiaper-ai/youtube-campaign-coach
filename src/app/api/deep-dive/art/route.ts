import { NextRequest, NextResponse } from 'next/server';
import { load, mayEdit, save, store, visitor } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';
const SLUG = /^[a-z0-9]{1,24}-[0-9a-f]{10}$/, YEAR = 365 * 86_400;

/** The release artwork, for the channel page mock-up. It can be unreleased, so it's only ever served beside its deck's own link. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '', art = SLUG.test(id) ? await load<{ jpg: string }>(`dd:art:${id}`) : null;
  if (!art) return NextResponse.json({ error: 'missing' }, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(art.jpg, 'base64')), { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, noimageindex', 'Cache-Control': 'private, max-age=300' } });
}

/** POST { id, image } keeps it. POST { id, image: null } takes it off again. The deck itself is never changed. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; image?: unknown } | null, id = body?.id ?? '';
  if (!SLUG.test(id) || !(await mayEdit(visitor(req.headers)))) return NextResponse.json({ error: 'slow' }, { status: 429 });
  const deck = await load<Deck>(`dd:deck:${id}`);
  if (!deck?.slides.some(s => s.id === 'home')) return NextResponse.json({ error: 'missing' }, { status: 404 });
  if (body?.image === null) { await store()?.del(`dd:art:${id}`, `dd:artat:${id}`); return NextResponse.json({ artwork: null }); }
  const jpg = typeof body?.image === 'string' && body.image.length < 900_000 ? body.image.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/)?.[1] : null, bytes = jpg ? Buffer.from(jpg, 'base64') : null;
  if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return NextResponse.json({ error: 'picture' }, { status: 400 });
  const artwork = String(Date.now());
  await Promise.all([save(`dd:art:${id}`, { jpg }, YEAR), save(`dd:artat:${id}`, artwork, YEAR)]);
  return NextResponse.json({ artwork });
}
