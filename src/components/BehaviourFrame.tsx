'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

/** The way back and the way to the next artist, above every Channel Behaviour page. */
export function BehaviourFrame({ artists, current, to, onPick, back, onBack, backLabel, actions, children }: {
  artists: { slug: string; name: string }[];
  current: string;
  /** Start of the address for another artist. Their slug goes on the end. */
  to?: string;
  onPick?: (slug: string) => void;
  back?: string;
  onBack?: () => void;
  backLabel: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const go = (slug: string) => onPick ? onPick(slug) : router.push(to + encodeURIComponent(slug));
  const backStyle = 'inline-flex items-center min-h-[44px] text-[15px] font-semibold text-[#f6efe0] underline-offset-4 hover:underline';
  return <>
    <div className="band night flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-4">
      {onBack ? <button type="button" onClick={onBack} className={backStyle}>← {backLabel}</button> : <Link href={back ?? '/'} className={`${backStyle} no-underline`}>← {backLabel}</Link>}
      <div className="flex flex-wrap items-center gap-2 min-w-0 max-sm:w-full">
        <select className="pick max-sm:flex-1 min-w-0 sm:w-[260px]" aria-label="Choose an artist" value={current} onChange={event => go(event.target.value)}>
          {artists.map(artist => <option key={artist.slug} value={artist.slug}>{artist.name}</option>)}
        </select>
        {actions}
      </div>
    </div>
    {children}
  </>;
}
