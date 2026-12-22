import { test } from 'node:test'; import assert from 'node:assert/strict';
import { routes } from '@inflite/contract'; import { brief, docs } from '../docs.mjs';

test('a schema is said briefly, and nothing about it is lost that someone calling needs', () => {
  assert.equal(brief({ type: 'object', properties: { a: { type: 'string' }, b: { type: 'array', items: { enum: ['x', 'y'] } }, c: { anyOf: [{ $ref: '#/$defs/Item' }, { type: 'null' }] } }, required: ['a'] }), '{ a: string, b?: ("x" | "y")[], c?: Item | null }');
  assert.equal(brief({}), 'anything'); assert.equal(brief({ type: 'object', additionalProperties: { type: 'integer' } }), '{ [name]: whole number }');
});
test('nothing a schema needs is missing from it', () => {
  const look = (x: unknown, at: string): void => {
    if (Array.isArray(x)) return x.forEach((y, i) => look(y, `${at}[${i}]`)); if (!x || typeof x !== 'object') return; const s = x as { properties?: object; required?: unknown };
    if (Array.isArray(s.required)) for (const k of s.required as string[]) assert.ok(s.properties && k in s.properties, `${at}: ${k}`); for (const [k, v] of Object.entries(x)) look(v, `${at}.${k}`);
  };
  look(JSON.parse(docs()['docs/openapi.json']!), 'openapi');
});
test('what’s for the front door alone isn’t described to anyone else', () => { const all = docs(); for (const [name, text] of Object.entries(all)) assert.doesNotMatch(text, /for the front door only/, name); assert.doesNotMatch(all['docs/api.md']!, /\b(?:(?:post|enter)\??: \{|pal\?: string)/); });
test('every route is documented once, and the services’ own are only named', () => {
  const { 'docs/api.md': md, 'docs/openapi.json': json } = docs(), api = JSON.parse(json!) as { paths: Record<string, Record<string, { operationId: string }>> }, ids = Object.values(api.paths).flatMap((p) => Object.values(p).map((o) => o.operationId));
  assert.equal(new Set(ids).size, ids.length);
  for (const [name, r] of Object.entries(routes)) {
    const open = r.access !== ('internal' as string) && r.path.startsWith('/v2/');
    assert.equal(ids.includes(name), open, name); assert.equal(md!.includes(`### ${r.method} ${r.path}\n`), open, name); assert.ok(md!.includes(`\`${name}\``), name);
  }
});
test('the status page’s own table is there, apart from what the front door serves', () => {
  const api = docs()['docs/api.md']!, at = api.indexOf('## The status page'); assert.ok(at > 0); assert.match(api.slice(at), /\| GET \/now\.json \|/); assert.match(api.slice(at), /\| POST \/owner\/incidents \|.*Its owner only/); assert.doesNotMatch(docs()['docs/openapi.json']!, /"\/now\.json|"\/owner\//);
});
