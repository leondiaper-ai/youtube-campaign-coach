
'use client';
import { useState } from 'react';

export default function DeleteCampaignButton({ slug, name, onDeleted, labelled = false }: {
  slug: string; name: string; onDeleted: () => void; labelled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy || !window.confirm(`Delete “${name}” and its saved timeline? This cannot be undone.`)) return;
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/coach', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not delete campaign');
      onDeleted();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not delete campaign'); }
    finally { setBusy(false); }
  }
  return <div>
    <button type="button" aria-label={`Delete ${name}`} title={`Delete ${name}`} disabled={busy}
      onClick={() => void remove()} className={labelled ? 'btn text-[#8a1f0c]' : ''} style={labelled ? undefined : { minWidth: 44, minHeight: 44, padding: 0, textAlign: 'right', color: '#8A857B', cursor: busy ? 'wait' : 'pointer', fontSize: 22 }}>
      {busy ? '…' : labelled ? '× Delete campaign' : '×'}
    </button>
    {error && <p role="alert" style={{ color: '#9B3931', fontSize: 13 }}>{error}</p>}
  </div>;
}
