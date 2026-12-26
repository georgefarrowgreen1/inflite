// The guides that teach an assistant to use InFlite: read as skills, or asked for with a tool.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs';
import { ScopeName, type Actor } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { made } from '../../../tools/guides.mjs';
import { OWN, stage } from './fake.ts';

const KEY = 'if2_tok12345', V = '2026-07-28', META = 'io.modelcontextprotocol/', NAMES = ['plan-week', 'find-a-time', 'do-a-job'], uri = (n: string) => `skill://${n}/SKILL.md`;
const maya: Actor = { ...testActor({ account: 'acc_maya', name: 'Maya' }), via: 'app', access: 'app_1', app: 'Claude', acts: 'ask', known: true, scopes: ['day:read', 'plans:write'], fresh: false }, tom: Actor = { ...maya, account: 'acc_tom', name: 'Tom', access: 'app_2', scopes: ['notes:read', 'plans:write'], spaces: ['spc_home'] };
type Skill = { uri: string; frontmatter: { name: string; description: string }; resources: { uri: string; digest: string; size: number }[] };
function talk(who: Partial<Actor> = {}) {
  const s = stage(); s.people[KEY] = { ...maya, ...who }; s.answers['mail.access'] = () => ({ on: true });
  const send = async (method: string, params: Record<string, unknown>, now: boolean) => { const name = params.name ?? params.uri, r = await s.go(new Request(`${OWN}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${KEY}`, ...(now ? { 'mcp-protocol-version': V, 'mcp-method': method, ...(typeof name === 'string' ? { 'mcp-name': name } : {}) } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: now ? { ...params, _meta: { [`${META}protocolVersion`]: V, [`${META}clientCapabilities`]: {} } } : params }) })); return { status: r.status, body: await r.json() as { result?: any; error?: { code: number; message: string } } }; };
  return { s, ask: (method: string, params: Record<string, unknown> = {}) => send(method, params, true), old: (method: string, params: Record<string, unknown> = {}) => send(method, params, false) };
}
const textOf = async (t: ReturnType<typeof talk>, n: string) => (await t.ask('resources/read', { uri: uri(n) })).body.result.contents[0].text as string;

test('it says it has them, and lists each with what its file comes to', async () => {
  const t = talk(), { capabilities: can } = (await t.ask('server/discover')).body.result; assert.deepEqual([can.extensions, can.resources, can.tools], [{ [`${META}skills`]: {} }, {}, {}]); const r = (await t.ask('skills/list')).body.result; assert.deepEqual([r.resultType, r.ttlMs, r.cacheScope], ['complete', 300000, 'private']); assert.deepEqual((r.skills as Skill[]).map((x) => x.uri), NAMES.map(uri));
  for (const x of r.skills as Skill[]) {
    const text = await textOf(t, x.frontmatter.name); assert.deepEqual(x.resources, [{ uri: x.uri, digest: `sha256:${createHash('sha256').update(text).digest('hex')}`, size: Buffer.byteLength(text) }]); assert.equal(x.uri, uri(x.frontmatter.name));
    assert.ok(text.startsWith(`---\nname: ${x.frontmatter.name}\ndescription: ${x.frontmatter.description}\n---\n\n# `), 'and what’s at its head is what’s listed'); assert.deepEqual(Object.keys(x.frontmatter), ['name', 'description']);
    const one = (await t.ask('skills/get', { uri: x.uri })).body.result; assert.deepEqual([one.resultType, one.skill, one.ttlMs, one.cacheScope], ['complete', x, 300000, 'private']);
  }
  const all = (await t.ask('resources/list')).body.result; assert.deepEqual([all.resultType, all.resources, all.ttlMs, all.cacheScope], ['complete', [], 300000, 'private']);
});
test('the tool gives the same words, in this version and an older one', async () => {
  const t = talk(); for (const n of NAMES) { const text = await textOf(t, n), body = text.slice(text.indexOf('# ')); for (const r of [await t.ask('tools/call', { name: 'how_to', arguments: { what: n } }), await t.old('tools/call', { name: 'how_to', arguments: { what: n } })]) { assert.equal(r.body.result.isError, undefined); assert.deepEqual(r.body.result.content, [{ type: 'text', text: body }]); } }
  for (const args of [undefined, {}, { what: 'all' }, { what: 7 }, { what: '../plan-week' }, { what: 'toString' }]) { const r = (await t.ask('tools/call', { name: 'how_to', arguments: args })).body.result; assert.equal(r.isError, true); assert.equal(r.content[0].text, `Ask for one of these: ${NAMES.join(', ')}.`); }
});
test('they’re short, the same for everybody, and ask nobody anything', async () => {
  const m = talk(), t = talk(tom); for (const n of NAMES) { const text = await textOf(m, n); assert.ok(text.length < 4000, `${n}: ${text.length}`); assert.equal(await textOf(t, n), text); assert.doesNotMatch(text, /Maya|Tom\b|https?:|<|'/, n); }
  for (const x of ['skills/list', 'resources/list']) assert.deepEqual((await t.ask(x)).body, (await m.ask(x)).body); assert.deepEqual(m.s.asked.filter((x) => x.service !== 'identity'), [], 'they’re no part of what anyone has');
});
/** Tools that are on their way, from work beside this. Take each out of here once it's in, so that a guide can't go on naming one that's been called something else. */
const COMING = ['plan_times', 'keep_plan', 'ask_people', 'settle_vote', 'suggest_job', 'start_job', 'finish_job', 'read_likes', 'suggest_like'];
test('every tool a guide names is there', async () => {
  const t = talk({ scopes: [...ScopeName.options] }), there = ((await t.ask('tools/list')).body.result.tools as { name: string }[]).map((x) => x.name), states = ['done']; assert.ok(there.includes('how_to') && there.includes('read_day'));
  for (const n of NAMES) { const named = [...new Set([...(await textOf(t, n)).matchAll(/`([^`]+)`/g)].map((m) => m[1]!))]; assert.ok(named.length > 3); assert.deepEqual(named.filter((x) => !there.includes(x) && !COMING.includes(x) && !states.includes(x)), [], n); }
});
test('nothing else is at an address like theirs', async () => {
  const t = talk(); for (const u of ['skill://../x', 'skill://../plan-week/SKILL.md', 'skill://plan-week/../plan-week/SKILL.md', 'skill://plan-week/', 'skill://plan-week/SKILL.md/', 'skill://PLAN-WEEK/SKILL.md', 'skill://plan%2Dweek/SKILL.md', 'file:///etc/passwd', 'skill://toString/SKILL.md', '']) for (const m of ['resources/read', 'skills/get']) { const r = await t.ask(m, { uri: u }); assert.deepEqual([r.body.error?.code, r.body.result], [-32602, undefined], `${m} ${u}`); }
  for (const p of [{}, { uri: 7 }, { uri: [uri('plan-week')] }]) for (const m of ['resources/read', 'skills/get']) assert.equal((await t.ask(m, p)).body.error?.code, -32602); assert.equal((await t.old('skills/list')).body.error?.code, -32601, 'an older version has no such thing');
});
test('one that can’t put anything forward isn’t offered the tool, and one that’s been stopped gets none of it', async () => {
  const has = async (o: Partial<Actor>) => ((await talk(o).ask('tools/list')).body.result.tools as { name: string }[]).some((x) => x.name === 'how_to'); assert.deepEqual([await has({}), await has({ scopes: ['day:read'] })], [true, false]); assert.equal((await talk({ scopes: ['day:read'] }).ask('tools/call', { name: 'how_to', arguments: { what: 'plan-week' } })).body.error?.code, -32602);
  const t = talk({ held: 'person' }); for (const m of ['skills/list', 'resources/list']) assert.ok((await t.ask(m)).body.error); for (const m of ['skills/get', 'resources/read']) assert.ok((await t.ask(m, { uri: uri('plan-week') })).body.error); assert.equal((await t.ask('tools/call', { name: 'how_to', arguments: { what: 'plan-week' } })).body.result.isError, true);
});
test('what’s sent is what the guides say now: run npm run guides', () => { assert.equal(readFileSync(new URL('../src/skills-made.ts', import.meta.url), 'utf8'), made()); });
