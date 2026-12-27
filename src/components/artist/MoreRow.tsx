import type { ReactNode } from 'react';
import './next.css';

/** One thing worth knowing, answered in a line. Tap it for the figures behind the answer. */
export default function MoreRow({ name, says, children }: { name: string; says: ReactNode; children: ReactNode }) {
  return <details className="closer">
    <summary><h3 className="bigtype">{name}</h3><p>{says}</p></summary>
    <div className="behind">{children}</div>
  </details>;
}
