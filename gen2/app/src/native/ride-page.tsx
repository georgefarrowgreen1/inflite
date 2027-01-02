// Before and after a ride in Astra, for an app that draws it itself (`can.native` 14): getting it ready, setting it up, one that's paused, and one that's done. What's there is the engine's own screen's (./ride-studio.ts), which
// is under this one all the while and is what's pressed. Its other sides (the garage, sensors, weather and sound, and what folds out on it) are read as pages of their own (reads.ts, run.tsx). During the ride there's none: it's the world that's seen.
import { useEffect, useReducer, useRef } from 'preact/hooks';
import { Row, Rows, Sheet, Stack, Text, say as pass } from '@inflite/ui';
import { afresh, useRoute } from '../data.ts';
import { ask, tv } from '../native.ts';
import { wanted } from '../screens/astra/going.ts';
import { CantOpen, leave, openFor } from '../screens/astra/host.ts';
import { opening } from '../screens/astra/opening.ts';
import { FEELS, feelSaid, finishedPaper, joiningPaper, opensPaper, pausedPaper, setUpPaper, throwPaper, waitsPaper, wrongPaper } from './deep-astra.ts';
import type { Does, MakerProps } from './made.ts';
import type { Page } from './page-bits.ts';
import { adopt, does as its, goBack, inner, isOurs, joining, lobby, openInner, readStudio, stageOf, studio, taken, type Studio } from './ride-studio.ts';
import { base64 } from './small.ts';
import { looking, overIt } from './ride-glass.tsx';
import { lookable, useShellSaid, sheet } from './wires.tsx';
import { useWorld } from './world-pic.ts';

const SAID = 'That can’t be done just now.', MB = (n: number) => (n / 1e6).toFixed(1);
/** As often as the engine's screen is looked at again after something on it changes: its readings alone are once a second. */
const LOOK = 120;
const did = (ok: boolean) => { if (!ok) pass(SAID); };
/** One of a few, that goes as it's chosen. The app has it as one of its own sheets. */
function Few({ title, text, items, shut }: { title: string; text?: string; items: { id: string; label: string; detail?: string; on: boolean; go: () => void }[]; shut: () => void }) {
  return <Sheet title={title} onClose={shut}><Stack gap={4}>{text && <Text tone="mut">{text}</Text>}<div data-shape="c"><Rows>{items.map((i) => <Row key={i.id} title={i.label} detail={i.detail} on={i.on} onOpen={() => { shut(); i.go(); }} />)}</Rows></div></Stack></Sheet>;
}
const feels = (s: Studio) => s.modes.flatMap((m) => m.id === 'terrain' ? ['100', '50', '0'].map((n) => ({ id: `terrain:${n}`, label: FEELS.terrain[n as '100'], detail: n === '100' ? 'It’s as hard as the road is' : n === '50' ? 'Every slope is half as steep' : 'It feels level all the way', on: s.mode === 'terrain' && (s.strength ?? '100') === n, go: () => { did(its.mode('terrain')); its.strength(n); } })) : [{ id: m.id, label: feelSaid(m.id, ''), detail: { free: 'The trainer’s left alone', erg: 'It’s as hard as it takes to hold it', level: 'The same all the way' }[m.id] ?? '', on: s.mode === m.id, go: () => did(its.mode(m.id)) }]);
let sent: string | undefined;
/** The road as it was ridden, as the picture it's drawn as there. Sent once. */
function mapOf(c: HTMLCanvasElement | null): { pic: string; says: string; shape: number } | undefined {
  if (!c?.width) return undefined; const pic = `astra:ridden-${(c.getAttribute('aria-label') ?? '').length}-${c.width}`, is = { pic, says: (c.getAttribute('aria-label') ?? 'The road you rode').replaceAll(' · ', ', '), shape: Math.round(c.width / c.height * 100) / 100 };
  if (sent !== pic) { sent = pic; void new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', .85)).then(async (b) => { if (b) await ask('native.pic', { key: pic, jpeg: base64(new Uint8Array(await b.arrayBuffer())) }); }).catch(() => { sent = undefined; }); } return is;
}
/** What's so of a ride that's stopped, the engine's own figures in the words used everywhere. */
const CALLED: Record<string, string> = { 'Ride time': 'ridden', Distance: 'distance', Ascent: 'climbed', 'Avg speed': 'average speed', 'Avg power': 'average power', 'Avg heart rate': 'average heart rate' };
const facts = (s: Studio) => s.facts.map((f, i) => ({ id: `fact:${i}`, label: CALLED[f.label] ?? f.label.toLowerCase(), value: f.value }));

/** While it's being got and built: how it's going, or why it can't be. */
export function openingSaid(does: Does, garage = false): Page {
  const o = opening.value, g = garage ? { garage } : {}; does['leave'] = leave; if (!o) return opensPaper(g); does['again'] = o.again; does['afresh'] = () => void afresh(); if (o.wrong) return wrongPaper(o.wrong instanceof CantOpen ? o.wrong.why : null, o.wrong.message, garage); const t = o.told;
  return opensPaper({ ...g, late: o.late, building: t?.is === 'building', ...(t?.is === 'getting' ? { part: t.share, said: t.of ? `${MB(t.got)} of ${MB(t.of)} MB` : `${MB(t.got)} MB` } : {}) });
}
export function RidePage({ say, query, at }: MakerProps) {
  const [, tick] = useReducer((n: number) => n + 1, 0), up = openFor.value !== null, seen = useRef(''), was = useRef<Studio | null>(null), shell = useShellSaid(at), fit = useRoute('fitness.get', {}, { fresh: 60e3 }), look = query['look'] === 'yes';
  useWorld();
  // (it's the engine that changes what's on its screen, so that's watched, and only what's different is drawn again)
  useEffect(() => {
    let due: ReturnType<typeof setTimeout> | undefined; const see = () => { due = undefined; adopt(); const ours = isOurs(), stage = stageOf(), s = ours && stage && stage !== 'recording' ? readStudio() : null, joins = stage === 'recording' ? null : joining(), waits = lobby(), mine = !!waits || ours && !!studio(), i = inner.peek(); if (taken.peek() !== mine) taken.value = mine; if (i && stage !== 'setup' && (stage !== 'paused' && stage !== 'review' || (i.id === 'all') !== (stage === 'review'))) inner.value = null; else if (ours && inner.peek()) inner.value = null; const { map, ...rest } = s ?? { map: null }, now = JSON.stringify([looking(), stage, ours, rest, !!map, joins && [joins.left, joins.who], waits && [waits.title, waits.text, waits.again]]); if (now === seen.current) return; seen.current = now; was.current = s; tick(0); };
    const soon = () => { due ??= setTimeout(see, LOOK); }, m = new MutationObserver(soon); m.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }); const heard = ['input', 'change'] as const; for (const e of heard) addEventListener(e, soon, true); see(); const off = inner.subscribe(soon);
    return () => { clearTimeout(due); m.disconnect(); off(); for (const e of heard) removeEventListener(e, soon, true); taken.value = false; inner.value = null; };
  }, []);
  useEffect(() => { void ask('tv', { on: tv.peek().on }).then((x) => { /* (an app with no screens to say of has nothing to say) */ if (x) tv.value = x; }, () => {}); }, []);
  const ftp = useRef<number | undefined>(undefined); ftp.current = fit.data?.numbers.ftp?.value; useEffect(() => up ? overIt(() => ftp.current) : undefined, [up]);
  const s = was.current, does: Does = { leave, 'open:garage': () => did(openInner('garage')) }; for (const k of ['route', 'with', 'tours', 'own', 'devices', 'display']) does[`open:${k}`] = () => did(openInner(k));
  const paper = made(); useEffect(() => { /* (one of its other sides is read, and says itself) */ if (paper !== 'theirs') say(paper, lookable(does)); }); return null;

  function made(): Page | null | 'theirs' {
    if (!up) {
      return openingSaid(does);
    }
    // (during the ride it's said over the road: ride-glass.tsx)
    const joins = stageOf() === 'recording' ? null : joining(); if (joins) { does['stop'] = () => { joins.over.querySelector<HTMLElement>('button')?.click(); }; return joiningPaper(joins); }
    const waits = lobby(); if (waits) { does['look'] = () => did(its.look()); does['unwatch'] = () => did(its.leave()); return waitsPaper(waits); }
    if (looking()) return null; const d = studio(); if (!d) return null; if (!isOurs(d)) return 'theirs'; if (!s) return opensPaper({ building: true });
    const row = (k: NonNullable<Studio['kit']>[number]) => { does[`kit:${k.role}`] = () => k.on ? sheet((shut) => <Few title={k.its ?? k.name} text="It joins by itself when you ride, for as long as it’s yours." items={[{ id: 'go', label: 'Let it go', on: false, go: () => did(its.sensor(k.role)) }, { id: 'more', label: 'More about it', on: false, go: () => did(openInner('devices')) }]} shut={shut} />) : did(its.sensor(k.role)); }; for (const k of s.kit ?? []) row(k);
    does['ride'] = () => did(its.ride()); does['resume'] = () => did(its.ride()); does['finish'] = () => did(its.finish()); does['keep'] = () => { goBack(); }; does['tv'] = () => { wanted.value = !wanted.peek(); }; does['open:watch'] = () => did(its.watch()); does['open:preview'] = () => did(its.preview());
    does['session'] = () => sheet((shut) => <Few title="Session" items={s.sessions.map((c) => ({ id: c.id || 'none', label: nameOf(c), on: c.on, go: () => did(its.session(c.id)) }))} shut={shut} />);
    switch (s.stage) {
      case 'setup': {
        does['route'] = () => did(its.routes()); does['like'] = () => did(its.like()); does['feel'] = () => sheet((shut) => <Few title="How it should feel" items={feels(s)} shut={shut} />);
        const on = s.sessions.find((c) => c.on), noted = s.note && !/^(Searching|Looking)/.test(s.note) ? s.note : undefined;
        return setUpPaper({ road: s.road, ...(s.liked === undefined ? {} : { liked: s.liked }), kit: s.kit, ...(s.bike ? { bike: s.bike } : {}), ...(s.mode ? { feel: feelSaid(s.mode, s.strength ?? '100') } : {}), ...(s.sessions.length ? { session: { name: on ? nameOf(on) : 'None', any: s.sessions.length > 2 || !!on?.id } } : {}), ...(s.with && s.with !== 'On your own' ? { with: s.with } : {}), tv: { here: tv.value.here, wanted: wanted.value }, holds: s.holds, ...(noted ? { note: noted } : {}), unweighed: !!fit.data && !fit.data.numbers.weight && !look, look, shell, has: [...s.has, 'garage'] });
      }
      case 'paused': return pausedPaper({ place: s.place.replaceAll(' · ', ', '), facts: facts(s), ...(s.note ? { note: s.note } : {}), kit: (s.kit ?? []).filter((k) => k.on || k.role === 'trainer' || k.role === 'heart').map((k) => ({ id: `kit:${k.role}`, title: { trainer: 'Trainer', heart: 'Heart strap' }[k.role] ?? k.name, end: k.pairing ? 'Joining' : k.on ? k.now ? `Joined, ${k.now}` : 'Joined' : 'Not joined', on: k.on, press: `kit:${k.role}`, said: `${k.name}, ${k.on ? 'joined' : 'not joined'}` })), holds: s.holds, ends: s.ends, shell, has: [...s.has, 'garage'], sessions: s.sessions.length > 1 });
      case 'review': {
        const busy = s.holds ? /^Preparing/.test(s.note ?? '') ? 'file' as const : true : false; /* (by the engine's own word for it: one that couldn't be kept can be tried again) */ does['save'] = () => did(its.ride()); does['card'] = () => did(its.card()); does['open:all'] = does['all'] = () => did(openInner('all')); does['file'] = () => did(its.file()); does['throw'] = () => did(its.throwAway()); does['back'] = () => did(its.back()); does['name'] = (v = '') => its.name(v); for (const [i, r] of s.replays.entries()) does[r.id] = () => did(its.again(i));
        const all = facts(s), far = all.find((f) => f.label === 'distance'), rest = all.filter((f) => f !== far), map = mapOf(s.map); return finishedPaper({ name: s.name, place: s.road.name.replaceAll(' · ', ', '), facts: [...(far ? [far] : []), ...rest], came: s.came, ...(map ? { map } : {}), replays: s.replays, ...(s.note && !busy ? { note: s.note } : {}), busy, file: s.file, card: s.card, more: s.more, look });
      }
      case 'discard': does['throw'] = () => did(its.throwAway()); does['hold'] = () => { goBack(); }; return throwPaper();
      default: return null;
    }
  }
}
const nameOf = (c: { id: string; label: string }) => c.id === ':intervals' ? 'Intervals of your own' : c.id ? c.label.replace(/^Planned · /, 'Today: ') : 'None';
