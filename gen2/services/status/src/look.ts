// The clock: what's in list.ts looked at, and what it comes to.
import type { PartState, StatusPart } from '@inflite/contract';
import { broke, MIN, type Env } from './env.ts';
import { shown, type Asking, type Part } from './list.ts';
import { turns, within, world, type Turns, type World } from './out.ts';
import { incidentsSince, save, seen, type Look } from './save.ts';
import { send } from './tell.ts';

/** How long each may take to answer, and what's slow: of InFlite's, and of what's outside it. */
const WAIT = 10e3, SLOW = 3e3, SLOW_OUT = 4e3;
/** (so that a rule for it can be made where a bot check would turn it away) */
const AGENT = 'InFlite-Status/2';
type Heard = Pick<Look, 'state' | 'ms' | 'why'>;
const lost = (why: string): Heard => ({ state: 'unknown', ms: null, why });
const RANK: Record<PartState, number> = { fine: 0, slow: 1, unknown: 2, down: 3 };
const worst = (all: Heard[]): Heard => all.reduce((a, b) => RANK[b.state] > RANK[a.state] || RANK[b.state] === RANK[a.state] && (b.ms ?? 0) > (a.ms ?? 0) ? b : a);

/** Asks for one address as anyone could. `right`: whether what it gave is a real answer; without it, any answer under 500 is one. */
function ask(w: World, turn: Turns, url: string, slow: number, right?: (text: string) => boolean, init: RequestInit = {}): Promise<Heard & { text?: string }> {
  return turn(async () => {
    const from = w.now();
    try {
      return await within(WAIT, async (signal) => {
        const r = await w.get(url, { redirect: 'manual', cache: 'no-store', ...init, headers: { 'user-agent': AGENT, ...init.headers as Record<string, string> }, signal }), drop = () => { r.body?.cancel().catch(() => {}); };
        // (a bot check, or being asked too often, is about whoever's asking: it says nothing of whether it works)
        if (r.headers.get('cf-mitigated') === 'challenge' || r.status === 403 && /html/i.test(r.headers.get('content-type') ?? '')) { drop(); return lost('bot check'); }
        if (r.status === 429 && right) { drop(); return lost('asked too often'); }
        if (r.status >= 500 || right && r.status !== 200) { drop(); return { state: 'down', ms: null, why: `HTTP ${r.status}` }; }
        const text = right ? await r.text() : (drop(), ''), ms = Math.max(0, Math.round(w.now() - from)); if (right && !right(text)) return { state: 'down', ms: null, why: 'not a real answer' };
        return { state: ms > slow ? 'slow' : 'fine', ms, why: null, text };
      });
    } catch (e) { return { state: 'down', ms: null, why: (e as Error)?.name === 'Silent' ? `no answer in ${WAIT / 1000} s` : 'unreachable' }; }
  });
}
const json = (text: string): Record<string, unknown> | null => { try { const v = JSON.parse(text) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; } };
const answers = (text: string) => { const v = json(text); return !!v && v.error !== true; };
const BUILD = /VERSION = "[0-9a-f]+"/, SCRIPT = /<script type="module"/, SAYS: Record<string, PartState> = { ok: 'fine', slow: 'slow', down: 'down' };

interface Seeing { looks: Look[]; /** the InFlite that answered */ version?: string }
async function looked({ WATCHES: at }: Pick<Env, 'WATCHES'>, which: readonly Part[], w: World, turn = turns()): Promise<Seeing> {
  const has = (...by: Part['how']['by'][]) => which.some((p) => by.includes(p.how.by)), page = async () => worst(await Promise.all([ask(w, turn, `${at}/`, SLOW, (t) => SCRIPT.test(t)), ask(w, turn, `${at}/sw.js`, SLOW, (t) => BUILD.test(t))]));
  const opening = has('page') ? page() : null, entering = has('signin') ? ask(w, turn, `${at}/v2/signin/start`, SLOW, answers, { method: 'POST', headers: { 'content-type': 'application/json', origin: at }, body: '{"purpose":"signin"}' }) : null;
  const health = has('health', 'signin') ? ask(w, turn, `${at}/v2/health`, SLOW, (t) => Array.isArray(json(t)?.parts)) : null, one = ({ url, open }: Asking) => ask(w, turn, url, SLOW_OUT, open ? undefined : answers);
  const others = new Map(which.flatMap((p) => p.how.by === 'asking' ? [[p.id, Promise.all(p.how.all.map(one)).then(worst)] as const] : []));
  // (read by hand and a part at a time: InFlite is sent without this page, so its answer may have come to say more than this copy knows)
  const h = health && await health, said = json(h?.text ?? ''), says = new Map((said?.parts as unknown[] ?? []).flatMap((x) => { const { id, state } = (x ?? {}) as { id?: unknown; state?: unknown }; return typeof id === 'string' && typeof state === 'string' && SAYS[state] ? [[id, SAYS[state]] as const] : []; }));
  // (health not answering while InFlite opens is only that: it can't be said of the parts it speaks for)
  const shut = h && !said && (await (opening ?? page())).state === 'down', of = (id: string): Heard => { const state = says.get(id); return state ? { state, ms: null, why: state === 'fine' ? null : 'by its own account' } : shut ? { state: 'down', ms: null, why: 'InFlite doesn’t open' } : lost(said ? 'health doesn’t say' : 'health didn’t answer'); };
  const looks = await Promise.all(which.map(async ({ id: part, how }): Promise<Look> => {
    if (how.by === 'page') return { part, ...await opening! }; if (how.by === 'asking') return { part, ...await others.get(part)! }; if (how.by === 'health') return { part, ...of(how.id) };
    // (either of the two may be all there is to go on; with both, the worse stands)
    const { state, ms, why } = await entering!, told = says.has(how.id) ? of(how.id) : null, both = !told ? { state, ms, why } : state === 'unknown' ? told : RANK[told.state] > RANK[state] ? { ...told, ms } : { state, ms, why }; return { part, ...both, ms: both.state === 'down' ? null : both.ms };
  }));
  const version = typeof said?.version === 'string' && /^\d+\.\d+\.\d+$/.test(said.version) ? said.version : undefined; return { looks: looks.map(({ part, state, ms, why }) => ({ part, state, ms, why })), ...(version && { version }) };
}
const down = (all: readonly Look[]) => all.length > 0 && all.every((l) => l.state === 'down');
/** Everything failing at once is this page's own way out, and nobody else's trouble. When only some were asked, a few that were fine are too, before any of it's believed. */
async function seeing(env: Pick<Env, 'WATCHES'>, which: readonly Part[], w: World): Promise<Seeing> {
  const all = await looked(env, which, w); if (!down(all.looks)) return all;
  const rest = shown.filter((p) => !which.some((x) => x.id === p.id)).sort((a, b) => Number(b.how.by === 'asking') - Number(a.how.by === 'asking')).slice(0, 3);
  return rest.length && !down((await looked(env, rest, w)).looks) ? all : { looks: all.looks.map((l) => ({ part: l.part, ...lost('nothing at all answered') })) };
}
/** Looks, and keeps nothing: for the clock, and for the page when what's kept can't be read. */
export const look = async (env: Pick<Env, 'WATCHES'>, which: readonly Part[] = shown, w: World = world): Promise<Look[]> => (await seeing(env, which, w)).looks;

const FIVE = 5 * MIN, slot = (t: number) => Math.floor(t / FIVE);
/** Each minute. Once in every five it looks at everything, and that's counted (one that was missed is made up for in the next minute). In between, only at what was wrong when it last looked, or is in something that isn't over. Then whoever's to be told is, until there's a quarter of the minute left. */
export async function tick(env: Env, now: number, w: World = world): Promise<void> {
  const until = w.now() + MIN * 3 / 4;
  try {
    const [was, open, last] = await Promise.all([seen(env.DB), incidentsSince(env.DB, now), env.DB.prepare('SELECT at FROM checks WHERE counted = 1 ORDER BY at DESC LIMIT 1').first<number>('at')]), whole = last === null || slot(last) < slot(now);
    const again = new Set<StatusPart>([...was.filter((s) => s.bad > 0 || s.state === 'down').map((s) => s.part), ...open.flatMap((x) => x.kind === 'auto' ? x.parts : [])]), which = whole ? shown : shown.filter((p) => again.has(p.id));
    // (one that's in it but no longer looked at mustn't hold it open)
    if (which.length || open.some((x) => x.kind === 'auto')) { const { looks, version } = await seeing(env, which, w); await save(env, was, looks, now, whole, version); }
  } catch (e) { broke('look', e); }
  try { await send(env, w.now(), until, w); } catch (e) { broke('tell', e); }
}
