// Payday: who pays them and when next, which is how InFlite knows how long what's left has to last. And the one thing there is to offer, or to ask, with what each of its buttons does.
import { useEffect, useState } from 'preact/hooks';
import { Button, Choice, Field, ReachPick, Sheet, Stack, Text } from '@inflite/ui';
import { items, me, useItem } from '../../data.ts'; import { asks } from '../../router.ts';
import { AddSheet } from '../../parts/add.tsx'; import { useNow } from '../../parts/now.ts'; import { addDays, cap, dateName, money, unitsOf } from '../../parts/words.ts';
import { didToday, notNow, payIs, putBy, sortAs, usePurse2, type Income, type Offer, type Purse } from '../../parts/purse.ts';
import { nextPay, payersOf, wrongDay, type Payer } from './payers.ts'; import { ruleSaid } from './said.ts'; import { FormSheet, statementSheet } from './sheets.tsx'; import { sortSheet } from './sort.tsx'; import { isCash, type Cash } from './sums.ts';

const shut = () => { asks.value = null; }, typed = (minor: number, currency: string) => { const n = Math.abs(minor) / unitsOf(currency); return Number.isInteger(n) ? String(n) : n.toFixed(2); };
export const paydaySheet = (): void => { asks.value = <PaydaySheet onClose={shut} />; };
/** Their pay has come: the payment it is, filled in but for a look at it. */
export const cameSheet = (of: Income, currency: string, today: string): void => { asks.value = <FormSheet form="payment" start={{ other: true, name: of.title, amount: typed(of.amount, currency), currency, day: of.next <= today ? of.next : today }} onClose={shut} />; };
/** A bill that comes round once a year, filled in from the payment it was last time. */
export const yearlySheet = (payment: string): void => { asks.value = <Yearly id={payment} />; };
function Yearly({ id }: { id: string }) {
  const { item: i } = useItem(id); if (!i || !isCash(i)) return null; const on = i.allDay ?? i.updated.slice(0, 10);
  return <AddSheet kind="bill" kinds={['bill']} over={{ title: i.title, amount: typed(i.data.amount, i.data.currency), currency: i.data.currency, day: nextYear(on), repeat: { every: 'year', interval: 1 } }} onClose={shut} />;
}
const nextYear = (on: string) => { const y = `${Number(on.slice(0, 4)) + 1}${on.slice(4)}`; return on.endsWith('02-29') ? `${y.slice(0, 4)}-02-28` : y; };

/** What an offer's buttons do. The app's page has the same two (../../native/purse-paper.ts says them, and this does them). */
export function offerDoes(p: Purse, o: Offer, today: string): { yes: () => void; no: () => void } {
  const no = () => notNow(o); switch (o.is) {
    case 'today': return { yes: () => didToday(p), no }; case 'statement': return { yes: () => statementSheet(o.account), no }; case 'came': return { yes: () => cameSheet(o.income, p.currency, today), no };
    case 'payday': return { yes: paydaySheet, no }; case 'by': return { yes: () => putBy(p), no }; case 'yearly': return { yes: () => yearlySheet(o.payment), no };
    // (what it was spent on is theirs to say, as until it's sorted there's no knowing what was kept)
    case 'moved': return { yes: () => sortAs(o.payment, 'moved', true), no: () => sortSheet(o.payment) };
  }
}

export function PaydaySheet({ onClose }: { onClose: () => void }) {
  const { zone, today } = useNow(), guest = me.value?.role === 'guest', { purse } = usePurse2(true), [all, set] = useState<Cash[] | null>(null), [seen, again] = useState(0), [writing, write] = useState(false), [pick, choose] = useState(''), [four, every] = useState<boolean | null>(null), [day, on] = useState<string | null>(null), [tried, tell] = useState(false);
  useEffect(() => { let here = true; void items.all(isCash).then((x) => { if (here) set(x as Cash[]); }, () => {}); return () => { here = false; }; }, [seen]);
  if (writing) return <FormSheet form="payment" start={{ other: true }} onClose={() => write(false)} onDone={() => { write(false); again(seen + 1); }} />;
  const known = [...(purse?.payday ? [purse.payday] : []), ...(purse?.offer?.is === 'payday' ? purse.offer.found : [])], people = all ? payersOf(all, today, zone, known) : [], told = purse?.payday ? people.find((p) => p.of === purse.payday) : undefined, at = people.find((p) => p.key === pick) ?? told ?? (people.length === 1 ? people[0] : undefined);
  const weeks = four ?? at?.of?.rule === 'four', next = day ?? (at ? four === null && at.of ? at.of.next : nextPay(at.last, weeks, today) : ''), wrong = wrongDay(next, today), does = (is: 'month' | 'four' | 'varies' | 'no', when?: string) => { payIs(at!.item, is, when); onClose(); };
  const detail = (p: Payer) => `${money(p.amount, p.currency)}, ${p.of ? ruleSaid(p.of) : `last on ${dateName(p.last, today)}`}`;
  return <Sheet of="money" title="Payday" onClose={onClose} footer={at ? <Button kind="go" onClick={() => { if (wrong) tell(true); else does(weeks ? 'four' : 'month', next); }}>Save</Button> : undefined}><Stack>
    {all && !people.length ? <><Text>{`Nothing has come in lately. Write down your last pay${guest ? '' : ', or read a statement'}, and choose it here.`}</Text><Button kind="go" onClick={() => write(true)}>Write down your last pay</Button>{!guest && <Button onClick={() => statementSheet()}>Read a statement</Button>}</>
      : all && <><Text>Choose what’s your pay, and InFlite can say what’s left a day until the next.</Text>
        <ReachPick label="Your pay" value={at?.key} options={people.map((p) => ({ id: p.key, label: p.title, detail: cap(detail(p)) }))} onChange={(k) => { choose(k); every(null); on(null); tell(false); }} />
        {at && <><Choice label="How often" value={weeks ? 'four' : 'month'} onChange={(v) => { every(v === 'four'); on(null); }} options={[{ value: 'month', label: 'Each month' }, { value: 'four', label: 'Every four weeks' }]} />
          <Field label="The next one" type="date" min={today} max={addDays(today, 62)} value={next} onInput={on} error={tried || day ? wrong || undefined : undefined} />
          <Stack gap={2}><Button wide onClick={() => does('varies')}>It varies</Button>{told && at === told && <Button wide onClick={() => does('no')}>That’s not my payday</Button>}</Stack></>}
        <Button kind="plain" onClick={() => write(true)}>It isn’t here</Button></>}</Stack></Sheet>;
}
