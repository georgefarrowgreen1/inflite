// The first generation's Markets: what you hold and the cash you typed in, valued in pounds as Markets values them.
import { connector, SignedOut, type Found } from '@inflite/contract';
import { ask } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, titled } from './lib/text.ts';

interface Me { signedIn: boolean; holdings: { symbol: string; name?: string; qty: number; account?: string | null }[]; cash?: { id: string; name: string; amount: number; account?: string | null; payout?: { date?: string } | null }[]; quotes: Record<string, { price?: number; cur?: string; name?: string } | undefined>; rates: Record<string, number | undefined> }
const ACCOUNTS: Record<string, string> = { isa: 'ISA', sipp: 'SIPP', gia: 'General account' };
const account = (a: string | null | undefined) => a ? { account: ACCOUNTS[a] ?? clip(a, 100) } : {};

export default connector({
  id: 'gen1-markets', name: 'InFlite Markets', kind: 'inflite', gives: 'What you hold, and what it’s worth', label: 'Markets',
  signIn: { how: 'none' }, reads: ['money'], hosts: [], every: 30,
  async pull({ since, api }) {
    const me = (await ask<Me>(api, 'markets:/api/markets/me')).body, items: Found[] = []; if (!me.signedIn) throw new SignedOut();
    const had = cursorOf<{ marks: Marks }>(since).marks ?? {}, kept: Marks = {};
    for (const h of me.holdings) {
      if (!(h.qty > 0)) continue; const q = me.quotes[h.symbol], rate = me.rates[q?.cur ?? 'GBP'], value = q?.price !== undefined && rate !== undefined ? Math.round(h.qty * q.price * rate * 100) : NaN, ref = `holding:${h.symbol}`;
      // (one with no price just now isn't worth nothing, and hasn't been sold: it's left as it was)
      if (!Number.isSafeInteger(value)) { if (had[ref]) kept[ref] = had[ref]; continue; }
      items.push({ type: 'money', ref, title: titled(h.name || q?.name, h.symbol), readonly: true, data: { kind: 'holding', amount: value, currency: 'GBP', units: h.qty, symbol: h.symbol.slice(0, 20), ...account(h.account) } });
    }
    for (const c of me.cash ?? []) if (Number.isSafeInteger(Math.round(c.amount * 100))) items.push({ type: 'money', ref: `cash:${c.id}`, title: titled(c.name, 'Cash'), readonly: true, data: { kind: 'account', amount: Math.round(c.amount * 100), currency: 'GBP', ...account(c.account) } });
    const d = await differing(had, items); return { items: d.items, gone: d.gone.filter((r) => !kept[r]), cursor: JSON.stringify({ marks: { ...d.marks, ...kept } }) };
  },
});
