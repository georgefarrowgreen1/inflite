// The iPhone as the second screen, for the app to draw. The line to the ride, its laps and its sheets are the web page's own, which is under this one (../screens/astra/phone.tsx): there's only ever the one line.
import { useEffect, useRef, useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import type { Command, Frame, Signal } from '@inflite/astra/rules/pair.js';
import { me, online, useRoute } from '../data.ts'; import { ask } from '../native.ts';
import { howIs } from '../screens/astra/pair-phone.ts'; import { aloud, beside, useLate, useTell, type Beside } from '../screens/astra/phone.tsx'; import { SEND, awaySaid, type PhoneSide } from '../screens/astra/phone-say.ts';
import { TRACE, wayAsked, wayId } from './astra-paper.ts'; import type { Does, Maker, MakerProps } from './made.ts'; import { MAP, ROAD, awayPaper, besidePaper, type View } from './second-paper.ts'; import { base64 } from './small.ts'; import { Not, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => { const b = beside.value; return !me.value ? <Not say={p.say} wait={false} /> : b ? <On {...p} b={b} /> : <Not say={p.say} wait />; };
export default Page;
/** How often what it says is looked at, in ms: the ride says something new each second. And how often the map's drawn, which is a picture each time. */
const BEAT = 500, DRAWS = 2000, ASKED = 3000;
function On({ b, ...p }: MakerProps & { b: Beside }) {
  const s = b.line.seen.value, [, beat] = useState(0), now = Date.now(), how = howIs(s, now), on = p.shows && !!s.frame; useEffect(() => { if (!on) return; const t = setInterval(() => beat((n) => n + 1), BEAT); return () => clearInterval(t); }, [on]);
  return s.frame && how !== 'waiting' && how !== 'gone' ? <Riding {...p} b={b} frame={s.frame} age={Math.max(0, now - s.at)} nth={s.nth} how={how} /> : <Away {...p} b={b} gone={how === 'gone'} />;
}
function Away({ at, say, b, gone }: MakerProps & { b: Beside; gone: boolean }) {
  const s = b.line.seen.value, shell = useShellSaid(at), tell = useTell(b.tell, b.setTell), off = !online.value, late = useLate(s.link === 'lost' || s.link === 'opening'), { title, words, act } = awaySaid(s, gone, off, late);
  usePaper(say, awayPaper({ title, words, ...(act ? { act } : {}), host: location.host, out: s.link === 'signed-out', send: SEND, tell: { title: tell.title, detail: tell.detail, on: tell.on, off: tell.off, cannot: tell.cannot, ...(tell.error ? { error: tell.error.message } : {}) }, notes: off ? [] : shell }), { look: () => b.line.look(), send: () => b.show('send'), tell: (v) => tell.change(v === 'on') }); return null;
}
/** The road round them, or all of them, as a picture for the app. */
async function drawn(roads: PhoneSide, f: Frame, all: boolean): Promise<void> {
  const c = new OffscreenCanvas(MAP.w * 2, MAP.h * 2); Object.assign(c, { clientWidth: MAP.w, clientHeight: MAP.h }); (all ? roads.drawAll : roads.drawNear)(c as unknown as HTMLCanvasElement, f);
  await ask('native.pic', { key: ROAD, jpeg: base64(new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .7 })).arrayBuffer())) });
}
function Riding({ say, shows, b, frame: f, age, nth, how }: MakerProps & { b: Beside; frame: Frame; age: number; nth: number; how: 'live' | 'behind' | 'paused' }) {
  const { roads, line, lap } = b, [view, look] = useState<View>('climb'), [has, had] = useState(''), [busy, set] = useState(''), asked = useRef<{ id: string; at: number } | null>(null), trace = useRef<{ nth: number; at: number; all: (number | null)[] }>({ nth: -1, at: -1, all: [] }), latest = useRef(f), ftp = useRoute('fitness.get', {}, { fresh: 60e3 }).data?.numbers.ftp?.value;
  latest.current = f; if (trace.current.nth !== nth) trace.current = { nth, at: -1, all: [] }; if (trace.current.at !== f.seconds) trace.current = { nth, at: f.seconds, all: [...trace.current.all, f.pwr ?? null].slice(-TRACE) };
  const map = shows && view !== 'climb' && how !== 'paused' && !!roads; useEffect(() => {
    if (!map) return; let on = true, going = false; const draw = () => { if (going) return; going = true; drawn(roads!, latest.current, view === 'all').then(() => { if (on) had(view); }, () => { /* the next one will do */ }).finally(() => { going = false; }); }; draw(); const t = setInterval(draw, DRAWS); return () => { on = false; clearInterval(t); };
  }, [map, view, roads]);
  const note = aloud.value; useEffect(() => { if (note) pass(note); }, [note]);
  // (stopping never waits for something else to be done)
  const tell = async (name: string, c: Command, done?: () => string) => { if (busy && c.kind !== 'pause') return; if (c.kind !== 'pause') set(name); const why = await line.ask(c); if (c.kind !== 'pause') set(''); if (why) pass(why); else if (done) pass(done()); };
  const j = roads?.junction(f) ?? null; if (asked.current && (Date.now() - asked.current.at > ASKED || j && wayId(j, j.pick) === asked.current.id)) asked.current = null;
  const shift = (delta: 1 | -1) => () => latest.current.gear === undefined ? undefined : tell('gear', { kind: 'shift', gear: latest.current.gear, delta });
  const does: Does = { lap: () => tell('lap', { kind: 'lap' }, () => lap.done()), pause: () => tell('pause', { kind: 'pause' }), 'gear:down': shift(-1), 'gear:up': shift(1), settings: () => b.show('settings'), 'roads:again': () => b.again(), view: (v) => { if (v === 'climb' || v === 'map' || v === 'all') look(v); },
    ...Object.fromEntries((Object.entries(roads?.reactions ?? {}) as [Signal, string][]).map(([k, words]) => [`say:${k}`, () => tell('say', { kind: k }, () => `Said: ${words}`)])),
    // (it's asked of the junction they're at when it's pressed, and not of the one it was drawn for)
    ...Object.fromEntries((j?.ways ?? []).map((w) => { const id = wayId(j!, w.pick); return [id, () => { const x = roads && wayAsked(id, latest.current, roads.junction(latest.current)); if (!x) return void pass('You’re past that junction.'); asked.current = { id, at: Date.now() }; return tell('way', x.command, () => x.said); }]; })) };
  usePaper(say, besidePaper({ how, frame: f, age, roads, lost: b.lost, view, drawn: has === view, asked: asked.current?.id ?? null, ...(ftp ? { ftp } : {}), trace: trace.current.all }), does); return null;
}
