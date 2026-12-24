// The photo, both ways, while the first InFlite's Chat still shows it: whichever was set last is in both, and nobody's photo is lost by it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { background } from '@inflite/server';
import { photoOf, type Colour } from '../../../tools/older/files.mjs'; import { photoFrom, photoViews } from '../src/photos.ts'; import { DAY, MIN, crossing, part } from './carrying.ts'; import { ctx, maya } from './scene.ts';

const stage = async (o: { mine?: Colour; theirs?: Colour | Uint8Array; moved?: boolean; full?: boolean } = {}) => {
  const c = await crossing('maya', { empty: !o.full }), row = async () => (await c.sql<{ key: string | null; v: string; sha: string | null; at: number; gen1: number | null; owed: number }>('SELECT * FROM photos'))[0], shas = Object.fromEntries(await Promise.all((['plum', 'sea', 'moss', 'dusk'] as const).map(async (x) => [(await photoFrom(photoOf(x))).sha, x])));
  // (chosen here as the app does it, by the clock of the test)
  const t = { ...c, row, bare: maya, set: async (x: Colour | null) => { const jobs: Promise<unknown>[] = []; await photoViews[x ? 'photo.put' : 'photo.remove']({ ...ctx(c.env, c.me, c.clock.now), raw: x && new Blob([photoOf(x)]).stream(), headers: {}, later: (p: Promise<unknown>) => { jobs.push(p); } } as never); for (const j of jobs) await j; },
    here: async () => { const r = await row(); return r?.key ? shas[r.sha!] ?? 'other' : null; }, there: () => { const p = c.state.get<{ has: Uint8Array }>('photo/maya'); return p ? (['plum', 'sea', 'moss', 'dusk'] as const).find((x) => Buffer.from(p.has).equals(photoOf(x))) ?? 'other' : null; }, puts: () => c.asked.filter((a) => /^(PUT|DELETE)/.test(a)).length, look: () => c.run('photo', 'here'), back: () => c.run('photo', 'back') };
  if (o.mine) { await t.set(o.mine); c.pass(MIN); } if (o.theirs) { c.hands.photo(o.theirs); c.pass(MIN); } if (o.moved) assert.equal((await t.look()).state, 'on'); return t;
};
const both = async (t: Awaited<ReturnType<typeof stage>>, x: Colour | null) => { assert.deepEqual([await t.here(), t.there()], [x, x]); const r = await t.row(); assert.equal(r?.owed ?? 0, 0); assert.equal(r?.gen1 ?? null, t.state.get<{ at: number }>('photo/maya')?.at ?? null); await t.tidied(); };

test('every invented photo is one that can be kept', async () => { for (const x of ['plum', 'sea', 'moss', 'dusk'] as const) await photoFrom(photoOf(x)); });
test('moved: theirs comes here, mine goes there, and of two the later is in both', async () => {
  let t = await stage({ theirs: 'plum' }), a = await t.look(); assert.deepEqual([a.state, a.next, a.stuck, a.left, part(a, 'photo'), a.parts[0]!.name], ['on', null, 0, [], [1, 1], 'Your photo']); await both(t, 'plum'); assert.equal((await t.row())!.at, t.state.get<{ at: number }>('photo/maya')!.at); assert.deepEqual(t.asked, ['GET me', 'GET me/photo', 'GET me/photo']); assert.ok(t.touched.includes('acc_maya'));
  t = await stage({ mine: 'sea' }); a = await t.look(); assert.deepEqual([a.state, part(a, 'photo')], ['on', [1, 1]]); await both(t, 'sea');
  t = await stage({ mine: 'sea', theirs: 'plum' }); await t.look(); await both(t, 'plum'); assert.equal(t.puts(), 0);
  t = await stage({ theirs: 'plum' }); await t.set('sea'); await t.look(); await both(t, 'sea'); t = await stage(); a = await t.look(); assert.deepEqual([a.state, part(a, 'photo')], ['on', [0, 0]]); await both(t, null);
});
test('one taken away here before moving isn’t taken away there', async () => { const t = await stage({ mine: 'sea', theirs: 'plum' }); await t.set(null); await t.look(); await both(t, 'plum'); assert.equal(t.puts(), 0); });
test('set or taken away here, it’s so there at once; there, it’s so here at the next look', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); t.pass(MIN); await t.set('sea'); await both(t, 'sea'); t.pass(MIN); await t.set(null); await both(t, null); t.pass(MIN); await t.set('moss'); await both(t, 'moss');
  t.pass(MIN); t.hands.photo('dusk'); assert.equal((await t.look()).next, null); await both(t, 'dusk'); t.pass(MIN); t.hands.photo(null); await t.look(); await both(t, null); t.pass(MIN); t.hands.photo('plum'); await t.look(); await both(t, 'plum');
});
test('it doesn’t go round for ever', async () => {
  const t = await stage({ mine: 'sea', moved: true }); const n = t.asked.length; for (let i = 0; i < 5; i++) { t.pass(60 * MIN); await t.look(); } assert.deepEqual(t.asked.slice(n), Array(5).fill('GET me'), 'a look at who they are, and nothing else'); await both(t, 'sea');
  // (one that says more inside it there isn't the same bytes as what's kept of it here, and is still the same photo)
  const long = new Uint8Array([...photoOf('moss').subarray(0, 2), 0xff, 0xe1, 0, 8, 80, 108, 97, 99, 101, 0, ...photoOf('moss').subarray(2)]); t.hands.photo(long); await t.look(); assert.equal(await t.here(), 'moss'); const m = t.asked.length; await t.look(); await t.look(); assert.deepEqual(t.asked.slice(m), ['GET me', 'GET me']); assert.equal(t.puts(), 1);
});
test('set here while the older one is down, it gets there in the end: in five minutes, and then every ten', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); t.pass(MIN); t.signed.up = false; await t.set('sea'); assert.equal((await t.row())!.owed, 1); assert.equal(await t.here(), 'sea');
  const waits: number[] = []; for (let i = 0; i < 11; i++) { const e = await t.refused('source_down', 'photo'); waits.push(e.extra.retry! / 60); t.pass(e.extra.retry! * 1000); } assert.deepEqual(waits, Array(11).fill(10)); t.signed.up = true; const a = await t.look(); assert.equal(a.next, null); await both(t, 'sea');
});
test('answering, and only unable to take it: every ten minutes at most, and a day only when it says no', async () => {
  const t = await stage({ theirs: 'plum', moved: true }), fetch = t.env.GEN1!.fetch; let no = 503; t.env.GEN1!.fetch = async (r, i) => i?.method === 'PUT' && no ? Response.json({ error: 'No.' }, { status: no }) : fetch(r, i); t.pass(MIN); await t.set('sea');
  const waits = async (n: number) => { const all: number[] = []; for (let i = 0; i < n; i++) { const a = await t.look(); t.pass(a.next! * 1000); const b = await t.look(); all.push(b.next!); t.pass(b.next! * 1000); } return all; }; assert.ok((await waits(6)).every((w) => w <= 600)); no = 429; assert.equal((await waits(8)).at(-1), 86400); no = 0; t.pass(DAY); await t.look(); await both(t, 'sea');
});
test('signed out there for days with one still to go: it goes the moment they’ve signed in', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); t.pass(MIN); t.signed.on = false; await t.set('sea'); for (let i = 0; i < 12; i++) await t.refused('source_signed_out', 'photo'); t.signed.on = true; const a = await t.look(); assert.equal(a.next, null); await both(t, 'sea');
});
test('the older one being away uses up none of the goes a photo has', async () => {
  const t = await stage({}), fetch = t.env.GEN1!.fetch; t.pass(MIN); t.hands.photo('plum'); t.signed.up = false; for (let i = 0; i < 12; i++) { assert.ok((await t.refused('source_down', 'photo')).extra.retry! <= 600); t.pass(10 * MIN); }
  t.signed.up = true; let bad = true; t.env.GEN1!.fetch = async (r, i) => bad && String(r).endsWith('me/photo') ? new Response('no', { status: 500 }) : fetch(r, i); await t.refused('source_down', 'photo'); bad = false; assert.deepEqual((await t.look()).left, []); await both(t, 'plum');
});
test('refused there, as for too many in a day: it’s here all the same, and tried again only when it’s time', async () => {
  const t = await stage({ theirs: 'plum', moved: true }), fetch = t.env.GEN1!.fetch; let n = 0, no = 429; t.env.GEN1!.fetch = async (r, i) => { if (i?.method !== 'PUT' || !no) return fetch(r, i); n++; return Response.json({ error: 'Too many tries. Try again tomorrow.' }, { status: no }); };
  t.pass(MIN); await t.set('sea'); assert.equal(n, 1); let a = await t.look(); assert.deepEqual([n, a.state, a.next, part(a, 'photo')], [1, 'on', 300, [1, 1]]); t.pass(5 * MIN); a = await t.look(); assert.deepEqual([n, a.next], [2, 600]); t.pass(5 * MIN); a = await t.look(); assert.deepEqual([n, a.next], [2, 300]);
  // (a new one doesn't wait for the last one's turn)
  no = 503; await t.set('moss'); assert.equal(n, 3); no = 0; t.pass(DAY); a = await t.look(); assert.equal(a.next, null); await both(t, 'moss');
});
test('set in both while neither could tell the other: the later is in both', async () => {
  for (const last of ['here', 'there'] as const) { const t = await stage({ theirs: 'plum', moved: true }); t.pass(MIN); t.signed.up = false; if (last === 'there') { await t.set('sea'); t.pass(MIN); t.hands.photo('dusk'); } else { t.hands.photo('dusk'); t.pass(MIN); await t.set('sea'); } t.pass(DAY); t.signed.up = true; await t.look(); await both(t, last === 'here' ? 'sea' : 'dusk'); }
});
test('sent, and the answer lost: it isn’t sent again, or brought back as another', async () => {
  const t = await stage({ theirs: 'plum', moved: true }), fetch = t.env.GEN1!.fetch; let lose = true; t.env.GEN1!.fetch = async (r, i) => { const a = await fetch(r, i); if (i?.method === 'PUT' && lose) { lose = false; throw new Error('lost'); } return a; }; t.pass(MIN); await t.set('sea'); const v = (await t.row())!.v; assert.equal((await t.row())!.owed, 1); t.pass(5 * MIN); await t.look(); await both(t, 'sea'); assert.equal((await t.row())!.v, v); assert.equal(t.puts(), 1);
});
test('chosen again while the last one’s being sent: the last chosen is in both', async () => {
  const t = await stage({ theirs: 'plum', moved: true }), fetch = t.env.GEN1!.fetch; let more = true; t.pass(MIN); t.env.GEN1!.fetch = async (r, i) => { if (i?.method === 'PUT' && more) { more = false; await t.set('dusk'); } return fetch(r, i); }; await t.set('sea'); await both(t, 'dusk');
  // (and one chosen here while theirs is on its way isn't lost under it)
  const u = await stage({ theirs: 'plum' }), f = u.env.GEN1!.fetch; let once = true; u.env.GEN1!.fetch = async (r, i) => { if (String(r).endsWith('me/photo') && once) { once = false; await u.set('moss'); } return f(r, i); }; await u.look(); assert.equal(await u.here(), 'moss'); u.pass(5 * MIN); await u.look(); await both(u, 'moss');
});
test('an account that’s being closed there takes no photo from here, and doesn’t begin', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); t.hands.photo(null); t.state.put('closing/maya', true); const a = await t.look(); assert.equal(a.state, 'on'); assert.equal(await t.here(), 'plum'); t.pass(MIN); await t.set('sea'); assert.equal(t.puts(), 0);
  const u = await stage({ mine: 'sea', theirs: 'plum' }); u.state.put('closing/maya', true); assert.match((await u.refused('cannot', 'photo')).message, /being closed/); assert.equal(await u.here(), 'sea');
});
test('signed out there, or somebody else signed in: nothing’s taken away here', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); t.signed.on = false; assert.equal((await t.refused('source_signed_out', 'photo')).extra.retry, 60); assert.equal((await t.refused('source_signed_out', 'photo')).extra.retry, 120); t.signed.on = true; assert.equal((await t.look()).state, 'on');
  const tom = await t.older.as('tom'); await assert.rejects(t.run('photo', 'here', { as: background({ ...t.me, gen1: { id: t.me.gen1!.id, cookie: tom.cookie } }, 'connector') }), { code: 'source_signed_out' }); assert.equal(await t.here(), 'plum');
});
test('not moved, a photo set here is never sent, nor after going back; and each side keeps the one it has', async () => {
  const t = await stage({ theirs: 'plum' }); await t.set('sea'); assert.deepEqual(t.asked, []); assert.equal((await t.row())!.owed, 0); await t.look(); t.pass(MIN); await t.set('moss'); await both(t, 'moss'); const n = t.asked.length, a = await t.back(); assert.deepEqual([a.state, a.next], ['back', null]); t.pass(MIN); await t.set('dusk'); assert.equal(t.asked.length, n); assert.deepEqual([await t.here(), t.there()], ['dusk', 'moss']); assert.equal((await t.back()).state, 'back');
  // (what photos.ts asks for by itself never begins it, before or after)
  const c = await t.run('photo', 'here', { as: background(t.me, 'system') }); assert.equal(c.state, 'back'); assert.equal(t.asked.length, n); await t.look(); await both(t, 'dusk');
  const u = await stage({ mine: 'sea' }); await u.run('photo', 'here', { as: background(u.me, 'system') }); assert.deepEqual([u.asked, await u.sql('SELECT * FROM crossings')], [[], []]);
  // (owed when they went back: it isn't sent any more)
  const w = await stage({ theirs: 'plum', moved: true }); w.pass(MIN); w.signed.up = false; await w.set('sea'); await w.back(); w.signed.up = true; assert.equal((await w.row())!.owed, 0); assert.equal(w.there(), 'plum');
});
test('gone back, taken away here, and moved again: the one there comes, and it isn’t stuck', async () => {
  const t = await stage({ theirs: 'plum', moved: true }); await t.back(); t.pass(MIN); await t.set(null); assert.deepEqual([await t.here(), t.there()], [null, 'plum']); t.pass(MIN); assert.equal((await t.look()).state, 'on'); await both(t, 'plum');
});
test('taken away there while it’s being read, as it first moves: the one here goes there', async () => {
  const t = await stage({ mine: 'sea', theirs: 'plum' }), fetch = t.env.GEN1!.fetch; let n = 0; t.env.GEN1!.fetch = async (r, i) => { if (++n === 3) t.hands.photo(null); return fetch(r, i); }; assert.equal((await t.look()).state, 'on'); await both(t, 'sea');
});
test('spoilt or short on its way, it isn’t kept', async () => {
  for (const as of ['spoil', 'short']) for (const after of [0, 1]) { const t = await stage({ theirs: 'plum', full: true }); await t.wrong({ as, after, times: 1 }); const e = await t.refused('source_down', 'photo'); assert.equal(e.extra.retry, 60); assert.equal(await t.here(), null); t.pass(MIN); assert.equal((await t.look()).state, 'on'); await both(t, 'plum'); }
});
test('and if R2 has something else in it than was sent, that isn’t what they’re left with', async () => {
  const t = await stage({ theirs: 'plum' }), put = t.b.put; let spoil = true; t.b.put = (async (k: string, b: Uint8Array) => { if (spoil) { spoil = false; b = b.slice(); b[b.length >> 1]! ^= 1; } return put(k, b); }) as never; await t.refused('busy', 'photo'); t.pass(MIN); await t.look(); await both(t, 'plum'); const r = await t.core.raw(t.bare, 'photo.get', { params: { account: 'acc_maya' } }); assert.ok(Buffer.from(await r.arrayBuffer()).equals(t.b.kept.get((await t.row())!.key!)!)); assert.equal((await photoFrom(t.b.kept.get((await t.row())!.key!)!)).sha, (await t.row())!.sha);
});
/** One that’s whole, and more pixels across than anyone’s photo may be. */
const huge = () => { const b = photoOf('plum').slice(), at = b.findIndex((x, i) => x === 0xff && b[i + 1] === 0xc0); b[at + 7] = 0x20; return b; };
test('a picture there that can’t be anyone’s photo here is said once with what can be done, and not asked for again', async () => {
  const t = await stage({ mine: 'sea', theirs: huge() }); let a = await t.look(); assert.deepEqual([a.state, a.next], ['on', null]); assert.deepEqual(a.left, ['Your photo there couldn’t be brought: that picture is 8,256 by 64 pixels. Choose one here, or another there, and that’s the one in both.']); assert.equal(await t.here(), 'sea'); const n = t.asked.length; for (const d of [0, 1, 40]) { t.pass(d * DAY); a = await t.look(); assert.equal(a.left.length, 1); } assert.deepEqual(t.asked.slice(n), Array(3).fill('GET me')); t.pass(MIN); t.hands.photo('dusk'); a = await t.look(); assert.deepEqual(a.left, []); await both(t, 'dusk'); 
});
const NOT_WHOLE = 'Your photo there didn’t arrive whole. It’s tried again by itself.', short = async (t: Awaited<ReturnType<typeof stage>>, times: number | null = null) => t.wrong({ as: 'short', times }), reads = (t: { asked: string[] }) => t.asked.filter((a) => a === 'GET me/photo').length;
test('one that comes short each time it’s read is tried again by itself, and comes once the older one answers as it should', async () => {
  const t = await stage({ theirs: 'plum', full: true }); await short(t); let a = await t.look(); assert.deepEqual([a.state, a.next, a.left, part(a, 'photo')], ['on', 300, [NOT_WHOLE], [1, 0]]); await t.stop(); const n = reads(t); t.pass(4 * MIN); a = await t.look(); assert.deepEqual([reads(t), a.next, a.left], [n, 60, [NOT_WHOLE]], 'not before it’s time'); t.pass(MIN); a = await t.look(); assert.deepEqual([a.next, a.left, part(a, 'photo')], [null, [], [1, 1]]); await both(t, 'plum');
  // (the same once it has moved, when another’s set there: the one here stays until that’s whole. Nor is it any different when it’s each reading that differs)
  t.pass(MIN); t.hands.photo('dusk'); for (const as of ['short', 'spoil']) { await t.wrong({ as, times: as === 'short' ? null : 1 }); a = await t.look(); assert.deepEqual([a.state, a.left, await t.here()], ['on', [NOT_WHOLE], 'plum'], as); t.pass(a.next! * 1000); } await t.stop(); a = await t.look(); assert.deepEqual([a.next, a.left], [null, []]); await both(t, 'dusk');
});
test('one that never comes whole is tried five times in a day and then once a day, saying what can be done; another there, or one here, is in both', async () => {
  for (const then of ['there', 'here', 'again', 'itself'] as const) {
    const t = await stage({ mine: 'sea', theirs: 'plum', full: true }); t.hands.photo('plum'); await short(t); const waits: number[] = []; let a = await t.look(); while (waits.length < 4) { assert.deepEqual(a.left, [NOT_WHOLE]); waits.push(a.next!); t.pass(a.next! * 1000); a = await t.look(); }
    assert.deepEqual([waits, reads(t)], [[300, 3600, 5 * 3600, 18 * 3600], 10]); const NEVER = 'Your photo there couldn’t be brought: it has never arrived whole, and is tried again once a day. Choose one here, or another there, and that’s the one in both.', said = async () => { assert.deepEqual([a.state, a.next, a.left, await t.here()], ['on', DAY / 1000, [NEVER], 'sea']); }; await said();
    for (let i = 1; i < 4; i++) { t.pass(DAY - MIN); assert.deepEqual([(await t.look()).next, reads(t)], [60, 8 + 2 * i], 'not before a day has gone'); t.pass(MIN); a = await t.look(); assert.equal(reads(t), 10 + 2 * i); await said(); } await t.stop(); t.pass(MIN);
    if (then === 'here') await t.set('moss'); else if (then === 'there') t.hands.photo('dusk'); else if (then === 'again') await t.back(); else t.pass(DAY); a = await t.look(); assert.deepEqual([a.next, a.left], [null, []], then); await both(t, then === 'here' ? 'moss' : then === 'there' ? 'dusk' : 'plum');
  }
});
test('one that breaks off, or that the older one can’t give though it answers for the rest, holds up nothing: after a few tries it’s said, and it comes once it can be had', async () => {
  for (const how of ['breaks', '500', 'differs'] as const) for (const moved of [false, true]) {
    const t = await stage(moved ? { theirs: 'sea', moved } : {}), fetch = t.env.GEN1!.fetch; let bad = true, n = 0; t.pass(MIN); t.hands.photo('plum');
    t.env.GEN1!.fetch = async (r, i) => { const a = await fetch(r, i); if (!bad || !String(r).endsWith('me/photo') || i?.method) return a; if (how === '500') return new Response('no', { status: 500 }); const b = new Uint8Array(await a.arrayBuffer()); if (how === 'differs') { b[b.length >> 1] = ++n; return new Response(b); } return new Response(new ReadableStream({ start(c) { c.enqueue(b.slice(0, 40)); }, pull(c) { c.error(new Error('Network connection lost.')); } })); };
    let a: Awaited<ReturnType<typeof t.look>> | null = null; for (let i = 0; i < 5 && !a; i++) try { a = await t.look(); } catch (e) { t.pass(((e as { extra?: { retry?: number } }).extra?.retry ?? 60) * 1000); } const of = `${how}, ${moved}`; assert.ok(a, `${of}: it’s still waited for`);
    const waits: number[] = []; for (; a.next !== DAY / 1000; a = await t.look()) { assert.deepEqual([a.state, a.left], ['on', [NOT_WHOLE]], of); waits.push(a.next!); t.pass(a.next! * 1000); } assert.deepEqual(waits, [300, 3600, 5 * 3600, 18 * 3600], of); assert.match(a.left[0]!, /couldn’t be brought/); assert.equal(await t.here(), moved ? 'sea' : null); t.pass(DAY); assert.equal((await t.look()).left.length, 1);
    bad = false; t.pass(DAY); a = await t.look(); assert.deepEqual([a.next, a.left], [null, []], of); await both(t, 'plum');
  }
});
test('the later one there isn’t written over by one from here while it may still come whole', async () => {
  const t = await stage({ theirs: 'plum', moved: true, full: true }); t.pass(MIN); t.signed.up = false; await t.set('sea'); t.pass(MIN); t.hands.photo('dusk'); t.signed.up = true; await short(t); const a = await t.look(); assert.deepEqual([a.next, a.left, t.puts(), t.there()], [300, [NOT_WHOLE], 0, 'dusk']); await t.stop(); t.pass(5 * MIN); await t.look(); await both(t, 'dusk');
});
test('nor while it’s only tried once a day, or never will be: the later one there stays until another’s chosen in either', async () => {
  for (const how of ['short', 'big'] as const) {
    const t = await stage({ theirs: 'plum', moved: true, full: true }); t.pass(MIN); t.signed.up = false; await t.set('sea'); t.pass(MIN); t.hands.photo(how === 'big' ? huge() : 'dusk'); const at = t.state.get<{ at: number }>('photo/maya')!.at; t.signed.up = true; if (how === 'short') await short(t); let a = await t.look(); for (let i = 0; a.next !== null && i < 9; i++) { t.pass(a.next * 1000); a = await t.look(); } assert.equal(a.next, how === 'short' ? DAY / 1000 : null, 'one that’s too big always will be');
    t.pass(DAY); a = await t.look(); assert.deepEqual([t.puts(), t.state.get<{ at: number }>('photo/maya')!.at, await t.here(), a.left.length], [0, at, 'sea', 1], how); assert.match(a.left[0]!, /Choose one here, or another there/); await t.stop(); t.pass(MIN); await t.set('moss'); await both(t, 'moss'); assert.deepEqual((await t.look()).left, []);
  }
});
test('one that couldn’t be brought and is taken away there: the one here, which never was there, goes there', async () => {
  for (const again of [false, true]) {
    const t = await stage(again ? { theirs: 'plum', moved: true } : { mine: 'sea' }); if (again) { await t.back(); t.pass(MIN); await t.set('sea'); t.pass(MIN); } t.hands.photo(huge()); t.pass(MIN); assert.equal((await t.look()).left.length, 1); t.pass(MIN); t.hands.photo(null); const a = await t.look(); assert.deepEqual([a.next, a.left], [null, []]); await both(t, 'sea');
  }
});
test('one that’s said to be there and can’t be found is asked for no more than once a day, and isn’t said to be in both', async () => {
  for (const moved of [false, true]) {
    const t = await stage(moved ? { mine: 'sea', moved } : {}), fetch = t.env.GEN1!.fetch; let none = true; t.env.GEN1!.fetch = async (r, i) => { const a = await fetch(r, i); return none && String(r).endsWith('me/photo') && !i?.method ? Response.json({ error: 'No photo.' }, { status: 404 }) : a; };
    t.pass(MIN); t.hands.photo('plum'); let a = await t.look(); assert.deepEqual([a.state, a.next, a.left.length], ['on', 300, 1]); for (let i = 0; i < 4; i++) { t.pass(a.next! * 1000); a = await t.look(); } assert.equal(a.next, DAY / 1000); assert.match(a.left[0]!, /couldn’t be brought/); const n = reads(t); assert.ok(n <= 10, `asked for ${n} times`); for (let i = 0; i < 23; i++) { t.pass(60 * MIN); await t.look(); } assert.equal(reads(t), n); t.pass(60 * MIN); await t.look(); const more = reads(t) - n; assert.ok(more > 0 && more <= 2, `asked for ${more} times in a day`); none = false; t.pass(MIN); t.hands.photo('dusk'); await t.look(); await both(t, 'dusk');
  }
});
test('one from here that hasn’t got there yet is said, for as long as it hasn’t', async () => {
  const t = await stage({ theirs: 'plum', moved: true }), fetch = t.env.GEN1!.fetch; let no = true; t.env.GEN1!.fetch = async (r, i) => no && i?.method === 'PUT' ? Response.json({}, { status: 429 }) : fetch(r, i); t.pass(MIN); await t.set('sea'); const LATE = ['Your photo as it was. What you changed here hasn’t got there yet, and is tried again by itself.']; assert.deepEqual((await t.look()).left, LATE); t.pass(5 * MIN); assert.deepEqual((await t.look()).left, LATE); no = false; t.pass(DAY); assert.deepEqual((await t.look()).left, []); await both(t, 'sea');
});
test('somebody who goes while it’s on its way is left with none', async () => { const t = await stage({ theirs: 'plum' }), fetch = t.env.GEN1!.fetch; let n = 0; t.env.GEN1!.fetch = async (r, i) => { const a = await fetch(r, i); if (++n === 3) await t.gone(t.bare); return a; }; await assert.rejects(t.look()); assert.deepEqual([await t.sql('SELECT * FROM photos'), await t.sql('SELECT * FROM crossings'), t.b.kept.size], [[], [], 0]); });
test('only for someone who’s signed in there', async () => { const t = await stage(); await assert.rejects(t.run('photo', 'here', { as: background(t.bare, 'connector') }), /Sign in to the older InFlite first/); assert.equal((await t.run('photo', 'back', { as: background(t.bare, 'connector') })).state, 'back'); });
