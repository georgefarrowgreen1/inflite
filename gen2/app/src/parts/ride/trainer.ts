// An indoor trainer and a heart strap, in the iPhone app. Astra's engine speaks to both as a browser's Bluetooth has them, and an iPhone's page has none: so this
// stands in for it, by the app's own words (`trainer` and `ride.sensors`, ios/NATIVE.md). The app holds the trainer itself, keeps what it's told within what that
// trainer can do, eases a power in, and lets go of it if this page goes; what's here only puts the two into each other's words. The rest of Astra can't tell.
import type { Signal } from '@preact/signals';
import type { Asks, RideSensor, TrainerNow } from '../../native.ts';

export type Role = 'trainer' | 'heart';
export interface Joined { id: string; name: string }
export interface TrainerDeps {
  ask<K extends 'trainer' | 'ride.sensors'>(what: K, body: Asks[K][0]): Promise<Asks[K][1]>;
  /** as the app last said, a new one each time it does */ now: Signal<TrainerNow | null>;
  /** They pick one from what's near. Null: they'd rather not. */ choose(role: Role): Promise<Joined | null>;
  /** What was joined here before, which can be again with nothing asked. */ joined(): Promise<Partial<Record<Role, Joined>>>; join(role: Role, one: Joined): void;
}
const MACHINE = 0x1826, HEART = 0x180d, RATE = 0x2a37, DATA = 0x2ad2, FEATURES = 0x2acc, RANGE = 0x2ad8, POINT = 0x2ad9, STATUS = 0x2ada, GONE = 'Sensor disconnected.';
const ROLE: Record<number, Role> = { [MACHINE]: 'trainer', [HEART]: 'heart' };
const view = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer), two = (n: number) => { const x = Math.round(n) & 0xffff; return [x & 255, x >> 8]; }, bound = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** What the trainer says, as Indoor Bike Data: speed, cadence and power, those it has. Null when it's said nothing. */
export function bikeData({ speed, cadence, watts }: Pick<TrainerNow, 'speed' | 'cadence' | 'watts'>): DataView | null {
  if (speed === undefined && cadence === undefined && watts === undefined) return null; const has = (n: number | undefined): n is number => n !== undefined;
  return view(...two((has(speed) ? 0 : 1) | (has(cadence) ? 4 : 0) | (has(watts) ? 64 : 0)), ...(has(speed) ? two(bound(speed, 0, 655) * 100) : []), ...(has(cadence) ? two(bound(cadence, 0, 300) * 2) : []), ...(has(watts) ? two(bound(watts, 0, 4000)) : []));
}
/** What the engine writes to a trainer, as the app is asked for it. Null for what the app does by itself: taking hold of it, and starting. */
export function aimOf(bytes: Uint8Array): Extract<Asks['trainer'][0], { how: 'aim' }> | null | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), op = bytes[0];
  if (op === 0 || op === 7) return null; if (op === 8) return { how: 'aim', free: true }; if (op === 5 && bytes.length === 3) return { how: 'aim', watts: v.getInt16(1, true) };
  // (the app always says tarmac, so a rougher road is that much more of a slope: rolling is counted in ten-thousandths of their weight)
  if (op === 17 && bytes.length === 7) return { how: 'aim', grade: Math.round((v.getInt16(3, true) / 100 + (bytes[5]! - 45) / 100) * 100) / 100 }; return undefined;
}

class Said extends EventTarget { value: DataView | null = null; say(value: DataView | null) { if (!value) return; this.value = value; this.dispatchEvent(new Event('characteristicvaluechanged')); } async startNotifications() { return this; } async stopNotifications() { return this; } }
class Reads extends Said { of: () => DataView; constructor(of: () => DataView) { super(); this.of = of; } async readValue() { return this.of(); } }
const notHere = () => new DOMException('It hasn’t got that.', 'NotFoundError');

/** One of theirs, as a browser would hand it over. The same one each time for the same id. */
class Device extends EventTarget {
  id: string; name: string; role: Role; gatt; private d: TrainerDeps; private off = () => {}; private last: TrainerNow | null = null; private told = false; private lost = 0;
  private data = new Said(); private status = new Said(); private rate = new Said();
  private point = Object.assign(new Said(), { writeValueWithResponse: (bytes: Uint8Array) => this.write(new Uint8Array(bytes)) });
  constructor(d: TrainerDeps, role: Role, { id, name }: Joined) {
    super(); this.d = d; this.id = id; this.name = name; this.role = role;
    const service = (chars: Record<number, Said>) => ({ getCharacteristic: async (uuid: number) => { const c = chars[uuid]; if (!c) throw notHere(); return c; } });
    const all: Record<number, ReturnType<typeof service>> = role === 'heart' ? { [HEART]: service({ [RATE]: this.rate }) } : { [MACHINE]: service({ [DATA]: this.data, [POINT]: this.point, [STATUS]: this.status, [FEATURES]: new Reads(() => this.features()), [RANGE]: new Reads(() => { const r = this.last?.range; if (!r) throw notHere(); return view(...two(r[0]), ...two(r[1]), ...two(1)); }) }) };
    const gatt = this.gatt = { connected: false, connect: async () => { await this.connect(); return gatt; }, disconnect: () => { this.leave(); }, getPrimaryService: async (uuid: number) => { if (!gatt.connected) throw new Error(GONE); const s = all[uuid]; if (!s) throw notHere(); return s; } };
  }
  private async connect() {
    if (this.gatt.connected) return;
    if (this.role === 'heart') { const { sensors } = await this.d.ask('ride.sensors', { how: 'use', id: this.id }); if (sensors.find((s) => s.id === this.id)?.state !== 'on') throw new Error(GONE); /* (the app only listens to a strap once Astra's asked it for something) */ void this.d.ask('trainer', { how: 'find' }).catch(() => {}); }
    else { this.last = await this.d.ask('trainer', { how: 'use', id: this.id }); if (this.mine(this.last)?.state !== 'on') throw new Error(GONE); }
    this.gatt.connected = true; this.lost = 0; this.told = false; let first = true; this.off(); this.off = this.d.now.subscribe((n) => { if (n && !first) this.hear(n); }); first = false;
  }
  private mine(n: TrainerNow) { return n.found.find((f) => f.id === this.id); }
  private hear(n: TrainerNow) {
    if (this.role === 'heart') { if (n.heart) this.rate.say(view(0, bound(Math.round(n.heart), 1, 250))); return; }
    const it = this.mine(n); if (it && it.state !== 'on') return this.gone(); this.last = n; this.data.say(bikeData(n));
    // (something else has it now, or it was stopped by hand. One of these may have set off before the app had what it was last told, so it takes two)
    if (!this.told || n.aim) this.lost = 0; else if (++this.lost === 2) { this.told = false; this.status.say(view(255)); }
  }
  private features() { return view(...two(0x4002), 0, 0, ...two((this.last?.range ? 8 : 0) | (this.last && this.mine(this.last)?.steers ? 0x2000 : 0)), 0, 0); }
  /** One at a time, as the engine has it, and each is answered as a trainer would: by its number, and whether it was done. */
  private async write(bytes: Uint8Array) {
    const op = bytes[0]!, aim = aimOf(bytes), answer = (code: number) => { this.point.say(view(128, op, code)); };
    if (aim === undefined) return answer(2); if (!this.gatt.connected) throw new Error(GONE); if (!aim) return answer(1);
    try { const n = await this.d.ask('trainer', aim); this.last = n; this.told = !('free' in aim) && !!n.aim; this.lost = 0; answer(n.aim || 'free' in aim ? 1 : 4); } catch (e) { const { code } = e as { code?: string }; /* (it's only gone for a moment, which is never the trainer saying no) */ if (code === 'off') throw new Error(GONE); answer(code === 'refused' ? 5 : 4); }
  }
  private stop() { this.off(); this.off = () => {}; this.gatt.connected = false; }
  private leave() { if (!this.gatt.connected) return; const steered = this.told; this.told = false; this.stop(); if (steered) void this.d.ask('trainer', { how: 'aim', free: true }).catch(() => {}); }
  private gone() { if (!this.gatt.connected) return; this.told = false; this.stop(); this.dispatchEvent(new Event('gattserverdisconnected')); }
}

/** What the engine's given for `navigator.bluetooth`. */
export function appBluetooth(d: TrainerDeps) {
  const all = new Map<string, Device>(), one = (role: Role, is: Joined) => { const had = all.get(`${role} ${is.id}`); if (had) return had; const made = new Device(d, role, is); all.set(`${role} ${is.id}`, made); return made; };
  return {
    roles: ['trainer', 'heart'] as const,
    async getDevices() { const was = await d.joined(); return (['trainer', 'heart'] as const).flatMap((r) => was[r] ? [one(r, was[r])] : []); },
    async requestDevice({ filters }: { filters?: { services?: (number | string)[] }[] }) {
      const role = ROLE[Number(filters?.[0]?.services?.[0])]; if (!role) throw Object.assign(new Error(), { say: 'The app can’t join one of those yet.' });
      const is = await d.choose(role);
      // (as a browser has it, for someone who shut its list)
      if (!is) throw new DOMException('They cancelled it.', 'NotFoundError'); d.join(role, is); return one(role, is);
    },
  };
}
/** Those that say a heart rate, and those that haven't said yet what they do. */
export const hearts = (all: RideSensor[]): RideSensor[] => all.filter((s) => !s.gives.length || s.gives.includes('hr'));
