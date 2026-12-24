// What a device still had for the first InFlite, taken by the real one, and a file it hadn't sent, kept by real storage.
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/left-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { LeftThing } from '@inflite/contract';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Stack } from './stack.ts';
import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;
let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, /* (what a browser still had, sent there while their diary's there and read from there) */ live: { MOVES: '' } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), hex = () => crypto.randomUUID().replaceAll('-', '');
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 120; i++) { const x = await f(); if (x) return x; await wait(250); } throw new Error(`never happened: ${what}`); };
const send = (things: LeftThing[]) => d.page.evaluate(async (things) => (await hands.data.call('left.send', { body: { things } })).done, things), find = (part: 'people' | 'notes' | 'files', ref: string) => d.page.evaluate(async ([part, ref]) => (await hands.data.call('left.find', { query: { part, ref } })).to, [part, ref] as const);

test('the first InFlite takes each once and in order, says why it won’t have one, and it’s all here within seconds', { skip, timeout: 150_000 }, async () => {
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); });
  // (its connections are begun as someone arrives, and read for the first time then: what's sent has to come by a later one)
  await until('they’ve all been read once', () => d.page.evaluate(async () => { const { connections } = await hands.data.call('connections.list'); const own = connections.filter((c) => ['gen1-people', 'gen1-notes', 'gen1-reminders'].includes(c.id)); return own.length === 3 && own.every((c) => c.state === 'on' && c.lastSync); }));
  const tom = hex(), shed = hex(), note = { title: 'Paint for the shed', text: 'Two tins', checklist: [], links: [{ app: 'people', id: tom }] };
  const things: LeftThing[] = [
    { as: 'record', key: hex(), kind: 'people', id: tom, version: 0, value: { title: 'Tom Shedman', email: 'tom@home.example', phone: '', organisation: '', details: '', links: [] }, deleted: false }, { as: 'record', key: hex(), kind: 'notes', id: shed, version: 0, value: note, deleted: false },
    { as: 'action', key: hex(), make: true, action: null, version: null, body: { title: 'Collect the shed key', notes: '', dueAt: null, notify: false } },
  ];
  const first = await send(things); assert.deepEqual(first.map((x) => x.state), ['sent', 'sent', 'sent'], JSON.stringify(first)); const to = await until('the note is here', () => find('notes', shed)); assert.match(to, /^\/note\/itm_/); assert.match(await until('and so is Tom', () => find('people', tom)), /^\/people\/per_/);
  await wait(2500); assert.deepEqual((await send(things)).map((x) => x.state), ['had', 'had', 'had']);
  // (as its own page sends it again, once someone's gone back there and come here: the very same words aren't a clash, and any others are)
  assert.deepEqual(await send([{ ...things[1]!, key: hex() } as LeftThing]).then((x) => x.map((y) => y.state)), ['had']);
  const odd = await send([{ ...things[1]!, key: hex(), value: { ...note, text: 'Three tins' } } as LeftThing, { as: 'record', key: hex(), kind: 'notes', id: hex(), version: 0, value: { ...note, title: '' }, deleted: false }]); assert.deepEqual(odd.map((x) => x.state), ['clash', 'refused']); assert.ok(odd.every((x) => x.say), JSON.stringify(odd));
  const n = await until('the reminder is here', () => d.page.evaluate(async () => (await hands.data.call('search', { query: { q: 'Collect the shed key' } })).results.length)); assert.equal(n, 1); assert.equal(await find('notes', hex()), null);
  await d.page.evaluate(() => hands.data.call('left.seen', { params: { device: 'a'.repeat(26) }, body: { found: 5, sent: 3, kept: 1, waiting: 1 } }));
});
test('a file it hadn’t sent is one file, however often it’s sent', { skip, timeout: 60_000 }, async () => {
  const from = hex(), up = (name: string) => d.page.evaluate(async ([name, from]) => {
    const file = new File(['the lease, as it was'], name, { type: 'text/plain' }), u = await hands.data.call('file.start', { body: { name, size: file.size, mime: file.type, from } }), etags: string[] = [];
    for (let n = 0; n < u.parts; n++) etags.push((await hands.data.call('file.part', { params: { id: u.upload, n: n + 1 }, body: file.slice(n * u.part, (n + 1) * u.part) } as never) as { etag: string }).etag);
    return { parts: [u.part, u.parts], id: (await hands.data.call('file.finish', { params: { id: u.upload }, body: { etags } })).item.id };
  }, [name, from] as const);
  const one = await up('Lease.txt'), again = await up('Lease.txt'); assert.equal(again.id, one.id); assert.deepEqual(again.parts, [0, 1], 'and the second time there’s nothing to send'); assert.equal(await find('files', from), `/file/${one.id}`);
  assert.equal(await d.page.evaluate(async (id) => (await fetch(`/v2/files/${id}`)).text(), one.id), 'the lease, as it was'); assert.deepEqual(d.errors, []);
});
