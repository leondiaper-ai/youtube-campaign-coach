import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { forgetLock, LOCK_KEY, redis, type Lock } from './siteLock';

/** The one link that lets Leon choose the password. It works once. If it runs out or he changes phone, make a new one and put its fingerprint here. */
export const SETUP = { hash: '080a9617dbc593d15b1a28386186903aa609c414acb9e82698fa8a5b090c3ea2', until: '2027-01-24' };
export const SHORTEST = 10, LONGEST = 200;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const stretch = (password: string, salt: string) => scryptSync(password.normalize('NFKC'), salt, 32);
const usedKey = () => `${LOCK_KEY()}:setup:${SETUP.hash.slice(0, 16)}`;

/** Whether this is the set-up link, unused and in date. */
export async function canSetUp(key: unknown, now = Date.now()): Promise<boolean> {
  if (typeof key !== 'string' || !/^[\w-]{43}$/.test(key) || sha(key) !== SETUP.hash || now >= Date.parse(SETUP.until)) return false;
  return !(await redis([['EXISTS', usedKey()]]))?.[0];
}

const write = async (lock: Lock) => { await redis([['SET', LOCK_KEY(), JSON.stringify(lock)]]); forgetLock(); };

/** Chooses the password and turns the login on. The browser that did it can change it later or turn it off. */
export async function choose(password: string, { viaLink }: { viaLink: boolean }): Promise<{ lock: Lock; keeper: string } | null> {
  // Taken first, so one link can't be used twice.
  if (viaLink && (await redis<string | null>([['SET', usedKey(), new Date().toISOString(), 'NX']]))?.[0] !== 'OK') return null;
  const salt = randomBytes(16).toString('hex'), keeper = randomBytes(32).toString('base64url');
  const lock: Lock = { on: true, v: randomBytes(12).toString('hex'), salt, hash: stretch(password, salt).toString('hex'), keeper: sha(keeper), since: new Date().toISOString() };
  await write(lock);
  return { lock, keeper };
}
export const turn = async (lock: Lock, on: boolean) => { const next = { ...lock, on }; await write(next); return next; };
export function right(password: unknown, lock: Lock): boolean {
  return typeof password === 'string' && password.length <= LONGEST && timingSafeEqual(stretch(password, lock.salt), Buffer.from(lock.hash, 'hex'));
}

/** Ten goes in ten minutes from one place, and a few hundred an hour from everywhere. */
export async function mayTry(address: string): Promise<boolean> {
  const mine = `${LOCK_KEY()}:try:${sha(address).slice(0, 20)}:${Math.floor(Date.now() / 600_000)}`, all = `${LOCK_KEY()}:try:all:${Math.floor(Date.now() / 3_600_000)}`;
  const got = await redis<number>([['INCR', mine], ['EXPIRE', mine, 600], ['INCR', all], ['EXPIRE', all, 3600]]);
  return !!got && got[0] <= 10 && got[2] <= 300;
}
