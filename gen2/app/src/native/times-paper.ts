// Times in Astra, for the app to draw: a course and who's quickest on it, and what they've won (../screens/astra/times.tsx). Pure.
import type { AnswerOf } from '@inflite/contract';
import { LOCALE, cap, dayAt, dayShort } from '../parts/words.ts'; import { COURSES, courseOf } from '../screens/astra/courses.ts'; import { lengthSaid } from '../screens/astra/event-words.ts';
import { nth } from '../screens/astra/phone-say.ts'; import { list, more, quietly } from './bits.ts'; import { hillsFor, inWords } from './events-paper.ts'; import type { Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts'; import type { Rival } from './parts-studio.ts';

export type Time = AnswerOf<'astra.board'>['times'][number];
export interface Own { course: string; name: string; seconds: number; made?: string; scope?: 'friends' | 'me' }
export interface Asked {
  course: string; week: boolean; /** undefined until they've come */ times?: readonly Time[]; /** why they haven't */ error?: string; own: readonly Own[]; zone: string; today: string; off: boolean; guest?: boolean;
  won?: { figures: { n: number; is: string }[]; honours: readonly string[]; tours: { id: string; name: string; detail: string; act?: { label: string; href: string } }[]; raced: string }; /** all their medals, and not the first few */ all: boolean; clock: (s: number) => string; against: (course: string, account: string) => string; notes: Part[];
}
const FIRST = 6, NEARLY = .1, NEAR = .12, FAR = .94;
export const WHEN = [{ id: 'week', label: 'This week' }, { id: 'all', label: 'All time' }];
/** "12 sec", or "1:04" from a minute up. */
export const gapSaid = (s: number, clock: (s: number) => string): string => Math.round(s) < 60 ? `${Math.round(s)} sec` : clock(s);
/** Whoever's to be gone after at first: the one just ahead of them, their own time if nobody is, and the nearest to the back for someone with none. */
export const nextUp = (times: readonly Time[]): string => { const i = times.findIndex((t) => t.me); return (i < 0 ? times.at(-1) : times[Math.max(0, i - 1)])?.account ?? ''; };
export function rivalsOf(times: readonly Time[], a: Pick<Asked, 'course' | 'zone' | 'today' | 'clock' | 'against'> & { mine?: number }): Rival[] {
  const first = times[0]?.seconds ?? 0, last = times.at(-1)?.seconds ?? 0, wide = Math.max(1, last - first);
  return times.map((t, i): Rival => {
    const name = t.name.split(' ')[0]!, d = a.mine === undefined || t.me ? undefined : a.mine - t.seconds, day = cap(dayShort(dayAt(a.zone, t.made), a.today));
    return { id: t.account, place: String(i + 1), name: t.me ? 'You' : t.name, face: { id: t.account, name: t.name }, end: a.clock(t.seconds), detail: [day, ...(t.me && t.scope === 'me' ? ['only you can see it'] : [])].join(', '), ...(t.me ? { me: true as const } : {}), far: Math.round((FAR - (FAR - NEAR) * (t.seconds - first) / wide) * 1000) / 1000,
      ...(t.me ? {} : { gap: d === undefined ? { value: a.clock(t.seconds), label: `${name}’s time` } : Math.abs(d) < .5 ? { value: 'Level', label: `with ${name}` } : { value: gapSaid(Math.abs(d), a.clock), label: `${d > 0 ? 'behind' : 'ahead of'} ${name}` } }), act: { id: `chase:${t.account}`, label: t.me ? 'Chase your own time' : `Chase ${name}`, href: a.against(a.course, t.account) } };
  });
}
export function timesPaper(a: Asked): Page {
  const c = courseOf(a.course)!, times = a.times ?? [], sent = times.find((t) => t.me), kept = a.own.find((o) => o.course === a.course), mine = sent && (a.week || !kept || sent.seconds <= kept.seconds + NEARLY) ? sent.seconds : kept?.seconds, at = times.findIndex((t) => t.me), ride: Act = { id: 'ride', label: 'Ride it', glyph: 'play', href: `/astra/ride?route=${encodeURIComponent(a.course)}` };
  const share: Act[] = kept?.scope && !a.off ? [{ id: 'share', label: 'Who can see your time', glyph: 'people', acts: [{ id: 'share:friends', label: 'Friends can see it, and ride against it', on: kept.scope === 'friends' }, { id: 'share:me', label: 'Only you', on: kept.scope === 'me' }] }] : [];
  const chase: Part[] = times.length ? [{ id: 'chase', k: 'chase', says: `${c.name}, ${lengthSaid('race', c)}. ${times.length === 1 ? 'One time' : `${cap(inWords(times.length))} times`}, quickest first`, ...hillsFor({ course: a.course, kind: 'race' }), on: nextUp(times), ...(mine !== undefined ? { mine: { value: a.clock(mine), label: 'your best' } } : {}), ...(at >= 0 ? { place: { value: nth(at + 1), label: `of ${inWords(times.length)}` } } : {}), rivals: rivalsOf(times, { ...a, ...(mine !== undefined ? { mine } : {}) }) }]
    : a.times ? [{ id: 'none', k: 'none', glyph: 'flag', title: a.week ? 'No times this week' : 'No times yet', text: a.week ? 'Nobody you ride with has finished this one since Monday. Yours could be the first.' : 'Nobody you ride with has finished this one. Yours could be the first.', acts: [{ ...ride, kind: 'go' }] }]
    : a.error ? [{ id: 'none', k: 'none', glyph: 'cloud', title: 'These times couldn’t be opened', text: a.error, acts: [{ id: 'again:board', label: 'Try again' }] }] : [{ id: 'coming', k: 'say', text: 'Fetching the times', quiet: true }];
  const own = a.own.map((o): Row => ({ id: `own:${o.course}`, title: o.name, detail: [o.made ? cap(dayShort(dayAt(a.zone, o.made), a.today)) : '', o.scope ? o.scope === 'friends' ? 'friends can see it' : 'only you can see it' : 'only on this device so far'].filter(Boolean).join(', '), end: a.clock(o.seconds), glyph: 'clock', ...(courseOf(o.course) ? { press: `own:${o.course}` } : {}), ...(o.course === a.course ? { chosen: true } : {}) })), w = a.won, shown = w ? a.all ? w.honours : w.honours.slice(0, FIRST) : [];
  return {
    title: c.name, says: lengthSaid('race', c), look: 'plain', up: { href: '/astra', label: 'Astra' }, acts: [...share, ...(times.length ? [ride] : [])], parts: [
      ...a.notes, { id: 'when', k: 'choose', label: 'Which times', items: WHEN, on: a.week ? 'week' : 'all' }, ...chase, ...quietly('away', a.off && !!a.times && 'These are from before. Riding against one needs a connection.'),
      { id: 'course', k: 'pick', label: 'Course', on: a.course, items: courses() }, ...list('own', own, { title: 'Your times' }), ...(own.length ? [] : quietly('own:none', 'Finish a course and your time’s kept here.')),
      ...(w?.figures.length ? [{ id: 'wins', k: 'figures', items: w.figures.map((f) => ({ value: f.n.toLocaleString(LOCALE), label: f.is })) } satisfies Part] : []), ...list('medals', shown.map((h): Row => ({ id: `medal:${h}`, title: h, glyph: 'flag' })), { title: 'Medals', ...more('medals:all', !!w && shown.length < w.honours.length) }),
      ...list('tours', [...(w?.tours ?? []).map((t): Row => ({ id: `tour:${t.id}`, title: t.name, detail: t.detail, glyph: 'route', ...(t.act ? { acts: [{ id: `tour:${t.id}:on`, label: t.act.label, href: t.act.href }] } : {}) })), ...(w?.raced ? [{ id: 'tour:raced', title: 'Grand Tour', detail: w.raced, glyph: 'flag' } satisfies Row] : [])], { title: 'Tours' }),
    ],
  };
}
const courses = () => [...COURSES].sort((x, y) => x.name.localeCompare(y.name, LOCALE)).map((c) => ({ id: c.id, label: c.name }));
