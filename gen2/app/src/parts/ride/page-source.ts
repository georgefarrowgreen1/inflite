// Where they are, as a browser says it. It can go quiet without an error, after the page has been away; it reuses the last place it knew;
// and it counts by the wall's clock. So it's asked again when nothing's come for a while, what's old at the start is left out, and each
// place is put where it belongs on the ride's own clock.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { Reading } from './db.ts';

/** What to say of the signal. `blocked`: they, or their phone, said no. `cannot`: there's nothing here to ask. `near`: within so many metres. */
export interface Signal { is: 'off' | 'finding' | 'ready' | 'weak' | 'blocked' | 'cannot'; near?: number }
/** Metres, as gpsStep has it; ms with nothing heard before it's asked again, and before the first, which takes longer with no connection and starts afresh
 *  each time it's asked for; ms old before a place is no use; and ms between two that are as old as each other. */
const NEAR = 40, QUIET = 15_000, FIRST = 45_000, STALE = 10_000, SAME = 2000;
export interface PlaceDeps { geo: Pick<Geolocation, 'watchPosition' | 'clearWatch'> | undefined; /** the wall's, ms */ now(): number; /** the ride's, ms, only ever forwards */ steady(): number }
export type Place = ReturnType<typeof pageSource>;
export function pageSource({ geo, now, steady }: PlaceDeps) {
  const found = signal<Signal>({ is: geo ? 'off' : 'cannot' }); let watch: number | null = null, asked = 0, heard = -Infinity, was: { at: number; lag: number } | null = null, wanted = false, hear: ((r: Reading) => void) | null = null;
  const end = () => { if (watch !== null) geo?.clearWatch(watch); watch = null; };
  function begin(): void {
    if (!geo) return; end(); asked = steady();
    watch = geo.watchPosition((p) => {
      const { latitude, longitude, accuracy, altitude, altitudeAccuracy, speed, heading } = p.coords, at = steady(), lag = Math.max(0, now() - p.timestamp); if (![latitude, longitude, accuracy].every(Number.isFinite)) return;
      // (a phone's first is often where it was an hour ago. New ones that are always as old as each other are its clock, which isn't the satellites')
      const wrong = was !== null && p.timestamp > was.at && Math.abs(lag - was.lag) < SAME, old = lag > STALE && wrong ? 0 : lag; was = { at: p.timestamp, lag }; if (old > STALE) return; heard = at; found.value = { is: accuracy <= NEAR ? 'ready' : 'weak', near: Math.round(accuracy) };
      const said = { lat: latitude, lon: longitude, acc: accuracy, ele: altitude, eleAcc: altitudeAccuracy, spd: speed, head: heading }; hear?.({ ms: at - old, ...Object.fromEntries(Object.entries(said).filter(([, v]) => Number.isFinite(v))) });
    }, (e) => { if (e.code === 1) { end(); found.value = { is: 'blocked' }; } else if (late()) found.value = { is: 'finding' }; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 });
  }
  const late = () => steady() - Math.max(heard, asked) > (heard === -Infinity ? FIRST : QUIET);
  return {
    signal: found as ReadonlySignal<Signal>,
    /** Finds them. `to` hears each place; without one it's only to say how well they're found, before a start. */
    start(to: ((r: Reading) => void) | null = null): void { hear = to; wanted = true; if (watch !== null || !geo) return; found.value = { is: 'finding' }; begin(); },
    /** Each second or so, and whenever the page is back (`now`: whatever it's said since). */
    look(again = false): void {
      // (they said no, and may have been to Settings since)
      if (watch === null) { if (again && wanted && found.peek().is === 'blocked') begin(); return; }
      if (late()) { if (found.peek().is !== 'finding') found.value = { is: 'finding' }; begin(); } else if (again) begin();
    },
    stop(): void { end(); wanted = false; hear = null; heard = -Infinity; if (geo && found.peek().is !== 'blocked') found.value = { is: 'off' }; },
  };
}
