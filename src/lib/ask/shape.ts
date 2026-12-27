/** An answer, taken apart so it can be read at a glance: one line that is the answer, a reason, then steps with a label each. */
export type Step = { name?: string; text: string };
export type Shape = { head?: string; body: (string | Step[])[] };

/** Typed quotes to printed ones, and no leftover markdown. */
export const neat = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '')
  .replace(/(^|[\s([—–-])"(?=\S)/gm, '$1“').replace(/"/g, '”').replace(/(\w)'(\w|\s|$|[.,?!])/gm, '$1’$2');

const HEAD_MAX = 80, NAME_MAX = 34;
const step = (line: string): Step => {
  const at = line.indexOf(': ');
  if (at < 2 || at > NAME_MAX) return { text: line };
  const text = line.slice(at + 2).trim();
  return text ? { name: line.slice(0, at), text: text.charAt(0).toUpperCase() + text.slice(1) } : { text: line };
};

export function shape(answer: string): Shape {
  const body: Shape['body'] = [];
  let label = '';
  for (const line of neat(answer).split('\n').map(l => l.trim()).filter(Boolean)) {
    const item = line.match(/^(?:[-•*]|\d[.)])\s+(.*)/)?.[1], last = body[body.length - 1];
    // "Title:" on a line of its own names whatever comes next.
    if (!item && !label && body.length && line.length <= NAME_MAX && /[^:]:$/.test(line)) { label = line.slice(0, -1); continue; }
    const next = label ? { name: label, text: item ?? line } : item ? step(item) : null;
    label = '';
    if (!next) body.push(line); else if (Array.isArray(last)) last.push(next); else body.push([next]);
  }
  if (label) body.push(`${label}:`);
  const first = body[0];
  // On its own, a short answer is just an answer.
  return body.length > 1 && typeof first === 'string' && first.length <= HEAD_MAX ? { head: first.replace(/[.:]$/, ''), body: body.slice(1) } : { body };
}
