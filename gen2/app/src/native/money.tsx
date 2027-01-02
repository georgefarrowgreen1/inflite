// The front of Money, for the app to draw: what they have, what's coming up, who owes whom, and what's gone in and out, all of it from the web page's own sums
// (../screens/money/front.tsx). What's opened, added or split is the web's own.
import { useEffect, useState } from 'preact/hooks';
import { me, online, useRoute, type Read } from '../data.ts';
import { act } from '../parts/acts.tsx';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { cap, count, dateName, dayShort, money, monthName } from '../parts/words.ts';
import { Opened, nothing, payHere } from '../screens/money.tsx';
import { AccountForm } from '../screens/money/accounts.tsx';
import { pathOf } from '../screens/money/add.tsx';
import { Coming, useComing } from '../screens/money/coming.tsx';
import { rateSaid } from '../screens/money/earn.ts';
import { SHOWN, comingUp, dueRow, monthNow, useAsked, useFew, useWhole } from '../screens/money/front.tsx';
import { manySaid, percent } from '../screens/money/held.ts';
import { useWorth } from '../screens/money/invest.tsx';
import type { Open } from '../screens/money/sheets.tsx';
import { standing } from '../screens/money/split.tsx';
import { ageSaid, between, isCash, shared, signed, sumsSaid, under, type Answer, type Holding } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { Sheet } from '@inflite/ui';
import { asksMore, glassy, whole as grown } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { leftBy, moneyPaper } from './money-paper.ts';
import { sheet, useOnItsWay, usePaper, useStrip, useShellSaid } from './wires.tsx';

const Money: Maker = (p) => { const m = useRoute('money.get', {}), odd = asksMore(p.query, ['symbol']) || !!m.error && !m.data && !m.waiting; return m.data && me.value && !odd ? <Front {...p} m={m.data} of={m} /> : <Wait say={p.say} odd={odd} />; };
const Wait = ({ say, odd }: { say: MakerProps['say']; odd: boolean }) => { usePaper(say, odd ? null : undefined); return null; };
/** One of the web's own sheets for Money, and whatever that one opens after it. */
function Over({ first, shut }: { first: Open; shut: () => void }) { const m = useRoute('money.get', {}).data, [open, set] = useState<Open | null>(first); useEffect(() => { if (!open) shut(); }, [open]); return open && <Opened open={open} m={m} set={set} see={over} />; }
export const over = (first: Open): void => sheet((shut) => <Over first={first} shut={shut} />);
/** What comes round and isn't written down yet, each with what can be done about it. One that's to be changed as it's added takes this one's place. */
function Round({ m: first, shut }: { m: Answer; shut: () => void }) { const m = useRoute('money.get', {}).data ?? first; return <Sheet title="Payments that come round" onClose={shut}><Coming open had={[...m.due, ...m.subscriptions].filter(isCash)} see={(o) => over(o)} /></Sheet>; }
/** What one of them's worth, and how it has moved today, where that's known. */
const worthSaid = (h: Holding): string => h.value === null ? h.fresh ? online.value ? 'Getting its price' : 'No price yet' : 'No price just now' : `${money(h.value, h.currency)}${h.day ? ` ${h.day > 0 ? 'up' : 'down'} ${percent(Math.abs(h.day))}` : ''}`;
function Front({ at, say, m, of }: MakerProps & { m: Answer; of: Read<Answer> }) {
  const { today, now, zone } = useNow(), names = useNames(), shell = useShellSaid(at), mail = useMayMail(), guest = me.value?.role === 'guest', [every, setEvery] = useState(false), accounts = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), w = useWorth(m), whole = useWhole(accounts, w), asked = useAsked(accounts), few = useFew(m, accounts), round = useComing([...m.due, ...m.subscriptions].filter(isCash)), bare = nothing(m), way = useOnItsWay('money', bare);
  const { list, ids, out } = comingUp(m, today), month = monthNow(m, today), mine = me.value?.account ?? '', us = between(shared(m), mine), most = w.all.length > 4 ? 3 : 4, alone = accounts.length < 2 && w.all.length < 2;
  const does: Does = { every: () => setEvery(!every), again: () => of.refresh(), statement: () => over({ is: 'statement' }), round: () => sheet((shut) => <Round m={m} shut={shut} />), ...Object.fromEntries((['bill', 'subscription', 'payment', 'account', 'holding'] as const).map((form) => [`add:${form}`, () => over({ is: 'add', form })])) }, pays = new Map(list.filter((i) => ids.has(i.id)).flatMap((i) => { const a = payHere(m, i, today); return a ? [[i.id, a] as const] : []; }));
  for (const i of list) { const a = pays.get(i.id); if (a) does[`pay:${i.id}`] = () => act(a, i.title); } for (const { i } of asked) does[`balance:${i.id}`] = () => sheet((shut) => <AccountForm item={i} day={today} onClose={shut} />); for (const b of us) does[`see:${b.who} ${b.currency}`] = () => over({ is: 'between', who: b.who, currency: b.currency });
  useStrip(say, 'shore', moneyPaper({
    opens: grown(),    glassy: glassy(), flow: grown(), days: month && grown() ? leftBy(month.all.filter((i) => i.data.currency === month.currency).map((i) => ({ day: i.allDay, amount: i.data.amount })), today, month.x.in - month.x.out).map((d) => ({ day: dateName(d.on, today), said: signed(d.value, month.currency), value: d.value })) : [], at, whole, every, few: SHOWN, guest, round: round.said, glances: few.glances, earns: few.earns, toPay: out.length ? sumsSaid(out) : '', asked: asked.map(({ i, ask }) => ({ id: i.id, title: i.title, ask })), coming: way, notes: [...shell, ...older(of, online.value, { now, zone })],
    due: list.map((i) => { const r = dueRow(i, today, () => {}, ids.has(i.id) ? {} : { taken: true }); return { id: i.id, title: r.title, detail: r.detail ?? '', amount: r.amount, late: !!r.late, pay: pays.get(i.id)?.label }; }),
    between: us.map((b) => ({ id: `${b.who} ${b.currency}`, title: standing(names.of(b.who), b), detail: b.bills.length === 1 ? `For ${b.bills[0]!.bill.title}` : `For ${count(b.bills.length, 'bill')}` })),
    month: month && { name: monthName(today), said: month.said, left: money(month.x.in - month.x.out, month.currency), over: month.x.out > month.x.in, none: !month.top, in: { value: money(month.x.in, month.currency), part: month.top ? month.x.in / month.top : 0 }, out: { value: money(month.x.out, month.currency), part: month.top ? month.x.out / month.top : 0 }, latest: month.all.slice(0, 4).map((i) => ({ id: i.id, title: i.title, detail: i.allDay ? cap(dayShort(i.allDay, today)) : '', amount: money(i.data.amount, i.data.currency, { sign: i.data.amount > 0 }) })) },
    had: alone ? [] : [...accounts.map((i) => ({ id: i.id, name: i.title, detail: under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), i.data.interest && i.data.amount >= 0 && `${rateSaid(i.data.interest.rate)} interest`), value: signed(i.data.amount, i.data.currency), href: `/item/${encodeURIComponent(i.id)}` })), ...w.all.slice(0, most).map((h) => ({ id: h.key, name: h.name, detail: h.units ? manySaid(h.units, h.symbol) : '', value: worthSaid(h), href: pathOf(h) }))], more: !alone && w.all.length > most ? w.all.length : 0,
    empty: bare && !way ? { title: 'Nothing in Money yet', detail: `Add a bill, and it’s in your day when it’s due. ${guest ? '' : 'Or read a statement from your bank, to see what goes in and out. '}${mail ? 'Bills in your mail come here by themselves.' : ''}`.trim() } : null,
  }), does);
  return null;
}
export default Money;
