'use client';

import { useEffect, useRef, useState } from 'react';
import { channelSnapshot, type SnapshotInput } from '@/lib/channelSnapshot';
import './board.css';

/** One button for a quick channel snapshot, the same everywhere. It shows what you're about to send, then shares or copies it. */
export default function ShareSnapshot({ snapshot, className = 'btn' }: { snapshot: SnapshotInput; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [phone, setPhone] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (text) ref.current?.showModal(); }, [text]);

  const copy = () => navigator.clipboard.writeText(text!).then(() => 'Copied', () => 'Couldn’t copy it. Try again.').then(words => { setSaid(words); window.setTimeout(() => setSaid(''), 2200); });
  const share = () => navigator.share({ title: `${snapshot.name} on YouTube`, text: text! }).catch((error: Error) => { if (error.name !== 'AbortError') void copy(); });

  // It can sit inside a row that opens when you tap it.
  return <span className="contents" onClick={event => event.stopPropagation()}>
    <button type="button" className={className} onClick={() => { setPhone(!!navigator.share && window.matchMedia('(pointer:coarse)').matches); setText(channelSnapshot(snapshot)); }}>Share snapshot</button>
    {text && <dialog ref={ref} className="sheet slim" aria-label={`Channel snapshot for ${snapshot.name}`} onClose={() => { setText(null); setSaid(''); }} onClick={event => { if (event.target === ref.current) ref.current?.close(); }}>
      <button type="button" className="shut" onClick={() => ref.current?.close()} aria-label="Close">×</button>
      <div className="head"><h2 className="bigtype">{snapshot.name}</h2><p>Channel snapshot, ready to send.</p></div>
      <div className="main">
        <pre className="m-0 whitespace-pre-wrap text-[16px] leading-[1.55]" style={{ fontFamily: 'inherit' }}>{text}</pre>
        <div className="flex flex-wrap gap-2 mt-6">
          {phone && <button type="button" className="btn solid" onClick={share}>Share</button>}
          <button type="button" className={phone ? 'btn' : 'btn solid'} onClick={copy}><span aria-live="polite">{said || 'Copy'}</span></button>
        </div>
      </div>
    </dialog>}
  </span>;
}
