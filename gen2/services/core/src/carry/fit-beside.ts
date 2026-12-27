// Before the switch, the two things that only show when it's all put together: how fresh all of it says they are today, and the
// week ahead as it would be planned here. Every ride can agree by itself and these still not. Neither holds anything up: it's said.
import { dayOf, planOf, usedOn, workoutFromId, type PlanAsk } from '@inflite/fit';
import { seriesOf } from '../fitness/form.ts';
import { shapeOf } from '../fitness/kept.ts';
import { sourceOn } from '../fitness/nights.ts';
import { AHEAD, BACK, doneOf, wetOf } from '../fitness/plan.ts'; import { KINDS } from '../fitness/races.ts';
import { FITNESS } from '../fitness/home.ts';
import { dataOf, type Row } from '../store.ts';
import { dayName, listOf } from '../views/say.ts';
import { addDays, dayAt } from '../views/when.ts';
import type { Go } from './fit-copy.ts';
import { workoutThere, type Made, type Rest } from './fit-rest.ts';
import { AREA } from './fit-rows.ts';

const COPIED = `SELECT item FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state IN ('copied', 'here')`, signed = (n: number) => { const r = Math.round(n); return `${r < 0 ? '−' : ''}${Math.abs(r)}`; };
/** Form today, by the older one's figures for its rides on the days they were done, and by ours for the same ones, each once. */
export async function formSaid(g: Go): Promise<string[]> {
  const { results } = await g.db.prepare(`SELECT k.there, json_extract(k.raw, '$.sum.tss') AS tss, k.item, a.day, a.load FROM carried k JOIN fit_activities a ON a.item = k.item WHERE k.account = ?1 AND k.area = '${AREA}' AND k.kind = 'activity' AND k.state IN ('copied', 'here')`).bind(g.me).all<{ there: number; tss: number | null; item: string; day: string; load: number }>(), today = dayAt(g.zone, g.now);
  const form = (rides: { day: string; load: number }[]) => { const by = new Map<string, number>(); for (const r of rides) by.set(r.day, (by.get(r.day) ?? 0) + r.load); return seriesOf([...by].sort(([a], [b]) => a < b ? -1 : 1).map(([day, load]) => ({ day, load })), today).at(-1)?.tsb ?? 0; };
  const there = form(results.map((r) => ({ day: dayAt(g.zone, r.there), load: r.tss ?? 0 }))), here = form([...new Map(results.map((r) => [r.item, r])).values()]); return Math.abs(there - here) > 1 ? [`Your form today comes out at ${signed(here)} here and ${signed(there)} in the older InFlite.`] : [];
}
/** The plan as it would be made here from what's been copied, beside the days the older one has put in their diary. What they've moved, timed or agreed isn't the plan's to say, so it's left out. */
export async function weekSaid(g: Go, r: Rest, m: Made): Promise<string[]> {
  const { c, db, me, zone } = g, today = dayAt(zone, g.now), end = addDays(today, 7), s = m.settings; if (s.plan.is === 'none' || g.kept.began) return [];
  const { results: items } = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND source = ?2 AND type = 'activity' AND deleted IS NULL AND ref LIKE 'plan:%'").bind(me, FITNESS).all<Row>(), there = new Map(items.map((i) => [i.ref!.slice(5), i])), read = [...there.keys()].some((d) => d >= today && d < end);
  const numbers = usedOn(m.numbers, today), race = m.races.filter((x) => x.day >= today && KINDS.has(x.kind)).sort((a, b) => a.day < b.day ? -1 : 1)[0], held = new Map<string, PlanAsk['held'][number]['workout']>(), from = s.nights === 'auto' ? sourceOn([...m.nights].sort((a, b) => a.day < b.day ? -1 : 1), today) : s.nights, day0 = addDays(today, -BACK);
  const lasts = (minutes: number) => ({ id: 'older', sport: 'ride' as const, kind: '', name: 'Ride', about: '', steps: [{ kind: 'steady' as const, secs: Math.max(60, Math.round(minutes * 60)), from: .65 }] });
  for (const t of r.times) { const i = there.get(t.day); held.set(t.day, i ? { ...lasts(dataOf<'activity'>(i).minutes ?? 60), sport: dataOf<'activity'>(i).sport } : lasts((t.stop - t.start) / 60e3)); }
  for (const [day, id] of m.swaps) held.set(day, id ? workoutThere(id, m.own, numbers.ftp) as PlanAsk['held'][number]['workout'] : null); for (const o of r.set.offers) if (o.state === 'yes' && o.stop > g.now) held.set(dayAt(zone, o.start), lasts((o.stop - o.start) / 60e3));
  const acts = await doneOf(db, me, zone, today, `i.id IN (${COPIED})`), ours = new Map(planOf({
    today, numbers, acts, wet: read ? await wetOf(c) : [], settings: s, held: [...held].filter(([d]) => d >= today && d <= addDays(today, AHEAD)).map(([day, workout]) => ({ day, workout })), checks: Object.fromEntries(m.checks.filter((x) => x.day >= addDays(today, -14) && x.day <= today).map((x) => [x.day, { sleep: x.sleep ?? 1, legs: x.legs ?? 1, mood: x.mood ?? 1 }])),
    nights: m.nights.filter((n) => n.source === from && n.day >= day0 && n.day <= today).map((n) => JSON.parse(JSON.stringify({ day: n.day, hrv: n.hrv ?? undefined, low: n.hrv_low ?? undefined, high: n.hrv_high ?? undefined, rest: n.rest ?? undefined, minutes: n.minutes ?? undefined, score: n.score ?? undefined })) as PlanAsk['nights'][number]),
    records: m.given.flatMap((x) => { const w = x.went && x.day >= addDays(today, -56) && x.day < today ? workoutFromId(x.workout.id, numbers.ftp ?? 200) : null; return w ? [{ id: x.id, day: x.day, ftp: numbers.ftp ?? 200, created: x.made, workout: w, feedback: { completion: x.went!.completion, reason: x.went!.reason, effort: x.went!.effort } }] : []; }), ...(race ? { race: { day: race.day, kind: race.kind as 'race', name: race.name } } : {}),
  }).sessions.filter((x) => !x.held).map((x) => [x.day, x]));
  // (their connection brings the days it has there, and hasn't yet, or it's off. Nobody could look, which isn't to say that nothing's different)
  if (!read) return [...ours.keys()].some((d) => d >= today && d < end) ? ['Your plan couldn’t be compared with the older InFlite’s. Once it’s here, the plan is made again.'] : [];
  // (once today's been ridden there's nothing of it left to plan)
  const off: string[] = []; for (let day = acts.some((a) => dayOf(a.start) === today) ? addDays(today, 1) : today; day < end; day = addDays(day, 1)) {
    const is = there.get(day), d = is && dataOf<'activity'>(is), x = ours.get(day); if (held.has(day) || d?.effort === 'Event' || m.races.some((y) => y.day === day) || !d && !x) continue; if (!d || !x || d.sport !== x.sport || is!.title !== shapeOf(x.workout).name || d.minutes !== undefined && Math.abs(d.minutes - x.is.minutes) > 2) off.push(dayName(day, today));
  }
  return off.length ? [`Your plan comes out differently here ${off.length > 5 ? 'on most of the next seven days' : `for ${listOf(off)}`}. Once it’s here, the plan is made again.`] : [];
}
