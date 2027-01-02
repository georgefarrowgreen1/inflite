// Recording a ride, a run or a walk, for the app to draw as a page of its own (ios/Native/Ride). What's recorded, worked out and said is what the web's own page has
// (../screens/fitness/recorder.tsx): this only hands it over, and does what's pressed there. What it looks like as a paper is ./record-paper.ts's.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Sheet, Text, say as pass } from '@inflite/ui';
import { begin } from '@inflite/fit/route/follow.ts'; import { bearing, encode, keepable, simpler } from '@inflite/fit/route/line.ts';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { me, online, useRoute, type CallFailed } from '../data.ts'; import { back as leave, go } from '../router.ts';
import { useDoing } from '../parts/doing.tsx'; import { useNow } from '../parts/now.ts';
import { AfterMore, useAfter, type AfterIt } from '../parts/ride/after.tsx'; import { PickPlan, PickRoute } from '../parts/ride/before.tsx';
import type { Review, Said } from '../parts/ride/finish.ts'; import { habit, habits, speak, speaks } from '../parts/ride/habits.ts'; import { recorder } from '../parts/ride/here.ts';
import { usePlanned } from '../parts/ride/planned.ts'; import { useToday } from '../parts/ride/reads.ts'; import { useFar, useSteps } from '../parts/ride/riding.tsx';
import type { Now } from '../parts/ride/runner.ts'; import { SPORTS, clock, clockSaid, cutSaid, farName, figure, lapSaid, lostSaid, missedSaid, oneOf, restsSaid, waitedSaid, went } from '../parts/ride/say.ts';
import { NOT_HURT, NOT_ILL, poorly, stopped } from '../parts/fit/stopped.ts'; import { saving } from '../parts/rides.ts'; import { cap, dayAt, dayName, timeAt } from '../parts/words.ts';
import { minutesLeft } from '../screens/fitness/routes/follow-say.ts'; import { back, findBack, follow, followed, how, leaveBack, readHow, setHow, told as toldWay } from '../screens/fitness/routes/followed.ts'; import { CARE, finish, useRouteWay } from '../screens/fitness/routes/following.tsx';
import { useAstra, useFitnessHome } from '../screens/fitness/reads.ts';
import { ask, plainly, type TrainerNow } from '../native.ts';
import { deep14, insides, useScene } from './here.ts'; import { SHARES, besides, insideOf, spanOf, trainerRows, trainerSign } from './inside-paper.ts'; import type { Does, Maker, MakerProps } from './made.ts';
import type { Act, RideShown } from './paper.ts';
import { bitsOf, fig, goingOf, hillsOf, lapsShown, routeCells, sensorRows, signsOf, theirs, type Beat, type Near } from './record-paper.ts';
import Older from './older-page.tsx';
import { Not, sheet, usePaper } from './wires.tsx';
import { SheetIs } from '../parts/sheet-is.tsx';

type Say = MakerProps['say']; type Note = RideShown['note'];
const ICON = { ride: 'bike', run: 'run', walk: 'walk' } as Record<string, string>, SETTINGS: Act = { id: 'settings', label: 'Open Settings' }, openSettings = () => { void ask('settings', {}).catch(() => {}); };
/** What couldn't be done just now, over whatever else there is to say. */
const refused = (e: CallFailed | null): Note => e ? { text: e.message, bad: true, ...(e.field === 'settings' ? { acts: [SETTINGS] } : {}) } : undefined;
/** Handed over, with what's the same however it stands. */
function useShown(say: Say, title: string, ride: RideShown | undefined, does: Does, over = false): void { const scene = useScene('ridge'); usePaper(say, ride && { title, look: over ? 'full' : 'plain', ...(over && scene ? { scene } : {}), parts: [{ k: 'ride', id: 'ride', ...ride }] }, { leave, settings: openSettings, ...does }); }
/** Drawn again only when there's something new of it to draw. */
const useWay = (way: RouteWay | null | undefined) => useMemo(() => way ? keepable(simpler(way.line, 3), 60_000) : undefined, [way]);

/* ---- sensors ---- */
/** Theirs are looked for and joined for as long as this is open, with nothing pressed: the app does it, and it's asked how that's going. One that's never been used here is only offered. `also`: a trainer, which is added from the same place, and is shown once where it's a power meter too. */
function useSensors(on: boolean, every: number, also?: Training) {
  const [near, set] = useState<Near | null>(null), [adding, add] = useState(false), [busy, be] = useState(''), had = useRef(new Set<string>()), here = useRef(true), doing = useDoing();
  const hear = (n: Near) => { if (!here.current) return; for (const s of n.sensors) if (s.mine && s.state === 'on') had.current.add(s.id); set(n); }, look = async () => { if (document.visibilityState === 'visible') await ask('ride.sensors', { how: 'near' }).then(hear, () => {}); };
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => { if (!on) return; void look(); const t = setInterval(() => { void look(); }, every); return () => clearInterval(t); }, [on, every]);
  // (this is what has iOS ask about Bluetooth, the first time, so it's only ever by hand)
  useEffect(() => { if (!adding) return; let go = true; const end = Date.now() + 30e3; void (async () => { while (go && Date.now() < end) { const r = await doing.run(() => plainly(ask('ride.sensors', { how: 'find' }))); if (!go) return; await Promise.all([look(), also?.find()]); if (!go) return; if (!r.ok) break; await new Promise((ok) => setTimeout(ok, 300)); } if (go) add(false); })(); return () => { go = false; }; }, [adding]);
  const change = (how: 'use' | 'forget') => (id: string) => { if (busy) return; be(id); void doing.run(() => plainly(ask('ride.sensors', { how, id }))).then(look).finally(() => { if (here.current) be(''); }); }, use = change('use'), forget = change('forget');
  const does: Does = { add: () => { add(true); }, ...Object.fromEntries((near?.sensors ?? []).flatMap((s) => [[`use:${s.id}`, () => use(s.id)], [`forget:${s.id}`, () => forget(s.id)]])) };
  const own = besides(near, also?.now ?? null), rows = sensorRows(own, { had: had.current, busy, adding });
  return { near: own, does: { ...does, ...also?.does }, error: doing.error ?? also?.error ?? null, rows: also?.rows.length ? { ...rows, sensors: [...also.rows, ...rows.sensors] } : rows, beats: theirs(own), /** only what's been heard from since this was opened: a meter on a bike that's out in the shed isn't waited for indoors */ heard: theirs(own && { ...own, sensors: own.sensors.filter((s) => s.state === 'on' || had.current.has(s.id)) }) };
}
type Training = ReturnType<typeof useTrainer>;
/** The trainer, for a ride indoors: the last of theirs is joined by itself as this is open. `riding`: the ride has it, so it's only said how it is. */
function useTrainer(on: boolean, every: number, riding = false) {
  const [now, set] = useState<TrainerNow | null>(null), [busy, be] = useState(''), here = useRef(true), doing = useDoing(), hear = (n: TrainerNow) => { if (here.current) set(n); }, look = async () => { if (document.visibilityState === 'visible') await ask('trainer', { how: 'near' }).then(hear, () => {}); };
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []); useEffect(() => { if (!on) { set(null); return; } void look(); const t = setInterval(() => { void look(); }, every); return () => clearInterval(t); }, [on, every]);
  const change = (how: 'use' | 'forget', id: string) => () => { if (busy) return; be(id); void doing.run(() => plainly(ask('trainer', { how, id }).then(hear))).then(look).finally(() => { if (here.current) be(''); }); }, all = on ? now : null;
  return { now: all, error: doing.error, rows: trainerRows(all, busy, riding), find: async () => { if (on && !riding) await ask('trainer', { how: 'find' }).then(hear, () => {}); }, does: Object.fromEntries((riding ? [] : all?.found ?? []).flatMap(({ id }) => [[`trainer:use:${id}`, change('use', id)], [`trainer:forget:${id}`, change('forget', id)]])) as Does };
}
/** One of theirs that's dropped out, or is back, said once at the top. */
function useDropped(near: Near | null): string {
  const was = useRef(new Map<string, boolean>()), [said, say] = useState(''); useEffect(() => { for (const s of near?.sensors ?? []) if (s.mine) { const on = s.state === 'on', before = was.current.get(s.id); if (before !== undefined && before !== on) { const it = s.gives.includes('hr') ? 'Heart rate' : s.gives.includes('pwr') ? 'Power meter' : 'Cadence'; say(on ? `${it} is back` : `${it} lost, finding it`); } if (on || before !== undefined) was.current.set(s.id, on); } }, [near]);
  useEffect(() => { if (!said) return; const t = setTimeout(() => say(''), 5000); return () => clearTimeout(t); }, [said]); return said;
}

/* ---- which it is ---- */
interface Over { id: string; started: number; one: string; metres: number; ms: number }
const Recording: Maker = (p) => {
  const { say, query, shows } = p, now = recorder.now.value, done = recorder.done.value, other = recorder.other.value, home = useFitnessHome(), [ready, set] = useState(false), [review, hold] = useState<Review | null>(null), [leaving, leaves] = useState<Now | null>(null), [over, end] = useState<Over | null>(null), shown = review ?? done;
  useEffect(() => { let on = true; void recorder.look().finally(() => { if (on) set(true); }); return () => { on = false; }; }, []); useEffect(() => { if (now) end(null); }, [now?.id]);
  // (once it's saved the recorder has nothing of it, so what's on the page is held until there's something to put there)
  const save = async (of: Review, said: Said) => { hold(of); try { const id = await recorder.save(said); end({ id, started: of.ride.started, one: oneOf(of.ride.sport), metres: of.of.metres, ms: of.of.now().ms }); } finally { hold(null); } };
  /** On in Astra, from where they've got to. What's done is a ride of its own, kept first: if that fails they're still here, with nothing lost. */
  const astra = async () => {
    const v = recorder.now.peek(); if (!v || leaving) return; leaves({ ...v, state: 'finished' });
    try { await recorder.finish(); if (!recorder.done.peek()) return leaves(null); await recorder.save({}); go(v.session && v.step ? `/astra/ride?session=${encodeURIComponent(v.session)}&from=${Math.floor(v.ms / 1000)}` : '/astra/ride', { replace: true }); } catch (e) { leaves(null); pass((e as CallFailed).message); }
  };
  if (leaving) return <On key={leaving.id} say={say} v={leaving} shows={shows} astra={astra} />; if (over) return <Kept say={say} of={over} />; if (shown) return <Finished key={shown.ride.id} say={say} of={shown} onSave={(x) => save(shown, x)} />;
  if (now) return now.cut !== undefined ? <Cut say={say} v={now} /> : <On key={now.id} say={say} v={now} shows={shows} astra={astra} />;
  // (with none of theirs it's as every other page of Fitness is, and run.tsx leaves it to this one to say so)
  if (deep14() && home.is === 'older' && !other && me.value) return ready ? <Older {...p} /> : <Not say={say} wait />;
  // (anything else there is of one, and a Fitness that isn't here yet, is the web's own page to tell them of)
  return other || !me.value || home.is && home.is !== 'here' ? <Not say={say} wait={false} /> : ready && home.is ? <Ready say={say} query={query} shows={shows} /> : <Not say={say} wait={!home.error} />;
};
export default Recording;

/* ---- before it starts ---- */
function Ready({ say, query, shows }: { say: Say; query: Record<string, string>; shows: boolean }) {
  const own = insides(), p = usePlanned(query, own), { today, sport, workout, session, its, gone, size, steps, suggested, route, way, noWay, waiting, indoor, unsure, can } = p, doing = useDoing(), inside = own && indoor && sport === 'ride', trainer = useTrainer(shows && !can?.old && inside, 1000), sensors = useSensors(shows && !can?.old, 1000, trainer), place = recorder.place.value, one = oneOf(sport), /* (nothing of a map until it's known that it's for outdoors) */ plain = indoor || unsure, line = useWay(way), fit = useRoute('fitness.get', {}, { fresh: 36e5 }).data, pace = fit?.pace, off = fit?.today.off ?? null, astra = useAstra() === 'here';
  // (ill or hurt, a hard one isn't started from here, whether it's planned or was only picked)
  const it = workout && (p.plan.workout ?? its), not = inside && it && stopped(off, it) ? off!.kind === 'hurt' ? NOT_HURT : NOT_ILL : null;
  const minutes = useMemo(() => { if (!way) return null; const n = minutesLeft(begin(way), way, { ms: 0, metres: 0, up: 0 }, sport, pace); return Number.isFinite(n) && n > 0 ? Math.round(n / 5) * 5 || 5 : null; }, [way, sport, pace]);
  const note: Note = refused(doing.error ?? sensors.error) ?? (not ? { text: not, acts: [{ id: 'justGo', label: 'Just ride easy' }] } : can?.old ? { text: can.old, bad: true } : !plain && place.is === 'blocked' ? { text: 'Location is off for InFlite, so there’d be no distance. Allow it in Settings, under InFlite.', bad: true, acts: [SETTINGS] } : can?.room === 'full' ? { text: 'This phone is nearly full. Make some room before a long one.' } : can?.room === 'forgets' ? { text: `This window forgets everything when it’s closed. Save your ${one} before you close it.` } : undefined);
  const ride: RideShown = { state: 'ready', one, sports: { on: sport, items: SPORTS.map(({ value, label }) => ({ id: value, label, glyph: ICON[value] ?? 'bike' })) }, ...(note ? { note } : {}), ...(plain ? {} : { land: line ? { way: line } : {} }),
    ...(way?.heights && !plain ? { hills: hillsOf({ heights: way.heights, far: way.distance, along: 0, sport, moving: false }) } : {}),
    ...(plain ? {} : { route: { title: way?.title ?? (route && !noWay ? waiting ? 'Finding your route' : 'Your route' : 'No route'), ...(way ? { cells: routeCells(way.distance, way.climb, minutes) } : { detail: route && !noWay && !waiting ? 'It needs a connection the first time' : noWay ? 'That one’s gone' : 'Go where you like' }), press: 'pick:route' } }),
    ...(sport === 'walk' ? {} : { plan: { title: workout?.name ?? (session ? p.asked.error ? 'Your session' : 'Finding your session' : 'No session'), detail: workout ? `${its ? its.day === today.day ? 'Today’s session' : 'From your plan' : 'A workout'}, ${size}` : session && p.asked.error ? 'What to do in it needs a connection' : gone ? 'That one’s gone' : suggested ? `Today’s is ${suggested.workout.name}` : 'Just go', press: 'pick:plan', bits: workout && steps && steps.length > 1 ? bitsOf(steps, today.ftp) : [] } }),
    ...(inside && astra && online.value && !not ? { tv: TV } : {}), signs: [...trainerSign(trainer.now), ...signsOf(place, plain, sensors.near)], acts: not ? [] : [{ id: 'start', label: doing.busy ? 'Starting' : 'Start', glyph: 'play', kind: 'go', off: !!doing.busy || unsure }], ...(doing.busy ? { busy: true as const } : {}),
    more: { ...sensors.rows, laps: [], turns: [{ id: 'aloud', label: 'Aloud', glyph: 'sound', on: habits.value.aloud }, { id: 'climbs', label: 'Climbs', glyph: 'mountain', on: habits.value.climbs }, { id: 'indoor', label: 'Indoors', glyph: 'home', on: indoor }] } };
  useShown(say, 'Record', ride, { ...sensors.does, start: () => { if (!not && !unsure) void doing.run(() => p.start({ easier: inside && poorly(off) })); }, justGo: () => { p.inside(true); p.follow({}); }, tv: () => go(session ? `/astra/ride?session=${encodeURIComponent(session)}` : '/astra'), sport: (v) => { const to = SPORTS.find((s) => s.value === v)?.value; if (to) p.be(to); }, aloud, climbs, indoor: () => p.inside(!indoor),
    'pick:plan': () => sheet((shut) => <PickPlan sport={sport as 'ride' | 'run'} sessions={today.sessions.filter((s) => s.sport === sport)} day={today.day} now={p.plan} onClose={shut} onPick={(x) => { p.follow(x); shut(); }} />), 'pick:route': () => sheet((shut) => <PickRoute now={route} onClose={shut} onPick={(id) => { p.go(id); shut(); }} />) }); return null;
}
/** One press among many on a button that's pressed again at once: it's only said that it didn't do anything. */
const wrong = (e: CallFailed) => pass(e.message);
/** It says something as it's turned on, so that they know how loud it is. */
const aloud = () => { const on = !habits.peek().aloud; habit({ aloud: on }); if (on) speak('InFlite will say it like this.'); }, climbs = () => habit({ climbs: !habits.peek().climbs });

/* ---- while it's on ---- */
/** Watts, steadied over about three seconds: one turn of the pedals isn't how hard they're working. */
function useSteady(v: Now): number | undefined { const last = useRef<{ at: number; w: number }[]>([]); const all = last.current; if (v.pwr === undefined) { all.length = 0; return undefined; } if (all.at(-1)?.at !== v.ms) all.push({ at: v.ms, w: v.pwr }); while (all.length > 1 && (v.ms - all[0]!.at > 2500 || all[0]!.at > v.ms)) all.shift(); return all.reduce((n, x) => n + x.w, 0) / all.length; }
/** metres: how often the way they've been is drawn again */
const EACH = 20, NONE = { ms: 0, metres: 0, up: 0 }, TV: Act = { id: 'tv', label: 'On the TV', glyph: 'tv' }, GOT: Act[] = [{ id: 'got', label: 'OK' }];
/** What there is to say of the trainer, and of a ride with nothing but the clock, which iOS doesn't keep going. `held`: it's held something in this ride. */
function trainerSaid(v: Now, held: boolean, bare: boolean, got: boolean): Note {
  const is = v.inside?.trainer; return !v.inside || v.state === 'finished' ? undefined : is === 'taken' ? { text: 'Your trainer’s been let go. Your ride goes on.', acts: [{ id: 'take', label: 'Hold it again' }] } : is === 'away' ? { text: 'Your trainer’s gone quiet. Finding it.' } : got ? undefined
    : is === 'cannot' ? { text: held ? 'Your trainer isn’t answering, so set it yourself.' : 'Your trainer can’t hold watts, so set it yourself.', acts: GOT } : bare && v.state === 'on' && v.ms > 5000 ? { text: 'Keep this open. With no sensor, your iPhone puts InFlite to sleep when it’s locked.', acts: GOT } : undefined;
}
/** Astra can't take over one that's going, so it's two rides, and that's asked first. */
const askAstra = (v: Now, yes: () => void) => sheet((shut) => <Sheet title="Go on in Astra?" onClose={shut} footer={<><Button onClick={shut}>Stay here</Button><Button kind="go" onClick={() => { shut(); yes(); }}>Go on in Astra</Button></>}><SheetIs a="q" /><Text>{`What you’ve done is saved as its own ride.${v.session && v.step ? ` Astra begins at ${v.step.is.name}.` : ''}`}</Text></Sheet>);
function On({ say, v, shows, astra }: { say: Say; v: Now; shows: boolean; astra: () => void }) {
  const steps = useSteps(v.id), { ftp } = useToday(), fit = useRoute('fitness.get', {}, { fresh: 36e5 }).data, { now, zone } = useNow(), doing = useDoing(), far = useFar(v), over = v.state === 'finished', paused = v.state !== 'on', one = oneOf(v.sport), page = v.where === 'page', inside = !!v.inside, trainer = useTrainer(shows && !over && inside && insides(), 2000, true), sensors = useSensors(shows && !over, paused ? 1000 : 2000, trainer), onTv = useAstra() === 'here' && online.value, held = useRef(false), [got, gets] = useState(false), dropped = useDropped(sensors.near), watts = useSteady(v);
  const [lap, lapped] = useState(''), [told, tell] = useState(''), [later, notNow] = useState(false), power = v.battery ?? 1, dim = recorder.sparing.value && !paused && !inside, spare = () => { recorder.sparing.value = true; };
  // (what's said aloud is the app's, or ../parts/ride/habits.ts's: this is the same for whoever has the page read to them)
  useEffect(() => recorder.hear(({ is, words }) => { if (is === 'lap') { const l = recorder.now.peek()?.laps ?? []; if (l.length) { const said = lapSaid(l.at(-1)!, l.length, v.sport); lapped(said); tell(said); } } else if (is !== 'far' && is !== 'mile') tell(words); }), [v.sport]);
  useEffect(() => { if (!lap) return; const t = setTimeout(() => lapped(''), 5000); return () => clearTimeout(t); }, [lap]); useEffect(() => { if (far) tell(far); }, [far]); useEffect(() => { if (toldWay.value) tell(toldWay.value); }, [toldWay.value]);
  useEffect(() => { if (v.held > 0 || power <= .05) recorder.sparing.value = false; }, [v.held > 0, power <= .05]);
  /* indoors: each part's said as it comes, and the line's drawn again as often as more of it's brought here */
  if (v.inside?.aim !== undefined) held.current = true; useEffect(() => { if (inside && v.state === 'on') tell(v.step ? `${v.step.is.name}${v.step.target ? `, ${v.step.target}` : ''}` : steps.length ? 'Done. Ride on or finish' : ''); }, [v.step?.n, steps.length > 0]);
  const span = spanOf(steps, v.ms), drawn = useMemo(() => inside ? recorder.watts(Math.max(1, Math.min(SHARES, Math.floor(span / 5))), span) : undefined, [inside, steps, Math.floor(v.ms / 5000)]);
  /* the way */
  const { way, gone, waiting } = useRouteWay(v.indoor ? undefined : v.route), h = how.value, line = useWay(way), fixes = recorder.fixes; useEffect(() => { void readHow(); }, [h === null]); useLayoutEffect(() => { if (v.route && way) follow(v.id, v.route, way, fixes); }, [v.id, v.route, way]);
  const f = followed.value, mine = f?.way === way ? f : null, fresh = useMemo(() => way && begin(way), [way]), s = mine?.state ?? fresh, b = back.value, found = b?.is === 'way' ? b : null, off = s?.on === 'off', all = v.indoor ? [] : fixes.value, z = all.at(-1), a = all.at(-4), lost = !s || s.on === 'off' || s.on === 'before';
  const been = useMemo(() => v.indoor || !lost || all.length < 2 ? undefined : keepable(simpler(all.map((x): [number, number] => [x.lat, x.lon]), 4), 40_000), [Math.floor(v.metres / EACH), lost, all.length > 1]), ways = useMemo(() => found && encode(simpler(found.way.line, 3)), [found?.way]), hills = useMemo(() => s || v.indoor ? null : recorder.heights({ ride: 6000, run: 2000 }[v.sport as 'ride'] ?? 1500, 120), [!s, Math.floor(v.metres / 50)]);
  const course = z && a && (z.speed ?? 0) > 1 ? bearing([a.lat, a.lon], [z.lat, z.lon]) : s?.mind.facing ?? undefined, by = s && way && s.on !== 'done' && z ? finish(now, minutesLeft(s, way, mine?.so ?? NONE, v.sport, fit?.pace), zone) : null, place = recorder.place.value, waited = recorder.waited.value, missed = recorder.missed.value;
  /* one thing at a time, the worst first */
  const note: Note = refused(doing.error ?? sensors.error) ?? (recorder.stuck.value ? { text: recorder.stuck.value, bad: true, acts: [{ id: 'look', label: 'Try again' }] }
    : v.held > 0 ? page ? { text: `InFlite can’t save this ${one} to the phone. It’s held while InFlite’s open, and tried again every few seconds.${online.value ? '' : ' With a connection you can send it instead.'}`, bad: true, ...(online.value ? { acts: [{ id: 'send', label: 'Send it now' }] } : {}) } : { text: `This phone has no room to keep your ${one}. The app’s holding it: make some room, and leave InFlite open.`, bad: true }
      : waited !== null ? { text: waitedSaid(waited, v.indoor), acts: [{ id: 'read', label: 'OK' }] } : missed !== null ? { text: missedSaid(missed, v.sport), acts: [{ id: 'read', label: 'OK' }] }
        : trainerSaid(v, held.current, v.hr === undefined && v.pwr === undefined && v.cad === undefined && !sensors.heard.length && v.inside?.trainer === 'none', got) ?? (power <= .05 ? { text: 'Finish soon. Everything so far is safe.', bad: true, ...(dim || paused || inside ? {} : { acts: [{ id: 'spare', label: 'Save power' }] }) } : power <= .2 && !later && !paused ? { text: `Battery at ${Math.round(power * 100)}%. Save power?`, acts: [{ id: 'later', label: 'Not now' }, ...(inside ? [] : [{ id: 'spare', label: 'Save power' }])] }
          : recorder.sleepy.value ? { text: 'This screen may turn off.', acts: [{ id: 'awake', label: 'Keep it awake' }] } : page && !v.indoor && !paused && place.is === 'blocked' ? { text: 'InFlite can’t see where you are, so there’s no distance. Allow it in Settings.', bad: true, acts: [SETTINGS] }
            : v.rests ? { text: restsSaid(v) } : v.route && !v.indoor && !way && !waiting ? later ? undefined : { text: gone ? 'That route’s gone. Your recording goes on.' : online.value ? 'The route didn’t come. Your recording goes on.' : 'The route isn’t on this phone. It comes when there’s a connection.', acts: [{ id: 'later', label: 'OK' }] }
              : way && h && !h.knows ? { text: CARE, acts: [{ id: 'knows', label: 'OK' }] }
                : off && !paused && b?.is === 'busy' ? { text: b.waking ? 'The planner’s waking up. It takes a few seconds.' : 'Finding a way back.', acts: [{ id: 'unback', label: 'Stop looking' }] } : off && !paused && !found ? { text: b?.is === 'no' ? b.said : online.value ? 'You’ve left the route.' : 'You’ve left the route. Finding a way back needs a connection.', ...(online.value ? { acts: [{ id: 'back', label: b?.is === 'no' ? 'Try again' : 'Find a way back' }] } : {}) } : undefined));
  const beats: Beat[] = page ? [...new Set([...recorder.sensors.all.value.map((x) => x.kind as Beat), ...sensors.beats])] : sensors.beats;
  const shown = goingOf({ v, steps, ftp, zones: fit?.zones ?? null, beats, state: s, back: found && { metres: Math.max(0, found.joins - found.state.along), state: found.state }, watts, been: hills, climbs: habits.value.climbs, by, lap: paused ? '' : lap, passing: paused ? '' : dropped, dim });
  const in_ = inside ? insideOf({ v, steps, ftp, watts, line: drawn, easier: poorly(fit?.today.off), beats: sensors.heard }) : undefined;
  const ride: RideShown = { ...shown, one, ...(in_ ? { inside: dropped && !paused ? { ...in_, title: dropped } : in_, ...(onTv && v.state === 'on' ? { tv: TV } : {}) } : {}), ...(told ? { told } : {}), ...(note ? { note } : {}), ...(v.indoor ? {} : { land: { ...(line ? { way: line, along: s && way ? Math.round(Math.min(1, s.along / way.distance) * 1e4) / 1e4 : 0 } : {}), ...(been ? { been } : {}), ...(ways ? { back: ways } : {}), ...(z ? { me: { at: [z.lat, z.lon], near: Math.round(z.near), ...(course === undefined ? {} : { course: Math.round(course) }) } } : {}), ...(h?.north ? { north: true as const } : {}) } }),
    acts: over ? [{ id: 'finish', label: 'Finishing', off: true }] : paused ? [{ id: 'finish', label: doing.busy === 'finish' ? 'Finishing' : 'Finish', off: !!doing.busy }, { id: 'carryOn', label: 'Carry on', glyph: 'play', kind: 'go', off: !!doing.busy }] : [...(inside ? [] : [{ id: 'lap', label: 'Lap', glyph: 'lap' }]), { id: 'pause', label: 'Pause', glyph: 'pause', kind: 'go' }], ...(over || doing.busy === 'finish' ? { busy: true as const } : {}),
    more: { ...sensors.rows, laps: lapsShown(v.laps, v.sport), turns: [...(page && speaks ? [{ id: 'aloud', label: 'Aloud', glyph: 'sound', on: habits.value.aloud }] : []), ...(inside ? [] : [{ id: 'spare', label: 'Save power', glyph: 'battery', on: recorder.sparing.value }]), ...(way ? [{ id: 'sound', label: 'Off-route sound', glyph: 'route', on: !!h?.sound }, { id: 'climbs', label: 'Climbs', glyph: 'mountain', on: habits.value.climbs }] : []), ...(v.indoor ? [] : [{ id: 'north', label: 'North up', glyph: 'locate', on: !!h?.north }])] } };
  const press = (what: 'pause' | 'carryOn' | 'lap' | 'finish') => () => doing.run(() => recorder[what](), what);
  useShown(say, v.name, ride, { ...sensors.does, pause: press('pause'), carryOn: press('carryOn'), lap: press('lap'), finish: press('finish'), easier: () => recorder.turn('easier').catch(wrong), harder: () => recorder.turn('harder').catch(wrong), take: () => doing.run(() => recorder.turn('take'), 'take'), got: () => gets(true), tv: () => askAstra(v, astra), aloud, climbs, spare: () => { if (recorder.sparing.peek()) { recorder.sparing.value = false; notNow(true); } else spare(); }, wake: () => { recorder.sparing.value = false; notNow(true); }, later: () => notNow(true), look: () => recorder.look(), read: () => { recorder.waited.value = recorder.missed.value = null; }, awake: () => recorder.awake(),
    send: () => doing.run(async () => { await recorder.send(); pass('Everything so far is in InFlite.'); }), knows: () => setHow({ knows: true }), sound: () => setHow({ sound: !how.peek()?.sound }), north: () => setHow({ north: !how.peek()?.north }), back: () => { void findBack(); }, unback: leaveBack }); return null;
}

/* ---- once it's over ---- */
/** It stopped, and nobody asked it to. What happens next is theirs to say. */
function Cut({ say, v }: { say: Say; v: Now }) {
  const doing = useDoing(), { now, zone } = useNow(), one = oneOf(v.sport), late = v.late ?? false, line = useMemo(() => drawnLine(v.indoor ? [] : recorder.fixes.peek()), [v.id, v.metres]), far = went(v.metres), bad = refused(doing.error);
  useShown(say, `Your ${one} is safe`, { state: 'cut', one, title: `Your ${one} is safe`, says: `${cutSaid(v, now, zone)} ${late ? 'That’s more than a day ago, so it can’t be carried on with.' : 'If you carry on, the time since then counts as stopped, and no distance is added for it.'}`, ...(bad ? { note: bad } : {}), ...(line ? { drawn: line } : {}), main: fig(far ? 'distance' : 'time', v), cells: far ? [fig('time', v), ...(v.indoor ? [] : [fig('climb', v)])] : [],
    acts: [{ id: 'finish', label: doing.busy === 'finish' ? 'Finishing' : 'Finish and save', off: !!doing.busy, ...(late ? { kind: 'go' as const } : {}) }, ...(late ? [] : [{ id: 'carryOn', label: 'Carry on', glyph: 'play', kind: 'go' as const, off: !!doing.busy }])] }, { finish: () => doing.run(() => recorder.finish(), 'finish'), carryOn: () => doing.run(() => recorder.carryOn(), 'on') }, true); return null;
}
const drawnLine = (fixes: readonly { lat: number; lon: number }[]): string | undefined => fixes.length < 2 ? undefined : keepable(simpler(fixes.map((f): [number, number] => [f.lat, f.lon]), 6), 24_000);
/** A few words for each of the ten, so that the one they're on says something. */
export const FELT = ['Barely moved', 'Very easy', 'Easy', 'Easy, but honest', 'Steady', 'A little hard', 'Hard, but good', 'Very hard', 'Nearly everything', 'All I had'];
/** As it is by now, for the sheet that's over it. */
const after = signal<AfterIt | null>(null);
function Finished({ say, of, onSave }: { say: Say; of: Review; onSave: (said: Said) => Promise<void> }) {
  const a = useAfter(of, onSave, () => go('/fitness', { replace: true })), { ride, one, v } = a, sending = useDoing(), line = useMemo(() => drawnLine(ride.indoor ? [] : a.it.fixes), [a.it]), bike = a.gear.find((g) => g.id === a.bike); useLayoutEffect(() => { after.value = a; }); useEffect(() => () => { after.value = null; }, []);
  const more = () => sheet((shut) => <AfterMore now={after} onClose={shut} />), bad = refused(a.doing.error ?? sending.error), note: Note = bad ?? (recorder.held.value > 0 ? { text: `InFlite can’t save this ${one} to the phone. It’s held while InFlite’s open.${online.value ? '' : ' With a connection you can send it instead.'}`, bad: true, ...(online.value ? { acts: [{ id: 'send', label: 'Send it now' }] } : {}) } : a.short ? { text: 'That was very short. Keep it?', acts: [{ id: 'edit', label: 'Throw it away' }] } : went(a.lost.metres) && !a.join ? { text: `${lostSaid(a.lost)}.`.replace(/\.\.$/, '.'), acts: [{ id: 'join', label: 'Join with straight lines' }] } : undefined);
  const cells = [...(v.ms - v.moving > 5000 || a.far ? [fig('moving', v)] : []), ...(a.far ? [fig('average', v), { ...fig('climb', v), unit: `${figure('climb', v).unit}` }] : [])];
  useShown(say, `Your ${one}`, { state: 'finished', one, title: a.name.trim() || ride.name, says: `${dayName(a.day, dayAt(a.zone, a.now))} at ${timeAt(a.zone, ride.started)}${bike ? `, ${ride.sport === 'ride' ? 'on' : 'in'} ${bike.name}` : ''}`, ...(note ? { note } : {}), ...(line ? { drawn: line } : {}), main: fig(a.far ? 'distance' : 'time', v), cells, ...(a.guess ? { detail: 'Some of it in straight lines' } : {}), felt: { on: a.effort, words: FELT },
    acts: [{ id: 'edit', label: 'Name, notes and more', glyph: 'more' }, { id: 'save', label: a.doing.busy === 'save' ? 'Saving' : 'Save', kind: 'go', off: a.busy }], ...(a.busy ? { busy: true as const } : {}) }, { edit: more, save: () => { if (!a.busy) a.save(); }, felt: (x) => { const n = Number(x); if (Number.isInteger(n) && n >= 1 && n <= 10) a.setEffort(n); }, join: () => a.straight(true), send: () => sending.run(async () => { await recorder.send(a.said); a.onGone(); }) }, true); return null;
}
/** It's this phone's to send now, whatever they do. With a connection it opens as soon as it's there. */
function Kept({ say, of }: { say: Say; of: Over }) {
  const mine = saving.value.find((s) => s.start === of.started), [slow, set] = useState(false), up = online.value, why = mine?.say, far = went(of.metres); useEffect(() => { const t = setTimeout(() => set(true), 8000); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!mine && up) { pass('Saved'); go(`/fitness/activities/${encodeURIComponent(of.id)}`, { replace: true }); } }, [!mine, up]);
  useShown(say, 'Saved', { state: 'kept', one: of.one, title: why ? `Your ${of.one} is still only here` : up && !slow ? `Saving your ${of.one}` : 'Saved on this phone', says: why ?? (!up ? 'It goes to InFlite when there’s a connection.' : slow ? 'It’s on its way to InFlite, and goes by itself. You can leave this.' : 'Sending it to InFlite.'), detail: `${far ? `${farName(of.metres)}, ` : ''}${far ? clock(of.ms) : cap(clockSaid(of.ms))}`, acts: [{ id: 'done', label: 'Done', kind: 'go' }] }, { done: () => go('/fitness') }, true); return null;
}
