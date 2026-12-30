// Friends, for the app to draw: the next outing with others, what's coming up, and what people have shared (../screens/fitness/friends.tsx, ../parts/fit/together.tsx). Pure.
import type { Shared } from '@inflite/contract';
import { over, type View } from '../parts/days.ts'; import { countNow, figuresOf, isOf, likedNow, likedSaid, type Job } from '../parts/fit/outings.ts'; import { hrefOf, type Moment } from '../parts/kinds.ts'; import { doingIn } from '../parts/spot.ts';
import { cap, count, dayName, dayShort, distance, lengthName, listOf, timeAt } from '../parts/words.ts';
import { list, quietly } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Act, Face, Part, Row } from './paper.ts'; import type { Share } from './parts-kit.ts'; import { wayOf } from './path.ts';

/* ---- going out with somebody ---- */
export interface Out { m: Moment; day: string; glyph: string }
/** (a run by the sort or the day of it: one to the school or the shops isn't an outing) */
const RUN = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|morning|lunch(?:time)?|evening|club|group|social|trail|hill|fell|long|easy|weekly) run\b/i, SPORTY = new Set(['bike', 'shoes', 'waves']), GLYPHS: Partial<Record<string, string>> = { ride: 'bike', run: 'shoes', walk: 'shoes', swim: 'waves', row: 'waves' };
/** Which sort of outing something in the diary is, by its sport, or by its name as anyone would read it. Nothing, for anything else. */
export function glyphFor(m: Pick<Moment, 'type' | 'title' | 'session'>): string | undefined { if (m.session) return m.session.indoor ? undefined : GLYPHS[m.session.sport]; if (m.type !== 'event') return undefined; if (RUN.test(m.title)) return 'shoes'; const d = doingIn(m.title); return d && SPORTY.has(d.glyph) ? d.glyph : undefined; }
/** What's in the diary with others that's a ride, a run, a walk or a swim, soonest first. One with several times to choose from is there once, at the first that hasn't gone. (A session that's only somebody else's own isn't an outing.) */
export function outingsIn(days: readonly View[], today: string, now: number): Out[] {
  const had = new Set<string>(); return days.filter((d) => d.date >= today).flatMap((d) => d.moments.flatMap((m): Out[] => {
    const glyph = m.slot === 'to-do' || over(m, now) || !(m.with?.length || m.type === 'event' && m.space !== 'me') ? undefined : glyphFor(m), key = `${m.item ?? m.id}${m.id.includes('#') ? '' : d.date}`; if (!glyph || had.has(key)) return []; had.add(key); return [{ m, day: d.date, glyph }];
  }));
}

/* ---- what's been shared ---- */
const shareKey = (o: Pick<Shared, 'space' | 'id'>) => `${o.space}:${o.id}`;
/** An outline was only its corners before it was settled that it's a path. */
const pathOf = (shape: string) => wayOf(/^M/i.test(shape) ? shape : `M${shape.trim().split(/\s+/).join('L')}`);
export function shareOf(o: Shared, a: { today: string; jobs: Job[]; face: (account: string, name: string) => Face; space?: string }): Share {
  const here = a.jobs.filter(isOf(o)), liked = likedNow(o.kudos, here), n = countNow(o.comments, here), key = shareKey(o), who = o.mine ? 'You' : o.by.name, shape = o.shape && pathOf(o.shape), said = likedSaid(liked);
  return { id: key, name: o.name, who: a.face(o.by.account, o.by.name), by: who, when: `${cap(dayShort(o.day, a.today))}${a.space ? `, in ${a.space}` : ''}`, figures: figuresOf(o).map(([v]) => v).join(', '), ...(o.words ? { words: o.words } : {}), ...(shape ? { shape } : {}), glyph: GLYPHS[o.sport] ?? 'fitness', ...(said ? { liked: said } : {}), ...(o.mine ? { href: `/fitness/activities/${encodeURIComponent(o.id)}` } : { like: { id: `like:${key}`, on: liked.mine, label: `Well done${liked.count ? ` ${liked.count}` : ''}` } }), talk: { id: `talk:${key}`, label: n ? count(n, 'comment') : 'Comment' } };
}

/* ---- the page ---- */
export interface Next { out: Out; /** who's coming that's known, them among them */ faces: Face[]; /** the space it's in, by its name */ space?: string; line?: string; metres?: number; minutes?: number; /** it's one of a few times that's being chosen, and what they've said of this one */ vote?: { times: number; said?: 'yes' | 'no' } }
export interface Asked {
  spaces: { id: string; name: string; says: string }[]; /** they can't make a space */ guest: boolean; next?: Next; coming: readonly (Out & { space?: string })[]; /** undefined until it's known */ shares?: Share[]; /** why it isn't known */ wrong?: string; more: boolean; busy: boolean; /** there's something of theirs to share */ own: boolean; today: string; zone: string; off: boolean; notes: Part[];
}
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], MOST = 4;
const nearly = (day: string, today: string): string => cap(dayShort(day, today));
export function friendsPaper(a: Asked): Page {
  const { today, zone, next } = a, up = { href: '/fitness', label: 'Fitness' }, share: Act = { id: 'share', label: 'Share one of yours', glyph: 'plus', ...(a.off ? { off: true } : {}) };
  if (!a.spaces.length && !next) return { title: 'Friends', look: 'plain', up, parts: [...a.notes, { id: 'none', k: 'none', glyph: 'people', title: 'Make a space with the people you train with', text: 'Then what any of you share with it is here: how far, how long and how high. Never where you set off from.', ...(a.guest ? {} : { acts: [{ id: 'space', label: 'Make a space', kind: 'go', href: '/settings/spaces' }] }) }] };
  const at = (o: Out) => o.m.at && o.m.slot === 'timed' ? timeAt(zone, o.m.at) : '', people = next ? next.faces.length : 0, head = ((): { title: string; says?: string } => {
    if (!next) return { title: 'Friends' }; const { m, day } = next.out, time = at(next.out), when = nearly(day, today), where = m.where?.split(',')[0]?.trim(), many = people > 1 ? `${NUMBERS[people] ?? people} of you` : '';
    const from = [where && `From ${where}`, time && (where ? `at ${time}` : `At ${time}`)].filter(Boolean).join(' ');
    return many ? { title: `${when}, ${many}`, says: [m.title.replace(/[.?!]$/, ''), from].filter(Boolean).join('. ') } : { title: m.title, says: `${[when, time].filter(Boolean).join(', ')}${where ? `, from ${where}` : ''}${next.space ? `, with ${next.space}` : ''}` };
  })();
  const far = next && [next.metres && distance(next.metres), next.minutes && lengthName(next.minutes)].filter(Boolean).join(', '), v = next?.vote, off = a.off ? { off: true } : {};
  const outing: Part[] = !next ? [] : [{ id: 'next', k: 'outing', href: hrefOf(next.out.m), says: [next.out.m.title, people > 1 ? `with ${listOf(next.faces.filter((f) => f.name !== 'You').map((f) => f.name))}` : next.space && `with ${next.space}`, far].filter(Boolean).join(', '), faces: next.faces.slice(0, 6), ...(next.line ? { line: next.line } : {}), ...(far ? { pill: far } : {}), ...(v ? { acts: [{ id: 'yes', label: v.said === 'yes' ? 'You’re in' : 'I’m in', glyph: 'check', ...(v.said === 'no' ? {} : { kind: 'go' as const }), ...off }, { id: 'no', label: 'Can’t', ...(v.said === 'no' ? { on: true } : {}), ...off }] satisfies Act[] } : {}) },
    ...quietly('times', v && v.times > 1 && `It’s one of ${NUMBERS[v.times] ?? v.times} times that could suit. Open it to answer the others.`)];
  const coming = a.coming.slice(0, MOST).map((o): Row => { const names = (o.m.with ?? []).map((p) => p.name); return { id: `coming:${o.m.id}`, title: o.m.title, detail: [dayName(o.day, today), at(o), names.length ? `with ${listOf(names)}` : o.space ? `with ${o.space}` : ''].filter(Boolean).join(', '), glyph: o.glyph, href: hrefOf(o.m) }; });
  const shared: Part[] = a.shares === undefined ? a.wrong ? [{ id: 'wrong', k: 'note', text: a.wrong, acts: [{ id: 'again', label: 'Try again' }] }] : quietly('waiting', 'What’s been shared is on its way.') : a.shares.length ? [{ id: 'shares', k: 'shares', title: 'Shared with you', items: a.shares, ...(a.more ? { end: { id: 'more', label: a.busy ? 'Getting more' : 'Show more', ...(a.busy ? { off: true } : {}) } } : {}) }]
    : a.spaces.length ? [{ id: 'nobody', k: 'none', glyph: 'share', title: 'Nobody has shared an outing yet', text: 'What you share is only seen by the people in the space you choose. They see how far, how long and how high, and never where you set off from.' }, ...acts('yours', [a.own && { ...share, id: 'share', label: 'Share one of yours', glyph: 'share', ...(v ? {} : { kind: 'go' as const }) }])] : [];
  return { ...head, look: 'plain', up, acts: [{ id: 'diary', label: 'Your diary', glyph: 'calendar', href: '/week' }, ...(a.own && a.spaces.length ? [share] : [])], parts: [...a.notes, ...outing, ...list('coming', coming, { title: 'Coming up' }), ...shared, ...list('spaces', a.spaces.map((s): Row => ({ id: `space:${s.id}`, title: s.name, detail: s.says, glyph: 'people', href: `/fitness/friends/${encodeURIComponent(s.id)}` })), { title: 'Your spaces' })] };
}
/** The option a line of the diary is for, where it's one of a few that's being chosen. */
export const optionOf = (m: Pick<Moment, 'id'>): string | undefined => /#(.+)$/.exec(m.id)?.[1];
