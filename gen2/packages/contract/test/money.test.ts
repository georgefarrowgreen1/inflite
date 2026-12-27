import { test } from 'node:test'; import assert from 'node:assert/strict';
import { routes, type RouteSpec } from '../src/index.ts';

test('an assistant may read what someone has, and is told each time that none of it’s advice', () => {
  const money = (Object.entries(routes) as [string, RouteSpec][]).filter(([n, r]) => n.startsWith('money.') && r.tool); assert.deepEqual(money.map(([, r]) => r.tool).sort(), ['read_company', 'read_dividends', 'read_investments']);
  for (const [n, r] of money) { assert.equal(r.method, 'GET', n); assert.equal(r.scope, 'money:read', n); assert.match(r.summary, /Figures only: it never advises\.?$/, n); }
});
