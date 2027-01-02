// What has to be so of any page of Settings (../src/native/settled-bits.ts), and keeping the made-up ones that the app's own tests and its gallery draw.
import assert from 'node:assert/strict';
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import type { Page } from '../src/native/page-bits.ts'; import type { Act, Part, Row } from '../src/native/paper.ts'; import type { TuneRow } from '../src/native/parts-tune.ts';

export const OVER = { notes: [], off: false, wrong: null }, AWAY = { notes: [], off: true, wrong: null };
/** 2 January 2027, a Saturday, at ten in the morning. */
export const NOW = Date.parse('2027-01-02T10:00:00Z'), CLOCK = { now: NOW, zone: 'Europe/London', today: '2027-01-02' };
/** All that can be pressed on it, by what's told. */
export function pressed(p: Page): string[] { const out: string[] = []; const look = (x: unknown): void => { if (Array.isArray(x)) return x.forEach(look); if (!x || typeof x !== 'object') return; const o = x as Partial<Act> & { press?: string; href?: string; turn?: { id: string }; pick?: { id: string }; tick?: { id: string }; k?: string; rows?: unknown }; if (o.press) out.push(o.press); if (o.turn) out.push(o.turn.id); if (o.pick) out.push(o.pick.id); if (o.tick) out.push(o.tick.id); if (o.label && o.id && !o.k && !o.href && !('value' in o)) out.push(o.id); for (const [k, v] of Object.entries(x)) if (k !== 'items') look(v); }; look(p.parts); return out; }
export const at = (path: string, p: Page) => ({ at: path.split('?')[0]!, ...p });
/** Nothing with a colour or a figure on it; nothing pressed by two names, or two things by one; nothing said that isn't words. `name`: it's kept as a made-up page. */
export function isSettled(path: string, p: Page, name?: string): Page {
  const whole = at(path, p); isPaper(whole); const text = JSON.stringify(p); assert.doesNotMatch(text, /undefined|\bNaN\b|\[object|Invalid Date|"(?:title|label|says|text|name|detail|end)":""/, path); assert.equal(p.look, 'plain'); assert.ok(p.up?.href.startsWith('/')); assert.doesNotMatch(text, /"(?:tile|ink)":/, 'nothing here has a colour');
  /* (the app says for itself what one that isn't there is, and takes only words and what to press from what's called so) */ const stands = p.parts.filter((x) => x.id.startsWith('stand')); if (stands.length) { assert.equal(stands.length, p.parts.length, `${path}: some of it would never be seen`); assert.ok(stands.every((x) => x.k === 'say' || x.k === 'acts') && stands.some((x) => x.k === 'say'), path); }
  const all = pressed(p); assert.equal(new Set(all).size, all.length, `${path}: pressed twice: ${all.filter((x, i) => all.indexOf(x) !== i).join(' ')}`);
  for (const x of p.parts as Part[]) if (x.k === 'set') { assert.ok(x.rows.length || x.ends?.length, `${x.id} is empty`); assert.equal(new Set(x.rows.map((r) => r.id)).size, x.rows.length, x.id); for (const r of x.rows) { if (r.pick) assert.ok(r.pick.items.some((i) => i.id === r.pick!.on), `${r.id}: ${r.pick.on}`); assert.ok([r.turn, r.pick, r.act].filter(Boolean).length <= 1, `${r.id} has two things at its end`); assert.ok(!r.turn || !r.href && !r.press, `${r.id} is turned and opens`); } }
  if (name) fixture(name, whole); return p;
}
/** What one of its rows says, by its name. */
export const rowOf = (p: Page, title: string): (Row & TuneRow) | undefined => p.parts.flatMap((x) => x.k === 'set' ? x.rows : x.k === 'list' ? x.rows : []).find((r) => r.title === title) as (Row & TuneRow) | undefined;
export const partOf = (p: Page, id: string) => p.parts.find((x) => x.id === id);
