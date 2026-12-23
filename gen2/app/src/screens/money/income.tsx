// Dividends: what's coming, what's been paid, and the tax year. All of it is worked out from what was held, and says so: what a broker
// paid, and when, is on the broker's own statement. Nothing here is ever advice.
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Choice, Empty, Facts, Figure, Figures, Label, Meter, ReadChart, Row, Rows, Select, Stack, Text, say } from '@inflite/ui';
import { me, online, useRoute } from '../../data.ts'; import { go } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { More } from '../../parts/state.tsx'; import { cap, dateName, dayAt, dayShort, monthName } from '../../parts/words.ts';
import { Unsure, WithDividends } from './dividends.tsx';
import { aheadFrom, allowanceSaid, comingMonths, csv, healthSaid, heldSaid, monthAt, monthSaid, own, paidMonths, pounds, roughly, rowsOf, sharesSaid, taxMonths, taxYear, taxYearOf, taxed, undatedOf, yearly, yieldSaid, type Dividends, type Month, type Payout } from './earn.ts';
import { axis, isCash, under, type Answer, type MoneyScreen } from './sums.ts';

const PARTS = [{ value: 'coming', label: 'Coming' }, { value: 'paid', label: 'Paid' }, { value: 'tax', label: 'Tax year' }] as const; type Part = typeof PARTS[number]['value'];
/** Which part, and for the tax year which, are in the address: /money/income, /money/income/paid, /money/income/tax/2025 */
const whichOf = (rest: string): { part: Part; year?: number } => { const [name, year] = rest.split('/'); return { part: name === 'paid' || name === 'tax' ? name : 'coming', year: /^(19|20)\d\d$/.test(year ?? '') ? Number(year) : undefined }; };
const show = (part: Part, year?: number) => go(`/money/income${part === 'coming' ? '' : `/${part}`}${year ? `/${year}` : ''}`, { replace: true });

export default function Income({ m, rest }: MoneyScreen) {
  const { part, year } = whichOf(rest), { now } = useNow(), today = dayAt('Europe/London', now);
  return <WithDividends m={m}>{(r, unsure) => !r.got.length && !r.coming.length && !r.undated.length ? unsure ? <Unsure /> : <Empty title="No dividends from what you hold" action={<Button href="/money/held">Go to Investments</Button>}>{r.left.length ? 'Nothing here is known to pay one. When something does, what’s coming and what you’ve been paid are here.' : 'None of it has paid one yet. If something starts to, what’s coming and what you’ve been paid are here.'}</Empty>
    : <><Choice label="What to show" value={part} onChange={(p) => show(p)} options={[...PARTS]} />{part === 'coming' ? <Coming r={r} today={today} unsure={unsure} /> : part === 'paid' ? <Paid m={m} r={r} today={today} /> : <TaxYear m={m} r={r} today={today} year={year} />}</>}</WithDividends>;
}
const inPounds = (n: number) => axis(n, 'GBP'), whose = (p: { own: boolean }) => !p.own && 'Shared with you, so it isn’t counted';
/** One for each month, whose words are enough by themselves. */
function Bars({ all, today, label, nothing, summary }: { all: Month[]; today: string; label: string; nothing: string; summary: string }) {
  const first = all.findIndex((x) => x.paid || x.due), here = all.findLastIndex((x) => x.on <= today);
  return <Card><ReadChart key={all[0]!.on} kind="bar" label={label} first={Math.max(0, here, all.some((x) => x.paid) ? 0 : first)} ahead={aheadFrom(all)} format={inPounds} summary={summary} points={all.map((x) => ({ at: monthAt(x, today), tick: monthName(x.on).slice(0, 3), value: x.paid + x.due, said: monthSaid(x, nothing) }))} table={{ head: ['Month', 'Dividends'] }} /></Card>;
}

/* ---- coming ---- */
function Coming({ r, today, unsure }: { r: Dividends; today: string; unsure: boolean }) {
  const [all, see] = useState(false), year = yearly(r.payers), shown = all ? r.coming : r.coming.slice(0, 6);
  if (!r.coming.length) return unsure ? <Unsure /> : <Empty title="Nothing’s expected">Nothing you hold has paid a dividend in the last year, so there’s nothing to say of the next.</Empty>;
  return <Beside side={<div><Label>Who pays, over a year</Label><Rows>{r.payers.map((p) => <Row key={p.item} wrap title={p.title} href={`/money/held/${encodeURIComponent(p.item)}`} detail={under(yieldSaid(p), healthSaid(p.health).replace(/\.$/, ''), whose(p))} end={<Text as="span" size={2} num>{roughly(p.year)}</Text>} />)}</Rows></div>}>{year > 0 && <><Figures><Figure main value={`About ${roughly(year)}`}>a year, if they pay what they did last year</Figure></Figures>
    <Bars all={comingMonths(r, today)} today={today} label="Dividends expected, by month" nothing="Nothing expected" summary={`About ${roughly(year)} is expected over the next twelve months.`} /></>}
    <div><Label end={r.coming.length > 6 && <Button kind="plain" onClick={() => see(!all)}>{all ? 'See fewer' : 'See all'}</Button>}>Expected</Label><Stack gap={2}><Rows>{shown.map((p, i) => <Row key={`${p.item} ${p.on} ${i}`} wrap title={p.title} href={`/money/held/${encodeURIComponent(p.item)}`} detail={under(p.on <= today ? 'Any day now' : `About ${dateName(p.on, today)}`, sharesSaid(p.units), heldSaid(p.held), whose(p))} end={<Text as="span" size={2} num strong>{pounds(p.amount)}</Text>} />)}</Rows>
      <Text size={2} tone="mut">Each is what it paid last year, a year on. None of it is promised, and the money comes a few weeks after the day.</Text></Stack></div></Beside>;
}

/* ---- paid ---- */
function Paid({ m, r, today }: { m: Answer; r: Dividends; today: string }) {
  const [many, more] = useState(20), mine = own(r.got), first = mine.at(-1), total = mine.reduce((n, p) => n + p.amount, 0), last = paidMonths(r, today), year = last.reduce((n, x) => n + x.paid, 0);
  const list = r.got.length > 0 ? <div><Label>Each dividend</Label><Stack gap={2}><Rows>{r.got.slice(0, many).map((p, i) => <Row key={`${p.item} ${p.on} ${i}`} wrap title={p.title} href={`/money/held/${encodeURIComponent(p.item)}`} detail={paidSaid(p, today)} end={<Text as="span" size={2} num strong>{pounds(p.amount)}</Text>} />)}</Rows><More next={r.got.length > many ? 'more' : null} onMore={() => more(many + 40)} />
      <Text size={2} tone="mut">Each day is the one it went ex-dividend: whoever held it the day before is paid, a few weeks later. In pounds at today’s rate, before any tax taken abroad.</Text></Stack></div>
      : !undatedOf(m, r, me.value?.account ?? '').length && <Empty title="Nothing’s been paid yet">Nothing has gone ex-dividend since you bought what you hold. What’s expected is under Coming.</Empty>;
  return !first ? <Stack gap={4}><Undated m={m} r={r} />{list}</Stack> : <Beside side={list}><Figures><Figure main value={pounds(total)}>{`since ${monthName(first.on)} ${first.on.slice(0, 4)}, worked out from what you held`}</Figure></Figures>
    <Bars all={last} today={today} label="Dividends paid, by month" nothing="Nothing paid" summary={`${pounds(year)} was paid over the last twelve months.`} />
    <Undated m={m} r={r} /></Beside>;
}
const paidSaid = (p: Payout, today: string) => under(cap(dayShort(p.on, today)), sharesSaid(p.units), heldSaid(p.held), p.special && 'A one-off, so not expected again', whose(p));
function Undated({ m, r }: { m: Answer; r: Dividends }) {
  const mine = undatedOf(m, r, me.value?.account ?? ''); if (!mine.length) return null;
  return <div><Label>Not counted yet</Label><Stack gap={2}><Text>Say when you bought these to count theirs.</Text><Rows>{mine.map((i) => <Row key={i.id} wrap title={i.title} detail={sharesSaid(i.data.units ?? 0)} href={`/money/held/${encodeURIComponent(i.id)}`} />)}</Rows></Stack></div>;
}

/* ---- the tax year ---- */
function TaxYear({ m, r, today, year }: { m: Answer; r: Dividends; today: string; year?: number }) {
  const now = taxYearOf(today).start, years = [...new Set([now, ...r.years])].filter((y) => y <= now).sort((a, b) => b - a), start = year && years.includes(year) ? year : now, past = start !== now, then = useRoute('money.income', past ? { query: { year: start } } : null, { fresh: 3600e3 });
  const t = taxed(r, start), allowance = past ? then.data ? then.data.year.allowance : undefined : r.year.from === t.from ? r.year.allowance : null, is = allowanceSaid(t.outside, allowance ?? null, t.name), end = dateName(t.to, today);
  const save = () => { const quoted = new Map([...m.kept.filter(isCash).map((i) => [i.id, i.data.quoted] as const), ...(m.investments?.holdings ?? []).flatMap((h) => h.id && h.quoted ? [[h.id, h.quoted] as const] : [])]), name = `Dividends ${t.name.replace('–', '-')}.csv`; keep(new Blob(['\ufeff', csv(rowsOf(t.got, (id) => quoted.get(id)))], { type: 'text/csv' }), name); say(`“${name}” is with your downloads`); };
  return <Beside side={<Stack gap={4}><Stack gap={2}><Text>This is worked out, not from your broker. Check it against their statement before a tax return.</Text>
      {t.unsaid.length > 0 && <Text size={2} tone="mut">{`Nothing says what ${t.unsaid.length > 3 ? `${t.unsaid.length} of these are` : `${t.unsaid.join(' or ')} ${t.unsaid.length > 1 ? 'are' : 'is'}`} held in, so ${t.unsaid.length > 1 ? 'they’re' : 'it’s'} counted as outside. You can say so on ${t.unsaid.length > 1 ? 'each one’s' : 'its own'} page.`}</Text>}
      <Text size={2} tone="mut">Each is in the year it went ex-dividend. The money comes a few weeks after, so one near 5 April may belong to the next year.</Text></Stack>
    {t.got.length > 0 ? <Button glyph="file" wide onClick={save}>Save as a spreadsheet</Button> : <Text tone="mut">{`Nothing was paid in ${t.name}${past ? '' : ' so far'}, so there’s nothing to save.`}</Text>}<Undated m={m} r={r} /></Stack>}>{years.length > 1 && <Select label="Tax year" value={String(start)} onChange={(y) => show('tax', Number(y) === now ? undefined : Number(y))} options={years.map((y) => ({ value: String(y), label: `${taxYear(y).name}${y === now ? ', this year' : ''}` }))} />}
    <Figures><Figure main value={pounds(t.outside)}>{is.of}</Figure></Figures>
    <Card><Stack gap={3}>{allowance ? <Meter label="Outside an ISA or a pension" said={`${Math.round(t.outside / allowance * 100)}% used`} parts={[{ share: t.outside / allowance, name: 'Paid' }]} /> : null}
      {(allowance !== undefined || then.error) && is.more && <Text size={2} tone="mut">{allowance === undefined ? online.value ? `The allowance for ${t.name} can’t be looked up just now.` : `The allowance for ${t.name} shows once you’re online.` : is.more}</Text>}
      <Facts items={[['In an ISA or a pension', pounds(t.inside)], ...(past ? [] : [[`Expected outside by ${end}`, t.due ? `About ${roughly(t.due)} more` : 'Nothing more'] as [string, string]])]} /></Stack></Card>
    {(t.got.length > 0 || t.due > 0) && <Bars all={taxMonths(r, start)} today={today} label={`Dividends in ${t.name}, by month`} nothing={past ? 'Nothing paid' : 'Nothing paid or expected'} summary={`${pounds(t.inside + t.outside)} was paid in ${t.name}.`} />}</Beside>;
}
/** Hands the browser a file it can save. */
function keep(file: Blob, name: string) { const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); }
