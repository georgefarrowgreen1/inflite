// An answer this device kept is drawn before InFlite's own comes, so after an update a screen is given what the release before
// kept. If a screen counts on something that release never said, it stops. This finds every such answer, from the contract.
// tools/test/cases/answers-by-2.2.json is what 2.2.1's said, answers-by-2.3.json what 2.3.1's did and answers-by-2.4.json what 2.4.2's did: a device that wasn't opened in between goes
// past a release. With each release, add one from a copy of the one that's live, and name it below:
//   node packages/client/test/answers.test.ts made 2.4
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { routes, type RouteSpec } from '@inflite/contract'; import { CallFailed, type Call } from '../src/call.ts'; import { memoryDb } from '../src/db.ts'; import { GREW, NEVER } from '../src/store.ts'; import { browser, core, person, until } from './core.ts'; import { z } from 'zod';

interface Js { $ref?: string; properties?: Record<string, Js>; required?: string[]; items?: Js; additionalProperties?: Js | boolean; anyOf?: Js[]; oneOf?: Js[]; allOf?: Js[]; $defs?: Record<string, Js> }
/** (and how many times each had grown by then, where any had) */
const BY = ['2.2', '2.3', '2.4', '3.19'], THEN: Record<string, Partial<Record<string, number>>> = { '3.19': { 'money.get': 1, 'mail.addresses': 1, 'fitness.week': 1, 'fitness.get': 1, health: 1, 'weather.choices': 1, 'plans.list': 1 } }, file = (by: string) => new URL(`../../../tools/test/cases/answers-by-${by}.json`, import.meta.url);
/** Everything an answer can say, by its path. One it needn't say ends in "?". */
function says(s: Js, defs: Record<string, Js>, at = '', seen: string[] = []): string[] {
  if (s.$ref) return seen.includes(s.$ref) ? [] : says(defs[s.$ref.split('/').pop()!] ?? {}, defs, at, [...seen, s.$ref]);
  return [...new Set([...[...s.anyOf ?? [], ...s.oneOf ?? [], ...s.allOf ?? []].flatMap((x) => says(x, defs, at, seen)), ...s.items ? says(s.items, defs, `${at}[]`, seen) : [], ...typeof s.additionalProperties === 'object' ? says(s.additionalProperties, defs, `${at}{}`, seen) : [],
    ...Object.entries(s.properties ?? {}).flatMap(([k, v]) => [`${at}.${k}${s.required?.includes(k) ? '' : '?'}`, ...says(v, defs, `${at}.${k}`, seen)])])];
}
const now = () => Object.fromEntries((Object.entries(routes) as [string, RouteSpec][]).filter(([n, r]) => r.method === 'GET' && r.path.startsWith('/v2/') && r.access !== 'internal' && !r.raw && !NEVER.has(n as never)).map(([n, r]) => { const j = z.toJSONSchema(r.output, { io: 'output', unrepresentable: 'any' }) as Js; return [n, says(j, j.$defs ?? {})]; }));
/** What's counted on that wasn't said: new, always there, and not only a part of something that's new itself and needn't be. */
function owed(was: string[], is: string[]): string[] {
  const had = new Set(was.map((p) => p.replace(/\?$/, ''))), may = is.filter((p) => p.endsWith('?')).map((p) => p.slice(0, -1)).filter((p) => !had.has(p)); return is.filter((p) => !p.endsWith('?') && (!had.has(p) || was.includes(`${p}?`)) && !may.some((m) => p.startsWith(`${m}.`) || p.startsWith(`${m}[`) || p.startsWith(`${m}{`)));
}

if (process.argv[2] === 'made') writeFileSync(file(process.argv[3]!), `${JSON.stringify(Object.fromEntries(Object.entries(now()).map(([n, p]) => [n, p.join(' ')])))}\n`);
else {
  for (const by of BY) test(`an answer that says more than ${by}’s did isn’t drawn from what that one kept`, () => {
    const was = JSON.parse(readFileSync(file(by), 'utf8')) as Record<string, string>, is = now(), late = Object.entries(was).flatMap(([n, p]) => { const o = is[n] ? owed(p.split(' '), is[n]) : []; return o.length ? [[n, o] as const] : []; });
    assert.ok(Object.keys(was).length > 30); if (by === '2.2') assert.ok(late.some(([n, o]) => n === 'money.get' && o.includes('.watching')) && late.some(([n]) => n === 'mail.addresses'), 'it finds the two there are');
    for (const [n, o] of late) assert.ok((GREW[n as 'day.get'] ?? 0) > (THEN[by]?.[n] ?? 0), `${n} says ${o.join(', ')}, which what’s kept from before doesn’t: it belongs in GREW, in store.ts`);
  });
  test('kept before it grew it’s passed over, and asked for; kept since, it’s there at once', async () => {
    const db = memoryDb(), server = core(), raw = { kept: [], plan: {} }; let away = false; const call = (async (n: string, a: never) => { if (away) throw new CallFailed('offline'); return n === 'money.get' ? raw : (server.call as (n: string, a: never) => unknown)(n, a); }) as unknown as Call;
    const t = browser({ call }, db).tab(); await t.signedIn(person()); t.route('money.get').use()(); const row = async () => (await db.all<{ name: string; grew?: number }>('answers')).find(([, a]) => a.name === 'money.get'); await until(row); const [key, had] = (await row())!; assert.equal(had.grew, GREW['money.get']);
    for (const [grew, there] of [[undefined, false], [GREW['money.get'], true]] as const) {
      away = true; await db.write([{ in: 'answers', key, put: { ...had, grew } }]); const u = browser({ call }, db).tab(); await u.start(); const m = u.route('money.get'); m.use(); await until(() => !!m.error.value); assert.equal(!!m.data.value, there, `kept as ${grew}, with no connection`);
      away = false; await m.refresh(); assert.ok(m.data.value); assert.equal((await row())![1].grew, GREW['money.get'], 'and it’s kept as it is now');
    }
  });
}
