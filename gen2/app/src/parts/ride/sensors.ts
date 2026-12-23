// A heart strap, a power meter and a cadence sensor over Bluetooth, in a browser that can: read as the standard writes it, and as the
// iPhone app reads it (ios/App/RideBeats.swift). Only ever listened to. One cut short is left out whole, and what's more than five
// seconds old isn't used. The sums know no Bluetooth, so they're tested without a sensor.
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';

/** What each gives, and the standard's numbers for it: the service, and the one thing it's asked to say as it changes. */
export const KINDS = { hr: [0x180d, 0x2a37], pwr: [0x1818, 0x2a63], cad: [0x1816, 0x2a5b] } as const; export type Kind = keyof typeof KINDS;
export interface Beat { hr?: number; pwr?: number; /** turns of the crank so far, and when the last was, in 1,024ths of a second. Both go round. */ turns?: number; turned?: number }
/** Null for one that's cut short, or says nothing. */
export function read(kind: Kind, d: DataView): Beat | null {
  const out: Beat = {}, two = (at: number) => at + 1 < d.byteLength ? d.getUint16(at, true) : null; if (!d.byteLength) return null; const flags = d.getUint8(0);
  if (kind === 'hr') {
    // (it knows whether it's being worn, and it isn't)
    if ((flags & 6) === 4) return out; const rate = flags & 1 ? two(1) : d.byteLength > 1 ? d.getUint8(1) : null; if (rate === null) return null; if (rate >= 1 && rate <= 250) out.hr = rate; return out;
  }
  let at: number, crank: boolean; if (kind === 'pwr') {
    const all = two(0); if (all === null || two(2) === null) return null; const watts = d.getInt16(2, true); if (watts <= 4000) out.pwr = Math.max(0, watts); at = 4 + (all & 1 ? 1 : 0) + (all & 4 ? 2 : 0) + (all & 16 ? 6 : 0); crank = !!(all & 32);
    const after = ([[64, 4], [128, 4], [256, 3], [512, 2], [1024, 2], [2048, 2]] as const).reduce((n, [bit, size]) => n + (all & bit ? size : 0), 0); if (at + (crank ? 4 : 0) + after > d.byteLength) return null;
  } else { at = 1 + (flags & 1 ? 6 : 0); crank = !!(flags & 2); if (at + (crank ? 4 : 0) > d.byteLength) return null; }
  if (crank) { out.turns = two(at)!; out.turned = two(at + 2)!; } return out;
}
/** Turns a minute, from one report to the next. Null until there's something to say: a sensor goes on saying the same once it's stopped, and that's nought. */
export function crank(): (b: Beat, now: number) => number | null {
  let was: [number, number] | null = null, at = 0, rate: number | null = null;
  return ({ turns, turned }, now) => {
    if (turns === undefined || turned === undefined) return null; const last = was; if (!last) { was = [turns, turned]; at = now; return null; }
    if (last[0] === turns && last[1] === turned) { if (now - at >= Math.max(2000, 120_000 / Math.max(1, rate ?? 60))) rate = 0; return rate; }
    const took = ((turned - last[1]) & 0xffff) / 1024, by = (turns - last[0]) & 0xffff, after = now - at, fast = took > 0 ? by / took * 60 : Infinity; was = [turns, turned]; at = now;
    // (the first turn after a stop has the stop in it, and after a minute its clock has gone all the way round)
    if (after < 4000 && fast <= 250) rate = fast; else if (after >= 60_000) rate = null; return rate;
  };
}

/* ---- the ones that are on ---- */
/** `away`: it was here and isn't heard now. It's joined again by itself. */
export interface Sensor { kind: Kind; name: string; state: 'joining' | 'on' | 'away' }
export interface Values { hr?: number; pwr?: number; cad?: number }
export interface Sensors { /** whether this browser can at all */ can: boolean; all: ReadonlySignal<Sensor[]>; /** what they say now */ values(now?: number): Values; /** From a button: the browser asks which. False when they chose none. */ join(kind: Kind): Promise<boolean>; leave(kind: Kind): void }
interface Point extends EventTarget { value?: DataView; startNotifications(): Promise<unknown> }
interface Device extends EventTarget { id: string; name?: string; gatt?: { connected: boolean; connect(): Promise<{ getPrimaryService(s: number): Promise<{ getCharacteristic(c: number): Promise<Point> }> }>; disconnect(): void } }
export interface Bluetooth { requestDevice(o: { filters: { services: number[] }[] }): Promise<Device> }
const OLD = 5000, TRIES = [1000, 2000, 5000, 10_000, 30_000], CALLED: Record<Kind, string> = { hr: 'Heart rate', pwr: 'Power', cad: 'Cadence' };

export function sensors({ bluetooth, now, later, heard: told }: { bluetooth: Bluetooth | undefined; /** ms, only ever forwards */ now(): number; later(go: () => void, ms: number): () => void; /** each time one says something: a page that's hidden hears that and may have no clock of its own */ heard?(): void }): Sensors {
  const all = signal<Sensor[]>([]), mine = new Map<Kind, { device: Device; stop(): void }>(), last = new Map<Kind | 'cranked', { at: number; value: number }>();
  const show = (kind: Kind, to: Partial<Sensor> | null) => { const had = all.peek().find((s) => s.kind === kind); all.value = to ? had ? all.peek().map((s) => s === had ? { ...s, ...to } : s) : [...all.peek(), { kind, name: CALLED[kind], state: 'joining', ...to }] : all.peek().filter((s) => s !== had); };
  function leave(kind: Kind): void { const it = mine.get(kind); mine.delete(kind); it?.stop(); last.delete(kind); if (kind === 'pwr') last.delete('cranked'); show(kind, null); }
  return {
    can: !!bluetooth, all, leave,
    values(at = now()) { const of = (k: Kind | 'cranked') => { const v = last.get(k); return v && at - v.at <= OLD ? v.value : undefined; }, out: Values = {}, hr = of('hr'), pwr = of('pwr'), cad = of('cad') ?? of('cranked'); if (hr !== undefined) out.hr = hr; if (pwr !== undefined) out.pwr = pwr; if (cad !== undefined) out.cad = Math.round(cad); return out; },
    async join(kind) {
      if (!bluetooth) throw new CallFailed('cannot', 'This browser can’t use Bluetooth sensors. Chrome and Edge can, on a computer or an Android phone.'); let device: Device;
      // (closing the browser's own list is an answer, not a fault)
      try { device = await bluetooth.requestDevice({ filters: [{ services: [KINDS[kind][0]] }] }); } catch (e) { if ((e as Error).name === 'NotFoundError' || (e as Error).name === 'AbortError') return false; throw new CallFailed('cannot', 'Bluetooth couldn’t be used. Check that it’s on and that this browser may use it, then try again.'); }
      leave(kind); const turning = crank(); let on = true, point: Point | null = null, wait: (() => void) | null = null, tries = 0;
      const heard = () => { const b = point?.value && read(kind, point.value); if (!on || !b) return; const t = now(), rate = turning(b, t); if (kind !== 'cad' && b[kind] !== undefined) last.set(kind, { at: t, value: b[kind] }); if (rate !== null) last.set(kind === 'cad' ? 'cad' : 'cranked', { at: t, value: rate }); told?.(); };
      const listen = async () => { const g = await device.gatt!.connect(), c = await (await g.getPrimaryService(KINDS[kind][0])).getCharacteristic(KINDS[kind][1]); if (!on) return; if (point !== c) { point?.removeEventListener('characteristicvaluechanged', heard); point = c; c.addEventListener('characteristicvaluechanged', heard); } await c.startNotifications(); if (!on) return; tries = 0; show(kind, { state: 'on' }); };
      const again = () => { if (on && !wait) wait = later(() => { wait = null; listen().catch(again); }, TRIES[Math.min(tries++, TRIES.length - 1)]!); }, lost = () => { if (!on) return; show(kind, { state: 'away' }); again(); };
      mine.set(kind, { device, stop() { on = false; wait?.(); point?.removeEventListener('characteristicvaluechanged', heard); device.removeEventListener('gattserverdisconnected', lost); if (![...mine.values()].some((m) => m.device === device)) device.gatt?.disconnect(); } });
      show(kind, { name: device.name?.trim() || CALLED[kind], state: 'joining' });
      try { await listen(); } catch { if (!on) return false; leave(kind); throw new CallFailed('cannot', 'That sensor didn’t answer. Wake it by moving it, keep it close, and try again. It may be joined to something else.'); }
      if (on) device.addEventListener('gattserverdisconnected', lost); return on;
    },
  };
}
