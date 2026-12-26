import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { createElement as h } from 'react';
import { backdrop, FACE, fit } from '@/lib/deepdive/card';
import { sharedDeck } from '@/lib/deepdive/shared';

export const dynamic = 'force-dynamic';

const uri = (type: string, b: Buffer) => `data:${type};base64,${b.toString('base64')}`;
/** Their channel picture. YouTube's own servers only, and the flower has a plain middle without it. */
async function face(url: string): Promise<string | null> {
  try {
    if (!/^https:\/\/[a-z0-9-]+\.(ggpht|googleusercontent)\.com\//.test(url)) return null;
    const r = await fetch(url.replace(/=s\d+/, '=s400'), { signal: AbortSignal.timeout(2500) }), type = r.headers.get('content-type') ?? '';
    return r.ok && /^image\/(jpeg|png)$/.test(type) ? uri(type, Buffer.from(await r.arrayBuffer())) : null;
  } catch { return null; }
}

/** GET /deep-dive/:id/card.jpg → the picture that comes up when a deep dive is shared. */
export async function GET(req: NextRequest) {
  const d = await sharedDeck(req.nextUrl.searchParams.get('id') ?? ''), ours = () => NextResponse.redirect(new URL('/deep-dive/share.jpg', `https://${req.headers.get('host')}`), { status: 302, headers: { 'Cache-Control': 'no-store' } });
  if (!d) return ours();
  try {
    const [font, img] = await Promise.all([readFile(path.join(process.cwd(), 'src/lib/deepdive/fonts/BricolageGrotesque-Bold.ttf')), face(d.avatar)]), { lines, size } = fit(d.artist);
    const at = { position: 'absolute' as const, display: 'flex' as const };
    const png = await new ImageResponse(h('div', { style: { ...at, width: 1200, height: 630, fontFamily: 'Bricolage', color: '#fffaf0' } },
      h('img', { src: uri('image/svg+xml', Buffer.from(backdrop(d.look))), width: 1200, height: 630, style: { position: 'absolute', left: 0, top: 0 } }),
      img && h('img', { src: img, width: FACE.size, height: FACE.size, style: { position: 'absolute', left: FACE.left, top: FACE.top, borderRadius: FACE.size } }),
      h('div', { style: { ...at, left: 60, top: 40, width: 600, height: 460, flexDirection: 'column', justifyContent: 'center' } },
        ...lines.map((l, i) => h('div', { key: i, style: { display: 'flex', whiteSpace: 'nowrap', fontSize: size, lineHeight: .92, letterSpacing: -size * .015 } }, l)),
        h('div', { style: { display: 'flex', fontSize: 42, letterSpacing: -.8, marginTop: 24 } }, 'YouTube deep dive')),
      h('div', { style: { ...at, left: 118, top: 531, fontSize: 28, letterSpacing: -.4 } }, 'Made with Bloom')),
    { width: 1200, height: 630, fonts: [{ name: 'Bricolage', data: font, weight: 700, style: 'normal' }] }).arrayBuffer();
    // WhatsApp ignores big pictures, so it goes out as a small one.
    const sharp = await import('sharp').then(m => m.default).catch(() => null), jpg = sharp ? await sharp(Buffer.from(png)).jpeg({ quality: 86, mozjpeg: true }).toBuffer() : null;
    return new NextResponse(new Uint8Array(jpg ?? Buffer.from(png)), { headers: { 'Content-Type': jpg ? 'image/jpeg' : 'image/png', 'Cache-Control': 'public, max-age=600, s-maxage=600', 'X-Robots-Tag': 'noindex, noimageindex' } });
  } catch (e) { console.error('deep dive card', e); return ours(); }
}
