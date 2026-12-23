// The first generation's Markets: what you hold and the cash you typed in, valued in pounds as Markets values them. Each can
// be added, changed and removed from here. Leaving out how many there are or what they cost would clear it there, so both
// are always sent.
import { connector, Refused, SignedOut, type Api, type Change, type Found, type ItemOf } from '@inflite/contract';
import { ask } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, hash, titled } from './lib/text.ts';

type Money = ItemOf<'money'>;
interface Holding { symbol: string; name?: string; qty: number; /** for one of them, in the currency it's priced in */ cost?: number | null; account?: string | null; /** how many times it's been bought or sold: then how many there are is worked out from those */ buys?: number }
interface Cash { id: string; name: string; amount: number; rate?: number; tier?: unknown; account?: string | null; payout?: unknown; updated?: number }
interface Me { signedIn: boolean; holdings: Holding[]; cash?: Cash[]; quotes: Record<string, { price?: number; cur?: string; name?: string } | undefined>; rates: Record<string, number | undefined> }
const ACCOUNTS: Record<string, string> = { isa: 'ISA', sipp: 'SIPP', gia: 'General account' };
/** What a newer InFlite's cursor says of each it read: with no worth, it's one they don't have any of. */
type Newer = Record<string, { worth?: number } | undefined>;
const POUNDS = (cur: string | undefined) => (cur ?? 'GBP') === 'GBP';
const account = (a: string | null | undefined) => a ? { account: ACCOUNTS[a] ?? clip(a, 100) } : {};

export default connector({
  id: 'gen1-markets', name: 'InFlite Money', kind: 'inflite', gives: 'What you hold, and what it’s worth', label: 'Money',
  signIn: { how: 'none' }, reads: ['money'], writes: ['money'], hosts: [], every: 30,
  async pull({ since, api }) {
    const me = (await ask<Me>(api, 'markets:/api/markets/me')).body, items: Found[] = []; if (!me.signedIn) throw new SignedOut();
    const { marks: had = {}, was = {} } = cursorOf<{ marks: Marks; was: Newer }>(since), kept: Marks = {}, still: Newer = {}, keep = (ref: string) => { kept[ref] = had[ref]!; if (was[ref]) still[ref] = was[ref]; };
    // (what's followed, what was all sold and what's gone into an ISA are read by a newer InFlite, and not by this one. Put there by it, they haven't gone)
    for (const ref of Object.keys(had)) if (ref.startsWith('isa:')) keep(ref);
    for (const h of me.holdings) {
      const ref = `holding:${h.symbol}`; if (!(h.qty > 0)) { if (had[ref] && was[ref] && was[ref].worth === undefined) keep(ref); continue; } const q = me.quotes[h.symbol], rate = me.rates[q?.cur ?? 'GBP'], value = q?.price !== undefined && rate !== undefined ? Math.round(h.qty * q.price * rate * 100) : NaN;
      // (one with no price just now isn't worth nothing, and hasn't been sold: it's left as it was)
      if (!Number.isSafeInteger(value)) { if (had[ref]) keep(ref); continue; }
      items.push({ type: 'money', ref, title: titled(h.name || q?.name, h.symbol), data: { kind: 'holding', amount: value, currency: 'GBP', units: h.qty, symbol: h.symbol.slice(0, 20), ...(h.cost && POUNDS(q?.cur) ? { cost: Math.round(h.qty * h.cost * 100) } : {}), ...account(h.account) } });
    }
    for (const c of me.cash ?? []) if (Number.isSafeInteger(Math.round(c.amount * 100))) items.push({ type: 'money', ref: `cash:${c.id}`, title: titled(c.name, 'Cash'), data: { kind: 'account', amount: Math.round(c.amount * 100), currency: 'GBP', ...account(c.account) } });
    const d = await differing(had, items); return { items: d.items, gone: d.gone.filter((r) => !kept[r]), cursor: JSON.stringify({ marks: { ...d.marks, ...kept }, ...(Object.keys(still).length ? { was: still } : {}) }) };
  },
  async push({ change: c, api }) {
    const i = c.item as Money, ref = i.ref ?? '';
    // (one that's been emptied since it was removed says nothing of what it was, but its ref does)
    const kind = c.did === 'removed' && ref ? ref.startsWith('holding:') ? 'holding' : 'account' : i.data.kind; if (i.type !== 'money' || ref.startsWith('isa:') || !['holding', 'account'].includes(kind)) throw new Refused('cannot', 'That’s kept in InFlite only.');
    return kind === 'holding' ? { ref: await holding(api, c, i, ref.replace(/^holding:/, '')) } : { ref: await cash(api, c, i, ref.replace(/^cash:/, '')) };
  },
});

/* ---- changing them there ---- */
const at = 'markets:/api/markets/', now = async (api: Api) => { const me = (await ask<Me>(api, `${at}me`)).body; if (!me.signedIn) throw new SignedOut(); return me; };
async function holding(api: Api, c: Change, i: Money, had: string): Promise<string> {
  const symbol = (i.data.symbol ?? had).trim().toUpperCase(); if (c.did === 'removed') { await ask(api, `${at}holding?s=${encodeURIComponent(had || symbol)}`, { method: 'DELETE', take: [404] }); return `holding:${had || symbol}`; }
  if (had && symbol !== had) throw new Refused('cannot', 'That’s a different investment. Remove this one and add the other.');
  const me = await now(api), was = me.holdings.find((h) => h.symbol === symbol), before = c.before as Money | undefined, units = i.data.units ?? was?.qty ?? 0, cost = i.data.cost !== undefined && i.data.cost !== before?.data.cost && units > 0 ? Math.round(i.data.cost / units * 1e6) / 1e8 : was?.cost ?? null;
  // (told in pounds, and kept there in the currency it's sold in)
  if (cost !== (was?.cost ?? null) && !POUNDS(me.quotes[symbol]?.cur)) throw new Refused('cannot', 'What it cost is kept in the currency it’s sold in, so it can’t be written down in pounds.');
  const { holdings } = (await ask<{ holdings: Holding[] }>(api, `${at}holding`, { method: 'PUT', body: { symbol, name: i.title.slice(0, 60), qty: units, cost } })).body, is = holdings.find((h) => h.symbol === symbol);
  if (was?.buys && is && Math.abs(is.qty - units) > 1e-9) throw new Refused('cannot', 'How many you have is worked out from what you’ve bought and sold, so it can’t be written over.');
  return `holding:${symbol}`;
}
async function cash(api: Api, c: Change, i: Money, had: string): Promise<string> {
  // (its id comes from the item's, so one that was sent twice is there once)
  const h = await hash(i.id), id = had || `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; if (c.did === 'removed') { await ask(api, `${at}cash?id=${id}`, { method: 'DELETE', take: [404] }); return `cash:${id}`; }
  if (i.data.currency !== 'GBP') throw new Refused('cannot', 'Balances there are in pounds.'); if (i.data.amount < 0) throw new Refused('cannot', 'A balance there can’t be less than nothing.');
  const was = (await now(api)).cash?.find((x) => x.id === id), amount = i.data.amount / 100;
  await ask(api, `${at}cash`, { method: 'PUT', body: { id, name: i.title.slice(0, 60), amount, rate: was?.rate ?? 0, tier: was?.tier ?? null, payout: was?.payout ?? null, account: was?.account ?? null, ...(was ? { updated: was.updated } : {}) } }); return `cash:${id}`;
}
