import { createHash, timingSafeEqual } from 'node:crypto';

/** The fingerprint of Leon's private link. The link itself was only given to him, so this is safe in a public repository. Lost it? Make a new key and put its fingerprint here. */
const OWNER = 'c10145a59ac4d2136aa8f3f77ff064901fbf32337a1bb55be1e16721ac03e572';
export function isUsageOwner(key: unknown): boolean {
  return typeof key === 'string' && /^[\w-]{43}$/.test(key) && timingSafeEqual(createHash('sha256').update(`usage-owner:${key}`).digest(), Buffer.from(OWNER, 'hex'));
}
