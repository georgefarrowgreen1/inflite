// The first generation's Fitness: what you've ridden, and the week it has planned. A planned ride can be moved to
// another day or given a time; Fitness keeps its plan as changes to the days, so that is what this writes.
import { connector, Refused, SignedOut, TryLater, type Api, type Change, type Found, type ItemOf } from '@inflite/contract';
import { ask } from './lib/gen1.ts';
import { done, figure, only, sportOf } from './lib/rides.ts';
import { idsFor } from './lib/sessions.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, each, titled } from './lib/text.ts';
import { DAY, addDays, dayIn, isDay, iso, startOf, zoneNamed } from './lib/time.ts';

type Activity = ItemOf<'activity'>;
interface Act { id: string; start: number; sport: string; indoor?: boolean; name?: string; sum?: { secs?: number; dist?: number; ascent?: number; tss?: number; avgPwr?: number; avgHr?: number; kind?: string } }
interface Time { day: string; start: number; stop: number; source: string }
interface Offer { id: string; start: number; stop: number; sport?: string; name?: string; who?: string; state?: string }
interface Me { signedIn: boolean; ver: number; data?: { swaps?: Record<string, string | null>; workouts?: { id: string; name: string }[]; [k: string]: unknown }; acts: Act[]; ids?: string[]; more?: boolean; offers?: Offer[]; times?: Time[]; at?: number }
interface Session { id?: string; sport?: string; name?: string; kind?: string; secs?: number; tss?: number; why?: string }
interface Card { state: string; day?: string; tz?: string; kind?: string; session?: Session | null; event?: { name?: string } | null }
interface Told { said?: string; kind?: string; state?: string }
interface Cursor { at?: number; ids?: string[]; older?: { start: number; id: string } | null; plans?: Marks }

function activity(a: Act): Found[] {
  const s = a.sum ?? {}, page = /^s(\d+)$/.test(a.id) ? `https://www.strava.com/activities/${a.id.slice(1)}` : /^g(\d+)$/.test(a.id) ? `https://connect.garmin.com/modern/activity/${a.id.slice(1)}` : undefined;
  return done({ ref: a.id, title: a.name, sport: sportOf(a.sport), start: a.start, seconds: s.secs, metres: s.dist, climb: s.ascent, load: s.tss, watts: s.avgPwr, heart: s.avgHr, indoor: a.indoor, page });
}
const cardFor = async (api: Api, day: string) => (await ask<{ cards?: { fitness?: Card } }>(api, `/api/account/today/cards?only=fitness&date=${day}&weather=off`, { take: [400] })).body.cards?.fitness;
const cardToday = async (api: Api) => (await ask<{ cards?: { fitness?: Card } }>(api, '/api/account/today/cards?only=fitness')).body.cards?.fitness;
/** Today, whole, with what it changed; and the days after, which it only says a little about. */
async function week(api: Api, me: Me): Promise<{ found: Found[]; zone: string; whole: boolean }> {
  const now = (await ask<{ v?: number; cards?: { fitness?: Card }; acts?: Told[] }>(api, '/api/account/today/cards?v=2')).body, first = now.cards?.fitness, zone = zoneNamed(first?.tz) ?? zoneNamed(api.zone) ?? 'UTC', today = first?.day ?? dayIn(zone, +api.now);
  const cards = await each(Array.from({ length: 6 }, (_, i) => addDays(today, i + 1)), 3, async (day) => ({ day, card: await cardFor(api, day) })), times = new Map((me.times ?? []).map((t) => [t.day, t]));
  const moved = (now.acts ?? []).find((a) => a.kind === 'move' && a.state === 'done')?.said, found: Found[] = [];
  for (const { day, card } of [{ day: today, card: first }, ...cards]) {
    const s = card?.kind === 'session' ? card.session : null, t = times.get(day), event = card?.kind === 'event' ? card.event : null; if (!s && !event) continue;
    const minutes = figure(s?.secs, 172800), notes = clip([t?.source === 'moved' && day === today && moved, s?.why].filter(Boolean).join('\n\n'), 5000);
    found.push({ type: 'activity', ref: `plan:${day}`, title: titled(event?.name ?? s?.name, 'Ride'), ...(event ? { readonly: true } : {}), ...(t ? { starts: iso(t.start), ends: iso(t.stop) } : { allDay: day }), data: { sport: sportOf(s?.sport ?? 'ride'), planned: true, notes, ...only({ minutes: minutes === undefined ? undefined : Math.round(minutes / 60), effort: event ? 'Event' : s?.kind ? clip(s.kind, 60) : undefined, load: figure(s?.tss, 5000) }) } });
  }
  for (const o of me.offers ?? []) if (o.state === 'yes' && o.stop > +api.now - DAY) found.push({ type: 'activity', ref: `offer:${o.id}`, title: titled(o.who ? `${o.name || 'Ride'} with ${o.who}` : o.name, 'Ride'), readonly: true, starts: iso(o.start), ends: iso(Math.max(o.start, o.stop)), data: { sport: sportOf(o.sport ?? 'ride'), planned: true } });
  return { found, zone, whole: !!first && ['ok', 'empty'].includes(first.state) };
}

/* ---- moving a planned ride ---- */
const getMe = async (api: Api) => { const me = (await ask<Me>(api, `fitness:/api/fitness/me?today=1&tz=${encodeURIComponent(api.zone)}&since=${+api.now}`)).body; if (!me.signedIn) throw new SignedOut(); return me; };
const OPEN = 'Open Fitness and move it there. It hasn’t said enough about that ride for InFlite to move it.';
type Swaps = Record<string, string | null>;
/** Changes the plan's days, over the newest of it. */
async function swap(api: Api, make: (now: Swaps) => Swaps): Promise<void> {
  for (let go = 0; go < 4; go++) {
    const me = await getMe(api); if (!me.data) throw new Refused('cannot', 'Open Fitness first, to set up your plan.');
    const swaps = make({ ...me.data.swaps });
    if ((await ask(api, 'fitness:/api/fitness/me', { method: 'PUT', body: { base: me.ver, data: { ...me.data, swaps } }, take: [409] })).status !== 409) return;
  }
  throw new TryLater(60, 'the plan keeps changing');
}
/** Puts a day's session on another day, or takes it off (`to`: null). Told twice, the second changes nothing. */
async function moveDay(api: Api, zone: string, today: Card | undefined, from: string, to: string | null) {
  const key = (day: string) => String(startOf(zone, day)), a = key(from), me = await getMe(api), swaps = me.data?.swaps ?? {};
  if (swaps[a] === null && (to === null || swaps[key(to)])) return;
  const here = today?.day === from ? today : await cardFor(api, from), s = here?.session;
  if (here?.kind === 'done') throw new Refused('cannot', 'You’ve already done that one.');
  if (to === null) return swap(api, (now) => ({ ...now, [a]: null }));
  const b = key(to), there = await cardFor(api, to), sure = swaps[a] ?? s?.id, ids = sure ? [sure] : s?.name ? idsFor(s.name, s.secs ?? 0, me.data?.workouts ?? []) : [];
  if (there?.kind === 'event') throw new Refused('cannot', 'There’s an event that day. Choose another.');
  if (there?.kind === 'done') throw new Refused('cannot', 'You’ve already been out that day. Choose another.');
  if (there?.kind === 'session' && !ids.includes(swaps[b] ?? '')) throw new Refused('cannot', 'There’s already a session that day. Move that one first.');
  // (put on the new day first and looked at there: Fitness only shows a session it knows, so a wrong guess never costs the ride)
  for (const id of ids) {
    await swap(api, (now) => ({ ...now, [b]: id }));
    if ((await cardFor(api, to))?.kind === 'session') return swap(api, (now) => ({ ...now, [a]: null }));
  }
  if (ids.length) await swap(api, ({ [b]: _, ...now }) => (swaps[b] === undefined ? now : { ...now, [b]: swaps[b] }));
  throw new Refused('cannot', OPEN);
}
const dropTime = (api: Api, day: string) => ask(api, 'fitness:/api/fitness/time', { method: 'DELETE', body: { day }, take: [404] });
async function movePlan(api: Api, c: Change, i: Activity): Promise<{ ref: string; updated?: string }> {
  const now = await cardToday(api), from = i.ref!.slice(5), zone = zoneNamed(now?.tz) ?? zoneNamed(api.zone) ?? 'UTC', to = i.allDay ?? (i.starts ? dayIn(zone, Date.parse(i.starts)) : from); if (!isDay(from) || !isDay(to)) throw new Refused('cannot', OPEN);
  if (c.did === 'removed') { await moveDay(api, zone, now, from, null); await dropTime(api, from); return { ref: i.ref! }; }
  const b = c.before as Activity | undefined, today = dayIn(zone, +api.now);
  if (b && (b.title !== i.title || b.data.sport !== i.data.sport || b.data.minutes !== i.data.minutes)) throw new Refused('cannot', 'Fitness decides what the session is. Change it there.');
  if (to < today || to > addDays(today, 6)) throw new Refused('cannot', 'Fitness plans a week at a time. Choose a day in the next six.');
  const start = i.starts ? Math.round(Date.parse(i.starts) / 3e5) * 3e5 : null, long = Math.min(6 * 36e5, Math.max(9e5, Math.round((i.starts && i.ends ? Date.parse(i.ends) - Date.parse(i.starts) : (i.data.minutes ?? 60) * 6e4) / 3e5) * 3e5));
  if (start !== null && start < +api.now) throw new Refused('cannot', 'That time has passed. Choose a later one.');
  if (to !== from) { await moveDay(api, zone, now, from, to); await dropTime(api, from); }
  if (start !== null) await ask(api, 'fitness:/api/fitness/time', { method: 'PUT', body: { day: to, start, stop: start + long, tz: zone } }); else await dropTime(api, to);
  return { ref: `plan:${to}` };
}

export default connector({
  id: 'gen1-fitness', name: 'InFlite Fitness', kind: 'inflite', gives: 'Your rides, runs and swims, and the week you have planned', label: 'Fitness',
  signIn: { how: 'none' }, reads: ['activity'], writes: ['activity'], hosts: [], every: 15,
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), tz = encodeURIComponent(api.zone);
    if (c.older) {
      const b = (await ask<{ acts: Act[]; more?: boolean }>(api, `fitness:/api/fitness/me/older?start=${c.older.start}&id=${encodeURIComponent(c.older.id)}`)).body, last = b.acts.at(-1), more = !!b.more && !!last;
      return { items: b.acts.flatMap(activity), cursor: JSON.stringify({ ...c, ids: [...c.ids ?? [], ...b.acts.map((a) => a.id)], older: more ? { start: last.start, id: last.id } : null }), more: true };
    }
    // (asked again for the last minute it answered for, as one saved in that moment could have been missed)
    const me = (await ask<Me>(api, `fitness:/api/fitness/me?today=1&tz=${tz}${c.at ? `&since=${c.at - 6e4}` : ''}`)).body; if (!me.signedIn) throw new SignedOut();
    const at = me.at || +api.now, items = me.acts.flatMap(activity), last = me.acts.at(-1);
    if (!c.at && me.more && last) return { items, cursor: JSON.stringify({ at, ids: me.acts.map((a) => a.id), older: { start: last.start, id: last.id } }), more: true };
    const ids = new Set(me.ids ?? (c.at ? [...c.ids ?? [], ...me.acts.map((a) => a.id)] : me.acts.map((a) => a.id))), w = await week(api, me), d = await differing(c.plans, w.found, dayIn(w.zone, +api.now));
    // (a card that couldn't be made says nothing about the plan)
    return { items: [...items, ...d.items], gone: [...(c.ids ?? []).filter((id) => !ids.has(id)), ...(w.whole ? d.gone : [])], cursor: JSON.stringify({ at, ids: [...ids], plans: w.whole ? d.marks : { ...c.plans, ...d.marks } }) };
  },
  async push({ change: c, api }) {
    const i = c.item; if (i.type !== 'activity' || c.did === 'made') return;
    if (!i.ref?.startsWith('plan:')) throw new Refused('cannot', i.ref?.startsWith('offer:') ? 'That ride was agreed with someone. Change it in Fitness.' : 'Change what you’ve already done in Fitness.');
    return movePlan(api, c, i);
  },
});
