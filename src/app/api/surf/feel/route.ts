import { NextRequest, NextResponse } from 'next/server';
import { comeStore, GOOGLE_KEY, GoogleKeys, opens } from '@/lib/comeKeys';

/**
 * POST { t, v }: Gemini listens to one YouTube video and says where the music builds, hits and calms down, so the camera in "come play here" can move with it.
 * It's a workshop tool, not part of the site: test copies only, and only with Leon's private link. What it says is checked and then kept in the page itself,
 * so nobody visiting ever sets it off. It runs on his free Google key. Times and feelings only, never words from a song.
 */
export const maxDuration = 120;
export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const schema = { type: 'object', required: ['bpm', 'parts'], properties: {
  bpm: { type: 'integer' }, mood: { type: 'string' },
  parts: { type: 'array', items: { type: 'object', required: ['at', 'kind', 'power'], properties: { at: { type: 'string' }, kind: { type: 'string' }, power: { type: 'integer' } } } } } };
const ASK = `Listen to the music in this video from start to finish. Ignore the pictures. I am going to move a camera in time with it.
bpm: the tempo in beats a minute.
mood: two or three plain words for how it feels.
parts: every point where the music clearly changes in size, in order, starting with 00:00. Usually 8 to 20 of them.
at: when that change happens, as MM:SS, as exactly as you can hear it. For a drop or a chorus, the moment it lands, not the build before it.
kind: one of silence, talking, intro, verse, build, chorus, drop, break, solo, outro.
power: 0 to 10, how loud and full the music is from that point, compared with the rest of this same recording. 10 is its biggest moment.
Never write down any words from the song.`;

export async function POST(req: NextRequest) {
  const store = process.env.VERCEL_ENV === 'production' ? null : await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const b = await req.json().catch(() => null);
  if (!opens(b?.t)) return reply({ error: 'link' }, 403);
  if (typeof b.v !== 'string' || !/^[\w-]{11}$/.test(b.v)) return reply({ error: 'video' }, 400);
  const k = await store.get<GoogleKeys>(GOOGLE_KEY);
  if (!k?.gemini) return reply({ error: 'key' }, 404);
  const model = typeof b.model === 'string' && /^gemini-[\d.]+-flash(-lite)?$/.test(b.model) ? b.model : k.model;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(110_000),
    headers: { 'x-goog-api-key': k.gemini, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ fileData: { fileUri: `https://www.youtube.com/watch?v=${b.v}` }, videoMetadata: { endOffset: '720s', fps: 0.2 } }, { text: ASK }] }],
      generationConfig: { temperature: 0, mediaResolution: 'MEDIA_RESOLUTION_LOW', responseMimeType: 'application/json', responseJsonSchema: schema } }) });
  const j = await r.json().catch(() => null);
  if (!r.ok) return reply({ error: `gemini_${r.status}`, why: String(j?.error?.message ?? '').slice(0, 300), model }, 502);
  try {
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    return reply({ v: b.v, model, ...JSON.parse((j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('')) });
  } catch { return reply({ error: 'unreadable', model }, 502); }
}
