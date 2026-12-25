/**
 * The only place the deep dive spends money. Off unless DEEP_DIVE_WRITER is 'on'. Paid for by a Claude developer
 * account if ANTHROPIC_API_KEY is set, otherwise by prepaid Vercel AI credit, which needs no key: Vercel gives each
 * request its own token. When the money runs out the calls are refused and people get the plain deck.
 */
import type { Ask } from './writer';

export const writerOn = () => process.env.DEEP_DIVE_WRITER === 'on';

export function askClaude(headers: Headers): Ask {
  const key = process.env.ANTHROPIC_API_KEY, token = headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN;
  return async (system, user, kind) => {
    if (!key && !token) throw new Error('nothing to pay with');
    const signal = AbortSignal.timeout(kind === 'write' ? 60_000 : 40_000), max_tokens = 8000;
    const r = key
      ? await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens, system, messages: [{ role: 'user', content: user }] }) })
      : await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', { method: 'POST', signal, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'anthropic/claude-sonnet-5.6', max_tokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    if (!r.ok) throw new Error(`${key ? 'claude' : 'gateway'} ${r.status}`);
    const j = await r.json() as { choices?: { message?: { content?: string } }[]; content?: { type: string; text?: string }[] };
    return j.content?.filter(c => c.type === 'text').map(c => c.text ?? '').join('') ?? j.choices?.[0]?.message?.content ?? '';
  };
}
