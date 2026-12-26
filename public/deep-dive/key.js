/** Signing in, only for people adding their own dates or artwork. The phone does the work: no password and no email. */
import { esc, toast } from './deck.js';
import { NAME } from './rack.js';

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), bin = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const post = async (path, body) => { const r = await fetch(`/api/deep-dive/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'broke'); return j; };
const can = () => !!window.PublicKeyCredential && 'getPublicKey' in (window.AuthenticatorAttestationResponse?.prototype ?? {});
const APPLE = /iPhone|iPad|Macintosh/.test(navigator.userAgent), WAY = /iPhone|iPad/.test(navigator.userAgent) ? 'Face ID' : APPLE ? 'Touch ID' : 'your fingerprint or PIN';
const words = { slow: 'That’s a lot of tries in one go. Give it an hour.', spent: 'That invite’s been used or has run out. Ask for a new one.', name: 'Add your name and your label or team.', unknown: 'We don’t know that one. Try setting it up instead.', broke: 'Something went wrong at our end. Try again in a minute.', face: 'That didn’t work. Try again.', none: `This browser can’t do that. Open this page in ${APPLE ? 'Safari' : 'Chrome'} and try again.`, stop: 'You stopped it. Press the button to try again.' };
const why = e => (e.name === 'NotAllowedError' || e.name === 'AbortError' ? words.stop : e.name === 'NotSupportedError' || e.name === 'SecurityError' ? words.none : words[e.message] ?? words.broke);

let me; const been = () => { try { return localStorage.getItem('dd-key'); } catch { return null; } }, note = () => { try { localStorage.setItem('dd-key', '1'); } catch {} };
export async function who(list) { const j = await fetch(`/api/deep-dive/me${list ? '?list=1' : ''}`).then(r => r.json()).catch(() => ({ me: null })); me = j.me; return j; }
export const current = () => me ?? null;

async function setUp(name, team, token) {
  const q = await post('me', { do: 'new', name, team, token });
  const c = await navigator.credentials.create({ publicKey: { challenge: bin(q.challenge), rp: { id: q.host, name: NAME }, user: { id: bin(q.id), name: q.name, displayName: q.name }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 120000 } });
  const r = c.response; ({ me } = await post('me', { do: 'made', ask: q.ask, id: b64(c.rawId), key: b64(r.getPublicKey()), client: b64(r.clientDataJSON), auth: b64(r.getAuthenticatorData()) })); note(); return me;
}
async function comeBack() {
  const q = await post('me', { do: 'in' }), c = await navigator.credentials.get({ publicKey: { challenge: bin(q.challenge), rpId: q.host, userVerification: 'required', timeout: 120000 } }), r = c.response;
  ({ me } = await post('me', { do: 'back', ask: q.ask, id: b64(c.rawId), client: b64(r.clientDataJSON), auth: b64(r.authenticatorData), sig: b64(r.signature) })); note(); return me;
}

/** Any small question over the page. It hands back whatever was decided, or null if they closed it. */
function sheet(label, draw) {
  return new Promise(done => {
    document.querySelector('.kb')?.remove(); const was = document.activeElement, box = document.createElement('div'); box.className = 'kb'; box.innerHTML = `<div class="kc" role="dialog" aria-modal="true" aria-label="${esc(label)}"></div>`; document.body.append(box);
    const end = v => { removeEventListener('keydown', esck, true); box.remove(); was?.focus?.({ preventScroll: true }); done(v); }, esck = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); end(null); } };
    addEventListener('keydown', esck, true); box.onclick = e => { if (e.target === box) end(null); }; draw(box.firstElementChild, end);
  });
}
/** Resolves to the person, or null if they'd rather not. */
export function signIn({ title = 'Sign in to add this', text = 'Your dates and artwork are for you and your team. Nobody else sees them unless you say so.', no = 'Not now', token, team } = {}) {
  if (me && !token) return Promise.resolve(me);
  return sheet(title, (el, end) => {
    const draw = back => {
      const has = can();
      el.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p>${!has ? `<p class="kn"><b>${esc(words.none)}</b></p>` : back ? `<button class="go" data-k="in">Use ${WAY}</button><button class="kl" data-k="flip">I’m new here</button>` : `<form><label>Your name<input name="n" maxlength="40" autocomplete="name" required></label>${team ? '' : '<label>Your label or team<input name="t" maxlength="40" autocomplete="organization" required></label>'}<button class="go">Continue with ${WAY}</button></form><p class="kn">No password, no email. It takes five seconds.</p><button class="kl" data-k="flip">I’ve signed in before</button>`}<button class="kl" data-k="no">${esc(no)}</button><p role="status"></p>`;
      const say = el.querySelector('[role=status]'), run = async (b, f) => { b.disabled = true; say.textContent = ''; try { end(await f()); } catch (e) { say.textContent = why(e); b.disabled = false; } };
      el.querySelector('form')?.addEventListener('submit', e => { e.preventDefault(); const v = new FormData(e.target); run(e.submitter ?? el.querySelector('.go'), () => setUp(v.get('n').trim(), v.get('t')?.trim(), token)); });
      el.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => (b.dataset.k === 'no' ? end(null) : b.dataset.k === 'flip' ? draw(!back) : run(b, async () => { const p = await comeBack(); return token ? ({ me } = await post('me', { do: 'join', token }), me) : p; })); });
      (el.querySelector('input') ?? el.querySelector('.go') ?? el.querySelector('button')).focus({ preventScroll: true });
    };
    draw(!!been());
  });
}
export const join = async token => { ({ me } = await post('me', { do: 'join', token })); return me; };
export const peek = token => post('me', { do: 'peek', token });
export const useTeam = async team => { ({ me } = await post('me', { do: 'use', team })); return me; };
export async function signOut() { await post('me', { do: 'out' }); me = null; }
export async function askIn() {
  try { const { token } = await post('me', { do: 'invite' }), url = `${location.origin}/deep-dive#join=${token}`, name = me?.teams[0]?.name ?? 'the team';
    if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: `Join ${name}`, url }).catch(() => {}); else { await navigator.clipboard?.writeText(url).catch(() => {}); toast('Invite copied. It works once, for a week'); }
  } catch (e) { toast(why(e)); }
}

/** Who can see it, and the link. Only for the people whose deep dive it is. */
export function shareSheet(d, send) {
  const y = d.you;
  return sheet('Share', (el, end) => {
    const draw = () => {
      el.innerHTML = `<h2>Share</h2>${y.private ? `<div class="kr" role="radiogroup" aria-label="Who can see the dates and artwork"><button role="radio" aria-checked="${!y.shown}" data-s="0"><b>Only ${esc(y.team ?? 'your team')}</b><small>${y.typed ? 'The link opens for your team and nobody else.' : 'Others can open the deep dive, without your dates or artwork.'}</small></button><button role="radio" aria-checked="${y.shown}" data-s="1"><b>Anyone with the link</b><small>They see everything, dates and artwork too.</small></button></div>` : '<p>Anyone with the link can open this.</p>'}<button class="go" data-k="link">Copy the link</button>${y.team ? `<button class="kl" data-k="ask">Invite someone to ${esc(y.team)}</button>` : ''}${y.old ? '' : '<button class="kl" data-k="gone">Delete this deep dive</button>'}<button class="kl" data-k="no">Close</button><p role="status"></p>`;
      const say = el.querySelector('[role=status]');
      el.querySelectorAll('[data-s]').forEach(b => { b.onclick = async () => { try { y.shown = (await send({ id: d.id, shown: b.dataset.s === '1' })).shown; draw(); el.querySelector(`[data-s="${+y.shown}"]`).focus(); } catch (e) { say.textContent = why(e); } }; });
      el.querySelector('[data-k=link]').onclick = () => end('link'); el.querySelector('[data-k=no]').onclick = () => end(null);
      const ask = el.querySelector('[data-k=ask]'); if (ask) ask.onclick = askIn;
      const gone = el.querySelector('[data-k=gone]'); if (gone) gone.onclick = async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete it for everyone? Press again'; return; } try { await send({ id: d.id, remove: true }); end('gone'); } catch (err) { say.textContent = why(err); } };
    };
    draw(); el.querySelector('button').focus({ preventScroll: true });
  });
}
export { why };
