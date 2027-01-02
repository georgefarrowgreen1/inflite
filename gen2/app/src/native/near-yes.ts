// What's waiting for a yes, as the app draws it from 14 on: each thing as it is and as it would be, and the day it would make. The words are the web's own card's (../screens/ask/offer.tsx), and a yes never covers
// something that isn't written here: what only a picture on the web says is said in its whole sentence. Pure.
import type { Item } from '@inflite/contract';
import { dataOf, patched, type Patch } from '@inflite/client/apply.ts';
import { parted, unmade } from '@inflite/contract/parted.ts';
import type { AnswerOf } from '@inflite/contract';
import { dayAt, dayName, timeAt } from '../parts/words.ts';
import { drawnOf } from '../screens/ask/drawn.ts';
import { doneSaid, receiptOf, shown, toWhom } from '../screens/ask/planner.ts';
import type { Plan, Step } from '../screens/ask/records.ts';
import type { Offer } from '../screens/ask/talk.ts';
import { asked as times } from '../screens/ask/votes.ts';
import type { Clock } from '../screens/ask/when.ts';
import { tell } from './deep-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { NearYes } from './parts-near.ts';

type Moment = AnswerOf<'day.get'>['days'][number]['moments'][number];
const UP = { href: '/ask', label: 'Ask' }, two = (n: number) => Math.round(n * 1000) / 1000, MIN = 60e3;
/** When something's on, and for how long, in hours of its day. Nothing for what has no time. */
interface Span { day: string; from: number; to: number; time: string }
export function spanOf(x: { starts?: string | null; ends?: string | null; allDay?: string | null } | null | undefined, zone: string, minutes = 60): Span | null {
  if (!x?.starts || x.allDay) return null; const a = Date.parse(x.starts), b = x.ends ? Date.parse(x.ends) : a + minutes * MIN, day = dayAt(zone, x.starts), t = timeAt(zone, x.starts), from = Number(t.slice(0, 2)) + Number(t.slice(3)) / 60, to = Math.min(24, from + Math.max(.25, (b - a) / 36e5));
  return { day, from, to, time: `${t} to ${timeAt(zone, new Date(b).toISOString())}` };
}
/** Where one of its steps is now and would be. */
function spans(s: Step, here: Map<string, Item>, zone: string): { was: Span | null; will: Span | null } {
  if (s.do === 'create' && s.item) return { was: null, will: spanOf(s.item, zone, (s.item.data as { minutes?: number }).minutes) }; const i = s.target ? here.get(s.target) : undefined; if (!i || i.sealed || i.deleted) return { was: null, will: null };
  const long = (dataOf(i) as { minutes?: number }).minutes, was = spanOf(i, zone, long); if (s.do === 'remove') return { was, will: null };
  const p = s.do === 'move-session' ? { starts: String(s.args?.starts) } : s.do === 'change' ? s.patch : undefined; if (!p) return { was: null, will: null };
  const { version: _, ...rest } = p as Patch & { version?: number }, to = patched(i, rest as Patch); return { was, will: spanOf(s.do === 'move-session' ? { starts: to.starts } : to, zone, was ? (was.to - was.from) * 60 : long) };
}
const sentence = (s: string) => /[.!?…”"]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`;
/** One of them, in words: what it's called, and everything a yes to it would do. */
function wordsOf(s: Step, of: Offer, c: Clock, here: Map<string, Item>): { title: string; lines: string[]; under?: string; gone: boolean } {
  const x = shown(s, c, of); if (s.draft) return { title: `A message to ${toWhom(s)}`, lines: [...(s.draft.subject ? [s.draft.subject] : []), s.draft.text], under: 'It isn’t sent until you send it.', gone: x.gone };
  const d = drawnOf(s, { clock: c, on: of.on, gone: x.gone, called: (id) => { const its = of.steps.find((y) => y.item?.id === id)?.item ?? here.get(id); return its?.sealed ? undefined : its?.title || undefined; }, now: (id) => here.get(id) }), pic = d?.of.picture;
  // (a line on a map, a session's shape or a week's bars are pictures there, so here it's the whole sentence that says what's in them)
  if (!d || pic && pic.is !== 'moved' && !(pic.is === 'change' && !pic.week)) return { title: d?.of.title ?? x.when ?? s.item?.title ?? 'A change', lines: [x.text, ...(d?.words ? [d.words] : [])], gone: x.gone };
  const { tile, detail, figures, says } = d.of, lines = pic?.is === 'moved' ? [`${pic.to.tile.label}, ${pic.to.time}`] : pic?.is === 'change' ? [...(tile ? [tile.label] : []), ...pic.rows.map((r) => `${r.name ? `${r.name}: ` : ''}${r.to}`)] : [[tile?.label, detail].filter(Boolean).join(', '), ...(figures?.length ? [figures.map((f) => [f.value, f.unit].filter(Boolean).join(' ')).join(', ')] : [])].filter(Boolean);
  const was = pic?.is === 'moved' ? [`${pic.from.tile.label}, ${pic.from.time}`] : pic?.is === 'change' ? pic.rows.flatMap((r) => r.was ? [`${r.name ? `${r.name}: ` : ''}${r.was}`] : []) : [];
  return { title: d.of.title, lines: [...lines, ...(says ?? []).map(sentence), ...(d.say ? [d.say] : [])], ...(was.length ? { under: `Now ${was.join(', ')}` } : {}), gone: x.gone };
}
/** What the button says: how many of them it would do. */
export const doLabel = (on: number, all: number): string => all === 1 ? 'Do it' : !on ? 'Choose what to do' : on === all ? on === 2 ? 'Do both' : `Do all ${all}` : on === 1 ? 'Do one' : `Do ${on} of ${all}`;

/** The day most of it's in, with what's there already. */
export const dayOfIt = (steps: Step[], here: Map<string, Item>, zone: string): string | undefined => { const by = new Map<string, number>(); for (const s of steps) { const { was, will } = spans(s, here, zone), day = (will ?? was)?.day; if (day) by.set(day, (by.get(day) ?? 0) + 1); } return [...by].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1))[0]?.[0]; };
type Shown = { s: Step; id: string; on: boolean; was: Span | null; will: Span | null; title: string };
function stripOf(all: Shown[], day: string, moments: readonly Moment[] | undefined, c: Clock, lo: number, hi: number): NearYes['day'] {
  const at = (h: number) => two((h - lo) / (hi - lo)), held = new Map(all.flatMap((x) => x.s.target ? [[x.s.target, x] as const] : [])), blocks: NonNullable<NearYes['day']>['blocks'] = [];
  for (const m of moments ?? []) { const t = m.slot === 'timed' ? spanOf({ starts: m.at, ends: m.until }, c.zone, 45) : null; if (!t || t.day !== day || m.item && held.has(m.item)) continue; blocks.push({ id: m.id, from: at(t.from), to: at(t.to), title: m.sealed ? 'Sealed' : m.title || 'Something', time: t.time, as: 'there' }); }
  for (const x of all) { const put = (t: Span | null, as: 'was' | 'will' | 'there') => { if (t?.day === day) blocks.push({ id: `${x.id}:${as}`, from: at(t.from), to: at(t.to), title: x.title, time: t.time, as }); }; if (x.on) { put(x.was, 'was'); put(x.will, 'will'); } else put(x.was, 'there'); }
  if (!blocks.some((b) => b.as !== 'there')) return undefined; blocks.sort((a, b) => a.from - b.from || a.to - b.to);
  const step = hi - lo > 12 ? 4 : hi - lo > 7 ? 3 : 2, ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step).filter((h) => h < hi).map((h) => ({ at: at(h), label: `${String(h).padStart(2, '0')}:00` })), name = dayName(day, c.today);
  return { title: name, ticks, blocks, says: blocks.map((b) => `${b.title}, ${b.as === 'was' ? `no longer ${b.time}` : b.time}`).join('. ') };
}

export interface YesAsked {
  plan: Pick<Plan, 'id' | 'checked'>; offer: Offer; also: { of: Offer; on: string[]; from?: string }[]; here: Map<string, Item>; moments?: readonly Moment[]; clock: Clock; online: boolean; busy: boolean; unread: boolean; /** lines that run into something, by their ids, and what's said of each */ clash: string[]; heeds: string[];
  /** who put it forward, and what they said of it */ by: string; words: string; under?: string; cut?: boolean; wrong?: string; notes?: Part[];
}
/** The corner's: it can be changed before it's said yes to. */
const CHANGE: Act = { id: 'change', label: 'Change it', glyph: 'edit' };
export function yesPage(a: YesAsked): Page {
  const { offer: o, clock: c, here } = a, off = o.off, made = o.steps.map((s) => ({ s: parted(s, unmade(o.steps, off)), id: s.id, on: !off.includes(s.id), of: o })), more = a.also.flatMap(({ of, on }) => of.steps.map((s) => ({ s: parted(s, unmade(of.steps, of.steps.flatMap((y) => on.includes(y.id) ? [] : [y.id]))), id: `${of.id}/${s.id}`, on: on.includes(s.id), of })));
  const all = [...made, ...more].map((x) => ({ ...x, ...wordsOf(x.s, x.of, c, here), ...spans(x.s, here, c.zone) })), every = all.flatMap((x) => [x.was, x.will]).filter((x) => !!x), day = dayOfIt(o.steps, here, c.zone), there = (a.moments ?? []).flatMap((m) => { const t = m.slot === 'timed' ? spanOf({ starts: m.at, ends: m.until }, c.zone, 45) : null; return t && t.day === day ? [t] : []; });
  const lo = Math.floor(Math.min(8, ...every.map((t) => t.from), ...there.map((t) => t.from))), hi = Math.ceil(Math.max(20, ...every.map((t) => t.to), ...there.map((t) => t.to))), share = (t: Span): [number, number] => [two((t.from - lo) / (hi - lo)), two((t.to - lo) / (hi - lo))];
  const items = (some: typeof all): NearYes['items'] => some.map((x) => ({ id: x.id, on: x.on, ...(a.busy ? { off: true as const } : {}), title: x.title, lines: x.lines, ...(x.under ? { under: x.under } : {}), ...(x.gone && !/The time for this has gone\.$/.test(x.lines.at(-1) ?? '') ? { bad: 'The time for this has gone.' } : x.gone ? { bad: 'Change it, or leave it out.' } : a.clash.includes(x.id) ? { bad: 'Clashes with something else.' } : {}), ...(x.was ? { was: share(x.was) } : {}), ...(x.will ? { will: share(x.will) } : {}), ...(!x.was && !x.will ? { glyph: x.s.draft ? 'mail' : x.s.do === 'remove' ? 'bin' : x.s.item?.type === 'task' ? 'check' : x.s.item?.type === 'activity' || x.s.do === 'training' ? 'bike' : x.s.item?.type === 'person' ? 'people' : 'plus' } : {}) }));
  const on = all.filter((x) => x.on), held = on.some((x) => x.gone), strip = day ? stripOf(all, day, a.moments, c, lo, hi) : undefined, first = items(all.slice(0, made.length)), rest = items(all.slice(made.length)), text = [a.by, a.words && `In its own words: ${a.words}`, ...o.notes].filter(Boolean).join(' ');
  return {
    title: 'Waiting for you', look: 'plain', up: UP, acts: a.busy ? [] : [CHANGE],
    parts: [
      ...(a.notes ?? []), ...(a.unread ? [{ id: 'unread', k: 'note', text: 'This has changed since you saw it. Have another look.', acts: [{ id: 'read', label: 'Got it' }] } satisfies Part] : []), ...a.heeds.map((t, i): Part => ({ id: `heed:${i}`, k: 'note', text: t, bad: true })),
      tell('top', o.title, text ? { text } : {}), ...(first.length ? [{ id: 'yes', k: 'nearYes', items: first, ...(strip ? { day: strip } : {}) } satisfies Part] : []),
      ...(rest.length ? [tell('also', 'Also waiting, from earlier', { small: true, ...(a.cut ? { text: 'Some of these were asked for together. What you leave out of those is over, and won’t go on waiting.' } : {}) }), { id: 'more', k: 'nearYes', items: rest } satisfies Part] : []),
      ...(a.under ? [{ id: 'under', k: 'say', text: a.under, quiet: true } satisfies Part] : []), ...(held ? [{ id: 'held', k: 'note', bad: true, text: all.length > 1 ? 'Part of this can’t be approved as it is. Change it, or leave it out.' : 'It can’t be approved as it is. Change it, or ask again.' } satisfies Part] : []),
      ...(a.plan.checked ? [{ id: 'checks', k: 'list', rows: [{ id: 'checked', title: 'What was checked', href: `/ask/checked/${a.plan.id}` }] } satisfies Part] : []), ...(a.wrong ? [{ id: 'wrong', k: 'note', text: a.wrong, bad: true } satisfies Part] : []), ...(a.online ? [] : [{ id: 'away', k: 'say', text: 'Saying yes needs a connection.', quiet: true } satisfies Part]),
      ...acts('do', [{ id: 'no', label: 'Don’t', ...(a.busy ? { off: true } : {}) }, { id: 'yes:go', label: a.busy ? 'Doing it now' : doLabel(on.length, all.length), kind: 'go', ...(a.busy || held || a.unread || !on.length || !a.online ? { off: true } : {}) }]),
    ],
  };
}

export interface DoneAsked { offer: Offer; also: Offer[]; clock: Clock; online: boolean; busy: boolean; not: string[]; /** who to go back to */ back?: string; /** what it's asked once, after some yeses */ ask?: { title: string; text: string; yes: string; no: string }; wrong?: string; notes?: Part[] }
/** What was done, and the way back. */
export function donePage(a: DoneAsked): Page {
  const { offer: o, clock: c } = a, gone = o.state === 'gone', one = (x: Offer) => { const r = receiptOf(x.steps, c, x.id, x.on), left = x.plan ? x.plan.steps.length - x.steps.length : 0; return { title: x.state === 'undone' ? 'It’s been put back' : r.title, text: doneSaid(x, r.text, left, a.online), go: x.state === 'undone' ? undefined : r.go }; }, its = gone ? { title: 'This isn’t waiting any more', text: 'Nothing in it was done.', go: undefined } : one(o);
  const rows = (x: Offer): Row[] => x.steps.map((s) => { const w = shown(s, c, x); return { id: `did:${x.id}:${s.id}`, title: s.draft ? `A message to ${toWhom(s)}` : s.say, ...(w.when && !s.draft ? { detail: w.when } : {}), glyph: x.state === 'undone' ? 'undo' : 'check' }; }), undo = (x: Offer): Act => ({ id: `undo:${x.id}`, label: x.steps.length > 1 ? 'Undo all' : 'Undo', glyph: 'undo', ...(a.busy ? { off: true } : {}) });
  return { title: 'Ask', look: 'plain', up: UP, parts: [
    ...(a.notes ?? []), tell('top', its.title, { text: its.text }), ...(!gone && o.steps.length ? [{ id: 'did', k: 'list', rows: rows(o) } satisfies Part] : []),
    ...a.also.flatMap((x): Part[] => { const r = one(x); return [tell(`also:${x.id}`, r.title, { small: true, text: r.text, ...(x.state === 'done' ? { acts: [undo(x)] } : {}) }), { id: `did:${x.id}`, k: 'list', rows: rows(x) }]; }),
    ...(a.not.length ? [{ id: 'not', k: 'note', text: a.not.join(' '), bad: true } satisfies Part] : []), ...(a.ask ? [tell('ask', a.ask.title, { small: true, text: a.ask.text, acts: [{ id: 'ask:yes', label: a.ask.yes }, { id: 'ask:no', label: a.ask.no }] })] : []), ...(a.back ? [{ id: 'back', k: 'say', text: `You can go back to ${a.back}.`, quiet: true } satisfies Part] : []),
    ...(a.wrong ? [{ id: 'wrong', k: 'note', text: a.wrong, bad: true } satisfies Part] : []), ...acts('do', [o.state === 'done' && undo(o), its.go ? { id: 'go', label: its.go.label, kind: 'go', href: its.go.href } : { id: 'go', label: 'Go to Ask', kind: 'go', href: '/ask' }]),
  ] };
}
/** It's been thrown away, or it isn't here. */
export const noPlan = (thrown: { from?: string } | null): Page => ({ title: 'Ask', look: 'plain', up: UP, parts: [{ id: 'stand:gone', ...(thrown ? { k: 'deepSay', title: 'It’s been thrown away', text: `Nothing in it was done.${thrown.from ? ` You can go back to ${thrown.from}.` : ''}` } : { k: 'deepSay', title: 'That plan isn’t here any more', text: 'If it was made for somebody else, only they can open it.' }) }, ...acts('do', [{ id: 'go', label: 'Go to Ask', kind: 'go', href: '/ask' }])] });

/* ---- a vote ---- */
export interface VoteAsked {
  plan: Plan; clock: Clock; wrote: string; could: { id: string; name: string; detail: string; others: string; n: number }[] | null; to?: string; changed: string; busy: boolean; online: boolean; hears: string; wrong?: string; /** their spaces couldn't be read */ lost?: string; notes?: Part[];
  /** once it's been said yes to */ done?: { title: string; text: string; item?: string; undone: boolean };
}
export function votePage(a: VoteAsked): Page {
  const it = times(a.plan, a.clock), app = a.plan.from?.name ?? 'your assistant', when: Part = { id: 'times', k: 'list', rows: it.times.map((t, i) => ({ id: `time:${i}`, title: t, glyph: 'calendar' })) }, base = { title: 'A vote', look: 'plain' as const, up: UP }, no: Act = { id: 'no', label: 'Don’t ask', ...(a.busy ? { off: true } : {}) }, bad: Part[] = a.wrong ? [{ id: 'wrong', k: 'note', text: a.wrong, bad: true }] : [], notes = a.notes ?? [];
  if (a.done) return { ...base, parts: [...notes, tell('top', a.done.title, { text: a.done.text }), when, ...bad, ...acts('do', [!a.done.undone && { id: 'undo', label: 'Undo', glyph: 'undo', ...(a.busy ? { off: true } : {}) }, !a.done.undone && a.done.item ? { id: 'go', label: 'See who can come', kind: 'go', href: `/item/${a.done.item}` } : { id: 'go', label: 'Go to Ask', kind: 'go', href: '/ask' }])] };
  if (it.gone) return { ...base, parts: [...notes, tell('top', it.title, { text: a.wrote }), when, { id: 'over', k: 'note', bad: true, text: `${it.gone < it.times.length ? it.gone === 1 ? 'One of these times has gone' : 'Some of these times have gone' : 'These times have gone'}, so nobody can be asked about them. Ask ${app} for some that are still to come.` }, ...bad, ...acts('do', [no])] };
  const to = a.could?.find((x) => x.id === a.to), who: Part[] = a.lost ? [{ id: 'lost', k: 'note', bad: true, text: a.lost, acts: [{ id: 'spaces', label: 'Try again' }] }] : !a.could ? [{ id: 'who', k: 'say', text: 'Opening your spaces', quiet: true }] : a.could.length ? [{ id: 'who', k: 'list', title: 'Who to ask', rows: a.could.map((x) => ({ id: x.id, title: x.name, detail: x.detail, glyph: 'people', press: `to:${x.id}`, chosen: x.id === a.to, ...(a.busy ? { off: true } : {}) })) }]
    : [{ id: 'who', k: 'note', text: 'You don’t share a space with anyone yet, so there’s nobody to ask.', acts: [{ id: 'share', label: 'Share a space', href: '/settings/spaces' }] }];
  return { ...base, parts: [...notes, ...(a.changed ? [{ id: 'changed', k: 'note', text: a.changed } satisfies Part] : []), tell('top', it.title, { text: `Which of these suit you? ${a.wrote}.` }), when, ...who, { id: 'hears', k: 'say', text: `${a.hears}${a.online ? '' : ' Asking needs a connection.'}`, quiet: true }, ...bad, ...acts('do', [no, { id: 'yes:go', label: a.busy ? 'Asking' : to ? `Ask ${to.others}` : 'Choose who to ask', kind: 'go', ...(a.busy || !to || !a.online ? { off: true } : {}) }])] };
}
