// Heart rate, power and cadence for a ride this page records inside the iPhone app: indoors, or in an app that's too old to record. A page there
// has no Bluetooth of its own, so the app's asked what their sensors say (`ride.sensors`, `near`), which never brings up iOS's question. It's only
// asked while a ride of the page's own is on, as nothing else asks for `values`.
import { signal } from '@preact/signals';
import { CallFailed } from '@inflite/client';
import type { Asks } from '../../native.ts';
import type { Kind, Sensor, Sensors, Values } from './sensors.ts';

/** ms: how often it's asked, or after an app that couldn't say; how long an answer's true for, as what's in it may be five seconds old already; and how long one's waited for. */
const EACH = 900, NOT = 10_000, TRUE = 3000, LONG = 8000, KINDS: readonly Kind[] = ['hr', 'pwr', 'cad'];
type Said = Asks['ride.sensors'][1];
/** What theirs say now: of two that give the same, the first, as the app itself has it. */
export function valuesOf(n: Said): Values { const out: Values = {}; for (const k of KINDS) for (const s of n.sensors) { const v = s.mine && s.state === 'on' ? s.now?.[k] : undefined; if (v !== undefined && Number.isFinite(v)) { out[k] = k === 'cad' ? Math.round(v) : v; break; } } return out; }
export interface AppSensorDeps { near(): Promise<Said>; /** ms, only ever forwards */ now(): number; /** whoever's here */ who(): string | null; /** nothing's asked while nobody's looking: iOS stops the page then */ shown(): boolean }
export function appSensors({ near, now, who, shown }: AppSensorDeps): Sensors {
  let last: { at: number; who: string | null; values: Values } | null = null, next = -Infinity, going = 0;
  const look = (at: number): void => {
    const mine = ++going, me = who(); next = at + LONG;
    // (an answer that was for somebody else, or that another has overtaken, is let go by)
    near().then((n) => { if (mine !== going) return; const t = now(); next = at + EACH; if (me === who()) last = { at: t, who: me, values: valuesOf(n) }; }, () => { if (mine === going) next = at + NOT; });
  };
  return {
    can: false, all: signal<Sensor[]>([]), leave: () => {},
    values(at = now()) { if (at >= next && shown()) look(at); return last && last.who === who() && at - last.at <= TRUE ? { ...last.values } : {}; },
    join: () => Promise.reject(new CallFailed('cannot', 'Sensors are added from the ride’s own page.')),
  };
}
