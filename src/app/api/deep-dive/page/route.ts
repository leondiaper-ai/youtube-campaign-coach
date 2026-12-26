import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { tagged } from '@/lib/deepdive/card';
import { sharedDeck } from '@/lib/deepdive/shared';

export const dynamic = 'force-dynamic';

let page: Promise<string> | null = null;
/** The page as it's written, or as it's served if the file didn't come along. */
const html = (origin: string) => (page ??= readFile(path.join(process.cwd(), 'public/deep-dive/index.html'), 'utf8').catch(() => fetch(`${origin}/deep-dive/index.html`).then(r => { if (!r.ok) throw new Error('page'); return r.text(); })).catch(e => { page = null; throw e; }));

/** GET /deep-dive/:id → the same page as ever, introduced by the artist's name when it's shared. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '', origin = `https://${req.headers.get('host')}`;
  const [body, d] = await Promise.all([html(origin), sharedDeck(id)]);
  return new NextResponse(d ? tagged(body, d, origin) : body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-cache' } });
}
