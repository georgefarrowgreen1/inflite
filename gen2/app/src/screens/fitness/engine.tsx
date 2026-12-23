// What's changing underneath, beside Progress, at /fitness/progress/engine: FTP as it's been, a goal for it, watts at the same heartbeat, and what's left
// after two hours.
import { useState } from 'preact/hooks';
import type { Goal } from '@inflite/contract';
import { Banner, Button, Card, Choice, Detail, Empty, Field, Label, Progress, ReadChart, Row, Rows, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { call, failed, newId, online, refresh, useRoute } from '../../data.ts'; import { useTitle } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection, Ready } from '../../parts/state.tsx'; import { addDays, cap, longWay } from '../../parts/words.ts';
import { Part, useDated, useGoing, useSports } from './going.tsx';
import { ENOUGH, afterTwoHours, backAgain, beatPoints, beatSaid, drawnAt, ftpPoints, ftpSaid, goalOf, goalSaid, goalWrong, hourName, inForce, moreNeeded, type Aim, type Got, type Hour } from './says.ts';

const again = () => { void refresh((n) => n.startsWith('fitness.') || n.startsWith('goals.')); };
export default function Engine() {
  useTitle('Engine'); const of = useGoing('all', '12m'), { today } = useNow(), fit = useRoute('fitness.get', {}), all = useSports(), feet = all.sports.length > 0 && !all.sports.includes('ride'), g = of.data, what = g && hourOf(g, today);
  return <Detail title="Engine"><Stack><Ready of={of} what="Your engine" lines={6}>{(g) => !what && all.waiting ? <Waiting lines={6} label="Opening your engine" /> : <Held got={g} what={what ?? null} feet={feet} today={today} />}</Ready><Goals goals={fit.data?.goals} today={today} weight={fit.data?.numbers.weight?.value} ftp={fit.data?.numbers.ftp?.value} seen={fit.data?.suggest?.what === 'ftp' ? fit.data.suggest.value : undefined} />
    {/* (somebody who only runs is told nothing of watts) */}
    {g && (g.curve.length > 0 || g.efficiency.length > 0 || what === 'ftp' || !what && !feet && !all.waiting) && <><Beats got={g} threshold={inForce(g.numbers, 'heart', today)?.value} today={today} /><Lasting got={g} today={today} /></>}</Stack></Detail>;
}

/* ---- FTP, or a pace for someone who doesn't ride ---- */
const hourOf = (got: Got, today: string): Hour | null => (['ftp', 'run', 'swim'] as const).find((w) => inForce(got.numbers, w, today)) ?? null;
function Held({ got, what, feet, today }: { got: Got; what: Hour | null; feet: boolean; today: string }) {
  if (!what && feet) return <Empty title="No pace yet" action={<Button href="/fitness/numbers">Your numbers</Button>}>It’s about how fast you could go for an hour, and how hard everything was is worked out from it. Say what yours is.</Empty>;
  if (!what) return <Empty title="No FTP yet" action={<Button href="/fitness/numbers">Your numbers</Button>}>It’s about what you could hold for an hour, and everything here is worked out from it. Say what yours is, or let InFlite see it in your rides.</Empty>;
  const now = hourName(what, inForce(got.numbers, what, today)!.value), points = ftpPoints(got.numbers, what, today), said = ftpSaid(got.numbers, what, today);
  return <><Text size={5} strong>{what === 'ftp' ? `Your FTP is ${now}.` : `You could hold about ${now} for an hour.`}</Text><Suggested today={today} />
    <Card><Stack gap={3}><Text>{said}</Text>{points.some((p) => p.value !== points[0]!.value) && <ReadChart label={what === 'ftp' ? 'Your FTP' : 'Your pace for an hour'} points={points} summary={said} format={(n) => what === 'ftp' ? hourName(what, n) : n > 0 ? hourName(what, drawnAt(what, n)).split(' ')[0]! : ''} least={{ ftp: 20, run: .3, swim: .1 }[what]} first={points.length - 1} table={{ head: ['Day', what === 'ftp' ? 'FTP' : what === 'run' ? `Minutes a ${longWay().one}` : 'For 100 m'] }} />}{what === 'ftp' && <Text size={2} tone="mut">FTP is about what you could hold for an hour, on a day when you’re fresh.</Text>}</Stack></Card></>;
}
/** What their training says it is now, when that isn't what's written down. */
function Suggested({ today }: { today: string }) {
  const { data } = useRoute('fitness.numbers', {}), s = data?.suggest, doing = useDoing(); if (!s || s.what !== 'ftp' && s.what !== 'run') return null; const fresh = hourName(s.what, s.value);
  const use = () => void doing.run(() => call('fitness.number.set', { params: { what: s.what, day: today }, body: { value: s.value } })).then((r) => { if (r.ok) { again(); say(`It’s ${fresh} from today`); } });
  return <Stack gap={2}><Banner action={<Button disabled={!online.value || !!doing.busy} onClick={use}>{`Use ${fresh}`}</Button>}>{s.say}</Banner><Trouble of={doing.error} /></Stack>;
}

/* ---- a goal ---- */
type Its = Goal & { kind: Aim };
/** `seen`: the FTP their rides say, from the same answer as the goals, so that neither's ever told without the other. */
function Goals({ goals, today, weight, ftp, seen }: { goals: Goal[] | undefined; today: string; weight?: number; ftp?: number; seen?: number }) {
  const [open, set] = useState<Its | 'new' | null>(null), its = (goals ?? []).filter((g): g is Its => g.kind === 'ftp' || g.kind === 'kilo'); if (!goals || !ftp && !its.length) return null;
  return <div><Label>A goal</Label><Stack gap={3}>{its.length > 0 ? <Rows>{its.map((g) => <Row key={g.id} wrap title={goalSaid(g, today)} detail={goalOf(g, today, { ftp: seen, weight })} onOpen={() => set(g)} end={<Text as="span" size={2} num>{`${Math.round(g.share * 100)}%`}</Text>} />)}</Rows> : <Text tone="mut">Say what you’re working towards, and by when, and this says whether you’ll be there in time.</Text>}
    {its.length < 2 && <Button wide disabled={!online.value} onClick={() => set('new')}>{its.length ? 'Add another goal' : 'Set a goal'}</Button>}<NeedsConnection />
    {open && <Aiming was={open === 'new' ? null : open} today={today} kilo={!!weight} ftp={ftp} onClose={() => set(null)} />}</Stack></div>;
}
const back = (g: Its, today: string) => call('goals.set', { params: { id: g.id }, body: backAgain(g, today) }).then(again, (e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`));
function Aiming({ was, today, kilo, ftp, onClose }: { was: Its | null; today: string; kilo: boolean; ftp?: number; onClose: () => void }) {
  const [kind, setKind] = useState<Aim>(was?.kind ?? 'ftp'), [value, setValue] = useState(was ? String(was.value) : ''), [by, setBy] = useState(was?.by ?? ''), [tried, tryIt] = useState(false), doing = useDoing(), [id] = useState(() => was?.id ?? `gol_${newId('key')}`), wrong = goalWrong(kind, value, by !== was?.by ? by : '', today), theirs = (f: string) => tried && wrong?.field === f ? wrong.say : doing.error?.field === f ? doing.error.message : undefined;
  const save = () => { if (wrong) return tryIt(true); void doing.run(() => call('goals.set', { params: { id }, body: { kind, value: Number(value.trim().replace(',', '.')), ...(by ? { by } : {}) } })).then((r) => { if (!r.ok) return; again(); say(`Your goal is ${goalSaid(r.got.goal, today)}`); onClose(); }); };
  const off = () => void doing.run(() => call('goals.remove', { params: { id } }), 'off').then((r) => { if (r.ok) { again(); say('That goal is gone', was ? () => void back(was, today) : undefined); onClose(); } });
  return <Sheet title={was ? 'Your goal' : 'Set a goal'} onClose={onClose} footer={<>{was && <Button glyph="bin" disabled={!online.value || !!doing.busy} onClick={off}>Remove</Button>}<Button kind="go" disabled={!online.value || !!doing.busy} onClick={save}>{doing.busy === 'yes' ? 'Saving' : was ? 'Save' : 'Set it'}</Button></>}><Stack><Trouble of={doing.error} but={['value', 'by']} />
    {kilo && !was && <Choice label="What for" value={kind} onChange={(k) => { setKind(k); setValue(''); doing.clear(); }} options={[{ value: 'ftp', label: 'Watts' }, { value: 'kilo', label: 'Watts a kilo' }]} />}
    <Field label={kind === 'ftp' ? 'Watts, for an hour' : 'Watts for each kilo'} hint={kind === 'ftp' && ftp ? `It’s ${Math.round(ftp)} now.` : undefined} value={value} onInput={(v) => { setValue(v); doing.clear(); }} inputMode="decimal" error={theirs('value')} onEnter={save} autoFocus={!was} />
    <Field label="By" type="date" hint="Leave it empty if there’s no day." min={today} value={by} onInput={(v) => { setBy(v); doing.clear(); }} error={theirs('by')} /><NeedsConnection /></Stack></Sheet>;
}

/* ---- how hard the heart works for it ---- */
function Beats({ got, threshold, today }: { got: Got; threshold?: number; today: string }) {
  // (steady riding is at about five sixths of what the heart does at the hour)
  const all = got.efficiency, beats = Math.round((threshold ?? 168) * .83 / 5) * 5, enough = all.length >= ENOUGH, said = enough ? beatSaid(all, beats) : moreNeeded(all.length);
  return <div><Label>Watts at the same heartbeat</Label><Card><Stack gap={3}><Text>{said}</Text>{enough && <><ReadChart label={`Watts at ${beats} beats a minute`} points={beatPoints(all, beats, today)} summary={said} format={(n) => `${Math.round(n)} W`} least={30} first={all.length - 1} table={{ head: ['Ride', 'Watts'] }} /><Text size={2} tone="mut">More watts for the same heartbeat is a stronger engine. Heat, tiredness and hills move it about, so look at the way it’s going and not at one ride.</Text></>}</Stack></Card></div>;
}
const LONG = 140;
/** On the longest ride there's a recording of. (InFlite keeps this for each ride, and doesn't yet give them all together.) */
function Lasting({ got, today }: { got: Got; today: string }) {
  const rides = useDated('fitness.activities', 'long rides', { query: { sport: 'ride', from: addDays(today, -182), sort: 'distance', limit: 10 } }), long = rides.data?.activities.find((a) => a.minutes >= LONG && a.how === 'power' && a.recorded), one = useRoute('fitness.activity', long ? { params: { id: long.id } } : null), fresh = got.curve.find((c) => c.at === 1200)?.value ?? 0;
  return <div><Label>After two hours</Label><Part of={rides} what="Your long rides">{() => { const s = one.data && afterTwoHours(one.data, fresh, today); return !long || one.data && !s ? <Card><Text>A ride of two and a half hours or longer, with power, and how well you hold on is here.</Text></Card> : <Part of={one} what="Your longest ride">{() => s ? <Stack gap={3}><Card><Stack gap={3}><Text>{s.say}</Text>{s.share !== null && <Progress label="Of your best when fresh" value={Math.min(1, s.share)} said={`${Math.round(s.share * 100)}%`} />}{s.more && <Text size={2} tone="mut">{s.more}</Text>}</Stack></Card><Rows><Row wrap title={long.title} detail={s.when.slice(one.data!.title.length + 2)} href={`/fitness/activities/${encodeURIComponent(long.id)}`} /></Rows></Stack> : null}</Part>; }}</Part></div>;
}
