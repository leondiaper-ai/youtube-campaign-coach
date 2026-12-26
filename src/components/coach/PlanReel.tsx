'use client';

import { useEffect, useRef, useState } from 'react';
import { compact, fullDate, shortDate } from '@/lib/coach/landingModel';
import type { Frame, Scene } from '@/lib/coach/planReel';

function Picture({ frame }: { frame: Frame }) {
  const { upload } = frame;
  const words = <>
    <time dateTime={frame.date} title={fullDate(frame.date)}>{shortDate(frame.date)}</time>
    <span className="say"><b>{frame.title}</b>{upload ? <small>{upload.views == null ? frame.note : `${compact(upload.views)} views`} ↗</small> : frame.note && <small>{frame.note}</small>}</span>
  </>;
  const look = `frame ${frame.shape} ${frame.format ?? 'up'} ${frame.lit ? 'main' : ''}`;
  if (!upload) return <div className={look}>{words}</div>;
  return <a className={look} href={`https://www.youtube.com/watch?v=${upload.id}`} target="_blank" rel="noopener noreferrer">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`https://i.ytimg.com/vi/${upload.id}/mqdefault.jpg`} alt="" loading="lazy" />{words}
  </a>;
}

/** The plan as a storyboard. Every frame is one thing to make, in the shape it goes out in. Swipe it, or jump to a stage. */
export default function PlanReel({ scenes, name }: { scenes: Scene[]; name: string }) {
  const reel = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const lefts = () => {
    const box = reel.current;
    if (!box) return [];
    const inset = parseFloat(getComputedStyle(box).paddingLeft) || 0;
    return Array.from(box.children, child => (child as HTMLElement).offsetLeft - box.offsetLeft - inset);
  };
  useEffect(() => {
    const box = reel.current;
    if (!box) return;
    const read = () => {
      const at = lefts(), end = box.scrollLeft + box.clientWidth >= box.scrollWidth - 4 && box.scrollLeft > 4;
      setOn(end ? at.length - 1 : Math.max(0, at.filter(left => left <= box.scrollLeft + 60).length - 1));
    };
    box.addEventListener('scroll', read, { passive: true });
    return () => box.removeEventListener('scroll', read);
  }, []);
  return <div className="story">
    {scenes.length > 1 && <div className="hops" role="group" aria-label={`Jump to a stage of ${name}`}>{scenes.map((scene, i) => <button key={scene.name} type="button" aria-pressed={on === i}
      onClick={() => reel.current?.scrollTo({ left: lefts()[i] ?? 0, behavior: window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })}>{scene.name}</button>)}</div>}
    <div className="reel" ref={reel} role="group" aria-label={`What to make for ${name}`} tabIndex={0}>
      {scenes.map(scene => <section key={scene.name} aria-label={scene.name}>
        <h3>{scene.name}</h3>
        <ol>{scene.frames.map(frame => <li key={frame.key}><Picture frame={frame} /></li>)}</ol>
      </section>)}
    </div>
  </div>;
}

/** The same frames, thumbnail-sized, so a closed line still shows how much there is to make. */
export function MiniReel({ scenes }: { scenes: Scene[] }) {
  return <span className="mini" aria-hidden="true">{scenes.flatMap(scene => scene.frames).filter(frame => !frame.upload).map(frame => <i key={frame.key} className={`${frame.shape} ${frame.lit ? 'main' : ''}`} />)}</span>;
}
