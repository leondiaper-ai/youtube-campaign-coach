import { NextRequest, NextResponse } from 'next/server';
import { comeStore, GOOGLE_KEY, GoogleKeys } from '@/lib/comeKeys';
import { feelLine, soundsReal } from '@/lib/comeFeel';

/**
 * Where the music builds, hits and calms down, so the camera in "come play here" can move with it.
 * GET: every song that's been listened to, as short lines (see comeFeel.ts). Times and feelings only, never words from a song.
 * POST { v, where: [from, to] }: Gemini says when the first song starts between those seconds. What it finds is written into the page.
 * POST { v }: Gemini listens to one YouTube video, on Leon's free Google key. POST { keep: { id: line } }: saves what it heard, once it's been looked at.
 * Both POSTs are a workshop: they only answer on a test copy, which sits behind our own login, so nobody visiting the site can ever set one off.
 */
export const maxDuration = 120;
export const dynamic = 'force-dynamic';
const FEEL_KEY = 'surf:come:feel:v1';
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
/** Old films open with credits, chat and tuning up. This finds the second the first song starts, so the page can go straight to it. */
const WHERE = `Listen to this recording of a live show. I want to skip to the exact moment the first song starts.
Ignore speech, announcers, interviews, crowd noise, tuning up, and music playing quietly under somebody talking or under opening credits.
first: when the band or DJ properly starts playing the first song, as MM:SS from the start of what you were given. 00:00 if it is already playing. "none" if there is no song.
talk: every stretch longer than 15 seconds where there is talking or silence and no song, as { from, to } in MM:SS.
Never write down any words.`;
const whereSchema = { type: 'object', required: ['first', 'talk'], properties: { first: { type: 'string' }, talk: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' } } } } } };
const secs = (s: unknown) => String(s).split(':').map(Number).reduce((m, n) => m * 60 + n, 0);

export async function GET() {
  const store = await comeStore();
  return reply({ songs: (store && await store.get<Record<string, string>>(FEEL_KEY)) ?? {} });
}

export async function POST(req: NextRequest) {
  const store = process.env.VERCEL_ENV !== 'preview' ? null : await comeStore();
  if (!store) return reply({ error: 'off' }, 404);
  const b = await req.json().catch(() => null);
  if (b?.keep && typeof b.keep === 'object') {
    const had = (await store.get<Record<string, string>>(FEEL_KEY)) ?? {}, left: string[] = [];
    for (const [id, line] of Object.entries(b.keep).slice(0, 1000)) /^[\w-]{11}$/.test(id) && soundsReal(line) ? had[id] = line as string : left.push(id);
    await store.set(FEEL_KEY, had);
    return reply({ songs: Object.keys(had).length, left });
  }
  if (typeof b?.v !== 'string' || !/^[\w-]{11}$/.test(b.v)) return reply({ error: 'video' }, 400);
  const k = await store.get<GoogleKeys>(GOOGLE_KEY);
  if (!k?.gemini) return reply({ error: 'key' }, 404);
  const model = typeof b.model === 'string' && /^gemini-[\d.]+-flash(-lite)?$/.test(b.model) ? b.model : k.model;
  const w = Array.isArray(b.where) && b.where.length === 2 && b.where.every((n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 20_000) ? b.where as number[] : null;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(110_000),
    headers: { 'x-goog-api-key': k.gemini, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ fileData: { fileUri: `https://www.youtube.com/watch?v=${b.v}` }, videoMetadata: { ...(w && { startOffset: `${w[0]}s` }), endOffset: `${w ? w[1] : 720}s`, fps: 0.2 } }, { text: w ? WHERE : ASK }] }],
      generationConfig: { temperature: 0, mediaResolution: 'MEDIA_RESOLUTION_LOW', responseMimeType: 'application/json', responseJsonSchema: w ? whereSchema : schema } }) });
  const j = await r.json().catch(() => null);
  if (!r.ok) return reply({ error: `gemini_${r.status}`, why: String(j?.error?.message ?? '').slice(0, 300), model }, 502);
  try {
    /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
    const heard = JSON.parse((j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join(''));
    if (w) return reply({ v: b.v, model, first: Number.isFinite(secs(heard.first)) ? w[0] + secs(heard.first) : null, talk: (heard.talk ?? []).map((x: { from: string; to: string }) => [w[0] + secs(x.from), w[0] + secs(x.to)]) });
    return reply({ v: b.v, model, line: feelLine(heard) });
  } catch { return reply({ error: 'unreadable', model }, 502); }
}
