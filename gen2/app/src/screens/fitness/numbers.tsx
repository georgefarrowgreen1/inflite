// Your numbers, at /fitness/numbers: what training's worked out from, how each has been, what changing one will do, and the zones that come of
// them. What it says is ./numbers-said.ts; one changed with no connection is kept by ./numbers-kept.ts until it can go.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { NumberName } from '@inflite/contract';
import { Banner, Beside, Button, Card, Field, Label, Line, ReadChart, ReadTable, Row, Rows, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { online, refresh, useRoute } from '../../data.ts'; import { useTitle, type ScreenProps } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { Failed, Older } from '../../parts/state.tsx';
import { notNow, numbers, wasAsked } from './numbers-kept.ts'; import { chartOf, doneSaid, fieldOf, historyOf, laid, midOf, nameOf, readNumber, redoneBy, sinceSaid, standing, suggestedOf, typedOf, untilOf, valueSaid, whyOf, willSaid, wrongDay, wrongIn, zoneTables, zonesWait, type Known } from './numbers-said.ts'; import { Top } from './top.tsx';

const again = () => { void refresh((_, service) => service === 'core'); };

const Numbers: ComponentType<ScreenProps> = () => {
  useTitle('Your numbers'); const of = useRoute('fitness.numbers', {}), d = of.data, waits = numbers.all.value, [asked, done] = useState<boolean | undefined>(undefined), asking = useRef(false); useEffect(() => { void wasAsked.get().then(done); }, []); if (d) asking.current = asked === false && (asking.current || !d.entries.length && !waits.length);
  return <Stack gap={4}><Top detail="Everything is measured against these." />
    {!d || !d.entries.length && !waits.length && asked === undefined ? of.error && !d && !of.waiting ? <Failed error={of.error} what="Your numbers" onRetry={() => { void of.refresh(); }} /> : <Beside side={<Waiting lines={4} label="Loading your zones" />}><Waiting lines={5} label="Loading your numbers" /></Beside>
      : <><Older of={of} /><Suggested of={d} />{/* (it stays until all three have gone, though the first of them is here already) */ asking.current ? <First onDone={() => { void wasAsked.set(); done(true); }} /> : <Beside side={<ZonesOf of={d} waits={zonesWait(waits)} />}><All of={d} /></Beside>}</>}</Stack>;
};
export default Numbers;

/** What their rides say, when that isn't what's written down. */
function Suggested({ of: d }: { of: Known }) {
  const { today } = useNow(), [refused, set] = useState<number | null | undefined>(undefined), doing = useDoing(), s = suggestedOf(d.suggest, refused, numbers.all.value); useEffect(() => { void notNow.get().then(set); }, []); if (!s) return null; const fresh = valueSaid(s.what, s.value);
  const use = () => void doing.run(() => numbers.put({ what: s.what, day: today, value: s.value })).then((r) => { if (r.ok) { again(); say(doneSaid(s.what, s.value, today, today, r.got?.redone ?? null)); } });
  return <Stack gap={2}><Banner action={<Line gap={2}><Button disabled={!!doing.busy} onClick={use}>{doing.busy ? 'Using it' : `Use ${fresh}`}</Button><Button kind="plain" onClick={() => { set(s.value); void notNow.set(s.value); }}>Not now</Button></Line>}>{s.say}</Banner><Trouble of={doing.error} /></Stack>;
}

/* ---- all of them ---- */
function All({ of: d }: { of: Known }) {
  const { today } = useNow(), waits = numbers.all.value, { known, missing } = standing(d.entries, waits, today), [open, set] = useState<NumberName | null>(null);
  return <>{known.length > 0 && <Rows>{known.map((k) => <Row key={k.what} wrap title={nameOf(k.what)} detail={sinceSaid(k, today)} end={<Text as="span" strong num>{valueSaid(k.what, k.value)}</Text>} onOpen={() => set(k.what)} />)}</Rows>}
    {missing.length > 0 && <div><Label>{known.length ? 'You could add' : 'Add what you know'}</Label><Rows>{missing.map((w) => <Row key={w} wrap title={`Add your ${midOf(w)}`} detail={whyOf(w)} onOpen={() => set(w)} />)}</Rows></div>}
    {open && <One key={open} what={open} of={d} onClose={() => set(null)} />}</>;
}
export function One({ what, of: d, onClose }: { what: NumberName; of: Known; onClose: () => void }) {
  const { today } = useNow(), entries = laid(d.entries, numbers.all.value), now = standing(entries, [], today).known.find((k) => k.what === what), [value, setValue] = useState(now ? typedOf(what, now.value) : ''), [day, setDay] = useState(today), [tried, tryIt] = useState(false), doing = useDoing();
  const wrong = { value: wrongIn(what, value), day: wrongDay(day, today) }, theirs = (f: 'value' | 'day') => tried && wrong[f] ? wrong[f] : doing.error?.field === f ? doing.error.message : undefined, r = redoneBy(what), until = wrong.day ? null : untilOf(entries, what, day);
  const touched = useRoute('fitness.activities', r && !wrong.day && online.value ? { query: { ...(r.sport ? { sport: r.sport } : {}), from: day, ...(until ? { to: until } : {}), limit: 1 } } : null);
  const save = () => { const v = readNumber(what, value); if (wrong.value || wrong.day || v === null) return tryIt(true); void doing.run(() => numbers.put({ what, day, value: v })).then((x) => { if (!x.ok) return; again(); say(doneSaid(what, v, day, today, x.got?.redone ?? null)); onClose(); }); };
  return <Sheet title={now ? nameOf(what) : `Add your ${midOf(what)}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="go" disabled={!!doing.busy} onClick={save}>{doing.busy === 'yes' ? 'Saving' : 'Save'}</Button></>}><Stack gap={4}>
    <Text tone="mut">{whyOf(what)}</Text><Trouble of={doing.error} but={['value', 'day']} />
    <Field label={fieldOf(what)} value={value} onInput={(v) => { setValue(v); doing.clear(); }} inputMode={what === 'run' || what === 'swim' ? 'text' : what === 'weight' ? 'decimal' : 'numeric'} placeholder={what === 'run' ? '4:20' : what === 'swim' ? '1:48' : undefined} autoComplete="off" error={theirs('value')} onEnter={save} autoFocus />
    <Field label="From" type="date" max={today} value={day} onInput={(v) => { setDay(v); doing.clear(); }} error={theirs('day')} />
    {!wrong.day && <Text size={2} live>{willSaid(what, { day, until, today, n: touched.waiting ? undefined : touched.data?.count, online: online.value })}</Text>}
    <History what={what} all={entries} doing={doing} /></Stack></Sheet>;
}
/** How it's been, with a way to take any of it out. */
function History({ what, all, doing }: { what: NumberName; all: Known['entries']; doing: ReturnType<typeof useDoing> }) {
  const { today } = useNow(), its = historyOf(all, what, today), chart = chartOf(all, what, today); if (!its.length) return null;
  const out = (h: typeof its[number]) => void doing.run(() => numbers.put({ what, day: h.day, value: null }), h.day).then((r) => { if (!r.ok) return; again(); say(`${h.name} is taken out`, () => { void numbers.put({ what, day: h.day, value: h.value }).then(again, () => say('It couldn’t be put back. Write it in again.')); }); });
  return <div><Label>How it’s been</Label><Stack gap={3}>{chart && <Card><ReadChart short label={`${nameOf(what)}, each time it changed`} points={chart.points} summary={chart.summary} format={chart.format} first={chart.points.length - 1} /></Card>}
    <Rows>{its.map((h) => <Row key={h.day} wrap title={h.title} detail={h.detail} end={<Button label={`Remove ${h.name}`} disabled={!!doing.busy} onClick={() => out(h)}>{doing.busy === h.day ? 'Removing' : 'Remove'}</Button>} />)}</Rows></Stack></div>;
}

/* ---- the first time ---- */
/** Three questions and no more: the rest can be added whenever it's known. */
function First({ onDone }: { onDone: () => void }) {
  const { today } = useNow(), [knows, tell] = useState<boolean | null>(null), [v, set] = useState({ ftp: '', weight: '', max: '' }), [tried, tryIt] = useState(false), doing = useDoing(), its = (['ftp', 'weight', 'max'] as const).filter((w) => (w !== 'ftp' || knows) && v[w].trim()), wrong = (w: keyof typeof v) => tried && (v[w].trim() || w === 'ftp') ? wrongIn(w, v[w]) ?? undefined : undefined;
  const field = (w: keyof typeof v, label: string, hint: string, focus = false) => <Field label={label} hint={hint} value={v[w]} onInput={(x) => set({ ...v, [w]: x })} inputMode={w === 'weight' ? 'decimal' : 'numeric'} autoComplete="off" error={wrong(w)} autoFocus={focus} />;
  const save = () => {
    if (its.some((w) => wrongIn(w, v[w])) || knows && !v.ftp.trim()) return tryIt(true);
    void doing.run(async () => { for (const w of its) await numbers.put({ what: w, day: today, value: readNumber(w, v[w]) }); }).then((r) => { again(); if (r.ok) { say(its.length ? 'Kept. You can change them whenever they do' : 'InFlite works it out as you ride'); onDone(); } });
  };
  return <Card title="Three things, if you know them"><Stack gap={4}>
    <Stack gap={2}><Text strong>Do you know your FTP?</Text><Text size={2} tone="mut">It’s about the most power you could hold for an hour, in watts.</Text><Line gap={2}><Button pressed={knows === true} onClick={() => tell(true)}>I do</Button><Button pressed={knows === false} onClick={() => tell(false)}>No, work it out as I ride</Button></Line>
      {knows && field('ftp', 'Your FTP, in watts', 'Most people are between 100 and 350.', true)}{knows === false && <Text size={2} live>InFlite finds it in your rides with power, and asks before it uses it.</Text>}</Stack>
    {field('weight', 'Your weight, in kilos', 'For watts a kilo, and how fast you’d go up a hill.')}{field('max', 'Your highest heart rate', 'Leave it if you don’t know.')}
    <Trouble of={doing.error} /><Line><Button kind="go" disabled={!!doing.busy || !its.length && knows === null} onClick={save}>{doing.busy ? 'Saving' : 'Save'}</Button></Line></Stack></Card>;
}

/* ---- zones ---- */
function ZonesOf({ of: d, waits }: { of: Known; waits: boolean }) {
  const all = zoneTables(d.zones); return <section><Label>Your zones</Label><Stack gap={4}>{!all.length ? <Text tone="mut">Add your FTP or your threshold heart rate, and where each of your zones begins is here.</Text> : all.map((t) => <Stack key={t.caption} gap={2}><Text strong as="h3">{t.caption}</Text><ReadTable caption={t.caption} head={t.head} rows={t.rows} /></Stack>)}
    {waits && all.length > 0 && <Text size={2} tone="mut">These are from before your last change. They’re worked out when you’re back online.</Text>}</Stack></section>;
}
