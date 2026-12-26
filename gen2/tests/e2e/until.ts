// Waiting in a page for something that has to be asked for. Playwright's own waitForFunction takes the promise itself for a yes, so one that answers
// "no" neither waits nor fails: app/test/waiting.test.ts keeps those out.
import assert from 'node:assert/strict'; import type { Page } from 'playwright';

/** Until `f`, asked in the page as often as it takes, says something true. Throws when it never does. */
export async function untilIn<A = undefined>(p: Page, f: (a: A) => unknown, a?: A, ms = 10_000): Promise<void> {
  let x: unknown; const end = Date.now() + ms;
  do { x = await p.evaluate(f as (a: unknown) => unknown, a); if (x) return; await new Promise((r) => setTimeout(r, 60)); } while (Date.now() < end);
  assert.fail(`it never was: ${String(f).slice(0, 200)}`);
}
