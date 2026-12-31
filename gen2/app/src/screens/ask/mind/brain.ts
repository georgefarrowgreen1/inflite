// Apple's model on this iPhone, as a Brain: what it's asked goes over the bridge (native.ts), each look-up it wants is done here on the
// page and what was found goes back, and its words come as they're written. It has room for only so much, counting everything, so what's
// found is cut to what's left; and when it was still too long, it's asked once more with less. Tests and the trial put their own in.
import { load } from '../../../load.ts';
import type { FromApp } from '../../../native.ts';
import type { Args, Brain, Field, Found, Look, Run } from './types.ts';

type Native = Pick<typeof import('../../../native.ts'), 'ask' | 'minding'>;
type Heard = Extract<FromApp, { t: 'look' | 'wrote' }>;
/** Near enough, and never too few: figures and names take more of them than plain words do. */
export const tokens = (s: string): number => Math.ceil(s.length / 3.4);
export const fieldTokens = (f: Field): number => 8 + tokens(f.name + f.about) + (f.is === 'choice' ? tokens(f.of.join('","')) : f.is === 'thing' ? f.of.reduce((n, x) => n + fieldTokens(x), 0) : f.is === 'list' ? (f.of ?? []).reduce((n, x) => n + fieldTokens(x), 6) : 0);
export const lookTokens = (l: Pick<Look, 'name' | 'about' | 'takes'>): number => 14 + tokens(l.name + l.about) + l.takes.reduce((n, f) => n + fieldTokens(f), 0);
/** The most of any one look-up it's told (types.ts), the longest one's waited for, and the longest all of it may take. */
export const LOOKING = 20_000; const FOUND = 1200, LONGEST = 60_000;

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

/** What each run in hand does with what the app says: one may be going on inside another, when a look-up has something written. */
const going = new Map<string, (d: Heard) => void>();
let nth = 0;
export function brainOver(native: Native, is: { size: 'large' | 'small'; room: number; name: string }): Brain {
  const room = Math.max(2048, is.room), hear = (d: Heard) => going.get(d.id)?.(d);
  async function once(o: Run, less: boolean, had: string[]): Promise<{ text: string; json?: unknown } | 'long' | null> {
    const id = `mind-${Date.now().toString(36)}-${++nth}`, looks = o.looks ?? [], most = o.most ?? (is.size === 'large' ? 1100 : 700), fixed = tokens(o.instructions) + looks.reduce((n, l) => n + lookTokens(l), 0) + (o.shape ?? []).reduce((n, f) => n + fieldTokens(f), 0) + most;
    // (what's asked is at the end of it, so that's what's always kept)
    const aside = looks.length ? Math.min(room * .3, 2400) : 0, space = Math.max(300, (room - fixed - aside) * (less ? .55 : 1)) * 3.4, text = o.text.length > space ? `${cutTo(o.text, Math.floor(space * .35))}\n…\n${o.text.slice(-Math.floor(space * .62)).replace(/^\S*\s/, '')}` : o.text; let left = room - fixed - tokens(text);
    const found = async (d: Extract<Heard, { t: 'look' }>) => {
      const l = looks.find((x) => x.name === d.name), give = (text: string) => { left -= tokens(text) + 20; native.ask('mind.found', { id, call: d.call, text }).catch(() => {}); }; if (!l || !o.ctx) return give(NONE); if (left < 150) return give(SPENT); left -= tokens(d.args) + 20;
      const a = argsFor(l.takes, read(d.args)); o.looking?.(l, a); let f: Found, t: ReturnType<typeof setTimeout> | undefined;
      try { f = await Promise.race([l.run(a, o.ctx), new Promise<Found>((ok) => { t = setTimeout(() => ok({ text: GONE, facts: [], no: GONE }), LOOKING); })]); } catch { f = { text: GONE, facts: [], no: GONE }; } finally { clearTimeout(t); }
      if (o.signal.aborted || !going.has(id)) return; o.looking?.(l, a, f); const text = cutTo(f.text || f.no || 'Nothing was found.', Math.floor(Math.min(FOUND, Math.max(200, left * 3.4 * (less ? .35 : .55))))); had.push(`${l.busy(a)}: ${text}`); give(text);
    };
    let stopped = () => {}; const stop = new Promise<null>((ok) => { stopped = () => { native.ask('mind.stop', { id }).catch(() => {}); ok(null); }; }), clock = setTimeout(() => stopped(), LONGEST); o.signal.addEventListener('abort', stopped);
    going.set(id, (d) => { if (d.t === 'wrote') { if (!o.signal.aborted) o.live?.(d.text); } else void found(d); }); native.minding.on = hear;
    try {
      const said = await Promise.race([stop, native.ask('mind.run', { id, instructions: o.instructions, text, ...(looks.length ? { looks: looks.map(({ name, about, takes }) => ({ name, about, takes })) } : {}), ...(o.shape ? { shape: o.shape } : {}), ...(o.pic ? { pic: o.pic } : {}), ...(o.loose ? { loose: true as const } : {}), most, ...(o.live ? { live: true as const } : {}) })]);
      if (!said || o.signal.aborted) return null; return { text: said.text, ...(said.json === undefined ? {} : { json: read(said.json) }) };
    } catch (e) { return (e as { code?: string }).code === 'wrong' ? 'long' : null; } finally { clearTimeout(clock); o.signal.removeEventListener('abort', stopped); going.delete(id); }
  }
  return {
    size: is.size, room: is.room, name: is.name,
    async run(o) {
      if (o.signal.aborted) return null; const had: string[] = [], first = await once(o, false, had); if (first !== 'long') return first; if (o.signal.aborted) return null;
      // (what was found the first time is handed to it, and isn't looked up twice)
      const again = await once(had.length ? { ...o, looks: (o.looks ?? []).slice(0, 4), text: `ALREADY FOUND\n${had.map((h) => cutTo(h, is.size === 'large' ? 700 : 350)).join('\n')}\n\n${o.text}` } : { ...o, looks: o.looks?.slice(0, 6) }, true, had); return again === 'long' ? null : again;
    },
  };
}
/** Apple's, where this is the iPhone app, the phone has it, and they haven't turned it off. Null anywhere else. */
export async function theBrain(): Promise<Brain | null> {
  const [engine, native] = await Promise.all([load.quietly(() => import('../engine.ts')), load.quietly(() => import('../../../native.ts'))]).catch(() => [null, null] as const); if (!engine || !native) return null;
  const is = await engine.mindHere().catch(() => null); return is && brainOver(native, is);
}
