// Apple's model on this iPhone, as a Brain: what it's asked goes over the bridge (native.ts), each look-up it wants is done here on the
// page and what was found goes back, and its words come as they're written. It has room for only so much, counting everything, so what's
// found is cut to what's left; and when it was still too long, it's asked once more with less. Tests and the trial put their own in.
import { load } from '../../../load.ts';
import { bridge } from '../../../parts/in-app.ts';
import type { FromApp } from '../../../native.ts';
import type { Args, Brain, Field, Found, Look, Run } from './types.ts';

/** What's over the question itself, which is always the last of what it's given (./words.ts). */
export const THEY_SAY = 'THEY SAY\n';
type Native = Pick<typeof import('../../../native.ts'), 'ask' | 'minding'>;
type Heard = Extract<FromApp, { t: 'look' | 'wrote' }>;
/** Near enough, and never too few: figures and names take more of them than plain words do. */
export const tokens = (s: string): number => Math.ceil(s.length / 3.4);
export const fieldTokens = (f: Field): number => 8 + tokens(f.name + f.about) + (f.is === 'choice' ? tokens(f.of.join('","')) : f.is === 'thing' ? f.of.reduce((n, x) => n + fieldTokens(x), 0) : f.is === 'list' ? (f.of ?? []).reduce((n, x) => n + fieldTokens(x), 6) : 0);
export const lookTokens = (l: Pick<Look, 'name' | 'about' | 'takes'>): number => 14 + tokens(l.name + l.about) + l.takes.reduce((n, f) => n + fieldTokens(f), 0);
/** The most of any one look-up it's told (types.ts), the longest one's waited for, and the longest all of it may take. */
export const LOOKING = 20_000; const FOUND = 1200, LONGEST = 110_000, USUAL = 60_000;
/** One that has something written waits for the writing: a page of it is most of a minute. (ios/App/Mind.swift stops its own clock for a look-up while something's being written, and stops everything at `inAll`.) */
export const longFor = (name: string): number => /^(?:write_|pack_for|plan_trip|invite_)/.test(name) ? 75_000 : LOOKING;

/** Only what was asked for, as what it was asked for: a look-up never has to wonder about a number that came as words. What isn't there is left out. */
export function argsFor(takes: readonly Field[], raw: unknown): Args {
  const had = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Args : {}, out: Args = {};
  const one = (f: Field, v: unknown): unknown => {
    if (v === undefined || v === null) return undefined;
    switch (f.is) {
      case 'text': { const s = typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''; return s.trim() && !/^(?:null|none|n\/a|undefined|unknown)$/i.test(s.trim()) ? s.trim().slice(0, 4000) : undefined; }
      case 'number': { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(/[£,\s]/g, '')) : NaN; return Number.isFinite(n) ? n : undefined; } case 'yes': return typeof v === 'boolean' ? v : /^(?:true|yes)$/i.test(String(v)) ? true : /^(?:false|no)$/i.test(String(v)) ? false : undefined;
      case 'choice': return f.of.find((x) => x.toLowerCase() === String(v).trim().toLowerCase()); case 'thing': return typeof v === 'object' ? argsFor(f.of, v) : undefined;
      case 'list': { const all = (Array.isArray(v) ? v : typeof v === 'string' && !f.of ? v.split(/\s*[,;\n]\s*/) : [v]).slice(0, f.most ?? 40), of = f.of; return all.map((x) => of ? x && typeof x === 'object' ? argsFor(of, x) : undefined : one({ name: '', about: '', is: 'text' }, x)).filter((x) => x !== undefined && (typeof x !== 'object' || Object.keys(x as object).length > 0)); }
    }
  };
  for (const f of takes) { const v = one(f, had[f.name]); if (v !== undefined) out[f.name] = v; } return out;
}
export const read = (json: string): unknown => { try { return JSON.parse(json); } catch { return undefined; } };
/** To so many letters, at the end of a line or a word. */
export const cutTo = (s: string, most: number): string => { if (s.length <= most) return s; const t = s.slice(0, Math.max(0, most - 1)), line = t.lastIndexOf('\n'), word = t.search(/\s+\S*$/); return `${line > most * .6 ? t.slice(0, line) : word > most * .4 ? t.slice(0, word) : t}…`; };
export const GONE = 'That couldn’t be looked up just now. Say so if it matters, and don’t guess.'; const SPENT = 'There’s no room to look anything else up. Answer now from what’s been found.', NONE = 'There’s no such look-up. Use one you’ve been given, or answer.';

/** What's kept free for what's looked up: less of it with fewer to look with, so that something long they've pasted has the room instead. */
export const asideOf = (room: number, looks: number): number => looks ? Math.min(room * .3, 2400, 400 + looks * 250) : 0;
/** To so many letters, out of the middle: what's asked is at the end of it, so that's what's kept, whole where it can be. `cut`: some of what they said has gone. */
function middled(text: string, space: number): { text: string; cut?: true } {
  if (text.length <= space) return { text }; const from = text.lastIndexOf(THEY_SAY), asked = from < 0 ? 0 : text.length - from + 2, tail = Math.floor(Math.min(Math.max(space * .62, asked), space * .85));
  return { text: `${cutTo(text, Math.floor(space * .97) - tail)}\n…\n${text.slice(-tail).replace(/^\S*\s/, '')}`, ...(asked > tail ? { cut: true as const } : {}) };
}
/** What each run in hand does with what the app says: one may be going on inside another, when a look-up has something written. */
const going = new Map<string, (d: Heard) => void>();
let nth = 0;
export function brainOver(native: Native, is: { size: 'large' | 'small'; room: number; name: string }): Brain {
  const room = Math.max(2048, is.room), hear = (d: Heard) => going.get(d.id)?.(d);
  async function once(o: Run, less: boolean, had: string[]): Promise<{ text: string; json?: unknown; cut?: true; held?: number } | 'long' | null> {
    const id = `mind-${Date.now().toString(36)}-${++nth}`, looks = o.looks ?? [], most = o.most ?? (is.size === 'large' ? 1100 : 700), shape = (o.shape ?? []).reduce((n, f) => n + fieldTokens(f), 0), fixed = tokens(o.instructions) + looks.reduce((n, l) => n + lookTokens(l), 0) + shape + most, more = o.talk?.more;
    const { text, cut } = middled(o.text, Math.max(300, (room - fixed - asideOf(room, looks.length)) * (less ? .55 : 1)) * 3.4); /* (what's in it once it's answered, but for what's looked up and what it says) */ const into = (on: boolean): number => on && more ? more.used + shape + tokens(more.text) : fixed - most + tokens(text), from = room - most - into(true); let left = from;
    const found = async (d: Extract<Heard, { t: 'look' }>) => {
      const l = looks.find((x) => x.name === d.name), give = (text: string) => { left -= tokens(text) + 20; native.ask('mind.found', { id, call: d.call, text }).catch(() => {}); }; if (!l || !o.ctx) return give(NONE); if (left < 150) return give(SPENT); left -= tokens(d.args) + 20;
      const a = argsFor(l.takes, read(d.args)); if (longFor(l.name) > LOOKING) longer(); o.looking?.(l, a); let f: Found, t: ReturnType<typeof setTimeout> | undefined;
      try { f = await Promise.race([l.run(a, o.ctx), new Promise<Found>((ok) => { t = setTimeout(() => ok({ text: GONE, facts: [], no: GONE }), longFor(l.name)); })]); } catch { f = { text: GONE, facts: [], no: GONE }; } finally { clearTimeout(t); }
      if (o.signal.aborted || !going.has(id)) return; o.looking?.(l, a, f); const text = cutTo(f.text || f.no || 'Nothing was found.', Math.floor(Math.min(FOUND, Math.max(200, left * 3.4 * (less ? .35 : .55))))); had.push(`${l.busy(a)}: ${text}`); give(text);
    };
    let stopped = () => {}; const stop = new Promise<null>((ok) => { stopped = () => { native.ask('mind.stop', { id }).catch(() => {}); ok(null); }; }), began = Date.now(); let clock = setTimeout(() => stopped(), o.long ? LONGEST : USUAL);
    /* (only something long to write is worth so long a wait: asked for, or by a look-up that has it written, from when that's begun) */ const longer = () => { clearTimeout(clock); clock = setTimeout(() => stopped(), Math.max(0, began + LONGEST - Date.now())); }; o.signal.addEventListener('abort', stopped);
    going.set(id, (d) => { if (d.t === 'wrote') { if (!o.signal.aborted) o.live?.(d.text); } else void found(d); }); native.minding.on = hear;
    try {
      const said = await Promise.race([stop, native.ask('mind.run', { id, instructions: o.instructions, text, ...(looks.length ? { looks: looks.map(({ name, about, takes }) => ({ name, about, takes })) } : {}), ...(o.shape ? { shape: o.shape } : {}), ...(o.pic ? { pic: o.pic } : {}), ...(o.loose ? { loose: true as const } : {}), ...(o.talk ? { talk: { id: o.talk.id, ...(more ? { more: more.text } : {}) } } : {}), most, ...(o.live ? { live: true as const } : {}) })]);
      if (!said || o.signal.aborted) return null; return { text: said.text, ...(said.json === undefined ? {} : { json: read(said.json) }), ...(cut ? { cut } : {}), ...(o.talk && said.held ? { held: said.used ?? into(!!said.on) + from - left + tokens(said.text) } : {}) };
    } catch (e) { return (e as { code?: string }).code === 'wrong' ? 'long' : null; } finally { clearTimeout(clock); o.signal.removeEventListener('abort', stopped); going.delete(id); }
  }
  return {
    size: is.size, room: is.room, name: is.name,
    async run(o) {
      if (o.signal.aborted) return null; const had: string[] = [], first = await once(o, false, had); if (first !== 'long') return first; if (o.signal.aborted) return null;
      // (what was found the first time is handed to it, and isn't looked up twice. A picture takes room that can't be counted here, and the words on it are in what's asked: they go without it. Nor is what's asked with less the start of anything)
      const { pic: _, talk: __, ...bare } = o, again = await once(had.length ? { ...bare, looks: (o.looks ?? []).slice(0, 4), text: `ALREADY FOUND\n${had.map((h) => cutTo(h, is.size === 'large' ? 700 : 350)).join('\n')}\n\n${o.text}` } : { ...bare, ...(o.looks ? { looks: o.looks.slice(0, 6) } : {}) }, true, had); return again === 'long' ? null : again;
    },
  };
}
/** Whether the app records a ride indoors, so that's where one begins (../../../native/here.ts says it for a page). */
export const insideHere = async (): Promise<boolean> => { /* (in a browser there’s nothing to ask, nor anything to fetch) */ if (!bridge()) return false; const h = (await load.quietly(() => import('../../../native.ts')).catch(() => null))?.hello.peek(); return h?.native === 'on' && !!h.can.inside; };
/** Apple's, where this is the iPhone app, the phone has it, and they haven't turned it off. Null anywhere else. */
export async function theBrain(): Promise<Brain | null> {
  const [engine, native] = await Promise.all([load.quietly(() => import('../engine.ts')), load.quietly(() => import('../../../native.ts'))]).catch(() => [null, null] as const); if (!engine || !native) return null;
  const is = await engine.mindHere().catch(() => null); return is && brainOver(native, is);
}
