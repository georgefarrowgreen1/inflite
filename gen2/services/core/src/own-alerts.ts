// A price alert belongs to one person, though what it's on may be shared: nobody else sees it, changes it or is told of it.
// Everything written is held to that here, and says nothing about it: a device that sends the whole list, or an old one, or
// somebody else's too, has its own part taken and the rest put back as it was, so what it changed besides still lands.
import type { ItemData } from '@inflite/contract';
import type { Row } from './store.ts';

export type Alert = NonNullable<ItemData['money']['alerts']>[number];
type Kept = Pick<Row, 'type' | 'space' | 'data'>;
type Trades = NonNullable<ItemData['money']['trades']>;
const read = (r: Pick<Row, 'data'>) => JSON.parse(r.data) as { alerts?: Alert[]; trades?: Trades };
export const alertsOf = (r: Pick<Row, 'type' | 'data'>): Alert[] => r.type === 'money' ? read(r).alerts ?? [] : [];
/** What a money item says to one person: all of it, with only their own alert, or with none. */
export function onlyOwn<D extends object>(data: D, account: string): D {
  const { alerts, ...rest } = data as { alerts?: Alert[] }; if (!alerts) return data; const own = alerts.filter((a) => a.id === account); return (own.length ? { ...rest, alerts: own } : rest) as D;
}
/** The alerts there are once `account` has sent `now`: theirs as they say, everyone else's exactly as they were, and none for
 *  anyone who isn't in the space it's in. One that says nothing is none. */
export function ownAlerts(account: string, was: readonly Alert[] | undefined, now: readonly Alert[] | undefined, members: readonly string[]): Alert[] {
  const own = now?.findLast((a) => a.id === account), mine = own && (own.pct ?? own.above ?? own.below) !== undefined ? [own] : [], old = was ?? [];
  return [...old.flatMap((a) => a.id === account ? mine : [a]), ...old.some((a) => a.id === account) ? [] : mine].filter((a) => members.includes(a.id));
}
/** How many each share has become in what's being written: a split that wasn't there, or one that's been taken off. */
const became = (was: Trades | undefined, now: Trades | undefined) => { const of = (all: Trades | undefined) => new Map((all ?? []).flatMap((t) => t.times === undefined ? [] : [[t.id, t.times] as const])), old = of(was), is = of(now); return [...is].reduce((n, [id, x]) => old.has(id) ? n : n * x, 1) / [...old].reduce((n, [id, x]) => is.has(id) ? n : n * x, 1); };
/** A price somebody asked to be told of, once each share has become `n`: it's the same thing they asked for. */
const priced = (a: Alert, n: number): Alert => { const by = (v: number) => +(v / n).toPrecision(6); return { ...a, ...a.above === undefined ? {} : { above: by(a.above) }, ...a.below === undefined ? {} : { below: by(a.below) } }; };
/** Holds a row that's about to be written to that. Without an account, every alert stays as it was. When the shares are split, everyone else's prices follow; whoever said so sends their own. */
export async function keepAlerts(db: D1Database, account: string | null, was: Pick<Row, 'type' | 'data'> | null, now: Kept): Promise<void> {
  if (now.type !== 'money') return; const had = was ? alertsOf(was) : [], d = read(now); if (!had.length && !d.alerts) return; const n = became(was?.type === 'money' ? read(was).trades : undefined, d.trades), old = !was || n === 1 ? had : had.map((a) => a.id === account ? a : priced(a, n));
  const members = now.space.startsWith('spc_') ? (await db.prepare('SELECT account FROM members WHERE space = ?1').bind(now.space).all<{ account: string }>()).results.map((m) => m.account) : [now.space];
  const all = ownAlerts(account ?? '', old, d.alerts, members); if (all.length) d.alerts = all; else delete d.alerts; now.data = JSON.stringify(d);
}
/** For what's moved or emptied in SQL, and never comes through here: `column`, with only the alerts that `keep` is true of. In `keep`, `a.id` is whose one is. */
export const sifted = (column: string, keep: string) => { const those = `FROM (SELECT value, json_extract(value, '$.id') AS id FROM json_each(${column}, '$.alerts')) a WHERE ${keep}`; return `CASE WHEN EXISTS (SELECT 1 ${those}) THEN json_set(${column}, '$.alerts', json((SELECT json_group_array(json(a.value)) ${those}))) ELSE json_remove(${column}, '$.alerts') END`; };
/** Rows with alerts, for the same. (Money alone, so that a record of another kind that can't be read stops nothing.) */
export const ALERTED = "type = 'money' AND json_extract(data, '$.alerts') IS NOT NULL";
