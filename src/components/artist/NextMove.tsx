import type { NextMove as Move } from '@/lib/nextMove';
import './next.css';

/** The lit block that leads an artist's page: one thing to do, one reason, and the video it's about. */
export default function NextMove({ move, studio = true }: { move: Move | null; /** Off for people who can't open the artist's Studio. */ studio?: boolean }) {
  if (!move) return null;
  const { video } = move;
  return <section className="nextup" data-lead="" aria-labelledby="next-move">
    <div>
      <p className="eye">Do this next</p>
      <h2 id="next-move" className="bigtype">{move.title}</h2>
      <p className="why">{move.why}</p>
      {studio && move.studio && <p className="studio"><b>Check in YouTube Studio</b> {move.studio}</p>}
    </div>
    {video && <a className={video.short ? 'vid tall' : 'vid'} href={video.short ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`} alt="" width={320} height={180} />
      <span>{video.title}{'\u00a0'}<span aria-hidden="true">↗</span></span>
    </a>}
  </section>;
}
