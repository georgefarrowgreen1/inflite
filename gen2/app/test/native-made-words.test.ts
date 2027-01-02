// What's said on the made-up pages the app's gallery draws, which are looked at as the real ones are. Nobody in them is real.
import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { test } from 'node:test';
const FROM = new URL('../../ios/Fixtures/papers/', import.meta.url), papers = readdirSync(FROM).filter((n) => n.endsWith('.json')).map((n) => [n, JSON.parse(readFileSync(new URL(n, FROM), 'utf8')) as unknown] as const), SAID = new Set(['title', 'says', 'detail', 'text', 'words', 'label', 'sum', 'end']);
function each(x: unknown, see: (o: Record<string, unknown>) => void): void { if (Array.isArray(x)) { for (const v of x) each(v, see); } else if (x && typeof x === 'object') { see(x as Record<string, unknown>); for (const v of Object.values(x)) each(v, see); } }
test('numbers are said as they’re said: the 1st, and 1 ride', () => {
  const wrong: string[] = []; for (const [name, paper] of papers) each(paper, (o) => { for (const [k, v] of Object.entries(o)) if (SAID.has(k) && typeof v === 'string' && /(?<!\d)(?:\d*[02-9])?[123]th\b|(?<![\d.,:/])1 (?:rides|things|people|letters|days|hours|minutes|weeks|files|messages|photos)\b/.test(v)) wrong.push(`${name}: ${v}`); }); assert.deepEqual(wrong, []);
});
test('a face has somebody’s name, and not what’s said of them', () => {
  const wrong: string[] = []; for (const [name, paper] of papers) each(paper, (o) => { const f = o.face as { name?: string } | undefined; if (f && typeof f.name === 'string' && /^(?:To|From|You and) |[’']s birthday$/.test(f.name)) wrong.push(`${name}: ${f.name}`); }); assert.deepEqual(wrong, []);
});
