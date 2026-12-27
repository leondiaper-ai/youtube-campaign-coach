import { NextResponse, type NextRequest } from 'next/server';
import { getLabelWorkspace } from './labels';

/**
 * The one check on a label's login. The middleware uses it for every address, and each route that takes a label's
 * name or plan in what it's sent uses it again. Nothing that belongs to a label is read or changed without it.
 */
const PASSWORDS: Record<string, string | undefined> = {
  partisan: process.env.LABEL_PASSWORD_PARTISAN,
  futureclassic: process.env.LABEL_PASSWORD_FUTURECLASSIC,
  community: process.env.LABEL_PASSWORD_COMMUNITY,
  'universal-music-philippines': process.env.LABEL_PASSWORD_UNIVERSAL_MUSIC_PHILIPPINES,
};
export const LABEL_COOKIE = 'label_workspace';
export const isLabelSlug = (label: string) => Object.prototype.hasOwnProperty.call(PASSWORDS, label);
export const labelPassword = (label: string) => isLabelSlug(label) ? PASSWORDS[label] : undefined;

export async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(async v => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(v)))));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function sessionToken(label: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(label)));
  return label + '.' + Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
}

/** Signed in to this label. A label we don't know, or one with no password set, never is. */
export async function hasLabelSession(request: Pick<NextRequest, 'cookies'>, label: string): Promise<boolean> {
  const secret = labelPassword(label);
  return !!secret && sameSecret(request.cookies.get(LABEL_COOKIE)?.value ?? '', await sessionToken(label, secret));
}

/** The label a ?market= value means, by any name it goes by. */
export function labelOfMarket(market: unknown): string | null {
  if (typeof market !== 'string') return null;
  const value = market.trim().toLowerCase();
  return getLabelWorkspace(value)?.slug ?? (value.startsWith('label-') ? value.slice(6) : null);
}
/** The label a saved plan (name--label-x) or a label's own record (label-x:name) belongs to. */
export function labelOfRecord(ref: unknown): string | null {
  if (typeof ref !== 'string') return null;
  const value = ref.trim().toLowerCase();
  return value.includes('--label-') ? value.split('--label-').pop()! : value.match(/^label-([^:]+):/)?.[1] ?? null;
}

/** For a route to call before it reads or changes anything: the refusal to send back, or null to carry on. */
export async function labelRefused(request: Pick<NextRequest, 'cookies'>, { markets = [], records = [] }: { markets?: unknown[]; records?: unknown[] }): Promise<NextResponse | null> {
  const labels = Array.from(new Set([...markets.map(labelOfMarket), ...records.map(labelOfRecord)])).filter((l): l is string => l !== null);
  for (const label of labels) if (!await hasLabelSession(request, label)) {
    return NextResponse.json({ error: 'Sign in to this label first.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  }
  // With the main site's login on, someone signed in only to a label can save things for that label and nothing else.
  if (!labels.length && request.cookies.get(LABEL_COOKIE)) {
    const { boardOf, readLock, signedIn } = await import('./siteLock');
    const lock = await readLock();
    if (lock?.on && !await signedIn(request, lock) && !await boardOf(request)) return NextResponse.json({ error: 'Sign in first.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  }
  return null;
}
