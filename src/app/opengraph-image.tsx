import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

/** The picture a link shows in WhatsApp, Slack and email. One for every page: it never names an artist, so it can't give anything away. */
export const alt = 'YouTube Campaign Coach';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  const font = await readFile(join(process.cwd(), 'src/lib/deepdive/fonts/BricolageGrotesque-Bold.ttf'));
  const arch = (w: number, colour: string) => <div style={{ position: 'absolute', bottom: 0, left: (440 - w) / 2, width: w, height: w * 0.5 + 190, borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2, borderStyle: 'solid', borderWidth: '26px 26px 0 26px', borderColor: colour, display: 'flex' }} />;
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: 'linear-gradient(120deg,#111 45%,#5a1d12)', color: '#f6efe0', fontFamily: 'Big' }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingLeft: 72, width: 740 }}>
        <div style={{ fontSize: 112, lineHeight: 0.95, letterSpacing: -3, display: 'flex' }}>YouTube Campaign Coach</div>
        <div style={{ fontSize: 34, marginTop: 34, color: '#d6cfc0', display: 'flex' }}>What’s happening, and what to do next.</div>
      </div>
      <div style={{ position: 'absolute', right: 48, bottom: 0, width: 440, height: 520, display: 'flex' }}>
        {arch(440, '#ff4a1c')}{arch(320, '#ff6a3a')}{arch(200, '#ffb25a')}
      </div>
    </div>,
    { ...size, fonts: [{ name: 'Big', data: font, weight: 700, style: 'normal' }] },
  );
}
