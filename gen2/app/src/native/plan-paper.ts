// What's on the page of a plan, something to do or a session that's planned, in the app's page for it (plan.tsx): what the web's says (../screens/item.tsx), in the same words, and every
// button it has. What goes with it that's drawn there is said here as the app's own parts: a session's shape, a route, the hours of that day. Pure.
import type { AnswerOf, Brief, Item } from '@inflite/contract';
import type { Fact, Leaf, Vote } from '../parts/facts.ts';
import { glyphOf, hrefOf, kindName, kindOf, type Action, type Entry } from '../parts/kinds.ts';
import { plain } from '../parts/mail.ts';
import { entrySaid } from '../parts/said.ts';
import { withName } from '../parts/apart.ts';
import { cap, listOf, within } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import { acts } from './page-bits.ts';
import type { Act, Face, Hero, Paper, Part, Row } from './paper.ts';

/** (a plan, something to do or a session from 4 on, and from 14 whatever else has no page of its own: a bill, a place, something done, a message that's kept, something sealed) */
export type Plan = Item;
type Ask = AnswerOf<'mail.asked'>['asks'][number];
export interface MenuOne { label: string; glyph?: string; href?: string; danger?: boolean; sure?: Act['sure'] }
export interface PlanIn {
  item: Plan; clock: { now: number; zone: string }; /** its day and hours, and what's said where it has none */ leaf: Leaf | null; lead: string; facts: Fact[]; /** the way there, where it's a place and not a meeting */ people: { id: string; face: Face }[];
  /** what's most wanted of it, and then all the rest */ first: Action[]; changes: boolean; menu: MenuOne[]; figures: { value: string; unit?: string; name: string }[]; /** its route, as a shape */ line?: string; shape?: { says: string; steps: { minutes: number; from: number; to: number; level: number; label: string }[] }; hours: Extract<Part, { k: 'hours' }>['items'];
  weather?: string; votes?: { all: Vote[]; name: (id: string) => string; me: string; may: boolean; off: boolean }; asks: Ask[]; others: Brief[]; history: Entry[]; because?: { text: string; undo: boolean }; /** why it can't be changed here, and where it can */ fixed?: { says: string; act?: Act }; foot: string; up: { href: string; label: string }; over: Part[]; /** what's the weather at a place */ there?: { hours: Extract<Part, { k: 'hours' }>['items']; says: string };
}
const GLYPH: Record<string, string> = { 'Leave at': 'clock', Where: 'pin', 'Time there': 'globe', Repeats: 'repeat', Reminder: 'bell', Notes: 'note', 'On the list': 'list', From: 'mail', 'The plan': 'fitness', 'What you did': 'fitness', When: 'calendar', 'How hard': 'heart' };
/** What's known of it, a line each. Somewhere outside InFlite is opened by the phone, and one thing with several ways is a line to each. */
function factRows(facts: Fact[], weather?: string): Row[] {
  const rows = facts.flatMap((f): Row[] => { const glyph = GLYPH[f.name] ?? 'note', id = `fact:${f.name}`; if (f.people) return []; if (f.ways) return f.ways.map((w, i) => ({ id: `${id}:${i}`, title: w.label, detail: f.name === 'Where' && w.out ? /\s|,/.test(w.label) || !w.label.includes('.') ? 'The way there' : 'Opens the meeting' : f.name, glyph, ...(w.out ? { press: `way:${f.name}:${i}` } : { href: w.href }) }));
    if (f.name === 'Leave at') return [{ id, title: `Leave at ${f.text}`, glyph }]; if (f.words) return [{ id, title: f.name, detail: f.words, glyph }]; return f.text ? [{ id, title: cap(f.text), detail: f.name, glyph }] : []; });
  // (what they wrote is longest, so it's last)
  const notes = rows.filter((r) => r.id === 'fact:Notes'); return [...rows.filter((r) => !notes.includes(r)), ...(weather ? [{ id: 'fact:weather', title: cap(weather), detail: 'The weather then', glyph: 'cloud' }] : []), ...notes];
}
const answered = (a: Ask, g: Ask['guests'][number]) => !g.reached ? 'It didn’t reach them' : g.answer === 'yes' ? 'Coming' : g.answer === 'no' ? a.times ? 'None suit' : 'Can’t make it' : a.off ? 'Told it’s off' : 'Hasn’t said';
const row = (x: Brief): Row => { const kind = kindOf(x), title = x.title || 'Untitled', end = x.end ?? (x.sealed ? 'Sealed' : kind === 'document' ? undefined : kindName(x)); return { id: `item:${x.id}`, title, ...(x.detail ? { detail: x.detail } : {}), ...(end ? { end } : {}), ...(kind === 'person' || kind === 'business' ? { face: { id: x.id, name: title } } : { glyph: glyphOf(x) }), href: hrefOf(x) }; };
/** Its own colour, with whoever it's with, or the way it goes, or what sort of thing it is. */
export function heroOf(o: Pick<PlanIn, 'item' | 'people' | 'line'>): Hero {
  const i = o.item, sort: Hero['sort'] = i.type === 'activity' ? 'train' : i.type === 'message' ? 'mail' : i.type === 'document' ? 'note' : i.type === 'event' || i.type === 'task' || i.type === 'person' || i.type === 'trip' || i.type === 'money' ? i.type : 'other', faces = o.people.slice(0, 5).map((p) => p.face), glyph = i.sealed ? 'lock' : i.type === 'activity' ? i.data.sport === 'ride' ? 'bike' : i.data.sport === 'run' || i.data.sport === 'walk' ? 'shoes' : i.data.sport === 'swim' ? 'waves' : 'fitness' : i.type === 'task' ? 'check' : i.type === 'event' ? 'calendar' : glyphOf(i);
  return { sort, ...(o.line ? { line: o.line } : faces.length ? { faces } : { glyph }) };
}
/** What every reminder of Money's is called (../parts/purse.ts), as ../screens/item.tsx has it: it says nothing of what it's for, as a to-do shows on a locked phone. Its page is the way there, and that's what's wanted of it first. */
export const LOOK = 'Have a look in Money', reminds = (i: Item): boolean => i.type === 'task' && i.title === LOOK && !i.data.done;
/** What `first` and the menu's things are pressed by. */
export const actId = (i: number) => `act:${i}`, menuId = (i: number) => `menu:${i}`;
const inside = (x: Action) => x.href && !x.route && x.href.startsWith('/') ? { href: x.href } : {};

export function planPaper(o: PlanIn): Omit<Paper, 'at'> {
  const { now, zone } = o.clock, v = o.votes, settles = !!v?.may && v.all.some((x) => x.yes.length && !x.past), looks = reminds(o.item), glyphs: Partial<Record<Action['kind'], string>> = { done: 'check', undo: 'undo' };
  const when = o.leaf ? [o.leaf.near ?? o.leaf.label, o.leaf.hours].filter(Boolean).join(', ') : o.lead, main = o.first.map((x, i): Act => ({ id: actId(i), label: x.label, ...(i === 0 && !settles && !looks ? { kind: 'go' as const } : {}), ...(glyphs[x.kind] ? { glyph: glyphs[x.kind]! } : {}), ...inside(x) }));
  const yes = (all: string[]) => { const n = listOf([...all].sort((x, y) => Number(y === v!.me) - Number(x === v!.me)).map((id) => id === v!.me ? 'you' : v!.name(id).replace(/^Someone who/, 'someone who'))); return n ? withName(cap(n), 'can') : 'No one has said yes yet'; }, off = v?.off ? { off: true } : {};
  const most = settles ? v.all.filter((x) => x.yes.length && !x.past).sort((a, b) => b.yes.length - a.yes.length).slice(0, 2) : [], steps = o.shape?.steps ?? [], hard = Math.max(.01, ...steps.map((s) => Math.max(s.from, s.to))), told = o.asks.filter((a) => a.guests.length), open = told.some((a) => !a.off && !a.over);
  return { title: o.item.sealed ? 'Sealed' : o.item.title || 'Untitled', ...(when ? { says: when } : {}), look: 'plain', hero: heroOf(o), up: o.up, parts: [
    ...o.over, ...(o.fixed ? list('fixed', [{ id: 'fixed', title: o.fixed.says, glyph: 'lock', ...(o.fixed.act ? { acts: [o.fixed.act] } : {}) }]) : []),
    ...acts('do', [looks && { id: 'money', label: 'Open Money', kind: 'go', glyph: 'money', href: '/money/spent' }, ...main, o.changes && { id: 'change', label: 'Change', glyph: 'edit' }]),
    ...(o.because ? list('because', [{ id: 'because', title: o.because.text, glyph: 'repeat', ...(o.because.undo ? { acts: [{ id: 'because:undo', label: 'Undo' }] } : {}) }]) : []),
    ...(o.figures.length ? [{ id: 'figures', k: 'figures', items: o.figures.map((f) => ({ label: f.name, value: [f.value, f.unit].filter(Boolean).join(' ') })) } satisfies Part] : []),
    ...(steps.length ? [{ id: 'shape', k: 'blocks', says: o.shape!.says, items: steps.map((s) => ({ wide: s.minutes, high: Math.round((s.from + s.to) / 2 / hard * 100) / 100, zone: s.level, label: s.label })) } satisfies Part] : []),
    ...(v ? list('votes', v.all.map((x) => ({ id: `vote:${x.id}`, title: x.when, detail: x.past ? 'That time has gone' : yes(x.yes), ...(x.past ? { tone: 'past' as const } : { tick: { id: `vote:${x.id}`, on: x.mine, ...off } }) })), { title: 'Which time?' }) : []), ...acts('settle', most.map((x, i) => ({ id: `settle:${x.id}`, label: `Settle on ${within(x.when)}`, ...(i === 0 ? { kind: 'go' as const } : {}), ...off }))), ...quietly('votes:off', v?.off && 'Voting needs a connection.'),
    ...list('facts', factRows(o.facts, o.weather)), ...(o.hours.length ? [{ id: 'hours', k: 'hours', items: o.hours } satisfies Part] : []), ...(o.there?.hours.length ? [{ id: 'there', k: 'head', text: 'Weather there' }, { id: 'there:hours', k: 'hours', items: o.there.hours }, ...quietly('there:says', o.there.says)] satisfies Part[] : []),
    ...list('guests', told.flatMap((a) => a.guests.map((g): Row => ({ id: `guest:${g.id}`, title: plain(g.name) || plain(g.address), ...(g.note ? { detail: `“${plain(g.note)}”` } : {}), end: answered(a, g), face: { id: g.address, name: plain(g.name) || g.address } }))), { title: 'Who’s coming' }), ...quietly('guests:told', open && 'They’re told if you move it or call it off.'),
    ...list('with', o.people.filter((p) => !told.some((x) => x.guests.some((g) => plain(g.name) === p.face.name))).map((p) => ({ id: `with:${p.id}`, title: p.face.name, face: p.face, href: `/people/${p.id}` })), { title: 'With' }), ...list('linked', o.others.map(row), { title: 'Linked' }), ...quietly('whose', o.foot),
    ...list('history', o.history.map((e): Row => ({ id: `past:${e.id}`, title: e.say, detail: `${entrySaid(e, zone, now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`, ...(e.undo === 'done' ? { end: 'Undone' } : {}), ...(e.undo === 'can' ? { acts: [{ id: `undo:${e.id}`, label: 'Undo' }] } : {}) })), { fold: 'History' }),
  ], ...(o.menu.length ? { acts: [{ id: 'more', label: 'More', glyph: 'more', acts: o.menu.map((m, i): Act => ({ id: menuId(i), label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), ...(m.danger ? { kind: 'danger' } : {}), ...(m.sure ? { sure: m.sure } : {}) })) }] } : {}) };
}
