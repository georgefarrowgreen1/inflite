// What the tests of Astra share: people whose Astra is here, a store that remembers, and rides to arrange.
import type { Actor, BodyOf, Reply, RouteName } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester, testActor } from '@inflite/server/testing.ts';
import { astraCourses } from '@inflite/astra/rules/courses.js'; import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { ada, envWith, maya, shared, tom } from './scene.ts'; import { store } from './fit-rides.ts';

export { ada, maya, tom }; export const zed = testActor({ account: 'acc_zed', name: 'Zed' });
export const HOUR = 36e5, DAY = 24 * HOUR, iso = (t: number) => new Date(t).toISOString(), soon = (h = 24) => iso(Math.ceil(Date.now() / HOUR) * HOUR + h * HOUR);
export const said = (r: Reply) => r.ok ? 'ok' : r.error.code;
/** Everyone's Astra is here, and nobody knows anybody yet. */
export async function stage(o: Partial<Env> = {}) {
  const box = store(); Object.assign(box.files, { list: async ({ prefix = '' }: { prefix?: string } = {}) => ({ objects: [...box.all].filter(([k]) => k.startsWith(prefix)).map(([key, b]) => ({ key, size: b.length, uploaded: new Date() })), truncated: false }) });
  const env = envWith({ FILES: box.files, ...o }), core = tester('core', handlers, env), db = env.DB, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(), rows = async <T = Record<string, unknown>>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
  const here = (a: Actor, state = 'on') => run("INSERT INTO crossings (account, area, state, started, switched) VALUES (?1, 'astra', ?2, 1, 1) ON CONFLICT (account, area) DO UPDATE SET state = ?2", a.account, state); for (const a of [ada, tom, maya, zed]) await here(a);
  let clock = 1000; const tie = async (a: Actor, b: Actor, is: 'met' | 'parted' | 'blocked') => { const at = ++clock; for (const [x, y] of [[a, b], [b, a]] as const) if (is === 'met') await core.ok(background(x, 'system'), 'people.met', { body: { account: x.account, other: y.account, name: y.name, at } }); else await core.ok(background(x, 'system'), 'people.parted', { body: { account: x.account, other: y.account, blocked: is === 'blocked' && x === a, at } }); };
  const make = async (who: Actor = ada, more: Partial<BodyOf<'astra.event.make'>> = {}) => (await core.ok(who, 'astra.event.make', { body: { title: 'Sunday hill', kind: 'race', course: 'lake', starts: soon(), ...more } })).id;
  const at = (id: string) => ({ params: { id } }), see = (who: Actor, id: string) => core.ok(who, 'astra.event', at(id)), enter = (who: Actor, id: string, team: 1 | 2 = 1) => core.call(who, 'astra.event.enter', { ...at(id), body: { team } });
  const progress = (event: string, all: { account: string; metres?: number; stamp?: string; sensor?: boolean | null; finish?: number | null }[]) => core.ok(background(ada, 'system'), 'astra.progress', { body: { event, rows: all.map((r) => ({ metres: 100, stamp: iso(Date.now()), sensor: null, finish: null, ...r })) } });
  const company = async (who: Actor, event?: string) => core.ok(background(who, 'system'), 'astra.company', { query: event ? { event } : {} });
  /** What's in someone's Day because of Astra */
  const day = async (who: Actor) => (await core.ok(who, 'items.list', { query: { type: 'event', limit: 100 } })).items.filter((i) => i.source === 'astra');
  const say = async (who: Actor, n: RouteName, a: object = {}) => said(await core.call(who, n, a as never));
  return { ...box, env, core, db, run, rows, here, tie, make, see, enter, progress, company, day, say, club: (all: [Actor, 'owner' | 'edit' | 'view'][] = [[ada, 'owner'], [tom, 'edit']], id = 'spc_club') => shared(env, id, 'Club', all), time: (who: Actor, course = 'lake', secs = 1800, scope?: 'me' | 'friends') => core.ok(who, 'astra.time', { params: { course }, body: { ...ran(course, secs), ...(scope ? { scope } : {}) } }) };
}
/** A whole run of a course at one speed. */
export function ran(course: string, secs: number) { const n = 40, m = astraCourses[course]!; return { seconds: secs, trace: Array.from({ length: n + 1 }, (_, i): [number, number] => [Math.round(secs * 10 * i / n), Math.round(m * i / n)]) }; }
