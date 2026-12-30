// The made-up pages of Astra that the app's own tests draw: its garage, events, times and second screen.
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { isPaper } from './native-good.ts'; import type { Paper } from '../src/native/paper.ts';
/** Written with WRITE=1, and as it's written otherwise. (They have parts that a page read off the engine has too, such as the bike and rider.) */
export function fixture(name: string, p: Paper): void { isPaper(p, true); const file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name); }
