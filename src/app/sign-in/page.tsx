import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readLock, safeReturn, signedIn } from '@/lib/siteLock';
import { SignIn } from './Door';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ to?: string | string[] }> }) {
  const to = safeReturn((await searchParams).to), lock = await readLock().catch(() => null);
  // Nothing to sign in to, or already in.
  if (lock && (!lock.on || await signedIn({ cookies: await cookies() } as unknown as Parameters<typeof signedIn>[0], lock))) redirect(to);
  return <SignIn to={to} />;
}
