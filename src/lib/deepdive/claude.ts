/**
 * The only place the deep dive spends money. Calls go through Vercel AI Gateway using the token Vercel gives each
 * request, so there is no key to keep. Off unless DEEP_DIVE_WRITER is 'on'. Paid from prepaid credit: when it runs
 * out the calls are refused and people get the plain deck.
 */
import type { Ask } from './writer';

export const writerOn = () => process.env.DEEP_DIVE_WRITER === 'on';
const MODEL = 'anthropic/claude-sonnet-5.6';

export function askClaude(headers: Headers): Ask {
  const token = headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN;
  return async (system, user, kind) => {
    if (!token) throw new Error('no gateway token');
    const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(kind === 'write' ? 60_000 : 40_000),
      body: JSON.stringify({ model: MODEL, max_tokens: 8000, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error(`gateway ${r.status}`);
    const j = await r.json() as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content ?? '';
  };
}
