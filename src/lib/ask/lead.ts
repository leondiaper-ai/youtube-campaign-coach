/**
 * What the page they're asking from already says to do. Anything marked `data-lead` is sent along with the question, so an
 * answer can't point somewhere else. `data-lead="words"` sends those words; an empty one sends its headings and paragraphs.
 */
export const LEAD_MAX = 1500;
export const tidyLead = (text: unknown) => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, LEAD_MAX) : '';

export function pageLead(): string {
  const said = Array.from(document.querySelectorAll<HTMLElement>('[data-lead]')).map(el => el.dataset.lead?.trim()
    || Array.from(el.querySelectorAll('h2,p')).map(line => (line.textContent ?? '').trim()).filter(Boolean).map(line => /[.!?]$/.test(line) ? line : `${line}.`).join(' '));
  return tidyLead(said.join(' '));
}
