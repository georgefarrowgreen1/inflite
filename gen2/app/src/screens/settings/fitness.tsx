// Fitness in Settings: maps, recording, how you feel, your goals, and the way to your numbers.
import { useState } from 'preact/hooks';
import type { BodyOf, Fitness as Its, Goal } from '@inflite/contract';
import { Button, Card, Choice, Empty, Field, Label, Progress, Row, Rows, Select, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { call, failed, newId, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx'; import { KINDS, PER, aimOf, bodyOf, goalSaid, goalWent, goalWrong, sportsIn, valueSaid, wholeOf, type Aim } from '../../parts/fit/goals.ts';
import { homeOf } from '../../parts/home.ts'; import { inApp } from '../../parts/in-app.ts'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection, Ready } from '../../parts/state.tsx'; import { dateName, isDay, longWay } from '../../parts/words.ts';
import type { Section, Told } from '../settings.tsx';

const useFit = (on = true) => useRoute('fitness.get', on ? {} : null, { fresh: 60e3 }), again = () => refresh((n) => n === 'fitness.get');
/** For its row in Settings. Somebody whose Fitness is still in the older InFlite has theirs there, so no row. */
export const useFitness = (on: boolean): Told => { const home = homeOf(useFit(on)); return home === 'here' ? 'Your numbers, goals, maps and recording' : home ? null : undefined; };

export const Fitness: Section | null = () => {
  const r = useFit(); if (homeOf(r) === 'older') return <Empty title="Your Fitness is still in the older InFlite" action={<Button href="/fitness">Go to Fitness</Button>}>Its settings are there too. Once it’s been brought across, they’re here.</Empty>;
  return <Ready of={r} what="Your Fitness settings" lines={6}>{(f) => <All f={f} />}</Ready>;
};
function All({ f }: { f: Its }) {
  // (the version is what it was last heard to be, so that two switches one after the other are both kept)
  const save = async (settings: BodyOf<'fitness.set'>['settings']) => { try { await call('fitness.set', { body: { version: f.version, settings } }); } catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; const now = await call('fitness.get'); await call('fitness.set', { body: { version: now.version, settings } }); } await again(); };
  const maps = useLatest((maps: 'now' | 'ask') => save({ maps })), ask = useLatest((ask: boolean) => save({ ask })), off = !online.value, n = f.numbers, numbers = [n.ftp && `FTP ${Math.round(n.ftp.value)} W`, n.max && `most heart rate ${Math.round(n.max.value)}`, n.weight && `${n.weight.value} kg`].filter(Boolean).join(', ');
  return <Stack gap={5}><Rows><Row wrap title="Your numbers" detail={numbers || 'What you can hold, your heart and your weight. Everything else is worked out from them.'} href="/fitness/numbers" /><Row wrap title="Where it comes from" detail="Garmin, Strava, Health, and whose word goes for your sleep" href="/fitness/sources" /><Row wrap title="Bikes and shoes" detail="How far each has been, and what wants seeing to" href="/fitness/gear" /><Row title="Units" detail={longWay().many.replace(/^./, (c) => c.toUpperCase())} href="/settings/look" /></Rows>
    <Goals all={f.goals} />
    <div><Label>Maps</Label><Stack gap={2}><Choice label="Maps" value={maps.shown ?? f.settings.maps} onChange={(v) => { if (off) say('Changing this needs a connection.'); else maps.put(v); }} options={[{ value: 'now', label: 'Show the map straight away' }, { value: 'ask', label: 'When I ask' }]} /><Text size={2} tone="mut">Maps come from OpenFreeMap, which sees roughly where you’re looking.</Text><Trouble of={maps.error} /></Stack></div>
    <div><Label>How you feel</Label><Stack gap={2}><Rows><Row wrap title="Ask how I feel" detail="On a morning with no sleep from a watch, Fitness asks how you slept and how your legs are, and your plan goes by it." end={<Switch label="Ask how I feel" on={ask.shown ?? f.settings.ask} disabled={off} onChange={ask.put} />} /></Rows><Trouble of={ask.error} /></Stack></div>
    <Recording /><NeedsConnection>Changing your goals, maps and what’s asked needs a connection.</NeedsConnection></Stack>;
}

/* ---- recording ---- */
/** As the recorder keeps it, on this device: parts/ride/habits.ts. */
const KEY = 'inflite:recording', habits = (): Record<string, unknown> => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return x && typeof x === 'object' ? x as Record<string, unknown> : {}; } catch { return {}; } };
function Recording() {
  const [aloud, set] = useState(() => habits().aloud === true), can = inApp() || 'speechSynthesis' in globalThis || 'vibrate' in navigator; const put = (on: boolean) => { set(on); try { localStorage.setItem(KEY, JSON.stringify({ ...habits(), aloud: on })); } catch { set(false); say('This window doesn’t keep anything, so it can’t keep that.'); } };
  return <div><Label>Recording</Label><Stack gap={2}><Rows>{can && <Row wrap title="Say it aloud" detail="How far you’ve come, each step, and when the signal’s lost" end={<Switch label="Say it aloud" on={aloud} onChange={put} />} />}<Row wrap title="Record" detail="A ride, a run or a walk, with your sensors" href="/fitness/record" /></Rows>{can && <Text size={2} tone="mut">This is only for this device.</Text>}</Stack></div>;
}

/* ---- goals ---- */
const MOST = 20;
function Goals({ all }: { all: Goal[] }) {
  const { today } = useNow(), [open, set] = useState<Goal | 'new' | null>(null), off = !online.value;
  return <div><Label end={all.length > 0 && all.length < MOST && <Button kind="plain" glyph="plus" disabled={off} onClick={() => set('new')}>Add a goal</Button>}>{all.length > 1 ? 'Goals' : 'Goal'}</Label>
    {all.length ? <Stack gap={2}>{all.map((g) => <Card key={g.id} title={goalSaid(g, today)} actions={<Button label={`Change: ${goalSaid(g, today)}`} disabled={off} onClick={() => set(g)}>Change</Button>}><Progress label={goalWent(g, today)} said={`${Math.round(g.share * 100)}%`} value={g.share} /></Card>)}</Stack>
      : <Stack gap={3}><Text tone="mut">So far a week, so many times a month, or a figure by a day. InFlite says how it’s going, and when you’d be there.</Text><Button wide disabled={off} onClick={() => set('new')}>Set a goal</Button></Stack>}
    {open && <Aiming was={open === 'new' ? undefined : open} onClose={() => set(null)} />}</div>;
}
function Aiming({ was, onClose }: { was?: Goal; onClose: () => void }) {
  const { today } = useNow(), [id] = useState(() => was?.id ?? `gol_${newId('key')}`), [a, set] = useState<Aim>(() => was ? aimOf(was) : { kind: 'distance', sport: '', value: '', per: 'week', by: '' }), [tried, tryIt] = useState(false), doing = useDoing(), wrong = goalWrong(a, today, was?.by), power = a.kind === 'ftp' || a.kind === 'kilo', off = !!doing.busy || !online.value;
  const change = (x: Partial<Aim>) => { set({ ...a, ...x }); doing.clear(); }, told = (f: 'value' | 'by') => tried && wrong?.field === f ? wrong.say : doing.error?.field === f ? doing.error.message : undefined, sports = sportsIn(a.kind);
  const save = () => { if (wrong) return tryIt(true); void doing.run(() => call('goals.set', { params: { id }, body: bodyOf(a, was) })).then((r) => { if (!r.ok) return; void again(); onClose(); say(`${was ? 'Your goal is now' : 'Your goal is'} ${inside(goalSaid(r.got.goal, today))}`, was && (() => back(was))); }); };
  const off_ = () => void doing.run(() => call('goals.remove', { params: { id } }), 'off').then((r) => { if (!r.ok) return; void again(); onClose(); say('That goal is gone', was && (() => back(was))); });
  return <Sheet title={was ? 'Your goal' : 'Set a goal'} onClose={onClose} footer={<>{was && <Button glyph="bin" disabled={off} onClick={off_}>Remove</Button>}<Button kind="go" disabled={off} onClick={save}>{doing.busy === 'yes' ? 'Saving' : was ? 'Save' : 'Set it'}</Button></>}><Stack><Trouble of={doing.error} but={['value', 'by']} />
    <Select label="What for" value={a.kind} options={KINDS} onChange={(kind) => change({ kind, value: '', sport: sportsIn(kind).some((s) => s.value === a.sport) ? a.sport : '', ...(kind === 'ftp' || kind === 'kilo' ? { per: 'by' as const } : power ? { per: 'week' as const } : {}) })} />
    {!power && <Select label="Of what" value={a.sport} options={sports} onChange={(sport) => change({ sport })} />}<Field label={valueSaid(a.kind)} value={a.value} inputMode="decimal" autoFocus={!was} onInput={(value) => change({ value })} error={told('value')} onEnter={save} />
    {!power && <Choice label="Over how long" value={a.per} options={PER} onChange={(per) => change({ per })} />}{(power || a.per === 'by') && <Field label="By" type="date" min={today} value={a.by} hint={power ? 'Leave it empty if there’s no day.' : isDay(a.by) && a.by >= today ? `It counts from today to ${dateName(a.by, today)}.` : undefined} onInput={(by) => change({ by })} error={told('by')} />}<NeedsConnection>This needs a connection.</NeedsConnection></Stack></Sheet>;
}
const back = (g: Goal) => { void call('goals.set', { params: { id: g.id }, body: wholeOf(g) }).then(again, (e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`)); };
/** After "Your goal is": "to ride 100 km a week", "3 runs a week". */
const inside = (s: string) => /^[A-Z][a-z]/.test(s) ? `to ${s.charAt(0).toLowerCase()}${s.slice(1)}` : s;
