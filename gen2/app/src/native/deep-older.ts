// Fitness while somebody's training is still in the older InFlite, for the app to draw from 14 on: where it is, how far it's got coming here and what couldn't. An app never shows the older pages themselves (../screens/fitness/older/), which are a page in a frame. And what the older one left on this device, once it's here (../screens/fitness/left.tsx). What's said of a move is ../parts/moved.ts's. Pure.
import type { MoveId } from '@inflite/contract';
import { actOf, firstOf, keepsTrying, leadOf, someHere, staysOf, stepsOf, titleOf, wordsOf, type Move } from '../parts/moved.ts';
import { cap } from '../parts/words.ts';
import { changesSaid, rideSaid, throwSaid } from '../screens/fitness/left-words.ts';
import { list } from './bits.ts';
import { tell } from './deep-bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';

export interface Older { id: Extract<MoveId, 'fitness' | 'astra'>; /** undefined: it isn't known, or there's none to bring */ move: Move | undefined; /** they've nothing in the older InFlite at all, so there's nothing to bring and only opening it to try again */ none?: boolean; /** it has to come, so it does by itself */ must: boolean; online: boolean; /** it has just been asked for, and not begun */ busy?: boolean; notes: Part[] }
/** Where bringing it is done, which asks who they are first. */
const BRING = '/settings/moved', GLYPH = { done: 'check', now: 'repeat', waiting: 'clock', stuck: 'cloud' } as const;
const still = (id: Older['id']): Part[] => id === 'fitness' ? list('still', [{ id: 'still:routes', title: 'Routes', detail: 'Planned, kept and ridden from here already', glyph: 'route', href: '/fitness/routes' }], { title: 'Here meanwhile' }) : [];
export function olderPaper({ id, move: m, none, must, online, busy, notes }: Older): Page {
  if (none) return { title: id === 'astra' ? 'Astra' : 'Fitness', look: 'plain', parts: [...notes, tell('is', id === 'astra' ? 'Astra couldn’t be opened' : 'Your training is still in the older InFlite', { text: online ? 'InFlite couldn’t get it ready for you here just now.' : 'It needs a connection the first time.', ...(online ? { acts: [{ id: 'retry', label: busy ? 'Trying again' : 'Try again', kind: 'go', ...(busy ? { off: true } : {}) }] } : {}) }), ...still(id)] };
  const w = wordsOf(id), first = m?.state === 'offered' ? firstOf(m)[0] : undefined, keeps = !!m && keepsTrying(m, must), begun = !!m && m.state !== 'offered', act = m ? actOf(m) : null, name = id === 'astra' ? 'Astra' : 'Fitness', see = (label: string, go = false): Act[] => [{ id: 'bring', label, href: BRING, ...(go && online ? { kind: 'go' as const } : {}) }];
  const text = [...(!m ? ['It can be brought here, and nothing there is deleted.'] : begun ? leadOf(m) : first ? [first.detail] : w.says), ...(online ? [] : ['Bringing it needs a connection.'])].join(' ');
  const steps = m && begun ? stepsOf(m, keeps).map((s): Row => ({ id: `step:${s.id}`, title: s.title, ...(s.detail ? { detail: s.detail } : {}), glyph: GLYPH[s.state ?? 'waiting'], ...(s.state === 'stuck' ? { tone: 'late' as const } : {}), ...(s.href ? { href: s.href } : {}) })) : [];
  return { title: name, look: 'plain', parts: [...notes,
    tell('is', begun ? titleOf(m, keeps) : `${cap(w.name)} is still in the older InFlite`, { ...(text ? { text } : {}), acts: !m ? see('See what comes') : !begun ? first ? see('See what’s ready to move', true) : online ? [{ id: 'start', label: busy ? 'Bringing it here' : w.go, kind: 'go', ...(busy ? { off: true } : {}) }] : see('See what comes') : act === 'again' && online && !keeps ? [{ id: 'start', label: busy ? 'Trying again' : 'Try again', kind: 'go', ...(busy ? { off: true } : {}) }, ...see('Look at it')] : act && act !== 'again' ? see(act === 'switch' ? w.use ?? 'Look at it' : 'Look at it', act === 'switch') : m.state === 'stuck' && !keeps ? see('Look at it') : see('See how it’s going') }),
    ...list('steps', steps, { title: 'How far it’s got' }), ...(m && !begun ? [...list('happens', w.happens.map((t, i): Row => ({ id: `happens:${i}`, title: t, glyph: 'check' })), { title: 'What happens' }), ...list('stays', staysOf(m).map((t, i): Row => ({ id: `stays:${i}`, title: t })), { title: 'What stays there' })] : m?.left.length ? list('left', m.left.map((t, i): Row => ({ id: `left:${i}`, title: t })), { title: someHere(m) ? 'What couldn’t come' : 'What stays there' }) : []),
    ...still(id)] };
}

/* ---- what it left on this device ---- */
export interface Left { changes: { parts: string[]; /** the last of them */ day: string } | null; ride: { day: string; metres: number } | null; /** one that's paused in Astra, which is Astra's to go on with */ astra: boolean; today: string; busy: string | null; wrong: string | null }
/** Nothing of it is taken or sent until they say. */
export function leftPart({ changes: c, ride: r, astra, today, busy, wrong }: Left): Part[] {
  const off = busy ? { off: true } : {}, rows: Row[] = [
    ...(c ? [{ id: 'left:changes', title: changesSaid(c, today), glyph: 'cloud', acts: [{ id: 'left:use', label: busy === 'use' ? 'Bringing them here' : 'Use them', ...off }, { id: 'left:leave', label: 'Leave them', ...off }] }] : []),
    ...(r ? [{ id: 'left:ride', title: rideSaid(r, today), glyph: 'bike', acts: [{ id: 'left:save', label: busy === 'save' ? 'Saving it' : 'Save it', ...off }, { id: 'left:later', label: 'Not now', ...off }, { id: 'left:away', label: busy === 'away' ? 'Throwing it away' : 'Throw it away', kind: 'danger' as const, sure: { title: 'Throw this ride away?', detail: throwSaid(r, today), label: 'Throw it away' }, ...off }] }] : []),
    ...(astra ? [{ id: 'left:astra', title: 'A ride in Astra is paused on this device.', glyph: 'bike', acts: [{ id: 'left:open', label: 'Open Astra', href: '/astra' }, { id: 'left:later', label: 'Not now' }] }] : []), ...(wrong ? [{ id: 'left:wrong', title: wrong, glyph: 'cloud', tone: 'late' as const }] : [])];
  return list('left-here', rows);
}
