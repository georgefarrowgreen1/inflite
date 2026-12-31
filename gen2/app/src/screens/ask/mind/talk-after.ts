// What a page says once gold's been pressed, by what was done and never by the model: "It's in your week". Pure.
import { MIN, addDays, cap, dayAt, daysName, listOf, timeAt } from '../../../parts/words.ts';
import { minutesOf, type Step } from '../records.ts';
import { weekOf, type Clock } from '../when.ts';
import { daySaid, hourSaid } from './talk-words.ts';
import type { After } from './talk-types.ts';
import type { Change, Did } from './types.ts';

const FEW = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], first = (name: string) => name.trim().split(/\s+/)[0]!;
/** Something it did: what's said of it, and when it's for. */
interface Thing { title: string; day?: string; says?: string }
const LIBRARY = 'It’s in Library', DONE = 'That’s done';
function inDiary(c: Clock, o: { starts?: string; ends?: string; day?: string; to?: string }): Thing {
  const day = o.starts ? dayAt(c.zone, o.starts) : o.day; if (!day) return { title: 'It’s in your diary' }; const from = weekOf(c.today), title = day >= from && day <= addDays(from, 6) ? 'It’s in your week' : 'It’s in your diary', hour = (at: string) => hourSaid(minutesOf(timeAt(c.zone, at)));
  if (o.to && o.to > day) return { title, day, says: `${cap(daysName(day, o.to, c.today))}.` }; const on = cap(daySaid(day, c.today)); return { title, day, says: !o.starts ? `${on}.` : o.ends && o.ends !== o.starts ? `${on}, ${hour(o.starts)} until ${hour(o.ends)}.` : `${on} at ${hour(o.starts)}.` };
}
function thingOf(s: Step, x: Change, c: Clock): Thing {
  const was = (x.from ?? []).find((i) => i.id === s.target), i = s.item, p = s.patch as { starts?: string | null; ends?: string | null; allDay?: string | null; allDayUntil?: string | null; data?: Record<string, unknown> } | undefined, type = i?.type ?? was?.type;
  switch (s.do) {
    case 'remove': return { title: 'That’s gone' }; case 'restore': return { title: 'It’s back' }; case 'draft': return { title: 'It’s in your drafts' }; case 'rsvp': return { title: 'They know now' }; case 'settle': return { title: 'It’s settled' };
    case 'move-session': { const starts = s.args?.['starts']; if (typeof starts !== 'string') return { title: 'Your plan’s changed' }; const long = (was?.data as { minutes?: number } | undefined)?.minutes; return inDiary(c, { starts, ...(long ? { ends: new Date(Date.parse(starts) + long * MIN).toISOString() } : {}) }); }
    case 'training': { const t = s.training as { what: string; starts?: string; day?: string }; return (t.what === 'race' || t.what === 'session') && (t.starts || t.day) ? inDiary(c, { ...(t.starts ? { starts: t.starts } : {}), ...(t.day ? { day: t.day } : {}) }) : { title: 'Your plan’s changed' }; }
    default: break;
  }
  if (type === 'document') return { title: LIBRARY }; if (type === 'task') return p?.data?.['done'] ? { title: 'That’s ticked off' } : { title: 'It’s on your list' }; if (type === 'person') return { title: 'It’s in People' }; if (type === 'money') return { title: 'It’s in Money' };
  if (i) return i.starts || i.allDay ? inDiary(c, { ...(i.starts ? { starts: i.starts } : {}), ...(i.ends ? { ends: i.ends } : {}), ...(i.allDay ? { day: i.allDay } : {}), ...(i.allDayUntil ? { to: i.allDayUntil } : {}) }) : { title: DONE }; if (!p || !('starts' in p || 'ends' in p || 'allDay' in p)) return { title: 'That’s changed' };
  // (moved with nothing said of how long it is, it's as long as it was)
  const starts = p.starts ?? was?.starts, ends = p.ends ?? (starts && was?.starts && was.ends ? new Date(Date.parse(starts) + Date.parse(was.ends) - Date.parse(was.starts)).toISOString() : undefined), day = p.allDay ?? undefined; return inDiary(c, day ? { day, ...(p.allDayUntil ? { to: p.allDayUntil } : {}) } : { ...(starts ? { starts } : {}), ...(ends ? { ends } : {}), ...(was?.allDay ? { day: was.allDay } : {}) });
}
/** What's changed twice over is one thing that's changed: when it is by one step, and how long by the next. */
function together(steps: readonly Step[]): Step[] {
  const out: Step[] = []; for (const s of steps) { const i = out.findIndex((x) => s.do === 'change' && x.do === 'change' && !!s.target && x.target === s.target && !!x.patch && !!s.patch), x = out[i]; if (!x) { out.push(s); continue; } const [a, b] = [x.patch, s.patch] as [Record<string, unknown>, Record<string, unknown>]; out[i] = { ...x, patch: { ...a, ...b, ...(a['data'] || b['data'] ? { data: { ...a['data'] as object, ...b['data'] as object } } : {}) } as unknown as NonNullable<Step['patch']> }; } return out;
}
/** `told`: who's had a message. `unsent`: who hasn't yet, and there's a way to send it already. `next`: what its answer thought they'd say. */
export function afterOf(change: Change, o: { clock: Clock; did: readonly Did[]; told: readonly string[]; unsent?: string; next?: readonly string[] }): After {
  const c = o.clock, steps = o.did.some((d) => d.what === 'steps') ? together(change.steps) : [], ids = new Set((change.parts ?? []).flatMap((p) => (p as { is?: string } | null)?.is === 'word' ? [`act~${(p as { id: string }).id}`] : [])), memory = (change.parts ?? []).flatMap((p) => (p as { is?: string } | null)?.is === 'memory' ? [(p as { do: string }).do] : []), acts = (change.acts ?? []).filter((a) => !ids.has((a as { id?: string }).id ?? ''));
  // (one time of something repeated, moved, is taken out of the rest and put in by itself: that's one thing)
  const made = new Set(steps.flatMap((s) => s.item ? [(s.item.data as { series?: string }).series] : [])), things: Thing[] = [...steps.filter((s) => !(s.do === 'change' && s.target && made.has(s.target))).map((s) => thingOf(s, change, c)), ...acts.map((_, i) => ({ title: memory[i] === 'keep' ? 'I’ll remember that' : memory[i] === 'forget' ? 'I’ve forgotten that' : DONE }))];
  const told = [...new Set(o.told.flatMap((t) => t.split(/, | and /)))], heard = !told.length ? '' : told.length === 1 ? `${told[0]}’s been told` : `${listOf(told)} have been told`, one = things.length === 1 || things.length > 1 && things.every((t) => t.title === things[0]!.title && !t.day && t.title === LIBRARY) ? things[0]! : undefined;
  const said = !things.length && told.length ? { title: `Sent to ${listOf(told)}` } : one ? { title: one.title, says: [one.says, heard && `${heard}.`].filter(Boolean).join(' ') } : !things.length ? { title: DONE } : { title: 'That’s all done', says: `${FEW[things.length] ?? things.length} things changed${heard ? `, and ${heard}` : ''}.` };
  // (with only a message, which has gone, what they might have said was of its words: "Warmer")
  const more = !things.length && told.length && !o.unsent ? [] : o.next ?? []; return { title: said.title, ...(said.says ? { says: said.says } : {}), next: [...new Set([...unheard(change, [...told, ...(o.unsent ? o.unsent.split(/, | and /) : [])]).slice(0, 1).map((n) => `Write to ${n}`), ...more])].slice(0, 2) };
}
/** Whoever's in it and hasn't heard, those in what changes first. */
function unheard(x: Change, told: readonly string[]): string[] {
  const had = new Set(told.map((t) => first(t).toLowerCase())), rows = x.blocks.flatMap((b) => b.b === 'rows' ? b.items : []), pins = x.picture?.p === 'day' ? x.picture.pins : [], all = [...rows.filter((r) => r.new || r.off).map((r) => r.face), ...pins.filter((p) => p.is === 'new').map((p) => p.face), ...rows.map((r) => r.face), ...pins.map((p) => p.face)]; return [...new Set(all.flatMap((f) => f?.name ? [first(f.name)] : []))].filter((n) => !had.has(n.toLowerCase()));
}
