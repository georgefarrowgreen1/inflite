// A ride the iPhone app records, with the phone locked in a pocket: this page only draws it. The app keeps it and says each second how it
// is; its readings are brought here a piece at a time, and once it's finished every one of them is, and checked against what the app
// says they come to, before the app's told it may let them go. From there on it's the same ride, by the same rules, as one of the page's own.
import type { ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';
import type { Asks, BridgeCode, RideNow, RideStep } from '../../native.ts';
import { READING, type Mark } from './db.ts';
import type { RideSport } from './machine.ts';

type RideAsk = 'ride.start' | 'ride.mark' | 'ride.turn' | 'ride.rows';
/** The parts of ../../native.ts that are about a ride. */
export interface AppRides {
  /** false for an app that's too old to record: this page does, as it would in Safari */ can(): boolean; /** it records a ride indoors as well, and holds a trainer to the session */ inside(): boolean; ride: ReadonlySignal<RideNow | null>; look(): Promise<RideNow | null>; done(id: string): Promise<void>;
  ask<K extends RideAsk>(what: K, body: Asks[K][0]): Promise<Asks[K][1]>;
}
export const UPDATE = 'Update InFlite in the App Store to record with the screen off.';
/** Said aloud, by the app or by the page, and only what was asked for. {n}, {name} and the rest are filled in as it's said. */
export const ALOUD = { far: '{n} km', mile: '{n} miles', step: '{name}, {target}', off: 'You’re off the route. It’s {far} away.', on: 'You’re back on the route.', lost: 'No signal. The time goes on.', low: 'Your battery’s low.' } as const;
/** What the lock screen says, all in one place. `aloud`: they want it said. `inside`: it's indoors. */
export const wordsFor = (sport: RideSport, name: string, unit: 'km' | 'mi', aloud: boolean, inside = false): Record<string, string> => ({
  name: name.slice(0, 200), unit, height: unit === 'mi' ? 'ft' : 'm', shows: sport === 'ride' ? 'speed' : sport === 'run' ? 'pace' : 'climb', time: 'Time', distance: 'Distance', third: sport === 'ride' ? 'Speed' : sport === 'run' ? 'Pace' : 'Climb', pause: 'Pause', resume: 'Carry on', finish: 'Finish', paused: 'Paused', quiet: 'No signal',
  ...(inside ? { togo: 'to go', watts: 'watts', indoors: 'Indoors', pedal: 'Pedal to carry on' } : {}), cut: 'Recording stopped. Open InFlite to carry on.', ended: 'Finished. Open InFlite to save it.', ...(aloud ? { far: unit === 'mi' ? ALOUD.mile : ALOUD.far, step: ALOUD.step, off: ALOUD.off, on: ALOUD.on, lost: ALOUD.lost, low: ALOUD.low } : {}),
});
const SAYS: Partial<Record<BridgeCode, [string, string?]>> = {
  blocked: ['InFlite can’t see exactly where you are. In Settings, under Location, choose While Using the App and turn on Precise Location.', 'settings'], refused: ['The app has somebody else signed in. Close InFlite, open it again, then start.'],
  busy: ['A ride is on already. Finish that one first.', 'busy'], off: ['This iPhone can’t record just now. Turn on Location Services in Settings, then try again.', 'settings'],
};
/** What a screen can show. Its `field` is 'settings' when the way on is the phone's own Settings. */
const plainly = async <T>(p: Promise<T>): Promise<T> => { try { return await p; } catch (e) { const [words, field] = SAYS[(e as { code?: BridgeCode }).code ?? 'failed'] ?? ['The app didn’t answer. Try again in a moment.']; throw new CallFailed('cannot', words, { field }); } };
const hex = async (b: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');

export type PhoneSource = ReturnType<typeof phoneSource>;
export function phoneSource(app: AppRides) {
  // (what's been brought so far of the one that's on: the app only ever adds to it)
  let had: { id: string; parts: Uint8Array[]; next: number; marks: Mark[] } | null = null, pulling: Promise<unknown> = Promise.resolve();
  const joined = (): Uint8Array<ArrayBuffer> => { const all = had?.parts ?? [], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of all) { out.set(p, at); at += p.length; } return out; };
  async function pull(id: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; marks: Mark[]; sha256?: string }> {
    if (had?.id !== id) had = { id, parts: [], next: 0, marks: [] }; const it = had;
    for (;;) {
      const p = await app.ask('ride.rows', { id, from: it.next }), b = Uint8Array.from(atob(p.rows), (c) => c.charCodeAt(0)); if (b.length !== (p.next - it.next) * READING || !b.length && !p.whole) throw new Error('that isn’t what was asked for');
      if (b.length) it.parts.push(b); it.next = p.next; if (p.whole) { it.marks = p.marks ?? []; return { bytes: joined(), marks: it.marks, sha256: p.sha256 }; }
    }
  }
  const inTurn = <T>(go: () => Promise<T>): Promise<T> => { const p = pulling.then(go, go); pulling = p.catch(() => {}); return p; };
  return {
    app, can: () => app.can(), inside: () => app.inside(), ride: app.ride, look: () => app.look(),
    start: (o: { id: string; account: string; sport: RideSport; steps?: RideStep[]; line?: string; lap?: number; inside?: { easier: boolean }; words: Record<string, string> }) => // (what isn't said is left out altogether: the app would hear it as said, and as nothing)
      plainly(app.ask('ride.start', JSON.parse(JSON.stringify({ ...o, steps: o.steps?.length ? o.steps.slice(0, 500) : undefined })) as typeof o)),
    press: (id: string, is: 'pause' | 'resume' | 'lap' | 'end') => plainly(app.ask('ride.mark', { id, is })),
    /** One indoors: a little easier or harder from here on, or the trainer held again. */
    turn: (id: string, to: 'easier' | 'harder' | 'take') => plainly(app.ask('ride.turn', { id, to })),
    /** As much as there is of it now, for the map and the laps. */
    soFar: (id: string) => inTurn(() => pull(id)),
    /** All of a finished one, and it's what the app says it is; or it throws, and the app still has it. */
    all: (id: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; marks: Mark[] }> => inTurn(async () => {
      for (let again = false; ; again = true) { try { const { bytes, marks, sha256 } = await pull(id); if (sha256 && sha256 === await hex(bytes)) return { bytes, marks }; } catch { /* once more, from the beginning */ } had = null; if (again) throw new CallFailed('broken', 'The app has your ride, but it couldn’t all be brought here. Try again.'); }
    }),
    async done(id: string): Promise<void> { await app.done(id); if (had?.id === id) had = null; },
  };
}
