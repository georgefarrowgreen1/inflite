// Rides and races in Astra, arranged with others, and one of them, for the app to draw (../screens/astra/events.tsx and event.tsx). Pure, and in the words those use.
import type { AstraEntry, AstraEvent, AstraKind } from '@inflite/contract'; import type { Standing } from '@inflite/ui';
import { cap, dayAt, dayName, dayShort, daysFrom, inHeight, timeAt, units } from '../parts/words.ts';
import { courseOf } from '../screens/astra/courses.ts'; import { KINDS, detailOf, inTeams, lengthSaid, mayJoin, ranked, ridersSaid, stageOf, teamOf, teams, type Listed, type Stage } from '../screens/astra/event-words.ts';
import { nth } from '../screens/astra/phone-say.ts'; import { list, more, quietly } from './bits.ts'; import type { Page } from './page-bits.ts'; import type { Act, Face, Part, Row } from './paper.ts'; import type { BoardRow, MeetRow, Pace, StudioParts } from './parts-studio.ts'; import { HILLS } from './studio-hills.ts';

export const EVENTS = '/astra/events', eventAt = (id: string) => `/astra/event/${encodeURIComponent(id)}`;
type Hero = Extract<StudioParts, { k: 'event' }>;
/** As many faces as there's room for on its hills. */
const FACES = 4, NUMBERS = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n: number): string => NUMBERS[n] ?? n.toLocaleString('en-GB');
const PACE: Partial<Record<AstraKind, Pace>> = { group: 'easy', tt: 'steady', endurance: 'steady', relay: 'steady' };
export const paceOf = (kind: AstraKind): Pace => PACE[kind] ?? 'hard';
/** The height of the road it's on. Laps are ridden on a course of their own, which is flat, and a road of somebody's own isn't known. */
export const hillsFor = (e: Pick<AstraEvent, 'course' | 'kind'>): { heights: number[]; high: string } | Record<string, never> => { const c = courseOf(e.course, e.kind); return c && !c.laps && Object.hasOwn(HILLS, c.id) ? { heights: HILLS[c.id]!.map((h) => Math.round(inHeight(h))), high: units.value.distance === 'mi' ? 'ft' : 'm' } : {}; };
/** "Today at 19:00, 31 km, 420 m up" */
const whenAll = (e: AstraEvent, now: number, zone: string): string => { const c = courseOf(e.course, e.kind), day = dayName(dayAt(zone, e.starts), dayAt(zone, now)); return [`${day} at ${timeAt(zone, e.starts)}`, c && lengthSaid(e.kind, c)].filter(Boolean).join(', '); };
const going = (e: Pick<AstraEvent, 'riders' | 'entered'>): string => e.entered ? e.riders <= 1 ? 'only you so far' : `with ${inWords(e.riders)} of you` : e.riders ? `${inWords(e.riders)} riding` : 'nobody in it yet';
/** Whoever's in it, but for whoever's reading. */
export const facesOf = (rows: readonly Pick<AstraEntry, 'account' | 'name' | 'me'>[]): Face[] => rows.filter((r) => !r.me).slice(0, FACES).map((r) => ({ id: r.account, name: r.name }));

/** How long there is until one, over the hills it's on. */
export function eventHero(e: AstraEvent, o: { stage: Stage; now: number; zone: string; faces: Face[]; lead?: string; big?: { value: string; unit?: string }; href?: string; acts?: Act[] }): Hero & { id: string } {
  const c = courseOf(e.course, e.kind), when = whenAll(e, o.now, o.zone), lead = o.lead ?? cap(going(e)), big = o.big ?? (o.stage === 'on' ? { value: 'On now' } : o.stage === 'over' ? { value: 'Done' } : undefined);
  return { id: 'event', k: 'event', name: e.title, lead, starts: Date.parse(e.starts), ...(big ? { big: big.value, ...(big.unit ? { unit: big.unit } : {}) } : {}), when, says: [`${e.title}, ${KINDS[e.kind].name.toLowerCase()}`, lead, when, c?.name].filter(Boolean).join('. '), faces: o.faces, ...hillsFor(e), ...(o.href ? { href: o.href } : {}), ...(o.acts?.length ? { acts: o.acts } : {}) };
}
/** One to come, as a row: its day over its time. */
export function meetRow(e: AstraEvent, o: { now: number; zone: string; detail: string; says?: string; name?: string; on?: boolean }): MeetRow {
  const day = dayAt(o.zone, e.starts), today = dayAt(o.zone, o.now), n = daysFrom(today, day), short = n === 0 ? 'Today' : n > 0 && n < 7 ? dayName(day, today) === 'Tomorrow' ? 'Tmrw' : dayName(day, today).slice(0, 3) : `${Number(day.slice(8))} ${dayName(day, today).split(' ').at(-1)!.slice(0, 3)}`;
  const on = stageOf(e, o.now) === 'on', name = o.name ?? e.title; return { id: e.id, day: on ? 'Now' : short, time: timeAt(o.zone, e.starts), title: name, detail: o.detail, says: `${name}. ${on ? 'On now' : `${cap(dayShort(day, today))} at ${timeAt(o.zone, e.starts)}`}. ${o.says ?? o.detail}`, pace: paceOf(e.kind), href: eventAt(e.id), ...(o.on ? { on: true as const } : {}) };
}

export interface Asked {
  yours: Listed[]; open: Listed[]; been: Listed[]; bases: readonly { space: string; name: string; cafe: string; mine: boolean }[]; spaceOf: (id: string) => string | undefined;
  /** who's in the one that's next. Undefined until it's known */ rows?: { id: string; rows: readonly AstraEntry[] }; now: number; zone: string; guest: boolean; off: boolean; busy: boolean; /** how many that have been are shown */ most: number; notes: Part[];
}
/** The one that's at the top: whatever starts first, of theirs and those they could join. */
export const nextOf = (a: Pick<Asked, 'yours' | 'open'>): Listed | undefined => [...a.yours, ...a.open].sort((x, y) => Date.parse(x.e.starts) - Date.parse(y.e.starts))[0];
const sorted = (all: Listed[]) => all.toSorted((x, y) => Date.parse(x.e.starts) - Date.parse(y.e.starts));
export function eventsPaper(a: Asked): Page {
  const { now, zone } = a, make: Act = { id: 'new', label: 'New event', glyph: 'plus' }, first = nextOf(a), base: Page = { title: 'Events', look: 'plain', up: { href: '/astra', label: 'Astra' }, ...(a.guest ? {} : { acts: [make] }), parts: [] };
  const meets = list('meets', a.bases.map((b): Row => ({ id: `meet:${b.space}`, title: b.name, detail: b.cafe || 'No café yet', glyph: 'people', ...(b.mine ? { press: `meet:${b.space}` } : {}) })), { title: 'Where you meet' });
  if (!first && !a.been.length) return { ...base, parts: [...a.notes, { id: 'none', k: 'none', glyph: 'flag', title: 'No events yet', text: a.guest ? 'When someone asks you to ride with them, it’ll be here.' : 'Make one for a space or for friends. It goes in the calendar of everyone who joins.', ...(a.guest ? {} : { acts: [{ ...make, kind: 'go' }] }) }, ...meets], acts: [] };
  const row = (x: Listed): MeetRow => meetRow(x.e, { now, zone, detail: `${x.round ? `Round ${x.round} of 4, ` : ''}${[courseOf(x.e.course, x.e.kind)?.name ?? KINDS[x.e.kind].name, low(ridersSaid(x.e))].join(', ')}`, says: `${detailOf(x, a.spaceOf).replaceAll(' · ', ', ')}. ${ridersSaid(x.e)}` });
  const rest = (id: string, title: string, all: Listed[]): Part[] => { const some = sorted(all).filter((x) => x !== first); return some.length ? [{ id, k: 'meets', title, rows: some.map(row) }] : []; };
  return { ...base, parts: [...(first ? [hero(first)] : quietly('nothing', 'Nothing’s coming up.')), ...a.notes, ...rest('yours', 'Yours', a.yours), ...rest('open', 'Open to you', a.open),
    ...list('been', a.been.slice(0, a.most).map((x): Row => ({ id: `been:${x.e.id}`, title: x.e.title, detail: `${detailOf(x, a.spaceOf).replaceAll(' · ', ', ')}. ${ridersSaid(x.e, true)}`, end: cap(dayShort(dayAt(zone, x.e.starts), dayAt(zone, now))), glyph: x.e.kind === 'group' ? 'people' : 'flag', tone: 'past', href: eventAt(x.e.id) })), { title: 'Been', ...more('more', a.been.length > a.most) }), ...meets] };

  function hero({ e, round }: Listed): Part {
    const stage = stageOf(e, now), href = eventAt(e.id), known = a.rows?.id === e.id ? a.rows.rows : [], day: Act = { id: 'day', label: 'See that day', glyph: 'calendar', href: `/day/${dayAt(zone, e.starts)}` }, ride = `/astra/ride?event=${encodeURIComponent(e.id)}`;
    // (which team it's to be, and which round, are chosen on its own page)
    const act: Act = e.entered ? stage === 'on' || stage === 'soon' ? { id: 'ride', label: stage === 'on' ? 'Ride now' : 'Get ready', kind: 'go', href: ride } : { id: 'see', label: 'You’re in', kind: 'go', glyph: 'check', href } : inTeams(e) ? { id: 'see', label: 'Choose a team', kind: 'go', href } : mayJoin(e, now) ? { id: 'join', label: a.busy ? 'Joining' : 'I’m in', kind: 'go', ...(a.off || a.busy ? { off: true } : {}) } : { id: 'see', label: 'See it', kind: 'go', href };
    return eventHero(e, { stage, now, zone, faces: facesOf(known), lead: stage === 'on' ? cap(going(e)) : `Next, ${going(e)}${round ? `, round ${round} of 4` : ''}`, href, acts: [act, day] });
  }
}
const low = (s: string) => /^(Nobody|Only)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;

/* ---- one of them ---- */
export interface OneAsked {
  event: AstraEvent; rows: readonly AstraEntry[]; rounds?: readonly AstraEvent[]; table: { rows: Standing[]; scored: boolean; note: string } | null; /** what's told of it, as the web's page has it */ facts: readonly [name: string, value: string, long?: 'long'][];
  stage: Stage; now: number; zone: string; account: string; sided: boolean; full: boolean; joinable: boolean; relay: string; off: boolean; /** when it was last known, where there's no connection */ from?: string; error?: string;
  main: readonly { id: string; label: string; go?: true; href?: string; off?: boolean }[]; more: readonly { id: string; label: string; glyph?: string; href?: string; danger?: true }[]; /** their team's plan, which is theirs to choose */ plan?: { on: string; items: { id: string; label: string }[]; hint: string; error?: string }; notes: Part[];
}
/** Before it, whoever's in it. After qualifying they're in the order they'll start. */
function inIt(a: OneAsked, qualified: boolean): Part[] {
  const all = qualified ? a.rows.toSorted((x, y) => (x.grid ?? 0) - (y.grid ?? 0)) : a.rows, row = (r: AstraEntry): Row => ({ id: `in:${r.account}`, title: r.account === a.account || r.me ? 'You' : r.name, ...(r.captain ? { detail: 'Captain' } : {}), face: { id: r.account, name: r.name }, ...(qualified && r.grid ? { end: `Starts ${nth(r.grid)}` } : {}) });
  if (!a.rows.length) return quietly('nobody', 'Nobody’s in it yet.'); if (!a.sided) return list('in', all.map(row), { title: ridersSaid(a.event) });
  return ([1, 2] as const).flatMap((t) => { const own = all.filter((r) => r.team === t), title = `${teamOf(t).name} team`; return own.length ? list(`in:${t}`, own.map(row), { title }) : quietly(`in:${t}`, `${title}: nobody yet.`); });
}
export function eventPaper(a: OneAsked): Page {
  const { event: e, stage, now, zone } = a, rows = [...a.rows], ride = stage === 'on' || stage === 'over', standing = ride && rows.length ? ranked(e, rows, stage) : [], mine = standing.find((s) => s.id === a.account), sides = e.kind === 'team' || e.kind === 'relay', faceOf = (id: string): Face | undefined => { const r = rows.find((x) => x.account === id); return r && { id, name: r.name }; };
  const board = (s: Standing): BoardRow => { const face = faceOf(s.id); return { id: s.id, ...(s.place ? { place: String(s.place) } : {}), name: s.id === a.account ? 'You' : s.name, ...(face ? { face } : {}), end: s.gap ?? '', ...(s.note ? { detail: s.note.replaceAll(' · ', ', ') } : {}), ...(s.id === a.account ? { me: true as const } : {}), ...(s.colour === 'blue' || s.colour === 'amber' ? { ink: s.colour } : {}) }; };
  const boards = (id: string, title: string, all: Standing[], note?: string): Part[] => all.length ? [{ id, k: 'board', title, rows: all.map(board), ...(note ? { note } : {}) }] : [];
  const main = a.main.map((m): Act => ({ id: m.id, label: m.label === 'Join' ? 'I’m in' : m.label, ...(m.go && a.main.find((x) => x.go) === m ? { kind: 'go' as const } : {}), ...(m.href ? { href: m.href } : {}), ...(m.off ? { off: true } : {}) })), menu = a.more.map((m): Act => ({ id: m.id, label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), ...(m.danger ? { kind: 'danger' as const } : {}) }));
  const big = stage !== 'over' ? undefined : mine?.place ? { value: nth(mine.place), unit: `of ${rows.length}` } : { value: 'Done' };
  return {
    title: e.title, look: 'plain', up: { href: EVENTS, label: 'Events' }, acts: [{ id: 'more', label: `More for ${e.title}`, glyph: 'more', acts: menu }], parts: [
      eventHero(e, { stage, now, zone, faces: facesOf(rows), lead: stage === 'over' ? KINDS[e.kind].name : `${KINDS[e.kind].name}, ${going(e)}`, ...(big ? { big } : {}), acts: main }), ...a.notes, ...quietly('from', a.from),
      ...(a.error ? [{ id: 'wrong', k: 'note', text: a.error, bad: true } satisfies Part] : []), ...(a.full && a.joinable ? [{ id: 'full', k: 'say', text: 'This event is full.' } satisfies Part] : []), ...(a.relay && stage !== 'over' ? [{ id: 'relay', k: 'say', text: a.relay, strong: true } satisfies Part] : []),
      ...quietly('away', a.off && a.joinable && !a.full && (rows.some((r) => r.me) ? stage === 'before' && 'Changing this waits until you’re connected.' : 'Joining waits until you’re connected.')),
      ...(!ride ? [] : !rows.length ? quietly('nobody', stage === 'over' ? 'Nobody rode it.' : 'Nobody’s in it yet.') : [...(sides ? boards('teams', 'Teams', teams(e.kind, rows)) : []), ...boards('stands', sides ? 'Riders' : stage === 'on' ? 'How it stands' : e.kind === 'group' ? 'Who rode' : 'Results', standing)]),
      ...(e.series && a.rounds?.length ? [{ id: 'rounds', k: 'meets', title: 'Rounds', rows: a.rounds.map((r) => { const over = r.id !== e.id && stageOf(r, now) === 'over', where = courseOf(r.course, r.kind)?.name ?? ''; return meetRow(r, { now, zone, name: `${(r.round ?? 0) + 1}. ${KINDS[r.kind].name}`, detail: over ? `${where}. Done` : where, on: r.id === e.id }); }) } satisfies Part] : []),
      ...(e.series && a.table ? boards('table', 'The table', a.table.rows, a.table.scored ? undefined : a.table.note) : []),
      ...(a.plan ? [{ id: 'plan', k: 'pick', label: 'Your team’s plan', on: a.plan.on, items: a.plan.items, hint: a.plan.hint, ...(a.plan.error ? { error: a.plan.error } : {}), ...(a.off ? { off: true } : {}) } satisfies Part] : []),
      ...(ride ? [] : inIt(a, !!a.table?.rows.length && e.kind !== 'qualifier' && rows.some((r) => r.grid))),
      ...list('facts', a.facts.map(([name, value, long]): Row => ({ id: `fact:${name}`, title: name, ...(long ? { detail: value } : { end: value }) })), { title: 'About it' }), ...quietly('how', KINDS[e.kind].how),
    ],
  };
}
