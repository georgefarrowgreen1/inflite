// Safari and the iPhone app only ask for a passkey while something's being pressed. What InFlite does wherever that isn't so: one more press, over whatever asked for it,
// in words that say whether one's being made or used. And the way in stays ready for its press, whatever's lost on the way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch } from '../../tools/browser.mjs';
import { device, join, PHONE } from './people.ts';
import { stack } from './stack.ts';

type Kept = typeof globalThis & { GestureEvent?: unknown; cancels: number; went: string };
/** A browser that's as strict as Safari: outside a press it refuses at once, and `cancels` are cancelled by hand. */
const safari = () => {
  const g = globalThis as Kept; g.GestureEvent = class {}; g.cancels = 0; let on = false; addEventListener('click', () => { on = true; }, true); addEventListener('click', () => { on = false; });
  const c = navigator.credentials, as = <T>(real: (o?: T) => Promise<Credential | null>) => (o?: T): Promise<Credential | null> => !on ? Promise.reject(new DOMException('', 'NotAllowedError')) : g.cancels-- > 0 ? new Promise((_, no) => { setTimeout(() => no(new DOMException('', 'NotAllowedError')), 800); }) : (g.cancels = 0, real(o));
  c.get = as(c.get.bind(c)); c.create = as(c.create.bind(c));
};

test('one more press: it says whether one’s being made, what asked for it stays as it was underneath, and the way in is ready again after a lost start', { timeout: 110_000 }, async () => {
  const s = await stack({ entry: 'tests/e2e/hands.ts', vars: { live: { MOVES: '' } } }), b = await launch(); try {
    const d = await device(b, s, { ...PHONE }), p = d.page; await join(d, await s.invite(), 'Ines'); await d.context.addInitScript(safari); await p.goto('/'); const isIn = () => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await isIn();
    const go = (what: 'addPasskey' | 'confirm') => p.evaluate((what) => { const g = globalThis as Kept; g.went = ''; void (hands.session[what] as () => Promise<unknown>)().then(() => { g.went = 'done'; }, (e: Error) => { g.went = e.message; }); }, what), went = (is: string) => p.waitForFunction((is) => (globalThis as Kept).went === is, is, { timeout: 8000 });
    const sheet = (title: string) => p.getByRole('dialog', { name: title }), sheets = () => p.locator('dialog[open]').count(), none = async () => { for (let i = 0; i < 60 && await sheets(); i++) await p.waitForTimeout(100); assert.equal(await sheets(), 0); };
    // (being made)
    await go('addPasskey'); await sheet('Use your passkey').or(sheet('Make your passkey')).waitFor(); if (await sheet('Use your passkey').count()) await sheet('Use your passkey').getByRole('button', { name: 'Use my passkey' }).click(); await sheet('Make your passkey').getByText('Your device asks as you press this.').waitFor(); await sheet('Make your passkey').getByRole('button', { name: 'Not now' }).click(); await went('That was cancelled, or took too long. Try again.'); await none();
    // (used: two that ask at once share it, and Not now is the end of it)
    await go('confirm'); await sheet('Use your passkey').getByRole('button', { name: 'Not now' }).click(); await went('That was cancelled, or took too long. Try again.'); await none();
    // (over the other sheet, which is still on the step they were on, and says what went wrong)
    let n = 0; await p.route('**/v2/signin/start', (r) => n++ ? r.continue() : r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: { code: 'cannot', message: 'You don’t have a passkey here yet.', field: 'gen1', request: 'r' } }) }));
    await go('confirm'); await sheet('You need a passkey for this').getByText('Use another device').click(); const under = sheet('Use another device'); await under.getByRole('button', { name: 'Use my new passkey' }).click(); await p.evaluate(() => { (globalThis as Kept).cancels = 1; });
    await sheet('Use your passkey').getByRole('button', { name: 'Use my passkey' }).click(); await under.getByText('That was cancelled, or took too long. Try again.').waitFor(); await sheet('Use your passkey').waitFor({ state: 'hidden' }); assert.equal(await sheets(), 1);
    await under.getByRole('button', { name: 'Use my new passkey' }).click(); await sheet('Use your passkey').getByRole('button', { name: 'Use my passkey' }).click(); await went('done'); await none(); await p.unroute('**/v2/signin/start');
    // (signed out somewhere else in this browser: it goes with them, and nobody after them is asked to finish it)
    await go('confirm'); await sheet('Use your passkey').waitFor(); const q = await d.context.newPage(); await q.goto('/'); await q.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await q.evaluate(() => hands.session.signOut()); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'out'); await none(); await went('That was cancelled, or took too long. Try again.'); await q.close();
    // (signed out: the start that's got ahead is lost once, and nothing else asks. It's asked for again by itself, and one press does)
    await p.goto('/'); const way = p.getByRole('button', { name: 'Sign in with a passkey' }); await way.waitFor(); await p.waitForTimeout(800); let lost = 1, asked = 0; await p.route('**/v2/signin/start', (r) => { asked++; return lost-- > 0 ? r.abort() : r.continue(); });
    await p.evaluate(() => { const real = Date.now; Date.now = () => real() + 3 * 60e3; document.dispatchEvent(new Event('visibilitychange')); }); await p.getByText('Signing in needs a connection.').waitFor(); await p.getByText('Signing in needs a connection.').waitFor({ state: 'hidden', timeout: 25_000 }); assert.equal(asked, 2); await way.click(); await isIn(); assert.equal(asked, 2, 'one press, with what was ready');
  } finally { await b.close(); await s.stop(); }
});
