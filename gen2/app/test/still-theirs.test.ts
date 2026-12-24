// Something begun for one person that only finishes once they've gone from this browser, or once somebody else has signed in there: it's
// never shown to the next person, and never put away as theirs.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { signal } from '@preact/signals';
import type { Me } from '@inflite/client'; import type { Item } from '@inflite/contract'; import { lockSecret, newAccountKey, newKeys, oneTimePair, wrapTo } from '@inflite/crypto';

/* ---- a browser that several people use, whose own things can be made to wait ---- */
const names = 'CallFailed call confirmThen failed flush half items kept load lock me newId online refresh signedIn signedOut state unsent waiting writing answer hushed same onFlush'.split(' ');
registerHooks({
  resolve: (s, c, next) => !/\/app\/src\//.test(c.parentURL ?? '') ? next(s, c) : /\/data\.ts$/.test(s) ? { url: 'pretend:data', shortCircuit: true } : s === '@inflite/ui' ? { url: 'pretend:ui', shortCircuit: true } : /\/router\.ts$/.test(s) ? { url: 'pretend:router', shortCircuit: true } : next(s, c),
  load: (u, c, next) => u === 'pretend:data' ? { format: 'module', shortCircuit: true, source: `const p = globalThis.pretend; export const { ${names.join(', ')} } = p;` } : u === 'pretend:ui' ? { format: 'module', shortCircuit: true, source: 'export const say = (t, undo) => { globalThis.pretend.said.push(t); globalThis.pretend.undo = undo; };' } : u === 'pretend:router' ? { format: 'module', shortCircuit: true, source: 'export const at = { peek: () => ({ path: "/" }), value: { path: "/" } }, go = () => {};' } : next(u, c),
});
class CallFailed extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }
const person = (account: string) => ({ account, name: account, role: 'member', epoch: 1, has: {} }) as unknown as Me, ADA = person('acc_ada'), TOM = person('acc_tom');
const me = signal<Me | null>(null), state = signal('out'), shelf = new Map<string, unknown>(), said: string[] = [], calls: string[] = [], whose = () => me.peek()?.account ?? '';
/** What's asked for by one of these names waits until it's let go. */
let held: { what: string; go: () => void; at: Promise<void>; came: Promise<void> } | null = null, came = () => {};
const hold = (what: string) => { let go = () => {}; const at = new Promise<void>((ok) => { go = ok; }); held = { what, go, at, came: new Promise<void>((ok) => { came = ok; }) }; return held; }, passes = async (what: string) => { if (held?.what === what) { const { at } = held; came(); await at; } };
let answers: Record<string, unknown> = {}, things: Item[] = [], theirs = true;
const pretend = {
  said, /** what the last thing said takes back */ undo: undefined as (() => void) | undefined, CallFailed, me, state, online: signal(true), waiting: signal(0), newId: (() => { let n = 0; return (p: string) => `${p}_${++n}`; })(), failed: (e: unknown) => e, flush: async () => {}, unsent: async () => 0, half: async () => [], refresh: async () => {}, signedOut: async () => {}, hushed() {}, /** whether this browser is still theirs, when a tab may not have heard that it isn't */ same: async () => theirs, onFlush() {},
  call: async (name: string) => { calls.push(name); await passes(name); if (!(name in answers)) throw new CallFailed('offline'); return answers[name]; }, confirmThen: (go: () => unknown) => go(), answer: async () => { throw new CallFailed('offline'); },
  items: { all: async (want: (i: Item) => boolean) => { const had = things.filter(want); await passes('items'); return had; }, fetch: async () => {} },
  // (it goes under whoever's here when it's put there, as the store does it)
  kept: { get: async (k: string) => { const had = shelf.get(`${whose()} ${k}`); await passes(`get ${k}`); return had; }, set: async (k: string, v: unknown) => { shelf.set(`${whose()} ${k}`, v); } },
  load: Object.assign((go: () => unknown) => go(), { quietly: (go: () => unknown) => go(), later: (go: () => unknown) => go() }), lock: <T,>(_: string, go: () => T) => go(), writing: <T,>(p: T) => p, signedIn: async (who: Me) => { me.value = who; },
};
Object.assign(globalThis, { pretend, location: { hash: '', pathname: '/' }, document: { visibilityState: 'visible', addEventListener() {}, documentElement: { dataset: {} } }, addEventListener() {}, removeEventListener() {} });
const enters = (who: Me | null) => { me.value = who; state.value = who ? 'in' : 'out'; }, soon = () => new Promise((ok) => setTimeout(ok, 15));
const NEXT: [string, () => void][] = [['they’ve signed out', () => enters(null)], ['somebody else is here', () => { enters(null); enters(TOM); }]];
const session = await import('../src/session.ts'), sealed = await import('../src/parts/sealed.ts'), post = await import('../src/parts/post.ts'), outings = await import('../src/parts/fit/said.ts'), { stillYou, staying } = await import('../src/parts/still-you.ts'), search = await import('../src/screens/library/lately.ts');
/** Their account key, kept on this device as session.ts keeps it. */
const ready = async (who: Me) => { const ak = newAccountKey(), k = await newKeys(ak, 1), pair = await oneTimePair(); shelf.set(`${who.account} device`, { wrap: await wrapTo(ak, 1, 'device', 'dev_1', pair.key), privateKey: pair.privateKey, sealed: k.sealed }); answers = { ...answers, 'keys.get': { epoch: 1, sealed: k.sealed } }; return { ak, k }; };
/** A letter that was waiting for a connection when InFlite was last open here. */
const wrote = async (subject: string) => { enters(null); await soon(); shelf.set('acc_ada mail.post', [{ key: 'key_1', at: 1, do: 'send', draft: { id: 'mail_1', to: [{ address: 'bea@example.com' }], cc: [], bcc: [], subject, text: 'Hello', files: [] } }]); enters(ADA); };
/** The browser's own keys, which can be made to wait as well. */
async function slowly<K extends 'decrypt' | 'generateKey'>(what: K, go: (came: Promise<void>, on: () => void) => Promise<void>) {
  const real = crypto.subtle[what], own = Object.hasOwn(crypto.subtle, what); let on = () => {}, there = () => {}; const at = new Promise<void>((ok) => { on = ok; }), came = new Promise<void>((ok) => { there = ok; });
  Object.defineProperty(crypto.subtle, what, { configurable: true, value: async (...a: unknown[]) => { const x = await (real as (...a: unknown[]) => Promise<unknown>).apply(crypto.subtle, a); there(); await at; return x; } });
  try { await go(came, on); } finally { on(); if (own) Object.defineProperty(crypto.subtle, what, { configurable: true, value: real }); else delete (crypto.subtle as unknown as Record<string, unknown>)[what]; }
}
beforeEach(async () => { held?.go(); held = null; await soon(); enters(null); shelf.clear(); said.length = calls.length = 0; answers = {}; things = []; });

for (const [then, next] of NEXT) {
  test(`what InFlite says of someone doesn’t bring them back once ${then}`, async () => {
    enters(ADA); await stillYou({ ...ADA, name: 'Ada B' }); assert.equal(me.peek()!.name, 'Ada B'); next(); const now = me.peek(); await stillYou({ ...ADA, name: 'Ada C' }); assert.equal(me.peek(), now);
  });
  test(`what’s put away after a wait asks first whether they’re still here, and they aren’t once ${then}`, () => { enters(ADA); const still = staying(); enters({ ...ADA, name: 'Ada B' }); assert.ok(still()); next(); assert.equal(still(), false); });
  test(`what was done to their mail is only taken back by them, not once ${then}`, async () => {
    const asked = () => calls.filter((c) => c === 'mail.sender').length; enters(ADA); answers = { 'mail.sender': { before: { sort: 'people', pictures: true, unwanted: false } } }; post.decide({ address: 'clinic@example.com', unwanted: true } as never, 'Mail from Clinic is spam'); await soon(); assert.equal(asked(), 1);
    const undo = pretend.undo!; next(); await soon(); undo(); await soon(); assert.equal(asked(), 1); assert.equal(shelf.has('acc_tom mail.post'), false);
  });
  test(`an account key being opened isn’t left open once ${then}`, async () => {
    await ready(ADA); enters(ADA); assert.equal(await session.lookForKey(), 'open'); enters(null); enters(ADA);
    const h = hold('get device'), going = session.lookForKey().catch(() => {}); await h.came; next(); answers['keys.get'] = { epoch: 0 }; h.go(); await going; assert.notEqual(session.keyState.peek(), 'open');
  });
  test(`an account key being put away isn’t put away as anybody else’s once ${then}`, async () => {
    const { ak, k } = await ready(ADA); enters(ADA); await session.lookForKey(); answers['keys.get'] = { epoch: 1, sealed: [...k.sealed, await lockSecret(ak, 1, 'ask', new Uint8Array(32))] };
    await slowly('generateKey', async (came, on) => { const going = session.askKey().catch(() => {}); await came; next(); on(); await going; }); assert.equal(shelf.has('acc_tom device'), false); assert.notEqual(session.keyState.peek(), 'open');
  });
  test(`what was being looked for lately isn’t anybody else’s once ${then}`, async () => {
    enters(ADA); shelf.set('acc_ada searches', ['blood test']); const h = hold('get searches'), going = search.latelyKept(); await h.came; next(); h.go(); assert.deepEqual(await going, []); assert.equal(search.lately.peek(), null);
    held = null; enters(null); enters(ADA); assert.deepEqual(await search.latelyKept(), ['blood test']);
  });
  test(`a letter that goes is only told of to whoever wrote it, not once ${then}`, async () => {
    enters(ADA); answers = { 'mail.send': { id: 'mail_1' } }; const h = hold('mail.send'); await wrote('Results'); await h.came; next(); h.go(); await soon(); assert.deepEqual(said, []);
  });
  test(`sealed notes being opened aren’t shown once ${then}`, async () => {
    await ready(ADA); enters(ADA); await session.lookForKey(); things = [{ id: 'itm_n', type: 'document', version: 1, title: '', data: { sealed: await session.sealNote({ id: 'itm_n', title: 'Diary', body: '<p>Mine</p>' }) } } as unknown as Item];
    await sealed.openAll(); assert.equal(sealed.opened.peek().get('itm_n')?.title, 'Diary'); enters(null); enters(ADA); await session.lookForKey();
    await slowly('decrypt', async (came, on) => { const going = sealed.openAll(); await came; next(); on(); await going; }); assert.equal(sealed.opened.peek().size, 0);
  });
}
test('and by them it is', async () => { enters(ADA); answers = { 'mail.sender': { before: { sort: 'people', pictures: true, unwanted: false } } }; post.decide({ address: 'clinic@example.com', unwanted: true } as never, 'Mail from Clinic is spam'); await soon(); pretend.undo!(); await soon(); assert.equal(calls.filter((c) => c === 'mail.sender').length, 2); });
test('a letter that goes while they’re still here is told of', async () => { enters(ADA); answers = { 'mail.send': { id: 'mail_1' } }; await wrote('Results'); await soon(); assert.equal(said.length, 1); assert.match(said[0]!, /Results/); });

test('what waits in a tab that hasn’t heard that somebody else is here isn’t sent as them, and goes once it’s theirs again', async () => {
  const well = { key: 'key_2', at: 1, space: 'spc_run', item: 'itm_run', name: 'Bea', do: 'say', id: 'wrd_1', text: 'Well done' }; answers = { 'mail.send': { id: 'mail_1' }, 'share.say': { words: [], kudos: [] } }; theirs = false; try { shelf.set('acc_ada draft:outings', [well]); await wrote('Results'); await outings.flush(); await soon(); assert.deepEqual(calls.filter((c) => /^(mail|share)/.test(c)), []); assert.deepEqual([post.post.peek().length, outings.waiting.peek().length, said], [1, 1, []]); } finally { theirs = true; }
  await post.flush(); await outings.flush(); assert.deepEqual(calls.filter((c) => /^(mail|share)/.test(c)).sort(), ['mail.send', 'share.say']);
});

/* ---- a key that's still being made, or written down, as somebody else signs in ---- */
const prf = crypto.getRandomValues(new Uint8Array(32)), some = () => new Uint8Array([1, 2, 3]).buffer; class Used {}
Object.assign(globalThis, { PublicKeyCredential: Used, matchMedia: () => ({ matches: false, addEventListener() {} }) }); Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'x', platform: 'x', credentials: { get: async () => ({ id: 'pk_1', rawId: some(), type: 'public-key', response: { clientDataJSON: some(), authenticatorData: some(), signature: some(), userHandle: null }, getClientExtensionResults: () => ({ prf: { results: { first: prf.slice().buffer } } }) }) } } });
// (a passkey that's just been used is remembered for five minutes, which nothing here waits for)
const timer = globalThis.setTimeout; globalThis.setTimeout = ((go: () => void, ms?: number) => { const t = timer(go, ms); if ((ms ?? 0) > 6e4) t.unref(); return t; }) as typeof setTimeout;
const swaps = () => { enters(null); enters(TOM); }, sealsHis = () => session.sealNote({ id: 'itm_tom', title: 'Tom', body: 'Tom’s own words' }).then(() => 'sealed', () => 'not yet');
/** Nothing of hers is kept as his, open in his page, or used for his notes. */
const nothingOfHers = async (how: string) => { assert.equal(shelf.get('acc_tom device'), undefined, how); assert.notEqual(session.keyState.peek(), 'open', how); assert.equal(await sealsHis(), 'not yet', how); };
test('an account key is only ever kept for whoever it was asked for, however far it had got as somebody else signed in', async () => {
  // (Ask's key, put beside it)
  let { k } = await ready(ADA); enters(ADA); await session.lookForKey(); answers['keys.seal'] = {}; let h = hold('keys.seal'), going: Promise<unknown> = session.askKey().catch(() => {}); await h.came; swaps(); h.go(); await going; await soon(); await nothingOfHers('sealing');
  // (her first one)
  held = null; enters(null); shelf.clear(); enters(ADA); answers = { 'keys.get': { epoch: 0, sealed: [], wraps: [], old: null }, 'signin.start': { ceremony: 'c', options: { challenge: 'AAAA', extensions: { prf: { eval: { first: 'AAAA' } } } } }, 'signin.finish': { me: ADA, wraps: [], sealed: [] }, 'keys.start': {} };
  h = hold('keys.start'); going = session.setUpKey().catch(() => {}); await h.came; swaps(); h.go(); await going; await soon(); await nothingOfHers('setting up');
  // (as it's written down)
  held = null; enters(null); shelf.clear(); ({ k } = await ready(ADA)); enters(ADA); await session.lookForKey(); answers['keys.get'] = { epoch: 1, sealed: k.sealed }; const { set } = pretend.kept; let on = () => {}, there = () => {}; const at = new Promise<void>((ok) => { on = ok; }), came = new Promise<void>((ok) => { there = ok; });
  pretend.kept.set = async (n, v) => { await set(n, v); if (n === 'device') { there(); await at; } }; try { going = session.account(true).catch(() => {}); await came; swaps(); on(); await going; await soon(); } finally { pretend.kept.set = set; } await nothingOfHers('writing');
  // (and one's own is, all the same)
  held = null; enters(null); enters(ADA); assert.equal(await session.lookForKey(), 'open'); await session.account(true); assert.ok(shelf.get('acc_ada device'));
});
