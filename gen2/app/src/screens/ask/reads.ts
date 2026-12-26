// What Ask reads, for whoever is signed in: InFlite's own routes and this device's own copy, the fewest a question needs,
// each once. With no connection it's the copy alone.
import { answer, call, failed, items, me, online } from '../../data.ts';
import { nowHere } from '../../parts/now.ts';
import { toKm } from '../../parts/sky.ts';
import { addDays, daysFrom } from '../../parts/words.ts';
import { readBin } from './back.ts';
import { daysFromThings, type Records, type Spot } from './records.ts';

export type Reads = Records & { /** what couldn't be read, as sentences to show beside an answer */ short: Set<string> };
export function reads(): Reads {
  const who = me.peek()!, { now, zone, today } = nowHere(), clock = { now, zone, today }, had = new Map<string, Promise<unknown>>(), short = new Set<string>(), offline = !online.peek();
  const once = <T>(key: string, go: () => Promise<T>): Promise<T> => { let p = had.get(key) as Promise<T> | undefined; if (!p) had.set(key, p = go()); return p; }, off = (e: unknown) => failed(e).code === 'offline';
  const things = () => once('things', async () => { if (!offline) await Promise.race([items.fetch().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]); return items.all(); });
  return {
    clock, account: who.account, home: who.home, offline, short, things,
    days: (from, to) => once(`days ${from} ${to}`, async () => {
      const parts: [string, string][] = []; for (let a = from; a <= to; a = addDays(a, 62)) parts.push([a, daysFrom(a, to) >= 62 ? addDays(a, 62) : addDays(to, 1)]);
      if (!offline) try { const all = await Promise.all(parts.map(([a, b]) => answer('day.get', { query: { from: a, to: b } }))); if (!all.some((x) => x.old)) { for (const x of all) for (const m of x.data.missing) short.add(m.message); return all.flatMap((x) => x.data.days); } } catch (e) { if (!off(e)) throw e; }
      return daysFromThings(await things(), from, to, clock);
    }),
    people: () => once('people', async () => { try { return (await answer('people.list', {})).data.people; } catch (e) { if (!off(e)) throw e; return (await things()).flatMap((i) => i.type === 'person' ? [{ id: i.id, name: i.title, kind: i.data.kind, ...(i.data.account ? { account: i.data.account } : {}) }] : []); } }),
    spaces: () => once('spaces', async () => (await answer('spaces.list', {})).data.spaces), search: async (q) => (await call('search', { query: { q, limit: 20 } })).results,
    money: () => once('money', async () => (await answer('money.get', {})).data), income: (year) => once(`income ${year ?? ''}`, async () => (await answer('money.income', year ? { query: { year } } : {})).data), fit: () => once('fit', async () => { const f = (await answer('fitness.get', { query: { look: '1' } })).data; return f.home === 'here' ? f : null; }), week: (from) => once(`week ${from}`, async () => (await answer('fitness.week', { query: { from } })).data),
    // (what a day by itself couldn't be asked for is told from the two that come together, whichever of the two is the newer when neither can be)
    weather: (at, day) => once(`weather ${at.lat} ${at.lon} ${day ?? ''}`, async () => {
      const of = (one: { day?: string }) => answer('weather.get', { query: { ...(at.place ? { place: at.place } : { ...toKm({ lat: at.lat, lon: at.lon }), label: at.label.slice(0, 100) }), ...one } }), its = day ? await of({ day }).catch(() => null) : null; if (its && !its.old) return its.data;
      const two = await of({}).catch((e: unknown) => { if (its) return its; throw e; }); return its && its.data.updated >= two.data.updated ? its.data : two.data;
    }),
    places: async (q) => q.length < 2 ? [] : (await call('weather.find', { query: { q: q.slice(0, 100) } })).places.map((p): Spot => ({ label: p.label, lat: p.lat, lon: p.lon })),
    mail: async (q) => (await call('mail.list', { query: { box: 'inbox', limit: 20, ...(q.person ? { person: q.person } : {}), ...(q.q ? { q: q.q } : {}) } })).threads,
    // (when it isn't sorted into the two, what's unread is all of it)
    unread: async () => { const { threads, unread, split } = await call('mail.list', { query: { box: 'inbox', sort: 'people', show: 'unread', limit: 20 } }); return { threads, people: split?.people ?? unread, updates: split?.updates ?? 0 }; }, plans: async () => (await answer('plans.list', {})).data.plans, bin: (q) => once(`bin ${JSON.stringify(q)}`, () => readBin(q, clock, short, offline)),
  };
}
