// The app, and a way to look at any answer as a page does: put on the screen by the app's own useRoute, and taken off it again. It never ships.
import './hands.ts'; import { h, render } from 'preact'; import type { RouteName } from '@inflite/contract'; import { useRoute } from '../../app/src/data.ts';
interface Look { /** asked and answered, or found good as it is; what's on the screen */ data: unknown; at: number; stale: boolean; drawn: number; end(): void }
const all = new Map<string, Look>();
function One({ name, ask, say }: { name: RouteName; ask: object; say(r: { data: unknown; at: number; stale: boolean }): void }) { const r = useRoute(name, ask as never); say(r); return null; }
/** Somebody comes to a page with this on it, and stays. */
const open = (key: string, name: RouteName, ask: object) => { const at = document.createElement('div'), l: Look = { data: undefined, at: 0, stale: true, drawn: 0, end: () => { render(null, at); all.delete(key); } }; all.set(key, l); render(h(One, { name, ask, say: (r) => { l.data = r.data; l.at = r.at; l.stale = r.stale; l.drawn++; } }), at); };
export type Looks = { open: typeof open; at(key: string): unknown; sure(key: string): boolean; close(key: string): void };
declare global { var looks: Looks }
globalThis.looks = { open, at: (k) => all.get(k)?.data, sure: (k) => { const l = all.get(k); return !!l && l.data !== undefined && !l.stale; }, close: (k) => all.get(k)?.end() };
