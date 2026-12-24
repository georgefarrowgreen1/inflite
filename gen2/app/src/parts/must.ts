// What has to come here from the older InFlite (`must`, services/live/src/moves/must.ts), in words: the one page that tells them, before anything else and once;
// what's theirs to do, by name, for the top of Day; and what a place says while what goes in it is still on its way. Nothing here reads anything, so it's tested
// without a browser. The page is must.tsx, and how each area stands is bring-all.ts's.
import type { MoveId } from '@inflite/contract';
import { BY_THEMSELVES, handOf, holdsOf, isOf, lineOf, nameOf, signedOut, stopped, type Line, type Link, type List } from './bring-all.ts';
import { wordsOf, type Move } from './moved.ts';
import { cap } from './words.ts';

export type Must = NonNullable<List['must']>;
/** Whether they're to be told now. `told`: what they've gone on from on this device, which InFlite may not have yet. (Live can't tell somebody who's signed out there from somebody who never had an account of their own: what they came with can) */
export const toMeet = (l: List, has: { gen1: boolean; older?: 'here' | 'gone' }, told: readonly MoveId[]): boolean => !!l.must?.show && has.gen1 && (!l.must.sign || has.older === 'here') && !l.must.areas.every((a) => told.includes(a));

/** It's here, and there was nothing in it: not worth a line. */
const empty = (m: Move) => m.state === 'moved' && !m.left.length && m.parts.every((p) => p.there === 0 && !p.here && !p.needs);
export interface Meet { title: string; says: string[]; rows: { id: MoveId; title: string; state: Line['state']; detail?: string }[]; /** they're to sign in there first, if there's anywhere to */ sign: boolean; /** all there is to do is go on: nothing's still on its way */ over: boolean }
export function meetOf(l: List): Meet {
  const { areas, sign } = l.must!, of = areas.flatMap((id) => { const m = l.moves.find((x) => x.id === id); return m && empty(m) ? [] : [{ id, m: m?.state === 'offered' ? undefined : m }]; }), over = of.every(({ m }) => m && isOf(m) === 'here');
  const rows = of.map(({ id, m }) => { const is = m && isOf(m), line = m && lineOf(m, undefined, true); return { id, title: nameOf(id), ...line && is !== 'going' && is !== 'sign' ? { state: line.state === 'stuck' ? 'waiting' as const : line.state, detail: line.detail } : { state: line?.state === 'now' ? 'now' as const : 'waiting' as const, detail: holdsOf(id) } }; });
  const it = { rows, over, sign: !!sign || of.some(({ m }) => m && signedOut(m)) };
  if (!rows.length) return { ...it, title: 'There was nothing to move', says: ['InFlite looked in the older one, and there was nothing of yours there.'] };
  if (over) { const all = of.every(({ m }) => !m!.left.length); return { ...it, title: all ? 'Your things are here' : 'What could come is here', says: [all ? 'This is InFlite now. Everything you kept in the older one has come with you, and nothing there was deleted.' : 'This is InFlite now. What couldn’t come is still in the older one, and nothing there was deleted.'] }; }
  if (rows.length === 1 && rows[0]!.id === 'chat') return { ...it, title: 'Your chats are moving here', says: ['They’re copied as they are, still sealed, so only you can read them.', BY_THEMSELVES] };
  return { ...it, title: 'Your things are moving here', says: ['This is InFlite now. Everything you kept in the older one comes with you by itself, and nothing there is deleted.', 'You can go on while it comes. Files may take a while.'] };
}

/* ---- the top of Day ---- */
/** What only they can do about what has to come, until it's done. Named when it's one thing. Connecting Garmin or Strava isn't one, as what those give the older one comes all the same; nor is being told from here of what the older one goes on telling them. */
export function needOf(l: List, links?: Link[]): { title: string; href: string } | null {
  const all = l.moves.filter((m) => l.must?.areas.includes(m.id)), bells = all.some((m) => m.state !== 'moved' && m.parts.some((p) => p.needs === 'notify')), quiet = all.filter((m) => m.state === 'stuck' && !m.parts.some((p) => p.needs));
  const needs = [...l.must?.sign || all.some(signedOut) ? [{ title: 'Sign in to the older InFlite once, so the rest of your things can come', href: '/settings/bring' }] : [], ...bells ? [{ title: 'Turn on notifications, so your reminders can come here', href: '/settings/moved' }] : [],
    ...stopped({ moves: all }).filter((m) => !signedOut(m) && !quiet.includes(m) && !m.parts.some((p) => p.needs === 'notify')).map((m) => ({ title: `${nameOf(m.id)} need${/s$/.test(wordsOf(m.id).name) ? '' : 's'} you`, href: '/settings/moved' })), ...all.flatMap((m) => handOf(m, links)).filter((h) => !h.done && !/^(garmin|strava|notify-.*)$/.test(h.id)).map(({ title, href }) => ({ title, href })),
    ...quiet.map((m) => ({ title: `${nameOf(m.id)} ${/s$/.test(wordsOf(m.id).name) ? 'haven’t' : 'hasn’t'} come across yet. InFlite keeps trying`, href: '/settings/bring' }))];
  return needs.length > 1 ? { title: `${needs.length} things from the older InFlite need you`, href: '/settings/bring' } : needs[0] ?? null;
}

/* ---- a place with nothing in it yet ---- */
/** Null once it has come, or when nothing's known of any. `came`: they came from there, so what has to come and hasn't begun is on its way too. `name`: what's looked for there, where that isn't all of it, and `part` the part that it is. */
export function onItsWay(l: List | undefined, id: MoveId, came: boolean, name = wordsOf(id).name, part?: string): { title: string; says: string } | null {
  const m = l?.moves.find((x) => x.id === id), on = m && m.state !== 'offered' ? ['moving', 'waiting', 'stuck'].includes(m.state) && m.parts.find((p) => p.id === part)?.state !== 'moved' : came && !!l?.must?.areas.includes(id); if (!on) return null; const many = /s$|people/.test(name);
  return { title: `${cap(name)} ${many ? 'are on their' : 'is on its'} way`, says: m?.state === 'stuck' ? `${many ? 'They haven’t' : 'It hasn’t'} all come yet. InFlite keeps trying.` : `${many ? 'They’re' : 'It’s'} coming from the older InFlite by ${many ? 'themselves' : 'itself'}. It may take a while.` };
}
