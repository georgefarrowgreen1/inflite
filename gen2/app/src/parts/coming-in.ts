// Words and small workings for coming in as someone who's here already: with an invitation, or by way of the older InFlite. Pure, but for where a code is kept and noticing that they're back.
import { useEffect, useRef } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { inviteSaid, type Invite } from './getting-in.ts';
import { inApp } from './in-app.ts';

/* ---- an invitation, from when it's opened until it's used ---- */
/** In this tab alone, so that signing in, or as somebody else, doesn't lose it. A browser that keeps nothing still has it while the page is open. */
const KEY = 'inflite:invite'; let here: string | null = null;
export function keepInvite(code: string) { here = code; try { sessionStorage.setItem(KEY, code); } catch { /* storage is off */ } }
export function keptInvite(): string | null { try { return sessionStorage.getItem(KEY) ?? here; } catch { return here; } }
export function forgetInvite() { here = null; try { sessionStorage.removeItem(KEY); } catch { /* storage is off */ } }

/** What it has in it for someone who has an account: a space, all of InFlite for a guest, or nothing, and then it's left for somebody else. */
export const forThem = (i: Pick<Invite, 'space' | 'role'>, role: string): 'space' | 'more' | null => i.space ? 'space' : i.role === 'member' && role === 'guest' ? 'more' : null;
/** What they'll share, for someone who has a day of their own already. */
export const joinSaid = (i: Pick<Invite, 'space'>) => i.space ? inviteSaid({ space: i.space, role: 'member' }) : 'You’re a guest now. This gives you all of InFlite.';

type Spaces = Pick<AnswerOf<'spaces.list'>['spaces'][number], 'id' | 'name' | 'kind'>[];
/** Which space they've come into. The answer has only its name, and two may have the same one, so it's told by what wasn't there before.
 *  `after`: null when it couldn't be read. No `to`: it isn't open to them, as when whoever asked them has left it. */
export function cameInto(space: { name: string; kind: string }, before: Spaces, after: Spaces | null): { to: string; said: string } | null {
  if (!after) return { to: '/', said: `You’re in ${space.name}` };
  const like = after.filter((s) => s.name === space.name && s.kind === space.kind), fresh = like.find((s) => !before.some((b) => b.id === s.id));
  return fresh ? { to: `/space/${fresh.id}`, said: `You’re in ${space.name}` } : like.length ? { to: like.length > 1 ? '/' : `/space/${like[0]!.id}`, said: `You’re already in ${space.name}` } : null;
}

/* ---- the older InFlite ---- */
export type There = AnswerOf<'signin.gen1.look'>;
/** Where it signs people in; null where this can't see that they have. Staging's stand-in has no pages for it, and the iPhone app doesn't share Safari's sign-ins.
 *  At inflite.ai it stays where it was, and is asked as its own Today asks, so that it brings them back here, and not to a page they'd have to leave by themselves. The word it wants is nobody's: the code it brings back opens nothing.
 *  `anew`: whoever's signed in there already has to be able to sign out and in again, so that's its own page. */
export const olderSite = (host: string, app: boolean, anew = false): string | null => app || host.endsWith('2-next.inflite.ai') ? null : `https://inflite.ai/auth${host === 'inflite.ai' && !anew ? `/#signin=today&ask=${'0'.repeat(43)}` : ''}`;
/** Whether there's anywhere to send them to sign in there again. */
export const canSignIn = () => !!olderSite(location.host, inApp());
/** In a tab of its own, so that what they were doing is still here. */
export const openThere = (site: string) => { window.open(site, '_blank', 'noopener'); };
/** Weather's own address beside each of InFlite's. Somebody sent from there to carry on here goes back to it: the link has a word, and this is all it can mean. */
const WEATHER = new Map([...['inflite.ai', '2.inflite.ai'].map((h) => [h, 'https://weather.inflite.ai'] as const), ...['1.2-next.inflite.ai', '2-next.inflite.ai'].map((h) => [h, 'https://1-weather.2-next.inflite.ai'] as const)]);
export const FROM_WEATHER = '?for=weather', backTo = (host: string, search: string): string | null => new URLSearchParams(search).get('for') === 'weather' ? WEATHER.get(host) ?? null : null;
const RECENT = 10 * 60e3;
export const NOT_LATELY = 'You’re signed in there, but not recently enough. Sign out there, then sign in again.', NOBODY = 'InFlite can’t see that you’re signed in there. Sign in with this browser, then come back.';
/** What to do about whoever's signed in there, for the person who's in here: carry on, say why not, or nothing at all when nobody is.
 *  `was`: what the last look found. A newer sign-in than that has just been made, whatever this device's clock says. */
export function foundThere(l: There, was: There | null, name: string, now: number): 'carry' | string | null {
  if (!l.name) return null;
  if (!l.same) return l.name === name ? `The older InFlite is signed in to another account called ${name} in this browser. Sign in there with the one you use here.` : `The older InFlite is signed in as ${l.name} in this browser. Sign in there as ${name}.`;
  const at = l.at ? Date.parse(l.at) : 0; return now - at < RECENT || was && at > (was.same && was.at ? Date.parse(was.at) : 0) ? 'carry' : NOT_LATELY;
}
/** `go`, each time they come back to this page from another tab, window or app. */
export function useBack(go: () => void): void {
  const now = useRef(go); now.current = go;
  useEffect(() => { const back = () => { if (document.visibilityState === 'visible') now.current(); }; document.addEventListener('visibilitychange', back); addEventListener('focus', back); return () => { document.removeEventListener('visibilitychange', back); removeEventListener('focus', back); }; }, []);
}
