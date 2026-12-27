// Training files made for the tests, and the worker that reads them, in this thread: the same code, over a channel of its own.
import { fitFromActivity, fitFromWorkout, gpxFromActivity, tcxFromActivity, workoutById, writeFit, FILE, type Finished } from '@inflite/fit';
import { serve, type Port, type Reads } from '../src/parts/fit/work.ts';

export const START = Date.UTC(2026, 11, 5, 9);
/** An hour or so on the Downs, a reading each ten seconds. */
export function ridden(start = START, { minutes = 60, name = 'Ferry loop', sport = 'ride', indoor = false }: { minutes?: number; name?: string; sport?: string; indoor?: boolean } = {}): Finished {
  const n = minutes * 6 + 1, of = <T>(f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i)), turn = (i: number) => i / n * 2 * Math.PI;
  return { sport, indoor, start, name, device: 'Try', laps: [], s: { t: of((i) => i * 10), lat: indoor ? null : of((i) => 50.9 + .03 * Math.sin(turn(i))), lon: indoor ? null : of((i) => -.1 + .05 * Math.cos(turn(i))), ele: indoor ? null : of((i) => 60 + 40 * Math.sin(turn(i) * 2)), hr: of((i) => 130 + i % 9), cad: of(() => 86), pwr: sport === 'ride' ? of((i) => 180 + i % 20) : null, spd: of(() => sport === 'ride' ? 7.5 : 3), dist: of((i) => i * (sport === 'ride' ? 75 : 30)) } };
}
export const fit = (a = ridden()) => fitFromActivity(a), gpx = (a = ridden()) => new TextEncoder().encode(gpxFromActivity(a)!), tcx = (a = ridden()) => new TextEncoder().encode(tcxFromActivity(a)), text = (s: string) => new TextEncoder().encode(s);
export const workout = () => fitFromWorkout(workoutById('ss-3x12')!);
/** A way to go, with no times: as another planner gives it. */
export const way = (tag: 'trkpt' | 'rtept' = 'trkpt', n = 40) => { const pts = Array.from({ length: n }, (_, i) => `<${tag} lat="${50.9 + i / 1000}" lon="-0.1"><ele>${60 + i}</ele></${tag}>`).join(''); return text(`<?xml version="1.0"?><gpx version="1.1" creator="Maps"><metadata><time>2026-12-01T09:00:00Z</time></metadata>${tag === 'trkpt' ? `<trk><name>Over the hill</name><trkseg>${pts}</trkseg></trk>` : `<rte><name>Over the hill</name>${pts}</rte>`}</gpx>`); };
export const course = () => writeFit([['fileId', { type: FILE.course, manufacturer: 255, product: 0, serial: 1, created: START / 1000 }], ['record', { timestamp: START / 1000, lat: 50.9, lon: -.1 }], ['record', { timestamp: START / 1000 + 60, lat: 50.91, lon: -.1 }]]);
export const file = (name: string, bytes: Uint8Array<ArrayBuffer>) => new File([bytes], name);

const ports: MessagePort[] = [];
/** Lets the test end: a channel left open keeps Node waiting. */
export const quit = () => { for (const p of ports) p.close(); };
/** Workers as the page makes them, and how many. `sums`: what the training package will do, when it can't yet. */
export function works(sums?: Reads) {
  const all: { port: MessagePort; ended: boolean; heard: unknown[]; break(): void }[] = [];
  return { all, get on() { return all.filter((w) => !w.ended).length; }, make() {
    const { port1: page, port2: work } = new MessageChannel(), heard: unknown[] = [], broken = new Set<() => void>(); serve(work as unknown as Port, sums);
    const w = { port: page, ended: false, heard, break: () => { for (const f of broken) f(); } }; all.push(w); ports.push(page); page.start(); work.start();
    return { postMessage: (m: unknown, hand: Transferable[] = []) => { heard.push(m); page.postMessage(m, hand as never); }, addEventListener: ((t: string, f: (e: never) => void) => { if (t === 'message') page.addEventListener('message', f as never); else broken.add(() => f({} as never)); }) as Port['addEventListener'], terminate: () => { w.ended = true; page.close(); } };
  } };
}
