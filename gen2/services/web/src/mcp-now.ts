// The July 2026 version of the Model Context Protocol, and only that one. Each request stands alone: it says its version and what the app can do, and there's
// no hello before it. The tools, and what they answer, are the older versions' own (./mcp.ts), which hands them in.
// Whatever an app sends here, in its headers, what it says it can do or its answers, is only the app's word. Who's asking, and what they may do, is never read from it.
import type { Actor } from '@inflite/contract';
import { SHOWS, offered, onCards, withCards } from './card-tools.ts';
import { listed, readOne } from './cards.ts';
import type { World } from './env.ts';
import { stopped } from './guard.ts';
import { RELEASE } from './openapi.ts';

export const NOW = '2026-07-28';
const META = 'io.modelcontextprotocol/', VERSION = `${META}protocolVersion`, CAN = `${META}clientCapabilities`;
/** How long an app may keep the list of tools, and what it's told as it starts. What it may do is looked at each time it asks for something, whatever it kept. */
const KEPT = { ttlMs: 300_000, cacheScope: 'private' } as const;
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
export interface Tools { older: readonly string[]; hello(w: World, a: Actor): Promise<string>; list(w: World, a: Actor): Promise<object[]>; everyones(): object[]; use(w: World, a: Actor, params: Bag): Promise<object | null> }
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
  // (one that can show InFlite's cards says so each time. Without that, nothing here is any different)
  const cards = offered(a, can), starts = (instructions: string) => ok({ supportedVersions: [NOW, ...x.older], capabilities: { tools: {}, ...(cards ? SHOWS : {}) }, instructions, ...KEPT });
  // (stopped, it hears by whom and nothing else of theirs, and the tools are everyone's, as in the older ones. Each is refused at the gate, in words it can pass on)
  if (a.held && q.method === 'server/discover') return starts(stopped(a)); if (a.held && q.method === 'tools/list') return ok({ tools: x.everyones(), ...KEPT }); if (a.held && q.method !== 'tools/call') return no(200, -32603, stopped(a));
  switch (q.method) {
    case 'server/discover': return starts(await x.hello(w, a));
    case 'tools/list': { const all = await x.list(w, a); return ok({ tools: cards ? withCards(a, all) : all, ...KEPT }); }
    case 'tools/call': { const got = await (cards ? onCards(w, a, params, x.use) : x.use(w, a, params)); return got ? ok(got) : no(200, -32602, 'There’s no tool with that name.'); }
    case 'resources/list': if (cards) return ok(listed(NOW)); break;
    case 'resources/read': if (cards) { const got = readOne(name, NOW); return got.error ? no(200, got.error.code, got.error.message) : ok(got.result); }
  }
  return no(404, -32601, 'InFlite doesn’t have that method.');
}
