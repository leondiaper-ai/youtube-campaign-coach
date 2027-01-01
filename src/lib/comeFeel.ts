/**
 * One song as a short line: its tempo, then every change as the second it happens, the first letter of what it is, and how big the music is from there, 0 to 10.
 * "92 0i3 18v3 60c8" is 92 beats a minute, a quiet intro, a quiet verse at 18 seconds and a big chorus at 1:00.
 */
type Heard = { bpm?: number; parts?: { at: string; kind: string; power: number }[] };
export function feelLine(h: Heard): string {
  const parts = (h.parts ?? []).map(p => ({ t: String(p.at).split(':').map(Number).reduce((m, n) => m * 60 + n, 0), k: (String(p.kind)[0] ?? 'x').toLowerCase(), p: Math.max(0, Math.min(10, Math.round(p.power))) }))
    .filter(p => Number.isFinite(p.t) && Number.isFinite(p.p) && /[a-z]/.test(p.k)).sort((a, b) => a.t - b.t).filter((p, i, l) => !i || p.t > l[i - 1].t);
  return `${Math.round(h.bpm || 90)} ${parts.map(p => `${p.t}${p.k}${p.p}`).join(' ')}`;
}
/** Gemini sometimes makes a song up, and it shows: everything changes on the dot of five or fifteen seconds. Real music doesn't, so those are left out. */
export function soundsReal(line: unknown): boolean {
  if (typeof line !== 'string' || line.length > 400 || !/^\d{2,3}( \d{1,3}[a-z]\d{1,2})+$/.test(line)) return false;
  const at = line.split(' ').slice(1).map(x => parseInt(x, 10)).filter(Boolean);
  return at.length >= 3 && at.filter(t => t % 5 === 0).length / at.length <= 0.62;
}
