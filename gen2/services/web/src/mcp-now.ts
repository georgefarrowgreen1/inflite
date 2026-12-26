// The July 2026 version of the Model Context Protocol, and only that one. Each request stands alone: it says its version and what the app can do, and there's
// no hello before it. The tools, and what they answer, are the older versions' own (./mcp.ts), which hands them in.
// Whatever an app sends here, in its headers, what it says it can do or its answers, is only the app's word. Who's asking, and what they may do, is never read from it.
import type { Actor } from '@inflite/contract';
import { byForm, came, type Outcome } from './assist.ts';
import { asSystem, send } from './calls.ts';
import { SHOWS, offered, onCards, withCards } from './card-tools.ts';
import { listed, readOne } from './cards.ts';
import type { World } from './env.ts';
import { stopped } from './guard.ts';
import type { Waits } from './mcp.ts';
import { withJob } from './jobs.ts';
import { RELEASE } from './openapi.ts';
import { SKILLS, skillAt, skills, wordsAt } from './skills.ts';

export const NOW = '2026-07-28';
const META = 'io.modelcontextprotocol/', VERSION = `${META}protocolVersion`, CAN = `${META}clientCapabilities`;
/** How long an app may keep the list of tools, and what it's told as it starts. What it may do is looked at each time it asks for something, whatever it kept. */
const KEPT = { ttlMs: 300_000, cacheScope: 'private' } as const;
/** What it's told of itself isn't kept while it's paused: it may be let go on at any moment. */
const kept = (a: Actor) => ({ ...KEPT, ttlMs: a.held ? 0 : KEPT.ttlMs });
/** What says a request is for a tool or a thing by name, in `Mcp-Name`. */
const NAMED = new Map([['tools/call', 'name'], ['prompts/get', 'name'], ['resources/read', 'uri']]);

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag | undefined => v && typeof v === 'object' && !Array.isArray(v) ? v as Bag : undefined;
/** What the app says it can do. It's read from each request, as it may change between them, and says only how it can be asked and never what it may do. */
export interface ClientCapabilities { elicitation?: { form?: object; url?: object }; extensions?: Record<string, unknown> }
function canOf(v: Bag): ClientCapabilities {
  const e = bag(v.elicitation), form = e && (bag(e.form) ?? (e.url === undefined && e.form === undefined ? {} : undefined)), url = bag(e?.url), extensions = bag(v.extensions);
  // (one that says neither way can show a form: that's what the standard has it mean)
  return { ...(e ? { elicitation: { ...(form ? { form } : {}), ...(url ? { url } : {}) } } : {}), ...(extensions ? { extensions } : {}) };
}

/** What ./mcp.ts has for every version. */
export interface Tools { older: readonly string[]; hello(w: World, a: Actor): Promise<string>; list(w: World, a: Actor): Promise<object[]>; use(w: World, a: Actor, params: Bag, waits?: Waits, chat?: { answered: boolean; shut: boolean }): Promise<object | null> }

/* ---- a yes, without leaving the chat ---- */
/** Puts a change that waits to its person, once: by a form in the chat, where that's what they've chosen and it may be (`byForm`), and otherwise by a link to it in InFlite, which holds which
 *  change it is and nothing else. The app then sends the same request again, which finds the same change (core's ten minutes), so nothing it has to bring back is needed or read. Its own word
 *  for what they pressed is `answer`. For a link that's a yes to nothing: how the change stands is looked up. For a form it's one only if a form is what was sent, and all of it still holds. */
const put = (w: World, who: Actor, can: ClientCapabilities, answer: unknown): Waits => async (out: Outcome) => {
  const link = !!can.elicitation?.url; if (!can.elicitation && answer === undefined) return null; const a = await withJob(w, who);
  const id = out.change, as = asSystem(a), s = await send(w, 'plans.one', as, { params: { id } }), now = async (x: typeof s) => ({ out: await came(w, a, id, x), plan: x.plan }); if (s.state !== 'proposed') return now(s);
  // (an answer is to the one it was asked about, by name. What's here may have taken that one's place since)
  const of = s.plan?.id ?? id; if (answer !== undefined && s.shown) {
    const got = answerOf(answer, of), may = s.shown === 'form' && byForm(s, a, can), steps = may && got.action === 'accept' ? ticked(got.content, s.plan!.steps) : null;
    // (they may have had their forty for the hour, and then it still waits, and says so as anything does)
    return steps?.length ? await now(await send(w, 'plans.yes', as, { body: { id: of, how: 'form', steps } })) : unanswered(out, a, got.action === 'decline' || steps ? 'no' : got.action === 'cancel' ? 'shut' : 'nothing');
  }
  // (one its person has changed is theirs by now, and not what the app would be asking about)
  if (!s.plan || s.shown) return null; const form = byForm(s, a, can), chat = !form && a.acts === 'ask' && byForm(s, { ...a, acts: 'chat' }, can); if (!form && !link && !chat) return null;
  const { first } = await send(w, 'plans.shown', as, { body: { id, ...(form ? { how: 'form' } : link ? { how: 'link' } : {}), ...(chat ? { chat } : {}) } }); if (!first) return null;
  return asking(form ? formOf(s.plan.steps) : { mode: 'url', message: `${s.plan.title}. It needs your yes in InFlite.`, url: out.open! }, of);
};
/** What's put to them, in the shape the standard has for it. */
export const asking = (params: object, name = 'approve') => ({ asks: { resultType: 'input_required', inputRequests: { [name]: { method: 'elicitation/create', params } } } });
type Steps = { id: string; do: string; say: string }[];
/** A box for each, ticked to begin with, in InFlite's own words for it. (None is `required`: a box that's unticked may come back as nothing at all) */
function formOf(steps: Steps) {
  const one = steps.length === 1;
  return { mode: 'form', message: `Add ${one ? 'this' : 'these'} to InFlite? ${one ? 'It’s' : 'They’re'} only yours.`, requestedSchema: { type: 'object', properties: Object.fromEntries(steps.map((s, i) => [`s${i}`, { type: 'boolean', title: s.say, default: true }])) } };
}
const answerOf = (v: unknown, name: string): { action?: unknown; content?: unknown } => { const all = bag(v); return (all && Object.hasOwn(all, name) ? bag(all[name]) : undefined) ?? {}; };
/** The steps that came back ticked. Null when there's anything in it that wasn't asked, or that isn't a tick: then none of it's taken for an answer. */
function ticked(content: unknown, steps: Steps): string[] | null {
  const c = bag(content), names = new Map(steps.map((s, i) => [`s${i}`, s.id])); return c && Object.entries(c).every(([k, v]) => names.has(k) && typeof v === 'boolean') ? [...names].flatMap(([k, id]) => c[k] === true ? [id] : []) : null;
}
/** It still waits. That's a mistake of the app's only if it was sent back as answered: closed, or turned down, it's an ordinary answer. (A no in the chat is only the app's word as well, so the change goes on waiting) */
const unanswered = (out: Outcome, a: Actor, why: 'no' | 'shut' | 'nothing') => ({ out: { ...out, say: `${a.name} ${why === 'no' ? 'didn’t say yes in the chat' : 'hasn’t answered yet'}. It’s waiting in InFlite. Use check_change later.` }, ...(why === 'nothing' ? { wrong: true as const } : {}) });

/** Whether it's this version that's being spoken, by what's in it or by its header. What says hello first is an older one. */
export function isNow(m: unknown, header: string | null): boolean {
  const says = (x: unknown) => bag(bag(bag(x)?.params)?._meta)?.[VERSION] !== undefined; return Array.isArray(m) ? header === NOW || m.some(says) : bag(m)?.method !== 'initialize' && (header === NOW || says(m));
}
export async function latest(w: World, r: Request, a: Actor, m: unknown, x: Tools): Promise<Response> {
  const q = bag(m), id = typeof q?.id === 'string' || typeof q?.id === 'number' ? q.id : null;
  const no = (status: number, code: number, message: string, data?: object) => Response.json({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } }, { status });
  const ok = (result: object) => Response.json({ jsonrpc: '2.0', id, result: { resultType: 'complete', ...result, _meta: { [`${META}serverInfo`]: { name: 'inflite', title: 'InFlite', version: RELEASE } } } });
  if (!q || q.jsonrpc !== '2.0' || typeof q.method !== 'string' || q.id !== undefined && id === null) return no(400, -32600, 'Send one request at a time.');
  // (it's only being told something, and there's nothing here that would be done with it)
  if (id === null) return new Response(null, { status: 202 });
  const params = bag(q.params) ?? {}, meta = bag(params._meta), v = meta?.[VERSION], can = bag(meta?.[CAN]), about = NAMED.get(q.method), name = about && params[about], head = (h: string) => r.headers.get(h), unlike = (h: string) => no(400, -32020, `The ${h} header has to be there, and say what the request does.`);
  if (typeof v !== 'string') return no(400, -32602, `Say which version this is, in _meta, as ${VERSION}.`);
  if (head('mcp-protocol-version') !== v) return unlike('MCP-Protocol-Version');
  if (v !== NOW) return no(400, -32022, 'InFlite doesn’t have that version.', { supported: [NOW, ...x.older], requested: v.slice(0, 40) });
  if (!can) return no(400, -32602, `Say what you can do, in _meta, as ${CAN}.`);
  if (head('mcp-method') !== q.method) return unlike('Mcp-Method');
  if (about) { if (typeof name !== 'string') return no(400, -32602, `Say which one, as \`${about}\`.`); if (head('mcp-name') !== name) return unlike('Mcp-Name'); }
  // (stopped, it’s still answered, as in the older versions: it hears by whom and nothing else of theirs, and each tool is refused at the gate)
  if (a.held && !['server/discover', 'tools/list', 'tools/call'].includes(q.method)) return no(200, -32603, stopped(a));
  // (one that can show InFlite's cards says so each time. Without that, it's told of none, and they're not there)
  const cards = offered(a, can);
  switch (q.method) {
    case 'server/discover': return ok({ supportedVersions: [NOW, ...x.older], capabilities: { tools: {}, resources: {}, extensions: { [SKILLS]: {}, ...(cards ? SHOWS.extensions : {}) } }, instructions: await x.hello(w, a), ...kept(a) });
    case 'tools/list': { const all = await x.list(w, a); return ok({ tools: cards ? withCards(a, all) : all, ...kept(a) }); }
    case 'tools/call': {
      const c = canOf(can), back = params.inputResponses, chat = c.elicitation?.url ? { answered: back !== undefined, shut: ['decline', 'cancel'].includes(String(bag(bag(back)?.approve)?.action)) } : undefined;
      // (a change that waits is put to its person once: on a card where there's one to show, and otherwise by a form or a link)
      const got = await (cards ? onCards(w, a, params, (w, a, p) => x.use(w, a, p, undefined, chat)) : x.use(w, a, params, put(w, a, c, back), chat)); return got ? ok(got) : no(200, -32602, 'There’s no tool with that name.');
    }
    // (the guides are there for all of them, and are listed by themselves, as what they are)
    case 'resources/list': return ok(cards ? listed(NOW) : { resources: [], ...KEPT });
    case 'resources/read': { const words = wordsAt(name); if (words) return ok({ contents: [words], ...KEPT }); if (!cards) return no(200, -32602, 'There’s nothing at that address.'); const got = readOne(name, NOW); return got.error ? no(200, got.error.code, got.error.message) : ok(got.result); }
    case 'skills/list': return ok({ skills, ...KEPT });
    case 'skills/get': { const skill = skillAt(params.uri); return skill ? ok({ skill, ...KEPT }) : no(200, -32602, 'There’s no guide at that address.'); }
  }
  return no(404, -32601, 'InFlite doesn’t have that method.');
}
