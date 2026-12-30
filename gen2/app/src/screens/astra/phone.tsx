// The second screen: a phone on the handlebars, beside a ride that's on another screen. It has no engine and no world in it, only a line to the ride (./pair-phone.ts),
// what a ride's moment says in words (./phone-say.ts), and its roads (packages/astra/engine/phone.js), which are fetched the first time there's a ride to show.
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals'; import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, ClimbAhead, Empty, Line, Option, Options, Pages, RideScreen, RoundButton, Row, Rows, Sheet, Source, Stack, Switch, Text, Title } from '@inflite/ui';
import { Drawn, Ways } from '@inflite/ui/more/ways.tsx';
import type { Command, Frame, Signal } from '@inflite/astra/rules/pair.js';
import { addressOf, call, failed, load, online, seen as looking } from '../../data.ts'; import { useTitle, type ScreenProps } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import { notifyingSaid, useKept, useNotifying } from '../../parts/you.tsx';
import { files } from './files.ts'; import { howIs, phoneLine, type How, type PhoneLine, type Seen } from './pair-phone.ts';
import { READ, SEND, ahead, awaySaid, cells, laps, near, nextSaid, onto, step, wayDetail, type PhoneSide } from './phone-say.ts';

const open = () => phoneLine({ open: () => new WebSocket(`${location.origin.replace(/^http/, 'ws')}${addressOf('astra.pair', { query: { as: 'phone' } })}`), now: Date.now, later: (f, ms) => { const t = setTimeout(f, ms); return () => clearTimeout(t); }, chance: Math.random });
const canBuzz = () => typeof navigator.vibrate === 'function';

/** This phone beside the ride, for whoever else draws it (../../native/second.tsx, on the iPhone, where this page is under the app's own): there's one line to a ride, one count of its laps, and one of each sheet. */
export interface Beside { line: PhoneLine; roads: PhoneSide | null; lost: boolean; again: () => void; lap: ReturnType<typeof laps>; tell: boolean; setTell: (on: boolean) => void; show: (what: 'settings' | 'send') => void }
export const beside = signal<Beside | null>(null);
/** What's just been said over the readings: the next junction, or what came of something. */
export const aloud = signal<string>('');

/** The roads: asked for once they're wanted. */
function useRoads(want: boolean): { roads: PhoneSide | null; lost: boolean; again: () => void } {
  const [roads, set] = useState<PhoneSide | null>(null), [lost, fail] = useState(false), [n, again] = useState(0);
  useEffect(() => { if (!want || roads) return; let on = true; fail(false); const at = files?.phone; if (!at) return fail(true); load.quietly(() => import(at) as Promise<PhoneSide>).then((x) => { if (on) set(x); }, () => { if (on) fail(true); }); return () => { on = false; }; }, [want, n]);
  return { roads, lost, again: () => again(n + 1) };
}
/** A screen that goes dark is no use on a handlebar. The lock's let go whenever the page is put away, so it's taken again. */
function useAwake() {
  const on = looking.value; useEffect(() => { if (!on || !('wakeLock' in navigator)) return; let held: { release(): Promise<void> } | null = null, gone = false; navigator.wakeLock.request('screen').then((w) => { if (gone) void w.release().catch(() => {}); else held = w; }, () => { /* its battery's low: it goes dark when the phone says */ }); return () => { gone = true; void held?.release().catch(() => {}); }; }, [on]);
}
/** The time, as often as something here would say something else for it. */
function useNow(on: boolean): number { const [now, set] = useState(Date.now); useEffect(() => { if (!on) return; const t = setInterval(() => set(Date.now()), 500); return () => clearInterval(t); }, [on]); return on ? Math.max(now, Date.now()) : now; }

export default function Phone(_: ScreenProps) {
  const [line] = useState<PhoneLine>(open), [tell, setTell] = useKept<boolean>('astra.phone.tell'), [buzz, setBuzz] = useKept<boolean>('astra.phone.buzz'), s = line.seen.value, on = looking.value, now = useNow(on && !!s.frame), how = howIs(s, now), there = how !== 'waiting' && how !== 'gone', { roads, lost, again } = useRoads(there), [sheet, show] = useState<'settings' | 'send' | null>(null);
  // (a ride that's lost for a moment is still the same ride when it's back: its laps go on, and it isn't buzzed for twice)
  const [lap] = useState(laps), alerts = useMemo(() => roads && { turn: roads.turnAlerts(), wheel: roads.wheelAlerts() }, [roads]);
  useTitle('Second screen'); useAwake();
  // (until it's known whether they want to be told, it isn't put away as if they didn't)
  useEffect(() => { if (on) line.look(); }, [on]); useEffect(() => { if (!on && tell !== undefined) line.away(tell === true); }, [on, tell]); useEffect(() => () => line.stop(), []);
  // (one that was told to go doesn't come back by itself, whatever its connection does)
  useEffect(() => { if (on && online.value && s.link === 'lost') line.look(); }, [online.value]);
  useEffect(() => { beside.value = { line, roads, lost, again, lap, tell: tell === true, setTell, show }; }, [roads, lost, tell]); useEffect(() => () => { beside.value = null; aloud.value = ''; }, []);
  const extra = <>{sheet === 'settings' && <Settings tell={tell === true} setTell={setTell} buzz={buzz !== false} setBuzz={setBuzz} onSend={() => show('send')} onClose={() => show(null)} />}{sheet === 'send' && <Send onClose={() => show(null)} />}</>;
  if (there && s.frame) return <><Riding line={line} seen={s} frame={s.frame} how={how} now={now} roads={roads} lost={lost} again={again} lap={lap} alerts={alerts} buzz={buzz !== false} onSettings={() => show('settings')} />{extra}</>;
  return <><Away seen={s} gone={how === 'gone'} line={line} onSend={() => show('send')} tell={tell === true} setTell={setTell} />{extra}</>;
}

/* ---- with no ride to show ---- */
function Away({ seen: s, gone, line, onSend, tell, setTell }: { seen: Seen; gone: boolean; line: PhoneLine; onSend: () => void; tell: boolean; setTell: (on: boolean) => void }) {
  const { title, words, act } = awaySaid(s, gone, !online.value, useLate(s.link === 'lost' || s.link === 'opening')), does = act && <Button kind="go" {...(act.href ? { href: act.href } : { onClick: () => line.look() })}>{act.label}</Button>;
  return <Stack><Title title="Second screen" back={{ label: 'Astra', href: '/astra' }} /><div role="status"><Empty title={title} action={does}>{words}</Empty></div>
    {s.link !== 'signed-out' && <Rows><Row wrap title={SEND.title} detail={SEND.detail} onOpen={onSend} /></Rows>}
    <Tell on={tell} set={setTell} /></Stack>;
}
/** Whether something's gone on for longer than a moment. */
export function useLate(on: boolean, ms = 6000): boolean { const [late, set] = useState(false); useEffect(() => { if (!on) return set(false); const t = setTimeout(() => set(true), ms); return () => clearTimeout(t); }, [on]); return on && late; }

/* ---- riding ---- */
const FRESH = 700;
function Riding({ line, seen, frame: f, how, now, roads, lost, again, lap, alerts, buzz, onSettings }: { line: PhoneLine; seen: Seen; frame: Frame; how: How; now: number; roads: PhoneSide | null; lost: boolean; again: () => void; lap: ReturnType<typeof laps>; alerts: { turn: ReturnType<PhoneSide['turnAlerts']>; wheel: ReturnType<PhoneSide['wheelAlerts']> } | null; buzz: boolean; onSettings: () => void }) {
  const doing = useDoing(), stopping = useDoing(), [note, tellNote] = useState<{ said: string } | null>(null), [page, turn] = useState(0), [far, setFar] = useState(false), [saying, speak] = useState(false), at = Math.max(0, now - seen.at), live = how === 'live';
  // (what came of something, over the readings for a moment: at the foot it would be on top of what's pressed next)
  const tellAloud = (said: string) => tellNote({ said }); useEffect(() => { aloud.value = note?.said ?? ''; if (!note) return; const t = setTimeout(() => tellNote(null), 5000); return () => clearTimeout(t); }, [note]);
  const j = useMemo(() => roads?.junction(f) ?? null, [roads, f]), [met, meet] = useState('');
  useEffect(() => { lap.hear(f, seen.nth); if (!alerts) return; const turning = alerts.turn(seen.nth, f, at), wheel = alerts.wheel(seen.nth, f, at, now); if (turning && j) tellAloud(nextSaid(j)); if (wheel && !turning) tellAloud('The wheel in front is getting away'); const b = turning ?? wheel; if (b && buzz && canBuzz()) navigator.vibrate(b); }, [f]);
  // (one junction's buttons take another's place while a thumb's on its way down, so for a moment they can't be pressed)
  useEffect(() => { if (!j || met === j.key) return; const t = setTimeout(() => meet(j.key), met ? FRESH : 0); return () => clearTimeout(t); }, [j?.key]);
  // (stopping never waits for something else to be done)
  const ask = async (name: string, c: Command, done?: string) => { const r = await (c.kind === 'pause' ? stopping : doing).run(() => line.ask(c), name); if (!r.ok) return false; if (r.got ?? done) tellAloud(r.got ?? done!); return r.got === null; };
  const way = (id: string) => { const w = j?.ways.find((x) => String(x.pick) === id); if (!j || !w) return; void ask(`way ${id}`, j.kind === 'earth' ? { kind: 'earth', junction: f.earth!.id, dir: f.dir, pick: w.pick } : { kind: 'turn', edge: f.edge, dir: f.dir, pick: w.pick }, `${onto(w)}. That’s set.`); };
  const chosen = doing.busy.startsWith('way ') ? doing.busy.slice(4) : String(j?.pick), still = !live || !!doing.busy || !!stopping.busy;
  const lapped = roads?.lapOf(f), state = how === 'paused' ? 'Paused' : how === 'behind' ? 'Catching up…' : [roads?.roadName(f) ?? 'Live', lapped && `lap ${lapped.lap} of ${lapped.laps}`].filter(Boolean).join(', '), road = roads && ahead(f, roads.heights(f));
  const top = <><RoundButton glyph="back" label="Astra" href="/astra" />{note && live ? <Text>{note.said}</Text> : <Source>{state}</Source>}<RoundButton glyph="gear" label="This phone" popup="dialog" onClick={onSettings} /></>;
  const foot = <><Button disabled={still} onClick={() => { void ask('lap', { kind: 'lap' }).then((ok) => { if (ok) tellAloud(lap.done()); }); }}>Lap</Button><Button disabled={!live || !!stopping.busy} onClick={() => { void ask('pause', { kind: 'pause' }); }}>Pause</Button>
    {f.shifting && f.gear !== undefined && <Line><RoundButton glyph="minus" label="Easier gear" disabled={still || f.gear <= 1} onClick={() => { void ask('gear', { kind: 'shift', gear: f.gear!, delta: -1 }); }} /><Text size={5}>{String(f.gear)}</Text><RoundButton glyph="plus" label="Harder gear" disabled={still || f.gear >= 12} onClick={() => { void ask('gear', { kind: 'shift', gear: f.gear!, delta: 1 }); }} /></Line>}
    {f.social && roads && <Button disabled={still} popup="dialog" onClick={() => speak(true)}>Say something</Button>}</>;
  const side: ComponentChildren = how === 'paused' ? <Stack><Banner>Paused. Carry on from the screen you’re riding on.</Banner></Stack>
    : lost ? <Stack><Banner action={<Button onClick={again}>Try again</Button>}>The road ahead didn’t arrive. Everything else here still works.</Banner></Stack>
    : roads && road && <Stack gap={3}>{j && <Junction j={j} value={chosen} disabled={still || met !== j.key} onPick={way} />}<Pages label="The road" at={page} onAt={turn}>{[<ClimbAhead key="climb" {...road} />, <Stack key="map" gap={2}><Drawn label={far ? 'A map of every road, with you on it' : 'A map of the road round you'} of={f} draw={far ? roads.drawAll : roads.drawNear} />{f.edge !== 24 && <Line><Button onClick={() => setFar(!far)}>{far ? 'Near you' : 'All of it'}</Button></Line>}</Stack>]}</Pages></Stack>;
  return <><RideScreen label="Your ride" top={top} main={READ.power(f)} cells={cells(f)} step={step(f, live ? at : 0)} side={side || undefined} foot={foot} late={!live} told={how === 'paused' ? 'Paused' : how === 'behind' ? 'Catching up' : note?.said ?? ''} />
    {saying && roads && <Sheet title="Say something" onClose={() => speak(false)}><Options>{(Object.entries(roads.reactions) as [Signal, string][]).map(([k, words]) => <Option key={k} title={words} disabled={still} onOpen={() => { speak(false); void ask('say', { kind: k }, `Said: ${words}`); }} />)}</Options></Sheet>}</>;
}
const Junction = ({ j, value, disabled, onPick }: { j: NonNullable<ReturnType<PhoneSide['junction']>>; value: string; disabled: boolean; onPick: (id: string) => void }) => <Stack gap={2}>
  <Text size={4}>{`${j.kind === 'earth' && !j.open ? 'Junction' : 'Next junction'} in ${near(j.distance)}`}</Text>
  {j.open ? <Ways label="Which way next" value={value} disabled={disabled} onPick={onPick} all={j.ways.map((w) => ({ id: String(w.pick), name: w.name, turn: w.angle, ...wayDetail(w) }))} /> : <Text size={2} tone="mut">{`You can choose the way once it’s ${near(250)} off.`}</Text>}</Stack>;

/* ---- this phone's own ---- */
/** Being told of climbs and junctions with the phone locked. It's asked for only here, by the switch. */
export function useTell(on: boolean, set: (on: boolean) => void) {
  const notes = useNotifying(), doing = useDoing(), able = notes.state, is = on && able === 'on', cannot = !!able && !['on', 'off', 'lost'].includes(able);
  const change = (to: boolean) => { if (!to) return set(false); void doing.run(async () => { const now = able === 'on' ? able : await notes.turn(true); if (now === 'on') set(true); }, 'on'); };
  return { change, cannot, off: !able, on: doing.busy ? true : is, error: doing.error, title: 'Tell me when this phone’s locked', detail: cannot ? notifyingSaid(able!) : is ? 'Climbs and junctions come as notifications while you ride.' : 'Climbs and junctions, as notifications while you ride.' };
}
function Tell({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  const t = useTell(on, set); return <Stack gap={2}><Rows><Row wrap title={t.title} detail={t.detail} end={t.cannot ? undefined : <Switch label={t.title} on={t.on} disabled={t.off} onChange={t.change} />} /></Rows><Trouble of={t.error} /></Stack>;
}
const Settings = ({ tell, setTell, buzz, setBuzz, onSend, onClose }: { tell: boolean; setTell: (on: boolean) => void; buzz: boolean; setBuzz: (on: boolean) => void; onSend: () => void; onClose: () => void }) => <Sheet title="This phone" onClose={onClose}><Stack>
  <Tell on={tell} set={setTell} />{canBuzz() && <Rows><Row wrap title="Buzz before a junction" detail={`At ${near(150)}, and again just before it. Also when the wheel in front gets away.`} end={<Switch label="Buzz before a junction" on={buzz} onChange={setBuzz} />} /></Rows>}
  <Rows><Row wrap title={SEND.title} detail={SEND.detail} onOpen={onSend} /></Rows></Stack></Sheet>;

/** One route at a time waits, for ten minutes, wherever this person opens Astra next. */
function Send({ onClose }: { onClose: () => void }) {
  const { roads, lost, again } = useRoads(true), [sent, done] = useState<string | null>(null), [there, clash] = useState<{ route: string; id?: string } | null>(null), doing = useDoing();
  const send = (route: string, replaces?: string) => void doing.run(async () => {
    try { await call('astra.next.send', { body: { route, dir: 1, ...replaces && { replaces } } }); clash(null); done(route); }
    // (another was sent a moment ago, from here or somewhere else: which one, before it's put out)
    catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; const { next } = await call('astra.next'); if (!next) { await call('astra.next.send', { body: { route, dir: 1 } }); done(route); } else clash({ route, id: next.id }); }
  }, route);
  const name = (id: string) => roads?.routeName(id) ?? 'your route';
  return <Sheet title={SEND.title} onClose={onClose} footer={sent ? <Button kind="go" onClick={onClose}>Done</Button> : undefined}><Stack>
    {sent ? <Banner>{`Sent. It’s waiting on your other screens for 10 minutes.`}</Banner> : there ? <><Text>Another route’s waiting already. Send this one instead?</Text><Line><Button kind="go" disabled={!!doing.busy} onClick={() => send(there.route, there.id)}>{`Send ${name(there.route)}`}</Button><Button onClick={() => clash(null)}>Leave it</Button></Line></>
      : lost ? <Banner action={<Button onClick={again}>Try again</Button>}>The routes didn’t arrive.</Banner> : !roads ? <Text tone="mut">Fetching the routes</Text>
      : <Rows>{roads.routes.map((r) => <Row key={r.id} title={r.name} detail={doing.busy === r.id ? 'Sending' : r.kind} onOpen={() => send(r.id)} />)}</Rows>}
    <Trouble of={doing.error} /></Stack></Sheet>;
}
