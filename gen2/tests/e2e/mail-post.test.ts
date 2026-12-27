// Marking a whole list as read, deciding about a sender, and saying something found isn't right: each waits on the device like any change to mail, goes once, and
// can be put back. In a real browser; InFlite is played here.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { build } from 'esbuild'; import { resolve } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs';
import { person } from '../../packages/client/test/core.ts'; import { untilIn } from './until.ts';

type Of = { data: typeof import('../../app/src/data.ts'); post: typeof import('../../app/src/parts/post.ts'); person: typeof person };
const AT = 'http://localhost:9/', SOURCE = `import { render, h } from 'preact'; import { Toasts } from '@inflite/ui'; import * as data from './app/src/data.ts'; import * as post from './app/src/parts/post.ts'; import { person } from './packages/client/test/core.ts'; render(h(Toasts, {}), document.body); globalThis.it = { data, post, person };`;
let b: Browser, js = '';
before(async () => { [b, js] = await Promise.all([launch(), build({ stdin: { contents: SOURCE, resolveDir: resolve(import.meta.dirname, '../..'), loader: 'ts' }, bundle: true, format: 'esm', write: false, target: 'es2024', jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'error' }).then((r) => r.outputFiles[0]!.text)]); }, { timeout: 60_000 });
after(async () => { await b?.close(); });

interface Asked { path: string; body: Record<string, unknown>; key: string }
/** Someone signed in, whose InFlite answers `says` to what's asked of mail, or can't be reached when that gives null. */
async function open(says: (a: Asked) => object | null | Promise<object>) {
  const c = await b.newContext(), asked: Asked[] = []; await c.route(`${AT}**`, async (r) => {
    const q = r.request(), { pathname } = new URL(q.url()); if (!pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: `<!doctype html><body><script type="module">${js.replaceAll('</script', '<\\/script')}</script>` });
    // (who they are is asked again each time there's a connection)
    if (!pathname.startsWith('/v2/mail')) return r.fulfill({ json: pathname === '/v2/me' ? person() : { ok: true } }); const a = { path: `${q.method()} ${pathname}`, body: JSON.parse(q.postData() ?? '{}') as Record<string, unknown>, key: q.headers()['idempotency-key'] ?? '' }, x = await says(a);
    if (!x) return r.abort('connectionrefused'); asked.push(a); return r.fulfill({ status: 'error' in x ? 400 : 200, json: x });
  });
  const p = await c.newPage(); await p.goto(AT); await p.waitForFunction(() => !!globalThis.it); await p.evaluate(() => (globalThis.it as unknown as Of).data.signedIn((globalThis.it as unknown as Of).person())); return { c, p, asked };
}
const left = (p: Page) => p.evaluate(async () => (await (globalThis.it as unknown as Of).data.kept.get<{ do: string }[]>('mail.post') ?? []).map((j) => j.do)), none = async (p: Page) => { while ((await left(p)).length) await p.waitForTimeout(20); };
/** (given up on in the end, as one that went on would keep the whole run waiting) */
const been = async (asked: Asked[], n: number) => { for (const end = Date.now() + 25_000; asked.length < n;) { if (Date.now() > end) throw new Error(`asked ${asked.length} of ${n}`); await new Promise((r) => setTimeout(r, 20)); } };
const all = (p: Page, n: number) => p.evaluate((n) => (globalThis.it as unknown as Of).post.readAll({ until: '2026-12-21T10:00:00.000Z', sort: 'people' }, n), n), until = '2026-12-21T10:00:00.000Z';

test('a list of any length is marked as read in as many asks as it takes, and put back as it was', { timeout: 30_000 }, async () => {
  const ids = Array.from({ length: 1002 }, (_, i) => `t${i}`), { c, p, asked } = await open(({ body }) => body.unread ? { threads: body.threads, more: false } : asked.filter((a) => !a.body.unread).length ? { threads: ids.slice(1000), more: false } : { threads: ids.slice(0, 1000), more: true });
  await all(p, 34); await p.getByText('Marked 34 as read').waitFor(); await been(asked, 2); await none(p); assert.deepEqual(asked.map((a) => a.body), [{ until, sort: 'people', unread: false }, { until, sort: 'people', unread: false }]); assert.notEqual(asked[0]!.key, asked[1]!.key, 'each ask is one of its own');
  await p.getByRole('button', { name: 'Undo' }).click(); await been(asked, 4); await none(p);
  assert.deepEqual(asked.slice(2).map((a) => [a.body.unread, (a.body.threads as string[]).length]), [[true, 1000], [true, 2]]); await c.close();
});
test('with no connection it waits, whole, and goes once there’s one with the keys it had', { timeout: 30_000 }, async () => {
  let cut = true, first = ''; const { c, p, asked } = await open((a) => { first ||= a.key; return a.key === first ? { threads: ['a'], more: true } : cut ? null : { threads: ['b'], more: false }; });
  await all(p, 0); await p.getByText('All marked as read').waitFor(); await been(asked, 1); assert.deepEqual(await left(p), ['read'], 'cut off half way, it’s all still there');
  cut = false; await p.evaluate(() => { dispatchEvent(new Event('online')); void (globalThis.it as unknown as Of).post.flush(); }); await none(p); const keys = asked.map((a) => a.key), last = keys.pop(); assert.ok(keys.every((k) => k === first)); assert.equal(last, `${first}.1`); await c.close();
});
test('taken back half way, where it was cut off is found out, all that was done is put back, and the rest is never asked', { timeout: 30_000 }, async () => {
  let cut = true; const { c, p, asked } = await open(({ body }) => body.unread ? { threads: body.threads, more: false } : asked.length ? cut ? null : { threads: ['b'], more: true } : { threads: ['a'], more: true });
  await all(p, 2); await p.waitForFunction(() => !(globalThis.it as unknown as Of).data.online.value); await p.getByRole('button', { name: 'Undo' }).click();
  cut = false; await p.waitForTimeout(100); await p.evaluate(() => { dispatchEvent(new Event('online')); void (globalThis.it as unknown as Of).post.flush(); }); await none(p); assert.deepEqual(asked.map((a) => [a.body.unread, a.body.threads]), [[false, undefined], [false, undefined], [true, ['a', 'b']]]); await c.close();
});
test('taken back while it’s going, and then stopped half way by InFlite, what had been done is put back', { timeout: 30_000 }, async () => {
  let stop = () => {}, reached = () => {}; const stopped = new Promise<void>((f) => { stop = f; }), half = new Promise<void>((f) => { reached = f; });
  const { c, p, asked } = await open(({ body }) => body.unread ? { threads: body.threads, more: false } : asked.length ? (reached(), stopped.then(() => ({ error: { code: 'cannot', message: 'Not just now.' } }))) : { threads: ['a'], more: true });
  await all(p, 2); await half; await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(100); stop(); await been(asked, 3); await none(p); assert.deepEqual(asked.at(-1)!.body.threads, ['a']); await c.close();
});
test('taken back before it goes, it never does', { timeout: 30_000 }, async () => {
  // (once all it asks for on opening has been answered: any answer says there's a connection)
  const { c, p, asked } = await open(() => ({ threads: ['a'], more: false })); await p.waitForLoadState('networkidle'); await p.route('**/v2/**', (r) => r.abort('connectionrefused')); await p.evaluate(() => dispatchEvent(new Event('offline'))); await p.waitForFunction(() => !(globalThis.it as unknown as Of).data.online.value); await all(p, 2); await p.getByRole('button', { name: 'Undo' }).click(); await none(p);
  await p.unroute('**/v2/**'); await p.evaluate(() => { dispatchEvent(new Event('online')); return (globalThis.it as unknown as Of).post.flush(); }); assert.equal(asked.length, 0); await c.close();
});
test('what InFlite can’t do just now is kept, and goes by itself once it can: a draft is never lost to it, and nothing else waits', { timeout: 30_000 }, async () => {
  let moving = true; const { c, p, asked } = await open(({ path }) => moving && !path.endsWith('/other') ? { error: { code: 'busy', message: 'Your mail is moving. Try again in a minute.', retry: 1 } } : { before: { unread: true, box: 'inbox', later: null } });
  await p.evaluate(async () => { const { post } = globalThis.it as unknown as Of; for (const text of ['Hello', 'Hello Tom']) await post.keepDraft({ id: 'drf_1', to: [], cc: [], bcc: [], subject: 'Tea', text, files: [] } as never); post.change(['mine'], { box: 'archive' }); post.change(['mine'], { unread: false }); post.change(['other'], { box: 'archive' }); });
  await been(asked, 3); await p.waitForFunction(() => (globalThis.it as unknown as Of).post.post.value.length === 3); assert.deepEqual(await left(p), ['draft', 'change', 'change']); assert.equal(await p.getByText('Your mail is moving').count(), 0); assert.equal(asked.filter((a) => a.path.endsWith('/mine')).some((a) => a.body.unread === false), false, 'the second waits behind the first');
  moving = false; await none(p); const last = asked.slice(-3); assert.deepEqual(last.map((a) => a.body.text ?? a.body.box ?? a.body.unread), ['Hello Tom', 'archive', false]); assert.equal(last[1]!.key, asked.find((a) => a.path.endsWith('/mine'))!.key); await c.close();
});
/** What's asked of each, and InFlite's answer to it. */
const KINDS = { change: { ask: { box: 'archive' }, back: { box: 'inbox', later: null }, answer: { before: { unread: true, box: 'inbox', later: null } } }, read: { ask: { until, sort: 'people', unread: false }, back: { until, unread: true, threads: ['a'] }, answer: { threads: ['a'], more: false } }, sender: { ask: { address: 'maya@lane.example', unwanted: true }, back: { address: 'maya@lane.example', unwanted: false }, answer: { before: { sort: null, pictures: false, unwanted: false } } }, wrong: { ask: { ref: 'booking:b1' }, back: { ref: 'booking:b1', undo: true }, answer: { ok: true } } } as const;
for (const kind of ['change', 'read', 'sender', 'wrong'] as const) for (const reload of [false, true]) test(`done by InFlite with its answer lost, a ${kind} that’s taken back is put back${reload ? ', though the page was closed meanwhile' : ''}`, { timeout: 30_000 }, async () => {
  // (the first ask arrives and its answer never does; from then on the same key is given the same answer)
  const did: Asked[] = []; let cut = true; const { c, p, asked } = await open((a) => { if (!did.some((x) => x.key === a.key)) did.push(a); return cut ? null : KINDS[kind].answer; });
  await p.evaluate((kind) => { const { post } = globalThis.it as unknown as Of; if (kind === 'change') post.change(['t1'], { box: 'archive' }); else if (kind === 'read') post.readAll({ until: '2026-12-21T10:00:00.000Z', sort: 'people' }, 1); else if (kind === 'wrong') post.notRight('t1', 'booking:b1', 'InFlite won’t look for bookings from Maya again'); else post.decide({ address: 'maya@lane.example', unwanted: true }, 'Mail from Maya goes to Spam'); }, kind);
  await p.waitForFunction(() => !(globalThis.it as unknown as Of).data.online.value); await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForFunction(() => { const { post } = globalThis.it as unknown as Of; return post.post.value.length === 1 && !post.under.value.length; }); assert.equal(did.length, 1);
  cut = false; if (reload) { await p.waitForTimeout(100); await p.reload(); await p.waitForFunction(() => !!globalThis.it); await p.evaluate(() => (globalThis.it as unknown as Of).data.signedIn((globalThis.it as unknown as Of).person())); } await p.evaluate(() => { dispatchEvent(new Event('online')); void (globalThis.it as unknown as Of).post.flush(); });
  await been(asked, 2); await none(p); assert.deepEqual(did.map((a) => a.body), [KINDS[kind].ask, KINDS[kind].back]); assert.equal(asked[0]!.key, did[0]!.key, 'asked again as the same one'); await c.close();
});
test('a decision about a sender puts back only what it changed', { timeout: 30_000 }, async () => {
  const { c, p, asked } = await open(() => ({ before: { sort: 'people', pictures: true, unwanted: false } })); await p.evaluate(() => (globalThis.it as unknown as Of).post.decide({ address: 'maya@lane.example', sort: 'updates' }, 'Mail from Maya goes to Updates')); await p.getByText('Mail from Maya goes to Updates').waitFor(); await been(asked, 1); await none(p);
  await p.getByRole('button', { name: 'Undo' }).click(); await been(asked, 2); await none(p); assert.deepEqual(asked.map((a) => [a.path, a.body]), [['PUT /v2/mail/senders', { address: 'maya@lane.example', sort: 'updates' }], ['PUT /v2/mail/senders', { address: 'maya@lane.example', sort: 'people' }]]); await c.close();
});
test('what InFlite can’t do yet is said once and let go, and what’s behind it goes', { timeout: 30_000 }, async () => {
  const { c, p, asked } = await open((a) => a.path.endsWith('/read') ? { error: { code: 'cannot', message: 'InFlite can’t do that yet.' } } : { before: { sort: null, pictures: false, unwanted: false } }); await all(p, 1); await p.evaluate(() => (globalThis.it as unknown as Of).post.decide({ address: 'maya@lane.example', pictures: true }, 'Shown'));
  await p.getByText('InFlite can’t do that yet.').waitFor(); await none(p); assert.deepEqual(asked.map((a) => a.path), ['POST /v2/mail/read', 'PUT /v2/mail/senders']); await c.close();
});
test('when the owner has turned Mail off, what was to go comes back as a draft, they’re told, and nothing they wrote is lost', { timeout: 30_000 }, async () => {
  let off = true; const { c, p, asked } = await open(({ path }) => path.endsWith('/access') ? { on: !off } : off ? { error: { code: 'not_allowed', message: 'You don’t have Mail here. The owner of this InFlite can turn it on for you.' } } : { id: 'd1' }), letter = { id: 'd1', to: [{ name: 'Tom', address: 'tom@reyes.example' }], cc: [], bcc: [], subject: 'The gate', html: '<p>Is it shut?</p>', text: 'Is it shut?', files: [], from: 'maya@lane.example' };
  await p.evaluate((d) => { void (globalThis.it as unknown as Of).post.send(d as never).catch(() => {}); }, letter); await untilIn(p, async () => (await (globalThis.it as unknown as Of).data.kept.get<{ do: string }[]>('mail.post'))?.[0]?.do === 'draft'); await been(asked, 2); assert.deepEqual(await left(p), ['draft']);
  off = false; await p.evaluate(() => (globalThis.it as unknown as Of).post.flush()); await none(p); assert.equal(asked.at(-1)!.path, 'PUT /v2/mail/drafts/d1'); assert.equal(asked.filter((a) => a.path === 'POST /v2/mail/send').length, 1, 'it isn’t sent by itself'); await c.close();
});
/** Writing over a version of a draft that InFlite had, as Write does. */
const v = (n: number) => `2026-12-21T10:00:0${n}.000Z`, half = (text: string, more: object = {}) => ({ id: 'drf_11111111', to: [{ name: 'Tom', address: 'tom@reyes.example' }], cc: [], bcc: [], subject: 'Tea', html: '', text, files: [], from: 'maya@lane.example', was: v(1), line: 'key_line0001', ...more }), keeps = (p: Page, d: object) => p.evaluate((d) => { const { post } = globalThis.it as unknown as Of; return post.keepDraft(d as never).then(() => post.flush()); }, d);
test('a draft goes on over the version InFlite made of the last, though the answer to that was lost', { timeout: 30_000 }, async () => {
  let cut = true, n = 1; const got = new Map<string, string>(), { c, p, asked } = await open((a) => { if (!got.has(a.key)) got.set(a.key, v(++n)); return cut ? null : { id: 'drf_11111111', saved: got.get(a.key) }; });
  await keeps(p, half('One')); await p.waitForFunction(() => !(globalThis.it as unknown as Of).data.online.value); await keeps(p, half('One tw')); await keeps(p, half('One two')); assert.deepEqual(await left(p), ['draft', 'draft'], 'the one that was asked for, and the last'); assert.deepEqual(await p.evaluate(() => { const { post } = globalThis.it as unknown as Of; return [post.draftHere('drf_11111111')?.text, post.draftRows(post.post.value).map((r) => r.preview)]; }), ['One two', ['One two']], 'shown once, as it was last written');
  cut = false; await p.evaluate(() => { dispatchEvent(new Event('online')); void (globalThis.it as unknown as Of).post.flush(); }); await none(p); await keeps(p, half('One two three')); await none(p); assert.deepEqual(asked.map((a) => [a.body.text, a.body.was]), [['One', v(1)], ['One two', v(2)], ['One two three', v(3)]]); assert.equal(await p.getByText('another device').count(), 0); await c.close();
});
test('a draft another device has changed since is kept beside that one, said once, and what’s written next goes on there, whichever tab it’s in', { timeout: 30_000 }, async () => {
  let n = 1; const { c, p, asked } = await open((a) => a.path.startsWith('DELETE') ? { ok: true } : { id: 'drf_22222222', saved: v(++n), ...(a.path.endsWith('drf_11111111') && { beside: 'changed' }) }); await keeps(p, half('One')); await p.getByText('“Tea” was changed on another device too. Both are in Drafts.').waitFor(); await none(p); await p.getByRole('button', { name: 'Open Drafts' }).waitFor();
  await p.reload(); await p.waitForFunction(() => !!globalThis.it); await p.evaluate(() => (globalThis.it as unknown as Of).data.signedIn((globalThis.it as unknown as Of).person())); await keeps(p, half('One two')); await none(p); assert.equal(await p.getByText('another device').count(), 0); await p.evaluate(() => (globalThis.it as unknown as Of).post.binDraft('drf_11111111', { was: '2026-12-21T10:00:01.000Z', line: 'key_line0001' })); await none(p);
  assert.deepEqual(asked.map((a) => [a.path, a.body.was]), [['PUT /v2/mail/drafts/drf_11111111', v(1)], ['PUT /v2/mail/drafts/drf_22222222', v(2)], ['DELETE /v2/mail/drafts/drf_22222222', undefined]]); await c.close();
});
test('sent here once another device has already: it doesn’t go twice, and what was written here isn’t lost; and if it’s the same, it’s only sent', { timeout: 30_000 }, async () => {
  const gone = { error: { code: 'already_done', message: 'That’s already been sent.' } }; let other = true; const { c, p, asked } = await open((a) => a.path === 'POST /v2/mail/send' ? gone : a.path.endsWith('drf_22222222') ? { id: 'drf_22222222', saved: v(3) } : other ? { id: 'drf_22222222', saved: v(2), beside: 'sent' } : gone);
  const sends = (d: object) => p.evaluate((d) => (globalThis.it as unknown as Of).post.send(d as never).then(() => 'sent', (e: Error) => e.message), d); assert.equal(await sends(half('One')), 'It had already gone from another device. What you wrote here is in Drafts.'); await none(p); assert.deepEqual(asked.map((a) => [a.path, a.body.text]), [['POST /v2/mail/send', 'One'], ['PUT /v2/mail/drafts/drf_11111111', 'One'], ['PUT /v2/mail/drafts/drf_22222222', 'One']]);
  other = false; assert.equal(await sends(half('Two', { line: 'key_line0002' })), 'sent'); await none(p); await c.close();
});
test('sent from here while another device had changed it: what was pressed goes, and it says the other’s still there', { timeout: 30_000 }, async () => {
  const { c, p } = await open(() => ({ id: 'drf_22222222', leaves: v(9), beside: 'changed' })); await p.evaluate((d) => (globalThis.it as unknown as Of).post.send(d as never), half('One')); await p.getByText('Sent. What you wrote on another device is in Drafts.').waitFor(); await c.close();
});
test('an InFlite that says nothing of versions is as it always was', { timeout: 30_000 }, async () => {
  let n = 1; const { c, p, asked } = await open(({ path }) => path.endsWith('/send') ? { error: { code: 'already_done', message: 'That’s already been sent.' } } : path.startsWith('PUT') && asked.some((a) => a.path.endsWith('/send')) ? { error: { code: 'already_done', message: 'That’s already been sent.' } } : { id: 'drf_11111111', saved: v(++n) }); await keeps(p, half('One')); await keeps(p, half('One two')); await none(p); assert.equal(await p.evaluate((d) => (globalThis.it as unknown as Of).post.send(d as never).then(() => 'sent'), half('One two')), 'sent'); await none(p); await c.close();
});
