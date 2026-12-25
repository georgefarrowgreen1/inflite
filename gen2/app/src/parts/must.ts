// What has to come here from the older InFlite (`must`, services/live/src/moves/must.ts), in words: the one page that tells them, before anything else and once;
// what's theirs to do, by name, for the top of Day; and what a place says while what goes in it is still on its way. Nothing here reads anything, so it's tested
// without a browser. The page is must.tsx, and how each area stands is bring-all.ts's.
import type { MoveId } from '@inflite/contract';
import { BY_THEMSELVES, handOf, holdsOf, isOf, lineOf, nameOf, signedOut, stopped, type Line, type Link, type List } from './bring-all.ts';
import { keepsTrying, wordsOf, type Move } from './moved.ts';
import { cap } from './words.ts';

export type Must = NonNullable<List['must']>;
/** Whether they're to be told now. `told`: what they've gone on from on this device, which InFlite may not have yet. (Live can't tell somebody who's signed out there from somebody who never had an account of their own: what they came with can) */
export const toMeet = (l: List, has: { gen1: boolean; older?: 'here' | 'gone' }, told: readonly MoveId[]): boolean => !!l.must?.show && has.gen1 && (!l.must.sign || has.older === 'here') && !l.must.areas.every((a) => told.includes(a));

/** It's here, and there was nothing in it: not worth a line. */
const empty = (m: Move) => m.state === 'moved' && !m.left.length && m.parts.every((p) => p.there === 0 && !p.here && !p.needs);
/** Only its reminders are waited for, until something of theirs can be told: the page asks for that beside the list. */
const bells = (m: Move) => m.id === 'diary' && m.state !== 'stuck' && m.state !== 'moved' && m.parts.some((p) => p.needs === 'notify') && m.parts.every((p) => !p.needs || p.needs === 'notify');
const NEW = 'This is the new InFlite.', HERE = `${NEW} What you kept in the older one`;
export interface Meet { title: string; says: string[]; rows: { id: MoveId; title: string; state: Line['state']; detail?: string }[]; /** they're to sign in there first, if there's anywhere to */ sign: boolean; /** all there is to do is go on: nothing's still on its way */ over: boolean; /** their reminders wait to be told of here */ rings: boolean }
/** What's in each stays as it is while they read, and only how it stands changes, so that nothing moves under a finger. */
export function meetOf(l: List): Meet {
  const { areas, sign } = l.must!, of = areas.flatMap((id) => { const m = l.moves.find((x) => x.id === id); return m && empty(m) ? [] : [{ id, m: m?.state === 'offered' ? undefined : m }]; }), over = of.every(({ m }) => m && isOf(m) === 'here'), plain = (m?: Move) => !m || bells(m) || ['going', 'sign'].includes(isOf(m));
  const rows = of.map(({ id, m }): Meet['rows'][number] => { const line = m && lineOf(m, undefined, true), it = { id, title: nameOf(id) }; return !line || plain(m) ? { ...it, state: line?.state === 'now' ? 'now' : 'waiting', detail: holdsOf(id) } : { ...it, state: line.state === 'stuck' ? 'waiting' : line.state, detail: over || line.state !== 'done' || m.left.length ? line.detail : holdsOf(id) }; });
  const it = { rows, over, sign: !!sign || of.some(({ m }) => m && signedOut(m)), rings: of.some(({ m }) => m && bells(m)) };
  if (!rows.length) return { ...it, title: 'There was nothing to move', says: ['InFlite looked in the older one, and there was nothing of yours there.'] };
  const chats = rows.length === 1 && rows[0]!.id === 'chat', kept = chats ? `${NEW} Your messages from the older one` : HERE, are = chats ? 'are' : 'is';
  if (over) return of.every(({ m }) => !m!.left.length) ? { ...it, title: chats ? 'Your chats are here' : 'Your things are here', says: [`${kept} ${are} here now, and nothing there was deleted.`] } : { ...it, title: 'Everything that could come is here', says: [`${NEW} What couldn’t come is still in the older one, as it was.`, 'What stayed, and why, is in Settings, under From the older InFlite.'] };
  // (what several wait for is said once, as when the older one isn't answering)
  const notes = of.flatMap(({ m }) => m && isOf(m) === 'going' ? [m.parts.find((p) => p.note && p.state !== 'moved')?.note] : []), why = notes.find((x, i) => x && notes.indexOf(x) !== i), theirs = of.some(({ m }) => m && !plain(m) && isOf(m) === 'needs' && !keepsTrying(m, true)), files = rows.some((r) => r.id === 'files' && r.state !== 'done');
  const then = it.sign ? 'You can go on and do this later. Today reminds you until it’s done.' : why ? `${why} You can go on meanwhile.` : theirs ? 'You can go on. The rest comes by itself, and Today says what needs you.' : `${it.rings || rows.some((r) => r.id === 'mail') ? 'You can go on now, and it comes while you use InFlite.' : 'There’s nothing you need to do. Go on, and it comes while you use InFlite.'}${files ? ' Files may take a while.' : ''}`;
  // (by themselves, a line for them would only say it all twice)
  if (chats && !it.sign) return { ...it, rows: plain(of[0]!.m) ? [] : rows, title: 'Your chats are moving here', says: [`${NEW} Your messages are copied as they are, still sealed, so only you can read them.`, BY_THEMSELVES] };
  return { ...it, title: chats ? 'Your chats are moving here' : 'Your things are moving here', says: [`${kept} come${chats ? '' : 's'} here${it.sign ? '' : ' by itself'}, and nothing there is deleted.`, then] };
}

/* ---- the top of Day ---- */
/** What only they can do about what has to come, until it's done; or, with nothing of that, that some of it is still being tried for, which is never counted as theirs to do. Named when it's one thing. Connecting Garmin or Strava isn't one, as what those give the older one comes all the same; nor is being told from here of what the older one goes on telling them. `late`: it's only that, of these, so it can be put away. */
export function needOf(l: List, links?: Link[]): { title: string; href: string; late?: MoveId[] } | null {
  const all = l.moves.filter((m) => l.must?.areas.includes(m.id)), bells = all.some((m) => m.state !== 'moved' && m.parts.some((p) => p.needs === 'notify')), quiet = all.filter((m) => keepsTrying(m, true));
  const needs = [...l.must?.sign || all.some(signedOut) ? [{ title: 'Sign in to the older InFlite once, so the rest of your things can come', href: '/settings/bring' }] : [], ...bells ? [{ title: 'Turn on notifications, so your reminders can come here', href: '/settings/moved' }] : [],
    ...stopped({ moves: all }).filter((m) => !signedOut(m) && !quiet.includes(m) && !m.parts.some((p) => p.needs === 'notify')).map((m) => ({ title: `${nameOf(m.id)} need${/s$/.test(wordsOf(m.id).name) ? '' : 's'} you`, href: '/settings/moved' })), ...all.flatMap((m) => handOf(m, links)).filter((h) => !h.done && !/^(garmin|strava|notify-.*)$/.test(h.id)).map(({ title, href }) => ({ title, href }))], late = quiet.length > 1 ? 'Some of your things haven’t' : quiet.map((m) => `${nameOf(m.id)} ${/s$/.test(wordsOf(m.id).name) ? 'haven’t' : 'hasn’t'}`)[0];
  return needs.length > 1 ? { title: `${needs.length} things from the older InFlite need you`, href: '/settings/bring' } : needs[0] ?? (late ? { title: `${late} come across yet. InFlite keeps trying`, href: '/settings/bring', late: quiet.map((m) => m.id) } : null);
}

/* ---- a place with nothing in it yet ---- */
/** Null once it has come, or when nothing's known of any. `came`: they came from there, so what has to come and hasn't begun is on its way too. `name`: what's looked for there, where that isn't all of it, and `part` the part that it is. `site`: there's somewhere to sign in there again. */
export function onItsWay(l: List | undefined, id: MoveId, came: boolean, name = wordsOf(id).name, part?: string, site = true): { title: string; says: string } | null {
  const m = l?.moves.find((x) => x.id === id), on = m && m.state !== 'offered' ? ['moving', 'waiting', 'stuck'].includes(m.state) && m.parts.find((p) => p.id === part)?.state !== 'moved' : came && !!l?.must?.areas.includes(id); if (!on) return null; const many = /s$|people/.test(name);
  // (nothing of it comes until they've signed in there, or InFlite can get in by itself)
  if (m ? signedOut(m) : l?.must?.sign) return { title: `${cap(name)} ${many ? 'aren’t' : 'isn’t'} here yet`, says: site ? `Sign in to the older InFlite once, and ${many ? 'they come by themselves' : 'it comes by itself'}.` : 'InFlite can’t get into your older account just now. It keeps trying.' };
  return { title: `${cap(name)} ${many ? 'are on their' : 'is on its'} way`, says: m?.state === 'stuck' ? `${many ? 'They haven’t' : 'It hasn’t'} all come yet. InFlite keeps trying.` : `${many ? 'They’re' : 'It’s'} coming from the older InFlite by ${many ? 'themselves' : 'itself'}. It may take a while.` };
}
