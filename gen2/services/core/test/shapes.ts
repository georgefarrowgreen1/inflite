// Every way of keeping money that came with 2.3, as the release that keeps it writes it down, and what has to be so of each once
// another release has read it, named it, shared it, changed it and put it back: nothing it doesn't know is lost. The two recordings
// are in tools/test/cases. Neither is made by the release that's tried on it:
//   node services/core/test/shapes.ts made     what 2.3 writes     (money-by-2.3.json; from a copy of 2.3)
//   node services/core/test/shapes.ts worked   2.2.1's work on it  (money-by-2.2.json; from a copy of 2.2.1)
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
import { data as shapes, type Actor, type Found, type Item, type ItemData, type ItemOf, type NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts'; import { z } from 'zod';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt, nextDay } from '../src/views/when.ts';
import { ada, envWith, maya, shared, tom } from './scene.ts';

// (Money asks what things are worth: nobody's there to say, and nothing's sent)
globalThis.fetch = (async () => new Response('no', { status: 503 })) as typeof fetch;
export type Money = ItemData['money']; type Cash = ItemOf<'money'>; type Line = Record<string, string | number | null>;
export interface Kept { release: string; at: number; tables: Record<string, Line[]>; /** what each money item has to be, worked out without either release's own code */ is?: Record<string, { title: string; space: string; data: Money }> }
export const FILES = { made: new URL('../../../tools/test/cases/money-by-2.3.json', import.meta.url), worked: new URL('../../../tools/test/cases/money-by-2.2.json', import.meta.url) };
export const read = (which: keyof typeof FILES) => JSON.parse(readFileSync(FILES[which], 'utf8')) as Kept;
/** What money could say before 2.3. All else it can say has to be in the recording. */
const BEFORE = { kinds: ['bill', 'subscription', 'payment', 'income', 'holding', 'account'], keys: ['kind', 'amount', 'currency', 'due', 'paid', 'payee', 'repeat', 'from', 'account', 'units', 'symbol', 'cost', 'category', 'split', 'owed'] };
/** And what it's been able to since: no recording by 2.3 could have any of it, and money.test.ts has what must be so of these. */
const SINCE = ['sort', 'payday'];
interface Js { type?: string; properties?: Record<string, Js>; items?: Js; enum?: string[]; anyOf?: Js[] }
/** Every field it can have, by its path, as deep as they go: and for one of a few words, each word. */
function paths(s: Js, at = ''): string[] { const o = s.anyOf?.find((x) => x.type !== 'null') ?? s; return o.properties ? Object.entries(o.properties).flatMap(([k, v]) => paths(v, at ? `${at}.${k}` : k)) : o.items ? paths(o.items, at) : o.enum ? o.enum.map((e) => `${at}=${e}`) : [at]; }
export const newPaths = () => paths(z.toJSONSchema(shapes.money, { io: 'input', unrepresentable: 'any' }) as Js).filter((p) => p.startsWith('kind=') ? !BEFORE.kinds.includes(p.slice(5)) : ![...BEFORE.keys, ...SINCE].includes(p.split(/[.=]/)[0]!));
/** The paths that something has, likewise. */
export function has(v: unknown, at = ''): string[] { return Array.isArray(v) ? v.flatMap((x) => has(x, at)) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => has(x, at ? `${at}.${k}` : k)) : [at, `${at}=${v as string}`]; }

/* ---- a recording ---- */
const TABLES = ['spaces', 'members', 'spaces_seq', 'items', 'links', 'journal', 'ties'], TIMES = new Set(['created', 'updated', 'deleted', 'gone', 'at', 'undone', 'joined']);
export async function dump(env: Env, release: string): Promise<Kept> { const tables: Kept['tables'] = {}; for (const t of TABLES) tables[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all<Line>()).results; return { release, at: Date.now(), tables }; }
/** It as if it had been written just now, so that what can be undone for a month still can. */
export async function stage(kept: Kept) {
  const env = envWith(), by = Date.now() - kept.at; for (const t of TABLES) for (const r of kept.tables[t] ?? []) { const all = Object.entries(r).map(([k, v]) => [k, TIMES.has(k) && typeof v === 'number' && v > 1e12 ? v + by : v] as const); await env.DB.prepare(`INSERT OR REPLACE INTO ${t} (${all.map(([k]) => k).join()}) VALUES (${all.map((_, i) => `?${i + 1}`).join()})`).bind(...all.map(([, v]) => v)).run(); }
  return { env, ...reading(env) };
}
export function reading(env: Env) {
  const core = tester('core', handlers, env), row = async (id: string) => { const r = (await env.DB.prepare('SELECT * FROM items WHERE id = ?1').bind(id).first<Line>())!; return { title: r.title as string, space: r.space as string, version: r.version as number, deleted: r.deleted, data: JSON.parse(r.data as string) as Money }; };
  const all = async () => (await env.DB.prepare("SELECT id FROM items WHERE type = 'money' AND deleted IS NULL ORDER BY n").all<{ id: string }>()).results.map((r) => r.id);
  const set = async (who: Actor, id: string, body: object) => (await core.ok(who, 'items.change', { params: { id }, body: { version: (await row(id)).version, ...body } as never })).journal, undo = (who: Actor, id: string) => core.ok(who, 'journal.undo', { params: { id } });
  const told = async (id: string) => (await env.DB.prepare('SELECT * FROM journal WHERE item = ?1 ORDER BY at, rowid').bind(id).all<Line>()).results;
  return { core, row, all, set, undo, told };
}
/** The data one person may see of it: only their own price alert. */
export const seenBy = (d: Money, who: Actor): Money => { const { alerts, ...rest } = d, own = alerts?.filter((a) => a.id === who.account) ?? []; return own.length ? { ...rest, alerts: own } : rest; };

/* ---- what 2.3 writes ---- */
const HOME = 'spc_home', pause = () => new Promise((r) => setTimeout(r, 4));
async function made(): Promise<Kept> {
  const env = envWith(), s = reading(env), { core, set } = s, today = dayAt('Europe/London', Date.now()), D = (n: number) => addDays(today, n), A = ada.account, T = tom.account, M = maya.account; await shared(env, HOME, 'Home', [[ada, 'owner'], [tom, 'edit'], [maya, 'view']]);
  const add = async (title: string, data: object, o: Partial<NewItem> = {}, who = ada) => { await pause(); return (await core.ok(who, 'items.make', { body: { type: 'money', title, data, ...o } as never })).item.id; }, call = (n: string, a: object) => (core.ok as (w: Actor, n: string, a: object) => Promise<{ journal?: string }>)(ada, n, a);
  // held: bought and sold, split and priced in dollars; bought a while ago with no list; and all sold
  const acme = await add('Acme Rockets', { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'ACME', quoted: 'USD', held: 'isa', account: 'ISA', order: 2, alerts: [{ id: A, pct: 5 }], trades: [{ id: 'start', on: '2024-02-01', units: 10, price: 12.5 }, { id: 't1', on: '2024-06-03', times: 4 }, { id: 't2', on: '2025-01-15', units: 20, price: 4.0125 }, { id: 't3', on: '2025-09-30', units: -15, price: 6.2 }] });
  await pause(); await set(ada, acme, { data: { trades: [...(await s.row(acme)).data.trades!, { id: 't4', on: D(-20), units: 5 }] } }); await pause(); await set(ada, acme, { data: { alerts: [{ id: A, above: 9.5, below: 3.25 }] } });
  await add('Harbour Trust', { kind: 'holding', amount: 125000, currency: 'GBP', symbol: 'HBR.L', quoted: 'GBP', units: 40, each: 27.5, since: '2023-04-11', held: 'sipp', order: 0 }); const gone = await add('Old Mill', { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'MILL.L', quoted: 'GBP', held: 'gia', trades: [{ id: 'a', on: '2024-01-08', units: 12, price: 3 }] }); await pause(); await set(ada, gone, { data: { trades: [...(await s.row(gone)).data.trades!, { id: 'b', on: D(-9), units: -12, price: 3.4 }] } });
  // followed, by itself and in a space, where each has an alert of their own
  await add('Blue Kettle', { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'KTL.L', quoted: 'GBP', order: 5, alerts: [{ id: A, pct: 2.5 }] }); const ours = await add('Orchard Foods', { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'ORCH.L', quoted: 'GBP', alerts: [{ id: A, below: 1.2 }] }, { space: HOME }); await pause(); await set(tom, ours, { data: { alerts: [{ id: T, pct: 7 }] } });
  // savings, and what's gone into an ISA
  const jar = await add('Rainy day', { kind: 'account', amount: 520000, currency: 'GBP', held: 'isa', interest: { rate: 4.1 } }, { allDay: D(-2) }); await pause(); await set(ada, jar, { data: { interest: { rate: 4.35, above: { limit: 500000, rate: 1.2 }, paid: { on: D(12), every: 'month', end: true } } } }); await add('Notice account', { kind: 'account', amount: 90000, currency: 'GBP', interest: { rate: 3, paid: { on: D(30), every: 'quarter' } } }); await add('A year’s bond', { kind: 'account', amount: 100000, currency: 'GBP', interest: { rate: 5, paid: { on: D(200), every: 'year' } } }); await add('A bond that ends', { kind: 'account', amount: 100000, currency: 'GBP', interest: { rate: 5, paid: { on: D(90), every: 'once' } } });
  await add('Paid into the ISA', { kind: 'isa', amount: 400000, currency: 'GBP', category: 'cash' }, { allDay: D(-15) });
  // bills that aren't split evenly, one of them paid
  const water = await add('Water', { kind: 'bill', amount: -6000, currency: 'GBP', due: today, split: [A, T], shares: [{ id: T, parts: 2 }], repeat: { every: 'month' } }, { space: HOME }); await add('Holiday cottage', { kind: 'bill', amount: -90000, currency: 'GBP', due: D(40), split: [A, T, M], shares: [{ id: A, amount: 50000 }, { id: T, amount: 25000 }] }, { space: HOME });
  await pause(); await core.ok(ada, 'items.change', { params: { id: water }, body: (await core.ok(ada, 'money.get')).pay[water]!.body as never });
  // which payment was for which day of a bill: said by hand many at a time, and found by a statement
  const each = { every: 'week', interval: 4 } as const, council = await add('Council tax', { kind: 'bill', amount: -4210, currency: 'GBP', due: D(10), payee: 'Reading Council', repeat: each }), was = (n: number) => D(10 - 28 * (n + 1)), paid: { id: string; on: string }[] = []; for (const n of [2, 3]) paid.push({ id: await add('READING COUNCIL', { kind: 'payment', amount: -4210, currency: 'GBP', payee: 'READING COUNCIL' }, { allDay: was(n) }), on: was(n) });
  await pause(); assert.ok((await call('money.past.keep', { params: { id: council }, body: { payments: paid } })).journal); await pause(); const csv = ['Date,Description,Amount', ...[[was(0), 'READING COUNCIL', '-42.10'], [was(1), 'READING COUNCIL', '-42.10'], [D(-3), 'Corner Bakery', '-3.20']].map(([d, p, a]) => `${d!.split('-').reverse().join('/')},"${p}",${a}`)].join('\n'); assert.ok((await call('money.import', { body: { account: 'Joint', text: csv, save: true } })).journal);
  // (a bill written down after the payment for it was read: the same statement again settles it, and marks a payment that was here)
  await add('Corner Bakery', { kind: 'bill', amount: -320, currency: 'GBP', due: D(-3) }); await pause(); assert.ok((await call('money.import', { body: { account: 'Joint', text: csv, save: true } })).journal);
  // and as the older InFlite's Markets gives them, read by 2.3's own connector
  const found: Found[] = [{ type: 'money', ref: 'holding:PEBL.L', title: 'Pebble Homes', data: { kind: 'holding', amount: 30000, currency: 'GBP', symbol: 'PEBL.L', quoted: 'GBP', units: 100, each: 2.8, cost: 28000, trades: [{ id: 'g1-1', on: '2024-03-04', units: 100, price: 2.8 }], held: 'isa', account: 'ISA', alerts: [{ id: 'acc_me', pct: 4 }] } }, { type: 'money', ref: 'holding:FERN', title: 'Fern Energy', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'FERN', quoted: 'USD' } }, { type: 'money', ref: 'isa:2026/27', title: 'Paid into your ISA, 2026/27 so far', allDay: '2026-04-06', data: { kind: 'isa', amount: 250000, currency: 'GBP' } }];
  await core.ok(background(ada, 'connector'), 'item.apply', { body: { connector: 'gen1-markets', items: found } });
  await pause(); await set(ada, jar, { title: 'Rainy days' }); const k = await dump(env, '2.3'); k.is = Object.fromEntries((await Promise.all((await s.all()).map(async (id) => { const { title, space, data } = await s.row(id); return [id, { title, space, data }] as const; })))); return k;
}

/* ---- what 2.2.1 does to them ---- */
/** Each is named, given another of the old fields, and shared, and some are paid or taken back. What it should come to is worked out here from the recording, not asked of core. */
async function worked(): Promise<Kept> {
  const from = read('made'), s = await stage(from), is = structuredClone(from.is!); for (const id of await s.all()) {
    const r = await s.row(id), src = from.tables.items!.find((x) => x.id === id)!, theirs = src.source !== 'inflite' && src.source !== 'statement'; if (theirs) continue; await pause(); await s.set(ada, id, { title: `${r.title}, again`, data: { category: 'Kept' } }); is[id] = { ...is[id]!, title: `${r.title}, again`, data: { ...is[id]!.data, category: 'Kept' } };
    if (r.space === ada.account && r.data.kind !== 'payment') { await pause(); await s.set(ada, id, { space: HOME }); is[id]!.space = HOME; await pause(); await s.set(tom, id, { title: `${r.title}, by Tom` }); is[id]!.title = `${r.title}, by Tom`; }
  }
  // (a bill that's split 2 to 1, paid by the one with one part: the other owes two of the three)
  const water = Object.entries(is).find(([, x]) => x.title.startsWith('Water'))![0], due = is[water]!.data.due!, today = dayAt('Europe/London', Date.now()); await pause(); await s.set(ada, water, { data: ((await s.core.ok(ada, 'money.get')).pay[water]!.body as { data: object }).data }); const d = is[water]!.data; is[water]!.data = { ...(await s.row(water)).data, due: nextDay(d.repeat!, due, due)!, shares: d.shares, split: d.split, owed: [...d.owed!, { who: tom.account, to: ada.account, amount: 4000, on: today }] };
  const k = await dump(s.env, '2.2'); k.is = is; return k;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const which = process.argv[2] as keyof typeof FILES; writeFileSync(FILES[which], `${JSON.stringify(await (which === 'made' ? made() : worked()))}\n`); console.log(`Wrote ${FILES[which].pathname}`); }
export const cashOf = (i: Item) => { assert.equal(i.type, 'money'); return i as Cash; };
