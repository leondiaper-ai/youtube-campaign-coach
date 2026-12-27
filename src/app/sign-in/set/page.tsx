import { readLock } from '@/lib/siteLock';
import { Choose } from '../Door';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'The team password' };

export default async function SetPage() {
  const lock = await readLock().catch(() => null);
  return <Choose on={!!lock?.on} chosen={!!lock} />;
}
