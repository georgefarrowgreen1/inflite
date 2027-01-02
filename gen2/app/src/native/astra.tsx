// Astra, for the app to draw. /astra asks for what the web's own page does (../screens/astra/home.tsx) and does the same things with it, and joins their trainer and strap by the
// app. /astra/ride is the web's own screen, as the ride's drawn there, but for while that's on the TV: then the app has the ride's controls, from the ride itself (going.ts).
import { useEffect, useRef, useState } from 'preact/hooks';
import { effect, signal } from '@preact/signals';
import { frame, refused, type Command, type Frame } from '@inflite/astra/rules/pair.js';
import { journeyStages } from '@inflite/astra/rules/book.js';
import { canDraw, say as pass } from '@inflite/ui';
import { call, failed, load, me, newId, online, useRoute } from '../data.ts';
import { ask, hello, plainly, trainer, tv } from '../native.ts';
import { useNow } from '../parts/now.ts';
import type { Joined, Role } from '../parts/ride/trainer.ts';
import { cap, count, dayAt, dayShort, distance, height, lengthName, timeAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { forget, joinedOf, joins, near } from '../screens/astra/by-app.tsx';
import { courseOf } from '../screens/astra/courses.ts';
import { stageOf, whenShort } from '../screens/astra/event-words.ts';
import { files } from '../screens/astra/files.ts';
import { going, shared, wanted } from '../screens/astra/going.ts';
import { filesHere, own, saveAsItIs, seenMoved, throwAway, useHere } from '../screens/astra/here.ts';
import { STARTERS, TOURS, nameOf, passed, rideOn, soonOf, useRiding, whereOf } from '../screens/astra/home.tsx';
import { laps, type PhoneSide } from '../screens/astra/phone-say.ts';
import { ONLY_HERE, useWaiting, waitsSaid } from '../screens/astra/waits.ts';
import { TRACE, WORLD, asHeard, frontPaper, hearing, ridePaper, wayAsked, wayId, type Door, type Front, type HeardOf, type Kit } from './astra-paper.ts';
import { useGap, type Gap } from './astra-first.tsx';
import { RidePage } from './ride-page.tsx';
import { asksMore, deep14, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import type { Row } from './paper.ts';
import { tried, usePaper, useShellSaid } from './wires.tsx';

/* ---- the picture of its world ---- */
let sent = '';
/** Larger than a face, as it's the whole of what's behind a page, and as good as it can be in what the app takes. */
async function sendWorld(account: string, src: string): Promise<void> {
  if (sent === account) return; sent = account;
  try {
    const all = await createImageBitmap(await (await fetch(src)).blob()), w = Math.min(all.width, all.height * .68), k = Math.min(1, 960 / all.height), c = new OffscreenCanvas(Math.round(w * k), Math.round(all.height * k)); c.getContext('2d')!.drawImage(all, (all.width - w) / 2, 0, w, all.height, 0, 0, c.width, c.height); all.close();
    for (const quality of [.8, .65, .5, .35]) { const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer()); if (b.length > 148_000) continue; let text = ''; for (let i = 0; i < b.length; i += 8192) text += String.fromCharCode(...b.subarray(i, i + 8192)); await ask('native.pic', { key: WORLD, jpeg: btoa(text) }); return; }
  } catch { sent = ''; }
}
const useWorld = () => { const who = me.value?.account, src = files?.coast; useEffect(() => { if (who && src) void sendWorld(who, src); }, [who, src]); };

/* ---- the ride ---- */
/** As often as the figures on it are read. */
const BEAT = 400;
/** How long the engine counts before a ride beside a friend, in seconds, and how long it may take to have stopped before it's finished. */
const COUNTS = 5, STOPS = 2500;
function Riding({ say }: Pick<MakerProps, 'say'>) {
  const g = going.value, phase = g?.phase.value, on = tv.value.on && !!g, [roads, set] = useState<PhoneSide | null>(null), last = useRef<{ f: Frame; at: number } | null>(null), asked = useRef<{ id: string; at: number } | null>(null), [lap] = useState(laps), [, beat] = useState(0), isNew = whole(), trace = useRef<(number | null)[]>([]), from = useRef(0), fit = useRoute('fitness.get', isNew && on ? {} : null, { fresh: 60e3 });
  useWorld(); useEffect(() => { last.current = null; trace.current = []; from.current = 0; }, [g]);
  if (phase !== 'countdown') from.current = 0; else if (!from.current) from.current = Date.now();
  useEffect(() => { if (!on || roads) return; let here = true; const at = files?.phone; if (at) void load.quietly(() => import(at) as Promise<PhoneSide>).then((x) => { if (here) set(x); }, () => {}); return () => { here = false; }; }, [on]);
  const read = () => { let f: Frame | null = null; try { f = frame(shared.peek()?.read()); } catch { /* between two moments of the ride: the next will do */ } if (f) { last.current = { f, at: Date.now() }; lap.hear(f, 0); } };
  useEffect(() => { if (!on) return; const t = setInterval(() => { read(); if (going.peek()?.phase.peek() === 'recording') trace.current = [...trace.current, last.current?.f.pwr ?? null].slice(-TRACE); beat((n) => n + 1); }, BEAT); return () => clearInterval(t); }, [on]);
  const now = () => { read(); beat((n) => n + 1); };
  const tell = (c: Command, done?: () => string): boolean | void => { read(); const l = last.current, no = refused(c, l?.f ?? null, l ? Date.now() - l.at : Infinity); if (no) return void pass(no); let did = false; try { did = !!shared.peek()?.receive(c); } catch { /* it can't be done now */ } if (!did) return void pass('Your ride couldn’t do that just now.'); if (done) pass(done()); now(); return true; };
  const j = last.current && roads ? roads.junction(last.current.f) : null; if (asked.current && (Date.now() - asked.current.at > 3000 || j && wayId(j, j.pick) === asked.current.id)) asked.current = null;
  const does: Does = {
    pause: () => tell({ kind: 'pause' }), lap: () => tell({ kind: 'lap' }, () => lap.done()), resume: () => { if (!g?.resume()) pass('Your ride couldn’t go on just now. Look at your trainer, then try again.'); now(); },
    // (it's finished and saved in their hand, so it comes back here by itself)
    // (the ride only finishes from being paused. From the new app's one hold it's both, and if it can't be it's left paused)
    finish: async () => { if (isNew && phase === 'recording') { if (!tell({ kind: 'pause' })) return; for (const until = Date.now() + STOPS; Date.now() < until && going.peek() === g; await new Promise((ok) => setTimeout(ok, 120))) if (g?.phase.peek() === 'finished' || g?.finish()) return now(); if (going.peek() !== g) return; } if (!g?.finish()) pass('Your ride couldn’t be finished just now. Try again.'); now(); }, here: () => { wanted.value = false; },
  };
  // (what's pressed is asked of the junction they're at when it's pressed, and not of the one it was drawn for)
  for (const w of j?.ways ?? []) { const id = wayId(j!, w.pick); does[id] = () => { read(); const f = last.current?.f, a = f && roads ? wayAsked(id, f, roads.junction(f)) : null; if (!a) return void pass('You’re past that junction.'); asked.current = { id, at: Date.now() }; tell(a.command, () => a.said); }; }
  const paper = on && phase ? ridePaper({ phase, frame: last.current?.f ?? null, roads, asked: asked.current?.id, ...(isNew ? { whole: true, trace: trace.current, ...(fit.data?.numbers.ftp ? { ftp: fit.data.numbers.ftp.value } : {}), ...(from.current ? { count: Math.max(1, Math.ceil(COUNTS - (Date.now() - from.current) / 1000)) } : {}) } : {}) }) : null; useEffect(() => { say(paper, does); }); return null;
}

/* ---- what they ride with ---- */
const theirs = signal<Kit['theirs']>({}), heard = signal<HeardOf | null>(null);
/** All that's said of it is heard here, as what's drawn may miss what comes between. */
effect(() => { const now = trainer.value, id = theirs.value.trainer?.id; heard.value = hearing(heard.peek(), now, id); });
function useKit(shows: boolean): { kit: Kit | null; does: Does } {
  const can = !!hello.value?.can.trainer, who = me.value?.account, [look, set] = useState<Kit['looking']>(null), [busy, join] = useState<string | null>(null), [n, again] = useState(0), role = look?.role, open = shows && can ? role : undefined;
  const mine = async () => (await own(who!)).mine, know = async () => { theirs.value = await joinedOf(await mine()); return theirs.value; };
  useEffect(() => { theirs.value = {}; if (!can || !who || !shows) return; let on = true, is = false; void (async () => {
    tv.value = await ask('tv', { on: tv.peek().on }).catch(() => tv.peek());
    // (only for someone who's chosen one: asking the app where it is asks them about Bluetooth, the first time)
    const it = await know(); for (let i = 0; on && i < 3 && (it.trainer || it.heart); i++) { const now = trainer.value = await ask('trainer', { how: 'find' }); if (!it.trainer || now.found.some((f) => f.id === it.trainer!.id && f.state !== 'away')) { is = true; break; } }
    if (on && !is) heard.value = null;
  })().catch(() => { if (on) heard.value = null; }); return () => { on = false; }; }, [can, who, shows]);
  useEffect(() => { if (!open) return; let on = true; void (async () => { while (on) { let found; try { found = await near(open); } catch (e) { if (on) set({ role: open, found: [], error: failed(e).message }); return; } if (!on) return; set({ role: open, found }); await new Promise((ok) => setTimeout(ok, 300)); } })(); return () => { on = false; }; }, [open, n]);
  if (!can || !who) return { kit: null, does: {} };
  const use = (r: Role, one: Joined) => async () => {
    if (busy) return; join(one.id); const did = await tried(async () => {
      const on = r === 'heart' ? (await plainly(ask('ride.sensors', { how: 'use', id: one.id }))).sensors.find((s) => s.id === one.id)?.state === 'on' : (trainer.value = await plainly(ask('trainer', { how: 'use', id: one.id }))).found.find((f) => f.id === one.id)?.state === 'on';
      await joins(await mine(), r, one); await know(); return on;
    }); join(null); if (!did.ok) return; set(null); if (!did.got) pass(`${one.name} is yours, but it didn’t answer. Turn it on, and it’ll join by itself when you ride.`);
  };
  const does: Does = { 'look:trainer': () => set(role === 'trainer' ? null : { role: 'trainer', found: [] }), 'look:heart': () => set(role === 'heart' ? null : { role: 'heart', found: [] }), 'look:again': () => { if (role) set({ role, found: [] }); again(n + 1); }, tv: (v) => { wanted.value = v === 'on'; } };
  for (const s of look?.found ?? []) does[`use:${s.id}`] = use(look!.role, { id: s.id, name: s.name });
  for (const r of ['trainer', 'heart'] as const) { const id = theirs.value[r]?.id; if (id) does[`forget:${r}:${id}`] = () => tried(async () => { await plainly(forget(await mine(), r, id)); await know(); }); }
  return { does, kit: { theirs: theirs.value, now: asHeard(trainer.value, heard.value), looking: look, busy, tv: { here: tv.value.here, wanted: wanted.value } } };
}

/* ---- the front page ---- */
const Front: Maker = ({ at, query, shows, say }) => {
  const here = useHere(), home = useRoute('astra.home', {}, { fresh: 60e3 }), next = useRoute('astra.next', {}, { keep: false, every: 60e3 }), fit = useRoute('fitness.get', {}, { fresh: 60e3 }), riding = useRiding(), last = useRoute('fitness.activities', { query: { sport: 'ride', limit: 40 } }, { fresh: 60e3 }), waiting = useWaiting(here?.paused), shell = useShellSaid(at);
  const isNew = deep14(), [later, leave] = useState(false), [look, seek] = useState(0);
  const { now, zone, today } = useNow(), off = !online.value, [ready, know] = useState<boolean | null>(null), [moved, tell] = useState<string | null>(null), [late, soon] = useState(false), [saving, save] = useState(false), taken = useRef<{ id: string; key: string } | null>(null), { kit, does } = useKit(shows); useWorld();
  useEffect(() => { let on = true; void filesHere().then((x) => { if (on) know(x); }, () => {}); return () => { on = false; }; }, [off, look]); useEffect(() => { const t = setTimeout(() => soon(true), 900); return () => clearTimeout(t); }, []);
  useEffect(() => { if (shows && here?.moved && !moved) { tell(here.moved); void seenMoved().catch(() => {}); } }, [here?.moved, shows]);
  // (what they're asked before a first ride, a garage that's two, and a device that can't are the web's own pages)
  // (an app that has a page for each of those has it from astra-first.tsx)
  const none = !isNew && (asksMore(query, ['next']) || !me.value || !files || !canDraw() || !!here && (here.fresh && !here.paused || !!here.asks || off && ready === false && !here.paused)), hold = !here || !here.paused && !late && !off && (next.waiting || fit.waiting) || off && ready === null;
  const gap: Gap = !isNew ? null : !files ? 'copy' : !canDraw() ? 'cannot' : here?.paused ? null : here?.asks && !later ? 'which' : off && ready === false ? 'away' : here?.fresh ? 'first' : null, front = none || hold ? null : frontPaper(made());
  const its = useGap(here || gap === 'copy' ? gap : null, { here, shell, rest: front?.parts.filter((p) => ['coming', 'year', 'rides'].includes(p.id)) ?? [], again: () => seek(look + 1), later: () => leave(true) });
  usePaper(say, none ? null : its.paper ?? (hold || gap ? undefined : front), its.paper ? its.does : does); return null;

  function made(): Front {
    const events = home.data?.events, account = me.value?.account, name = (s: { course: string } | { route: string | null; name: string }) => 'course' in s ? nameOf(s.course) : nameOf(s.route, s.name);
    const roads = here!.favourites.slice(0, 7), all = roads.length ? roads : STARTERS.map((route) => ({ route, dir: 1, name: '' })), year = here!.book.years?.[today.slice(0, 4)], away = (fit.data?.home ?? 'here') !== 'here', ids = new Set(waiting.map((s) => s.item));
    const tours = (Object.keys(TOURS) as (keyof typeof TOURS)[]).flatMap((id): Row[] => { const t = here!.book.journeys?.[id], i = t && !t.done ? journeyStages[id].indexOf(t.route ?? '') : -1; return i < 0 ? [] : [{ id: `tour:${id}`, title: TOURS[id], detail: `Stage ${i + 1} of ${journeyStages[id].length}`, glyph: 'flag', href: rideOn({ tour: id }) }]; });
    return {
      shell, kit, door: door(), notes: [moved, off && 'Riding on your own. Friends and events need a connection.', !!riding.data?.mine && 'You’re riding on another screen.', home.error && !home.data && !off && 'Couldn’t get your events.'],
      riding: off ? [] : riding.data?.riders.filter((r) => r.account !== account).map((r): Row => ({ id: `rider:${r.account}`, title: r.name, detail: r.place, face: { id: r.account, name: r.name }, acts: [...(r.watch ? [{ id: `watch:${r.account}`, label: 'Watch', href: rideOn({ watch: r.account }) }] : []), { id: `join:${r.account}`, label: 'Join', href: rideOn({ join: r.account }) }] })) ?? [],
      roads: { title: roads.length ? 'Favourites' : 'Routes to begin with', rows: all.map((f): Row => { const c = courseOf(f.route), called = nameOf(f.route, f.name); return { id: `road:${f.route}:${f.dir}`, title: f.dir === -1 ? `${called}, the other way` : called, ...(c && { detail: `${distance(c.metres)}, ${height(c.climb)} up` }), glyph: 'route', href: rideOn({ route: f.route, dir: f.dir }) }; }) },
      coming: off ? [] : events?.filter((e) => stageOf(e, now) !== 'over').slice(0, 3).map((e): Row => ({ id: `event:${e.id}`, title: e.title, detail: `${whereOf(e)}, ${count(e.riders, 'rider')}`, end: whenShort(e, now, zone), glyph: e.kind === 'group' ? 'people' : 'flag', href: `/astra/event/${e.id}` })) ?? [],
      year: { figures: year?.rides ? [{ label: 'distance this year', value: distance(year.metres) }, { label: 'climbed', value: height(year.ascent) }, { label: year.rides === 1 ? 'ride' : 'rides', value: year.rides.toLocaleString('en-GB') }] : [], tours },
      rides: [...waiting.map((s): Row => ({ id: `waits:${s.id}`, title: s.name, detail: `${cap(dayShort(dayAt(zone, s.start), today))}, ${lengthName(s.minutes)}. ${away ? ONLY_HERE : s.say ?? (off ? 'On this device until you’re connected' : 'On its way to Fitness')}`, glyph: 'bike' })), ...(last.data?.activities.filter((a) => a.from.includes('Astra') && !ids.has(a.id)).slice(0, 3) ?? []).map((a): Row => ({ id: `ride:${a.id}`, title: a.title, detail: [cap(dayShort(a.day, today)), lengthName(a.minutes), ...(a.distance ? [distance(a.distance)] : [])].join(', '), glyph: 'bike', href: `/fitness/activities/${a.id}` }))],
    };
    /** Whichever of these is true first, as the web's page has it. */
    function door(): Door {
      const p = here!.paused, l = here!.last;
      if (p) { does['paused:save'] = async () => { if (saving) return; save(true); const r = await tried(saveAsItIs); save(false); if (r.ok) pass(await waitsSaid()); }; does['paused:throw'] = () => tried(throwAway); return { title: 'You’ve a ride waiting', says: `${[p.name || name(p), lengthName(p.secs / 60), distance(p.metres)].join(', ')}${p.others ? `. ${cap(count(p.others, 'older one'))} ${p.others === 1 ? 'waits' : 'wait'} after it.` : ''}`, acts: [{ id: 'paused:throw', label: 'Throw it away', kind: 'danger', ...(saving && { off: true }), sure: { title: 'Throw it away?', detail: 'This ride is only on this device. Throw it away?', label: 'Throw away' } }, { id: 'paused:save', label: saving ? 'Saving it' : 'Save it as it is', ...(saving && { off: true }) }, { id: 'paused:go', label: 'Carry on', kind: 'go', href: '/astra/ride' }] }; }
      const n = off ? null : next.data?.next, e = off ? undefined : soonOf(events, now), s = fit.data?.today.day === today ? fit.data.today.session : null;
      if (n && !passed.value.includes(n.id) && Date.parse(n.until) > now) {
        does['next:not'] = () => { passed.value = [...passed.peek(), n.id]; };
        does['next:ride'] = async () => { if (taken.current?.id !== n.id) taken.current = { id: n.id, key: newId('key') }; const r = await tried(() => call('astra.next.take', { params: { id: n.id }, key: taken.current!.key })); if (!r.ok) return void next.refresh(); passed.value = [...passed.peek(), n.id]; go(rideOn({ route: r.got.route, dir: r.got.dir })); };
        return { title: 'From your phone', says: nameOf(n.route), acts: [{ id: 'next:not', label: 'Not now' }, { id: 'next:ride', label: 'Ride it', kind: 'go' }] };
      }
      if (e) { const t = Date.parse(e.starts), day = dayShort(dayAt(zone, t), today); return { title: `${e.title} ${t > now ? 'starts' : 'started'} at ${timeAt(zone, t)}${day === 'today' ? '' : ` ${day}`}`, says: `${count(e.riders, 'rider')}, ${whereOf(e)}`, acts: [...(t <= now ? [{ id: 'just', label: 'Just ride', href: '/astra/ride' }] : []), { id: 'event', label: t > now ? 'Get ready' : 'Ride it', kind: 'go', href: rideOn({ event: e.id }) }] }; }
      if (s?.sport === 'ride' && s.state === 'planned' && /-in$/.test(s.workout.id)) return { title: `Today: ${s.workout.name}`, says: lengthName(s.is.minutes), acts: [{ id: 'just', label: 'Just ride', href: '/astra/ride' }, { id: 'session', label: 'Ride it', kind: 'go', href: rideOn({ session: s.id }) }] };
      const c = l && courseOf(l.route); return l ? { title: nameOf(l.route, l.name), says: c ? `${distance(c.metres)}, ${c.climb < 5 ? 'flat' : `${height(c.climb)} up`}` : 'Ready to ride', acts: [{ id: 'choose', label: 'Choose a route', href: '/astra/ride' }, { id: 'ride', label: 'Ride', kind: 'go', href: '/astra/ride?quick=yes' }] } : { title: 'Ready to ride', acts: [{ id: 'ride', label: 'Ride', kind: 'go', href: '/astra/ride' }] };
    }
  }
};

const Astra: Maker = (p) => p.at === '/astra/ride' ? deep14() && !(tv.value.on && going.value) ? <RidePage {...p} /> : <Riding say={p.say} /> : <Front {...p} />;
export default Astra;
