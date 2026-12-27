// The older InFlite's `today/notify`, small enough to see through, for ./morning.test.ts and ./notices-must.test.ts: it takes a
// change a part at a time, in the real one's order, and answers with what's usual for a part it can't read.
import type { Actor } from '@inflite/contract';
import { ME, browser, world } from './stand.ts';

type Part = 'chat' | 'weather' | 'fitness' | 'markets' | 'today' | 'mail'; const SPOT = { name: 'Home', lat: 51.5, lon: -0.1 };
const start = () => ({
  weather: { on: 1, places: [{ ...SPOT, rain: true, warn: true }] as object[], brief: SPOT as typeof SPOT | null, briefAt: '06:45', email: { warn: true, brief: true } }, fitness: { on: 1, morning: true, at: 420 as number | null }, today: { on: true, at: 435, devices: 1 }, markets: { on: 1, off: false, wrap: true, alerts: [{ symbol: 'X', pct: 5 }] },
  mail: null as null | { inflite: boolean }, chat: { on: 1, kinds: { messages: true, landed: false, weekly: true } as Record<string, boolean>, names: true, emails: { messages: true, weekly: false } as Record<string, boolean> },
});
export type There = ReturnType<typeof start>; export const clone = <T>(v: T) => structuredClone(v);
export async function ready(change: (t: There) => void = () => {}, o: { morning?: string | null; device?: boolean; role?: Actor['role'] } = {}) {
  const there = start(); change(there); const blind = new Set<Part>(), own: { sentToday?: boolean } = {}, sent: Record<string, any>[] = []; let me = { ...ME, morning: o.morning ?? null as string | null }, down = false, stopAfter = null as null | number, lose = false, steps = 0; const each: { on?: () => void } = {};
  const plan = { goal: null, adding: 0, reinvest: true, growth: 5, evening: false }, w = await world({ core: { 'money.plan': (c) => Object.assign(plan, c.body) }, identity: { 'me.get': () => me, 'me.change': (c) => { me = { ...me, ...c.body as unknown as { morning: string | null } }; each.on?.(); return me; } } }), ada: Actor = { ...w.ada, role: o.role ?? 'member', gen1: { id: 'g1', cookie: 'c' } };
  const usual: Record<string, object> = { weather: { on: 0, places: [], brief: null, briefAt: '07:00', email: { warn: false, brief: false } }, fitness: { on: 0, morning: true, at: null }, today: { on: false, at: 420, devices: 1 }, markets: { on: 0, off: false, alerts: [] } };
  const answer = () => Response.json(Object.fromEntries((Object.keys(there) as Part[]).map((k) => [k, blind.has(k) ? usual[k] ?? null : clone(there[k])])));
  const take: Record<string, (b: any) => void> = {
    chat: (b) => { for (const k of Object.keys(there.chat.kinds)) if (b[k] !== undefined) there.chat.kinds[k] = b[k]; if (b.email !== undefined) for (const k of Object.keys(there.chat.emails)) there.chat.emails[k] = b.email; Object.assign(there.chat.emails, b.emails); }, weather: (b) => { if (b.brief !== undefined) there.weather.brief = b.brief; if (b.briefAt) there.weather.briefAt = b.briefAt; Object.assign(there.weather.email, b.email); }, fitness: (b) => { there.fitness.morning = b.morning; },
    markets: (b) => { there.markets.off = !b.alerts; there.markets.wrap = b.wrap; }, today: (b) => { there.today.on = b.on; if (b.at !== undefined) there.today.at = b.at; }, mail: (b) => { there.mail = b; },
  };
  w.env.GEN1 = { fetch: async (r: Request | string, i?: RequestInit) => {
    const u = new URL(typeof r === 'string' ? r : r.url); if (down) return new Response('', { status: 502 });
    if (u.hostname.startsWith('weather.')) return blind.has('weather') ? new Response('', { status: 500 }) : Response.json({ signedIn: true, data: { notify: clone(there.weather) } }); if (u.pathname.endsWith('/today/morning')) return blind.has('today') ? new Response('', { status: 500 }) : Response.json({ ...there.today, ...own }); if (!u.pathname.endsWith('/today/notify')) return new Response('{}', { status: 404 });
    if (i?.method !== 'PATCH') return answer(); const b = JSON.parse(String(i.body)); sent.push(b); for (const k of ['chat', 'weather', 'fitness', 'markets', 'today', 'mail'] as const) if (b[k] !== undefined) { if (stopAfter === steps || blind.has(k)) { each.on?.(); return new Response('', { status: 502 }); } take[k]!(b[k]); steps++; each.on?.(); } return lose ? new Response('', { status: 502 }) : answer();
  } } as never;
  if (o.device !== false) await w.t.ok(ada, 'push.on', { body: (await browser()).sub });
  /** the mornings they'd get, theirs there and ours */ const comes = () => [...there.today.on && there.today.devices ? ['today'] : [there.weather.brief && there.weather.on ? 'weather' : '', there.fitness.morning && there.fitness.on && there.fitness.at !== null ? 'fitness' : ''].filter(Boolean), ...me.morning ? ['ours'] : []];
  return { w, ada, there, /** whether the evening's summary comes from here */ evening: () => plan.evening, blind, sent, comes, /** what its page of the morning says as well */ own, each, morning: () => me.morning, choose: (m: string | null) => { me = { ...me, morning: m }; }, set: (x: { down?: boolean; stopAfter?: number | null; lose?: boolean }) => { down = x.down ?? false; steps = 0; stopAfter = x.stopAfter ?? null; lose = x.lose ?? false; }, older: async () => (await w.t.ok(ada, 'notices.older')).morning, bring: () => w.t.call(ada, 'morning.bring'), leave: () => w.t.call(ada, 'morning.leave') };
}
export type Ready = Awaited<ReturnType<typeof ready>>; export const said = (r: Awaited<ReturnType<Ready['bring']>>) => r.ok ? 'done' : r.error.message;
/** Someone whose morning there is each of the three. */
export const WHO: Record<string, (t: There) => void> = { today: () => {}, weather: (t) => { t.today.on = false; }, fitness: (t) => { t.today.on = false; t.weather.brief = null; t.weather.email.brief = false; }, 'both without Today': (t) => { t.today = { on: false, at: 420, devices: 0 }; } };
