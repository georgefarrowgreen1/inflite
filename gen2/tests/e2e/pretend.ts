// A pretend iPhone app, put in the page before it starts: it hears what the page says to it, and says what a finger does there.
import type { Paper } from '../../app/src/native/paper.ts';

interface Says { do: string; path?: string; stays?: boolean; paper?: Paper }
export interface Pretend { papers: Record<string, Paper | null>; path: string; /** Back only changes what's asked of the page that's here */ stays?: boolean; says(d: object): void }
declare global { var pretend: Pretend }
/** (which app it is: 3, unless `pretend.native` is put in this tab's own storage first, and one that keeps pages where `pretend.keeps` is. The pass it's given is kept there too, as a phone keeps it, so the page asks for one and no more) */
export const standIn = () => {
  const hello = { v: 1, app: { version: '3.66.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: Number(sessionStorage.getItem('pretend.native') ?? 3), keeps: !!sessionStorage.getItem('pretend.keeps') }, native: 'on', pass: JSON.parse(sessionStorage.getItem('pretend.pass') ?? 'null') as unknown, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const it: Pretend = globalThis.pretend = { papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.at') { it.path = m.path!; it.stays = m.stays === true; } if (m.do === 'native.paper') it.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') it.papers[m.path!] = null; if (m.do === 'token.set') { hello.pass = { account: m.account, id: m.id, expires: m.expires }; sessionStorage.setItem('pretend.pass', JSON.stringify(hello.pass)); }
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] }
      // (a strap that's theirs, joined by itself, and somebody else's pedals: `sessionStorage` 'pretend.away' is the strap out of hearing)
      : m.do === 'ride.sensors' ? { bluetooth: 'on', looking: true, sensors: [{ id: 's1', name: 'Chest strap', gives: ['hr'], mine: true, ...(sessionStorage.getItem('pretend.away') ? { state: 'away' } : { state: 'on', now: { hr: 121 } }) }, { id: 's2', name: 'Pedals', gives: ['pwr'], state: 'found' }] } : null;
  } } } } });
};

export interface PretendRide { stops(): void; /** what the trainer's doing */ trainer(is: string): void; asked: { do: string; [k: string]: unknown }[] }
declare global { var pretendRide: PretendRide }
/** And one that records a ride indoors, put in after that: a trainer that's joined by itself, and somebody who pedals at 200 watts for as long as it's on. What it has is kept as a phone keeps it, and a second's a second. */
export const standInside = () => {
  interface Kept { id: string; account: string; sport: string; started: number; marks: { at: number; is: string }[]; percent: number; trainer: string; waits?: true } const KEY = 'pretend.ride';
  const had = (): Kept | null => JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null, keep = (r: Kept | null) => { if (r) sessionStorage.setItem(KEY, JSON.stringify(r)); else sessionStorage.removeItem(KEY); }, on = (r: Kept) => !['pause', 'end'].includes(r.marks.at(-1)!.is), state = (r: Kept) => r.marks.at(-1)!.is === 'end' ? 'finished' : on(r) ? 'on' : 'paused';
  /** The stretches it was on for. */ const spans = (r: Kept): [number, number][] => r.marks.flatMap((m, i): [number, number][] => m.is === 'start' || m.is === 'resume' ? [[m.at, r.marks[i + 1]?.at ?? Math.max(m.at, Date.now())]] : []), times = (r: Kept) => spans(r).flatMap(([a, z]) => Array.from({ length: Math.max(0, Math.ceil((z - a) / 1000) - 1) }, (_, i) => a + (i + 1) * 1000)), ms = (r: Kept) => spans(r).reduce((n, [a, z]) => n + z - a, 0);
  const now = (r: Kept) => ({ id: r.id, account: r.account, sport: r.sport, state: state(r), ms: ms(r), moving: ms(r), metres: 0, climb: 0, spd: null, acc: null, battery: .8, rows: times(r).length, ...(on(r) ? { hr: 140, pwr: 200, cad: 90 } : {}), inside: { percent: r.percent, trainer: r.trainer, ...(on(r) && r.trainer === 'on' ? { aim: 160 } : {}), ...(r.waits ? { waits: true } : {}) } });
  const mark = (r: Kept, is: string) => { const at = Math.max(Date.now(), (r.marks.at(-1)?.at ?? 0) + 1); if (is !== 'end' && is === r.marks.at(-1)!.is) return; r.marks.push({ at, is }); delete r.waits; keep(r); }, says = () => { const r = had(); if (r) pretend.says({ t: 'ride', now: now(r) }); };
  const packed = (all: number[]) => { const out = new DataView(new ArrayBuffer(all.length * 88)); all.forEach((t, i) => [t, NaN, NaN, NaN, NaN, NaN, NaN, NaN, 140, 200, 90].forEach((v, j) => out.setFloat64(i * 88 + j * 8, v, true))); return new Uint8Array(out.buffer); }, trainer = { found: [{ id: 't1', name: 'Kestrel 5', state: 'on', steers: true }], watts: 110, range: [0, 1500] };
  globalThis.pretendRide = { asked: [], stops: () => { const r = had()!; mark(r, 'pause'); r.waits = true; keep(r); says(); }, trainer: (is) => { const r = had()!; r.trainer = is; keep(r); says(); } }; setInterval(says, 1000);
  const app = (globalThis as unknown as { webkit: { messageHandlers: { inflite: { postMessage(m: object): Promise<unknown> } } } }).webkit.messageHandlers.inflite, was = app.postMessage.bind(app);
  app.postMessage = async (given) => {
    const m = JSON.parse(JSON.stringify(given)) as { do: string; id: string; account: string; sport: string; is: string; to: string; from: number; how: string }, r = had(); if (/^(ride\.(start|mark|turn|done)|trainer)$/.test(m.do)) pretendRide.asked.push(m);
    if (m.do === 'ride.start') { const at = Number(m.id.split('-')[1]); keep({ id: m.id, account: m.account, sport: m.sport, started: at, marks: [{ at, is: 'start' }], percent: 100, trainer: 'on' }); return now(had()!); }
    if (m.do === 'ride.look') return r && now(r); if (m.do === 'ride.mark') { mark(r!, m.is); return now(had()!); } if (m.do === 'ride.turn') { if (m.to === 'take') r!.trainer = 'on'; else r!.percent += m.to === 'easier' ? -3 : 3; keep(r); return now(r!); } if (m.do === 'ride.done') { keep(null); return null; }
    if (m.do === 'ride.rows') { const all = times(r!), bytes = packed(all.slice(m.from)), sha = on(r!) ? undefined : [...new Uint8Array(await crypto.subtle.digest('SHA-256', packed(all)))].map((x) => x.toString(16).padStart(2, '0')).join(''); return { rows: btoa(String.fromCharCode(...bytes)), next: all.length, whole: true, marks: r!.marks, ...(sha ? { sha256: sha } : {}) }; }
    if (m.do === 'trainer') return trainer; const back = await was(given); if (m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set') Object.assign((back as { can: object }).can, { ride: true, inside: true, trainer: true }); return back;
  };
};
