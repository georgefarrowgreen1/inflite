import { test } from 'node:test'; import assert from 'node:assert/strict';
import { listAgrees, listHash, LockError, mineOf, newAccountKey, newKeys, openFile, openKept, openKeys, openSaid, openShown, openWas, renewKeys, safety, sealFile, sealKept, sealSaid, takeBare, takeList, type About, type List, type Listed, type Mine, type Trusts } from '../src/index.ts';
import { ChatJoin, ChatKey, GROUP_MOST, keptMost, routes, SealedBody, SealedMark, Wraps } from '@inflite/contract'; import { now as make } from '../../../tools/chat-vectors.mjs'; import { chat, mineAs, someone, type Who } from './chat-lib.ts'; import { b, flip, un, why } from './lib.ts';
const { people, now: v } = chat, shut = why('wrong_key'), [maya, tom, ada, sam] = [await mineAs('maya'), await mineAs('tom'), await mineAs('ada'), await someone()] as const;
const at: About = { kind: 'said', chat: 'cht_kites', id: 'msg_1', n: 0 }, all = { acc_maya: maya.key, acc_tom: tom.key, acc_ada: ada.key }, says = { v: 1, t: 'Kites on Saturday?' };

/* ---- what's said ---- */
test('what another program locked from docs/keys.md opens here, for each person in it', async () => {
  assert.deepEqual(make(), v, 'the examples are still what the page says'); const as: Record<string, Mine> = { acc_maya: maya, acc_tom: tom, acc_ada: ada }, from = people[v.from].key;
  for (const s of v.said) { for (const [who, wrap] of Object.entries(s.wraps)) assert.deepEqual(await openSaid([as[who]!], s.about, from, s.body, wrap), { what: s.what, k: s.k }, `${s.about.kind} for ${who}`); assert.deepEqual(await openShown(s.about, from, s.k, s.body), s.what); }
  assert.deepEqual(await openKept([maya], v.kept.name, v.kept.version, v.kept.box), v.kept.what); assert.equal(b(await openFile(v.file.chat, v.file.file, v.file.k, un(v.file.data))), v.file.plain);
  assert.equal(await listHash(v.list.chat, v.list.n, Object.values(all)), v.list.hash); assert.deepEqual(await safety(maya.key, tom.key), v.safety.digits);
});
test('opens for each person and for whoever wrote it, and for nobody else', async () => {
  const s = await sealSaid(maya, at, says, all); assert.equal(s.key, maya.key); assert.deepEqual(Object.keys(s.wraps), Object.keys(all));
  for (const [who, me] of [['acc_maya', maya], ['acc_tom', tom], ['acc_ada', ada]] as const) { const o: { what: unknown } = await openSaid([sam, me], at, maya.key, s.body, s.wraps[who]!); assert.deepEqual(o.what, says); for (const [other, box] of Object.entries(s.wraps)) if (other !== who) await assert.rejects(openSaid([me], at, maya.key, s.body, box), shut); }
  await assert.rejects(openSaid([sam], at, maya.key, s.body, s.wraps.acc_tom!), shut); await assert.rejects(openSaid([], at, maya.key, s.body, s.wraps.acc_tom!), shut);
  assert.ok(routes['chat.say'].body!.parse({ ...s, list: 1 })); assert.equal(ChatKey.parse(s.key), maya.key);
});
test('it won’t open for another message, chat, edit or kind, nor from anyone else', async () => {
  const s = await sealSaid(maya, at, says, all), mark: About = { ...at, kind: 'mark', on: 'msg_1' };
  const open = (a: About, from = maya.key) => openSaid([tom], a, from, s.body, s.wraps.acc_tom!); await open(at);
  for (const a of [{ ...at, id: 'msg_2' }, { ...at, chat: 'cht_other' }, { ...at, n: 1 }, mark, { ...at, kind: 'join' as const }]) await assert.rejects(open(a), shut, JSON.stringify(a));
  for (const from of [tom.key, ada.key]) await assert.rejects(open(at, from), shut); const k = (await open(at)).k; await assert.rejects(openShown({ ...at, n: 1 }, maya.key, k, s.body), shut); await assert.rejects(openShown(at, tom.key, k, s.body), shut);
});
test('what’s to go later won’t pass for something said, nor a mark for one on something else', async () => {
  const l = await sealSaid(maya, { ...at, kind: 'later' }, says, all); assert.deepEqual((await openSaid([tom], { ...at, kind: 'later' }, maya.key, l.body, l.wraps.acc_tom!)).what, says); await assert.rejects(openSaid([tom], at, maya.key, l.body, l.wraps.acc_tom!), shut);
  const yes: About = { kind: 'mark', chat: at.chat, id: 'mrk_1', n: 0, on: 'msg_tea' }, m = await sealSaid(maya, yes, { say: 'yes' }, all); assert.deepEqual((await openSaid([tom], yes, maya.key, m.body, m.wraps.acc_tom!)).what, { say: 'yes' });
  await assert.rejects(openSaid([tom], { ...yes, on: 'msg_lunch' }, maya.key, m.body, m.wraps.acc_tom!), shut); await assert.rejects(openShown({ ...yes, on: 'msg_lunch' }, maya.key, (await openSaid([tom], yes, maya.key, m.body, m.wraps.acc_tom!)).k, m.body), shut);
  await assert.rejects(sealSaid(maya, { ...yes, on: '' }, {}, all), why('invalid'));
});
test('nor once one bit of any of it has changed', async () => {
  const s = await sealSaid(maya, at, says, all), wrap = s.wraps.acc_tom!, size = un(s.body).length;
  for (const i of [0, 11, 12, 600, size - 1]) await assert.rejects(openSaid([tom], at, maya.key, flip(s.body, i), wrap), shut, `body ${i}`); for (const i of [0, 15, 16, 27, 28, 75]) await assert.rejects(openSaid([tom], at, maya.key, s.body, flip(wrap, i)), shut, `wrap ${i}`);
  for (const w of ['', 'AAAA', wrap.slice(0, -4), `${wrap}AAAA`, 'not base64!']) await assert.rejects(openSaid([tom], at, maya.key, s.body, w), shut); for (const x of ['', 'AAAA', '?']) await assert.rejects(openSaid([tom], at, maya.key, x, wrap), shut);
});
test('nobody in a chat can pass off other words as somebody else’s message', async () => {
  const s = await sealSaid(maya, at, says, all), { k } = await openSaid([ada], at, maya.key, s.body, s.wraps.acc_ada!);
  // Ada has the key to Maya's message, and InFlite helping her. What she locks with it opens with it…
  const { lock, context, join, unb64u, b64u, utf8 } = await import('../src/bytes.ts'), forged = await lock(unb64u(k), null, context('inflite2/chat/1', 'body', 'said', at.chat, at.id, 0, maya.key), utf8('{"v":1,"t":"I never said this"}')), body = b64u(join(forged.iv, forged.box));
  assert.deepEqual(await openShown(at, maya.key, k, body), { v: 1, t: 'I never said this' }); // …and not with the key Tom was given, which Maya made for her own words
  await assert.rejects(openSaid([tom], at, maya.key, body, s.wraps.acc_tom!), shut);
  const hers = await sealSaid(ada, at, { v: 1, t: 'I never said this' }, all); await assert.rejects(openSaid([tom], at, maya.key, hers.body, hers.wraps.acc_tom!), shut);
});
test('a key shown in a report opens that message and no other', async () => {
  const [one, two] = await Promise.all([sealSaid(maya, at, says, all), sealSaid(maya, { ...at, id: 'msg_2' }, { v: 1, t: 'And tea' }, all)]), { k } = await openSaid([tom], at, maya.key, one.body, one.wraps.acc_tom!);
  assert.deepEqual(await openShown(at, maya.key, k, one.body), says); await assert.rejects(openShown({ ...at, id: 'msg_2' }, maya.key, k, two.body), shut); await assert.rejects(openShown(at, maya.key, b(newAccountKey()), one.body), shut); await assert.rejects(openShown(at, maya.key, 'AAAA', one.body), shut);
  assert.ok(k.length <= 64, 'the contract takes it'); assert.notEqual(one.wraps.acc_tom, (await sealSaid(maya, at, says, all)).wraps.acc_tom);
});
test('it’s never locked to something that isn’t a key, or without whoever wrote it', async () => {
  await assert.rejects(sealSaid(maya, at, says, { ...all, acc_sam: 'x' }), why('invalid')); await assert.rejects(sealSaid(maya, at, says, { ...all, acc_sam: flip(tom.key, 40) }), why('invalid'), 'a point that isn’t on the curve');
  await assert.rejects(sealSaid(maya, at, says, { acc_tom: tom.key }), why('missing')); await assert.rejects(sealSaid(maya, at, says, {}), why('missing')); for (const a of [{ ...at, id: '' }, { ...at, chat: '' }, { ...at, n: -1 }, { ...at, n: 0.5 }]) await assert.rejects(sealSaid(maya, a, says, all), why('invalid')); await assert.rejects(sealSaid(maya, at, [], all), why('invalid'));
});
test('a field this version doesn’t know is still there, and something that isn’t what goes in one is from a newer InFlite', async () => {
  const more = { v: 1, t: 'x', later: { deep: [1, null] }, z: 'not padding' }, s = await sealSaid(maya, at, more, all); assert.deepEqual((await openSaid([tom], at, maya.key, s.body, s.wraps.acc_tom!)).what, { v: 1, t: 'x', later: { deep: [1, null] } });
  const { lock, context, join, b64u, utf8 } = await import('../src/bytes.ts'), k = newAccountKey(), c = context('inflite2/chat/1', 'body', 'said', at.chat, at.id, 0, maya.key);
  for (const inside of ['[]', 'null', '"x"', 'not json']) { const { iv, box } = await lock(k as never, null, c, utf8(inside)); await assert.rejects(openShown(at, maya.key, b64u(k), b64u(join(iv, box))), why('unsupported'), inside); }
});

/* ---- how big it is ---- */
test('every size is a filled-out one, so what was said isn’t told by its length', async () => {
  const size = async (n: number, a: About = at) => un((await sealSaid(maya, a, { t: 'x'.repeat(n) }, all)).body).length - 28, bare = '{"t":"","z":""}'.length; assert.equal(await size(0), await size(900)); assert.equal(await size(1), 1024);
  for (const [n, to] of [[1024 - bare, 1024], [1025 - bare, 4096], [4096 - bare, 4096], [4097 - bare, 8192], [8193 - bare, 12288], [12289 - bare, 16384], [45056 - bare, 45056]] as const) assert.equal(await size(n), to, `${n}`);
  assert.equal(await size(0, { ...at, kind: 'later' }), await size(0)); assert.equal(new Set(await Promise.all([...'ab'].map(async (x) => (await sealSaid(maya, at, { t: x }, all)).wraps.acc_tom!.length))).size, 1);
});
test('8,000 letters of any alphabet with a note of 6,000 fit, and more is said to be too long', async () => {
  for (const letter of ['a', 'é', '한', '🪁', '"', '\n']) { const s = await sealSaid(maya, at, { v: 1, t: letter.repeat(8000 / letter.length), re: { id: 'msg_0', by: 'acc_tom', t: letter.repeat(120 / letter.length) }, card: { is: 'note', title: 'Shopping', text: letter.repeat(6000 / letter.length) } }, all); SealedBody.parse(s.body); Wraps.parse(s.wraps); }
  await assert.rejects(sealSaid(maya, at, { t: 'x'.repeat(45_100) }, all), (e: LockError) => e.code === 'too_big' && e.message === 'That’s too long to send in one.');
  const mark: About = { kind: 'mark', chat: at.chat, id: 'mrk_1', n: 0, on: 'msg_1' }, m = await sealSaid(maya, mark, { picks: Array.from({ length: 8 }, (_, i) => `opt_${i}_${'x'.repeat(24)}`) }, all); SealedMark.parse(m.body); await assert.rejects(sealSaid(maya, mark, { r: 'x'.repeat(1024) }, all), why('too_big'));
});
test('fifty people: what’s locked is what the contract takes', async () => {
  const folk = Object.fromEntries(Array.from({ length: GROUP_MOST }, (_, i) => [`acc_${'x'.repeat(24)}${i}`, i ? [tom, ada, sam][i % 3]!.key : maya.key])), list: Listed = { v: 1, n: 7, add: ['acc_new'], all: Object.entries(folk).map(([account, key]) => ({ account, key })) };
  const j = await sealSaid(maya, { ...at, kind: 'join', n: 7 }, list, folk); assert.ok(ChatJoin.parse({ id: 'msg_1', n: 7, ...j })); assert.equal(Object.keys(j.wraps).length, 50); assert.ok((await sealKept(maya, 'list:cht_kites', 1, { n: 7, all: list.all })).length <= keptMost('list:cht_kites'));
  assert.ok('list' in takeList({ n: 6, all: list.all }, list, maya.key, trusts(folk), [])); await assert.rejects(async () => takeList({ n: 6, all: list.all }, { ...list, all: [...list.all, { account: 'acc_51', key: sam.key }] }, maya.key, trusts(folk), []), why('unsupported'));
});

/* ---- kept for oneself ---- */
test('what’s kept opens on any of this person’s devices, as what it is and the version it is', async () => {
  const keys = { v: 1, who: { acc_tom: { key: tom.key, old: [] } } }, box = await sealKept(maya, 'keys', 3, keys); assert.deepEqual(await openKept([sam, maya], 'keys', 3, box), keys); assert.ok(routes['chat.keep'].body!.parse({ box, version: 2 }));
  await assert.rejects(openKept([maya], 'keys', 4, box), shut); await assert.rejects(openKept([maya], 'draft:cht_kites', 3, box), shut); await assert.rejects(openKept([tom], 'keys', 3, box), shut); for (const x of ['', 'AAAA', flip(box, 0), flip(box, 80), flip(box, -1)]) await assert.rejects(openKept([maya], 'keys', 3, x), shut);
  // (something said to oneself isn't something kept)
  const s = await sealSaid(maya, at, says, { acc_maya: maya.key }); await assert.rejects(openKept([maya], 'keys', 0, b(Buffer.concat([un(s.wraps.acc_maya!), un(s.body)]))), shut);
});
test('someone else can’t make up what this person kept', async () => {
  const hers = await sealKept(tom, 'keys', 1, { v: 1, who: {} }); await assert.rejects(openKept([maya], 'keys', 1, hers), shut);
  const { body, wraps } = await sealSaid(tom, at, says, { a: tom.key, b: maya.key }); await assert.rejects(openKept([maya], 'keys', 1, b(Buffer.concat([un(wraps.b!), un(body)]))), shut);
});
test('each thing kept fits in the room the contract gives it, and no further', async () => {
  const most = async (name: string) => { let last = 0; for (let n = 1024; n <= 160 * 1024; n += 4096) try { last = (await sealKept(maya, name, 1, { t: 'x'.repeat(n - 100) })).length; } catch (e) { assert.ok(why('too_big')(e)); break; } return last; };
  for (const name of ['keys', 'list:cht_a', 'draft:cht_a']) { const n = await most(name); assert.ok(n <= keptMost(name) && n > keptMost(name) - 8192, `${name}: ${n} of ${keptMost(name)}`); }
  await sealKept(maya, 'draft:cht_a', 1, { t: '한'.repeat(8000) }); await sealKept(maya, 'out:1', 0, { t: '한'.repeat(8000), card: { is: 'note', title: 'x', text: '한'.repeat(6000) } });
});

/* ---- their keys ---- */
test('what was said to an earlier key of theirs opens with it, and one opened account key gives them all', async () => {
  const ak = newAccountKey(), k = await newKeys(ak, 1), before = await mineOf(k.box), s = await sealSaid(tom, at, says, { acc_maya: before.key, acc_tom: tom.key }), r = await renewKeys(ak, 1, k.sealed);
  const there = await openKeys(r.ak, r.sealed), was = await openWas(r.ak, r.sealed), mine = await Promise.all([there.box, ...was.box].map((p) => mineOf(p))); assert.equal(mine[0]!.key, r.keys.box); assert.notEqual(mine[0]!.key, before.key);
  assert.deepEqual((await openSaid(mine, at, tom.key, s.body, s.wraps.acc_maya!)).what, says); assert.equal((await mineOf(there.chat)).key, r.chat, 'and the one conversations use stays as it was');
});
test('sixty digits are the same for both, and change with either key', async () => {
  const ours = await safety(maya.key, tom.key); assert.equal(ours.length, 12); assert.ok(ours.every((g) => /^\d{5}$/.test(g))); assert.deepEqual(await safety(tom.key, maya.key), ours); for (const [x, y] of [[maya.key, sam.key], [sam.key, tom.key]] as const) assert.notDeepEqual(await safety(x, y), ours); await assert.rejects(safety(maya.key, 'x'), why('invalid'));
});

/* ---- files ---- */
test('a file opens only as itself, in its own chat, and its size says little', async () => {
  for (const n of [0, 1, 16380, 16381, 100_000]) {
    const bytes = crypto.getRandomValues(new Uint8Array(65536)).slice(0, Math.min(n, 65536)), whole = n > 65536 ? Buffer.concat([bytes, bytes]).subarray(0, n) : bytes, f = await sealFile('cht_a', 'cfl_1', whole); assert.equal(f.data.length, Math.ceil((n + 4) / 16384) * 16384 + 28, `${n}`); assert.ok(Buffer.from(await openFile('cht_a', 'cfl_1', f.k, f.data)).equals(Buffer.from(whole)));
    await assert.rejects(openFile('cht_a', 'cfl_2', f.k, f.data), shut); await assert.rejects(openFile('cht_b', 'cfl_1', f.k, f.data), shut); await assert.rejects(openFile('cht_a', 'cfl_1', b(newAccountKey()), f.data), shut); await assert.rejects(openFile('cht_a', 'cfl_1', f.k, f.data.subarray(0, -1)), shut); await assert.rejects(openFile('cht_a', 'cfl_1', f.k, new Uint8Array(3)), shut);
  }
  // (one that says it's longer than it is, from somebody's own program)
  const { lock, context, join, b64u, u32 } = await import('../src/bytes.ts'), k = crypto.getRandomValues(new Uint8Array(32)); for (const plain of [join(u32(13), new Uint8Array(12)), new Uint8Array(3)]) { const { iv, box } = await lock(k, null, context('inflite2/chat/1', 'file', 'cht_a', 'cfl_1'), plain as never); await assert.rejects(openFile('cht_a', 'cfl_1', b64u(k), join(iv, box)), why('unsupported')); }
  const at25 = await sealFile('cht_a', 'cfl_1', new Uint8Array(25 * 1024 * 1024)); assert.equal((await openFile('cht_a', 'cfl_1', at25.k, at25.data)).length, 25 * 1024 * 1024);
});

/* ---- who's in a group: with an InFlite that only passes things on, and one that lies ---- */
interface Entry { by: string; key: string; join?: true; n: number; id: string; body?: string; wraps: Record<string, string>; /** in the long run, where nothing's locked */ what?: object; left?: string; now?: { who: string; key: string }; in: string[] }
/** InFlite's side: it takes only the next number, and passes on what it's given. */
class Post {
  all: Entry[] = []; n = 0; in: string[] = []; real; constructor(real = true) { this.real = real; }
  /** false: something's changed since, so it has to be made again */
  put(e: Omit<Entry, 'in'> & { after?: string[] }): boolean {
    const who = e.after ?? this.in; if (e.n !== this.n + (e.join ? 1 : 0) || Object.keys(e.wraps).sort().join() !== [...who].sort().join()) return false;
    this.n = e.n; this.in = [...who]; this.all.push({ ...e, in: who }); return true;
  }
  bare(what: { left: string } | { now: { who: string; key: string } }) { this.n++; if ('left' in what) this.in = this.in.filter((w) => w !== what.left); this.all.push({ by: 'left' in what ? what.left : what.now.who, key: '', n: this.n, id: `msg_${this.all.length}`, wraps: {}, in: this.in, ...what }); }
}
/** One person's device: what it holds, and what it makes of each thing it's shown. */
class Device {
  held: List | null = null; read = 0; heard: string[] = []; no: string[] = []; who; me; trusted: Record<string, string[]>; friends; post;
  constructor(who: string, me: Mine, trusted: Record<string, string>, friends: string[], post: Post) { this.who = who; this.me = me; this.trusted = trusts({ ...trusted, [who]: me.key }); this.friends = [who, ...friends]; this.post = post; }
  /** Somebody's compared the digits: the one before it opens what was said then. */
  agree(who: string, key: string) { const t = this.trusted[who] ??= []; if (!t.includes(key)) t.unshift(key); }
  async take(e: Entry): Promise<string> {
    if (e.left || e.now) {
      if (e.left === this.who) { this.held = { n: e.n, all: [] }; return 'gone'; } if (!this.held?.all.length) return 'not in it'; if (e.now) this.agree(e.now.who, e.now.key);
      const t = takeBare(this.held, e.n, e.left ? { left: e.left } : { who: e.now!.who, now: e.now!.key }, this.trusted); if ('no' in t) return t.no; this.held = t.list; return 'taken';
    }
    // (someone who's been taken out is told so and sent nothing: the note is all they get)
    if (!e.wraps[this.who]) { if (e.join && this.held?.all.length) { this.held = { n: e.n, all: [] }; return 'gone'; } return 'not for them'; }
    const what = (e.what ?? (await openSaid([this.me], { kind: e.join ? 'join' : 'said', chat: 'cht_g', id: e.id, n: e.join ? e.n : 0 }, e.key, e.body!, e.wraps[this.who]!)).what) as Listed & { t: string; list: { n: number; h: string } };
    if (e.join) { const t = takeList(this.held, what, e.key, this.trusted, this.friends); if ('no' in t) return t.no; this.held = t.list; for (const p of t.list.all) this.trusted[p.account] ??= [p.key]; return 'taken'; }
    this.heard.push(what.t); return this.held && await listAgrees(this.held, { kind: 'said', chat: 'cht_g', id: e.id, n: 0 }, { account: e.by, key: e.key }, what.list) ? 'right' : 'wrong';
  }
  async catchUp(most = Infinity) { const said: string[] = []; for (; this.read < this.post.all.length && most-- > 0; this.read++) { const is = await this.take(this.post.all[this.read]!); said.push(is); if (['wrong', 'old', 'missed', 'stranger', 'key'].includes(is)) this.no.push(`${is} at ${this.read}`); } return said; }
  private async put(kind: 'said' | 'join', n: number, what: object, to: List['all'], more: object = {}) {
    if (to.some((p) => this.trusted[p.account]![0] !== p.key)) return false;     // (nothing's locked with a key that isn't the one trusted now)
    const id = `msg_${this.post.all.length}`, wraps = Object.fromEntries(to.map((p) => [p.account, p.key])), s = this.post.real ? await sealSaid(this.me, { kind, chat: 'cht_g', id, n: kind === 'join' ? n : 0 }, what, wraps) : { key: this.me.key, wraps, what };
    return this.post.put({ by: this.who, id, n, ...s, ...more });
  }
  async say(t: string) { const l = this.held!; return this.put('said', l.n, { v: 1, t, list: { n: l.n, h: await listHash('cht_g', l.n, l.all.map((p) => p.key)) } }, l.all); }
  async change(all: List['all'], add: string[] = [], out: string[] = []) { const n = (this.held?.n ?? 0) + 1; return this.put('join', n, { v: 1, n, add, out, all } satisfies Listed, all, { join: true, after: all.map((p) => p.account) }); }
  add = (who: string) => this.change([...this.held!.all, { account: who, key: this.trusted[who]![0]! }], [who]);
  out = (who: string) => this.change(this.held!.all.filter((p) => p.account !== who), [], [who]);
}
const trusts = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([w, k]) => [w, [k]]));
const names = { acc_maya: maya, acc_tom: tom, acc_ada: ada, acc_sam: sam } as Record<string, Mine>, keysOf = (...who: string[]) => Object.fromEntries(who.map((w) => [w, names[w]!.key])), trust = (...who: string[]): Trusts => trusts(keysOf(...who));
/** Maya's group, with these in it, everyone knowing everyone. */
async function group(...who: string[]) {
  const post = new Post(), known = keysOf(...Object.keys(names)), on = Object.fromEntries(Object.keys(names).map((w) => [w, new Device(w, names[w]!, known, Object.keys(names), post)])) as Record<string, Device>;
  assert.ok(await on.acc_maya!.change(['acc_maya', ...who].map((w) => ({ account: w, key: known[w]! })), who)); for (const d of Object.values(on)) await d.catchUp(); return { post, m: on.acc_maya!, t: on.acc_tom!, a: on.acc_ada!, s: on.acc_sam!, all: Object.values(on) };
}
const inIt = (d: Device) => d.held!.all.map((p) => p.account).sort();

test('someone InFlite adds is in no list, and is sent nothing', async () => {
  const { post, m, t } = await group('acc_tom'); post.in.push('acc_sam'); assert.equal(await m.say('Just us?'), false, 'what’s locked for the group isn’t locked for who was slipped in');
  assert.deepEqual(inIt(m), ['acc_maya', 'acc_tom']); // …nor does its saying so, in a list it can't seal
  const fake = await sealSaid(sam, { kind: 'join', chat: 'cht_g', id: 'msg_9', n: 2 }, { v: 1, n: 2, all: [...m.held!.all, { account: 'acc_sam', key: sam.key }] }, keysOf('acc_maya', 'acc_tom', 'acc_sam'));
  assert.equal(await m.take({ by: 'acc_tom', key: fake.key, join: true, n: 2, id: 'msg_9', body: fake.body, wraps: fake.wraps, in: [] }), 'stranger'); await assert.rejects(m.take({ by: 'acc_tom', key: tom.key, join: true, n: 2, id: 'msg_9', body: fake.body, wraps: fake.wraps, in: [] }), shut); assert.deepEqual(inIt(m), ['acc_maya', 'acc_tom']); assert.equal(t.held!.n, 1);
});
test('a list with another key for someone is a changed key, to be checked first', async () => {
  const held: List = { n: 1, all: [{ account: 'acc_maya', key: maya.key }, { account: 'acc_tom', key: tom.key }] }, got: Listed = { v: 1, n: 2, all: [{ account: 'acc_maya', key: maya.key }, { account: 'acc_tom', key: sam.key }] };
  assert.deepEqual(takeList(held, got, maya.key, trust('acc_maya', 'acc_tom'), []), { no: 'key', who: ['acc_tom'] }); assert.deepEqual(takeList(held, got, maya.key, {}, []), { no: 'key', who: ['acc_tom'] }, 'the list held says whose key is whose, too'); assert.deepEqual(takeList(held, got, maya.key, { acc_tom: [] }, []), { no: 'key', who: ['acc_tom'] }, 'and still does with none trusted');
  assert.deepEqual(takeList(held, got, maya.key, { ...trust('acc_maya'), acc_tom: [sam.key, tom.key] }, []), { list: { n: 2, all: got.all } }, 'once it’s been agreed to'); assert.deepEqual(takeList(held, { ...got, all: [{ account: 'acc_maya', key: sam.key }] }, maya.key, trust('acc_maya'), []), { no: 'key', who: ['acc_maya'] }, 'one’s own too');
});
test('a newcomer starts from the list they were given, and only from someone they chat with', async () => {
  const { post, m, s, t } = await group('acc_tom'); assert.ok(await m.say('Before')); assert.ok(await m.add('acc_sam')); await s.catchUp(); assert.deepEqual(inIt(s), ['acc_maya', 'acc_sam', 'acc_tom']); await m.catchUp(); assert.ok(await m.say('After')); await s.catchUp(); assert.deepEqual(s.heard, ['After']); assert.deepEqual(s.no, []); assert.equal(await t.catchUp().then((x) => x.at(-1)), 'right');
  const lone = new Device('acc_sam', sam, {}, [], post); await lone.catchUp(); assert.equal(lone.held, null); const met = new Device('acc_sam', sam, keysOf('acc_maya'), ['acc_tom'], post); await met.catchUp(); assert.equal(met.held, null, 'a key it knows isn’t someone it chats with');
  // (it may have been sealed before that friend had the key they have now)
  const list: Listed = { v: 1, n: 1, all: m.held!.all }; assert.ok('list' in takeList(null, list, maya.key, { acc_maya: [ada.key, maya.key] }, ['acc_maya'])); assert.deepEqual(takeList(null, list, tom.key, { acc_maya: [ada.key, maya.key] }, ['acc_maya']), { no: 'stranger' });
  // (Maya's other device, with nothing kept yet: she made it)
  const other = new Device('acc_maya', maya, keysOf('acc_tom'), ['acc_tom'], post); assert.deepEqual(await other.catchUp(1), ['taken']); await other.catchUp(); assert.deepEqual(other.held, m.held); assert.deepEqual(other.no, []);
});
test('taken out, then listed again by InFlite: sent nothing', async () => {
  const { post, m, t, a } = await group('acc_tom', 'acc_ada'); assert.ok(await m.out('acc_ada')); for (const d of [m, t, a]) await d.catchUp(); post.in.push('acc_ada'); assert.equal(await m.say('Is she gone?'), false); assert.equal(await t.say('Is she gone?'), false);
  assert.deepEqual([inIt(m), inIt(t), inIt(a)], [['acc_maya', 'acc_tom'], ['acc_maya', 'acc_tom'], []]); post.in.pop(); assert.ok(await m.say('She is')); await a.catchUp(); assert.deepEqual(a.heard, []);
});
test('an old “joined”, shown again or kept back until they’ve been taken out, brings nobody back', async () => {
  const { post, m, t } = await group('acc_tom'); assert.ok(await m.add('acc_ada')); await m.catchUp(); const joined = post.all.at(-1)!; assert.ok(await m.out('acc_ada')); await m.catchUp(); const out = post.all.at(-1)!;
  assert.equal(await m.take(joined), 'old'); assert.deepEqual(takeList(m.held, { v: 1, n: m.held!.n, all: [...m.held!.all, { account: 'acc_ada', key: ada.key }] }, tom.key, m.trusted, m.friends), { no: 'old' }, 'nor a second one with the number of the one held'); assert.equal(await t.take(out), 'taken'); assert.equal(await t.take(joined), 'old', 'kept back, and shown after'); assert.deepEqual(inIt(t), ['acc_maya', 'acc_tom']);
});
test('nor for someone who left and is added again: they start from the new list, never an old one', async () => {
  const { post, m, t } = await group('acc_tom', 'acc_ada'), first = post.all[0]!; assert.ok(await m.out('acc_ada')); await m.catchUp(); await t.catchUp(); post.bare({ left: 'acc_tom' }); for (const d of [m, t]) await d.catchUp(); assert.deepEqual(t.held, { n: 3, all: [] });
  assert.equal(await t.take(first), 'old', 'Ada was in that one'); assert.ok(await m.add('acc_tom')); await t.catchUp(); assert.deepEqual(inIt(t), ['acc_maya', 'acc_tom']); assert.deepEqual(t.no, []);
});
test('a list from someone who isn’t in it is refused', async () => {
  const { m, t, a } = await group('acc_tom', 'acc_ada'); assert.ok(await m.out('acc_ada')); await m.catchUp(); await t.catchUp();
  // Ada, whose device wasn't told or won't listen, and InFlite passing it on
  const all = [...m.held!.all, { account: 'acc_ada', key: ada.key }], s = await sealSaid(ada, { kind: 'join', chat: 'cht_g', id: 'msg_x', n: 3 }, { v: 1, n: 3, all }, keysOf('acc_maya', 'acc_tom', 'acc_ada')), e: Entry = { by: 'acc_ada', join: true, n: 3, id: 'msg_x', in: [], ...s };
  assert.equal(await m.take(e), 'stranger'); assert.equal(await t.take(e), 'stranger'); assert.deepEqual(inIt(t), ['acc_maya', 'acc_tom']); assert.equal(a.held!.n, 1);
});
test('someone taken out that InFlite says nothing of is found at the next message, and at the next list', async () => {
  for (const next of ['message', 'list'] as const) {
    const { post, m, t } = await group('acc_tom', 'acc_ada'); assert.ok(await m.out('acc_ada')); await m.catchUp(); const hidden = post.all.at(-1)!; if (next === 'message') assert.ok(await m.say('Tea?')); else assert.ok(await m.add('acc_sam'));
    const is = await t.take(post.all.at(-1)!); if (next === 'message') { assert.equal(is, 'wrong'); assert.deepEqual(inIt(t), ['acc_ada', 'acc_maya', 'acc_tom']); assert.equal(await t.take(hidden), 'taken'); assert.equal(await t.take(post.all.at(-1)!), 'right', 'asked again, and there it was'); } else { assert.equal(is, 'taken'); assert.deepEqual(inIt(t), ['acc_maya', 'acc_sam', 'acc_tom']); }
  }
});
test('an edit, and what was locked to go later, raise no alarm; something said now with another list, or none, does', async () => {
  const { m, t, a } = await group('acc_tom', 'acc_ada'), now = { kind: 'said', chat: 'cht_g', id: 'msg_1', n: 0 } as const, hers = { account: 'acc_maya', key: maya.key }, list = { n: 1, h: await listHash('cht_g', 1, m.held!.all.map((p) => p.key)) }, held = t.held!;
  assert.ok(await listAgrees(held, now, hers, list)); assert.ok(await m.out('acc_ada')); for (const d of [m, t, a]) await d.catchUp(); const after = t.held!; assert.equal(after.n, 2);
  for (const other of [{ ...now, n: 1 }, { ...now, kind: 'later' as const }]) for (const l of [list, undefined]) assert.ok(await listAgrees(after, other, hers, l), JSON.stringify(other));
  for (const bad of [list, { ...list, n: 2 }, { n: 2 }, {}, null, undefined]) assert.equal(await listAgrees(after, now, hers, bad), false, JSON.stringify(bad)); assert.equal(await listAgrees(held, { ...now, chat: 'cht_h' }, hers, list), false);
  // (it can't be called an edit, or something for later, to get past that: it wouldn't open)
  const s = await sealSaid(maya, now, { v: 1, t: 'x', list }, all); for (const other of [{ ...now, n: 1 }, { ...now, kind: 'later' as const }]) await assert.rejects(openSaid([tom], other, maya.key, s.body, s.wraps.acc_tom!), shut);
});
test('someone who’s been taken out isn’t heard again, though InFlite passes it on and tells them what the list comes to now', async () => {
  const { post, m, t } = await group('acc_tom', 'acc_ada'); assert.ok(await m.out('acc_ada')); await m.catchUp(); await t.catchUp(); const list = { n: 2, h: await listHash('cht_g', 2, [maya.key, tom.key]) }, id = 'msg_late', by = { account: 'acc_ada', key: ada.key };
  const s = await sealSaid(ada, { kind: 'said', chat: 'cht_g', id, n: 0 }, { v: 1, t: 'Still here', list }, all); assert.equal(await t.take({ by: 'acc_ada', n: 2, id, in: post.in, ...s }), 'wrong');
  for (const a of [{ kind: 'said', chat: 'cht_g', id, n: 1 }, { kind: 'later', chat: 'cht_g', id, n: 0 }] as const) assert.equal(await listAgrees(t.held!, a, by, list), false, 'as an edit, or something locked before, no more than now');
  // …while someone who's in it under an older name, or has another key since, is still who they were
  const was: List = { n: 2, all: [{ account: 'old_1', key: tom.key }, { account: 'acc_maya', key: maya.key }] }, edit = { kind: 'said', chat: 'cht_g', id, n: 1 } as const; assert.ok(await listAgrees(was, edit, { account: 'acc_tom', key: tom.key }, null)); assert.ok(await listAgrees(was, edit, { account: 'acc_maya', key: sam.key }, null));
});
test('a bare note only ever makes a list shorter, or gives someone in it a key that’s been agreed to', () => {
  const held: List = { n: 4, all: [{ account: 'acc_maya', key: maya.key }, { account: 'acc_tom', key: tom.key }] };
  assert.deepEqual(takeBare(held, 5, { left: 'acc_tom' }, {}), { list: { n: 5, all: [held.all[0]] } }); assert.deepEqual(takeBare(held, 5, { left: 'acc_nobody' }, {}), { list: { n: 5, all: held.all } });
  assert.deepEqual(takeBare(held, 5, { who: 'acc_tom', now: sam.key }, trust('acc_tom')), { no: 'key', who: ['acc_tom'] }); assert.deepEqual(takeBare(held, 5, { who: 'acc_tom', now: sam.key }, { acc_tom: [sam.key, tom.key] }), { list: { n: 5, all: [held.all[0], { account: 'acc_tom', key: sam.key }] } });
  assert.deepEqual(takeBare(held, 5, { who: 'acc_ada', now: ada.key }, trust('acc_ada')), { list: { n: 5, all: held.all } }, 'it adds nobody'); for (const n of [3, 4]) assert.deepEqual(takeBare(held, n, { left: 'acc_tom' }, {}), { no: 'old' }); assert.deepEqual(takeBare(held, 6, { left: 'acc_tom' }, {}), { no: 'missed' });
  assert.deepEqual(held.all.length, 2, 'what it was given is as it was');
});
test('a friend who’s come across goes by the name they have now, though the list held has the one from before', () => {
  const m = { account: 'acc_maya', key: maya.key }, was = { account: 'old_1', key: tom.key }, held: List = { n: 4, all: [m, was] }, left = { left: 'acc_tom' }, now = { who: 'acc_tom', now: sam.key };
  assert.deepEqual(takeBare(held, 5, left, trust('acc_tom')), { list: { n: 5, all: [m] } }); assert.deepEqual(takeBare(held, 5, now, { acc_tom: [sam.key, tom.key] }), { list: { n: 5, all: [m, { account: 'acc_tom', key: sam.key }] } }); assert.deepEqual(takeBare(held, 5, now, trust('acc_tom')), { no: 'key', who: ['acc_tom'] });
  // …which only the same key shows: not another, nor somebody here with a name of their own
  assert.deepEqual(takeBare(held, 5, left, { acc_tom: [sam.key] }), { list: { n: 5, all: held.all } }); assert.deepEqual(takeBare({ n: 4, all: [m, { ...was, account: 'acc_ada' }] }, 5, left, trust('acc_tom')), { list: { n: 5, all: [m, { ...was, account: 'acc_ada' }] } });
  // (and someone who's still in it under both goes by one at a time)
  const both: List = { n: 4, all: [m, was, { account: 'acc_tom', key: tom.key }] }; assert.deepEqual(takeBare(both, 5, left, trust('acc_tom')), { list: { n: 5, all: [m, was] } });
});
test('two changes at once: the second is made again', async () => {
  const { m, t, all } = await group('acc_tom'), [one, two] = [await m.add('acc_ada'), await t.add('acc_sam')]; assert.deepEqual([one, two], [true, false]); await t.catchUp(); assert.ok(await t.add('acc_sam')); for (const d of all) await d.catchUp(); for (const d of all) { assert.deepEqual(inIt(d), Object.keys(names).sort()); assert.deepEqual(d.no, []); }
});
test('a friend who comes across later changes no hash', async () => {
  const before = [{ account: 'acc_maya', key: maya.key }, { account: 'old_1', key: tom.key }], after = [{ account: 'acc_tom', key: tom.key }, { account: 'acc_maya', key: maya.key }], h = (l: List['all'], n = 0, c = 'cht_g') => listHash(c, n, l.map((p) => p.key));
  assert.equal(await h(before), await h(after)); for (const other of [await h(before, 1), await h(before, 0, 'cht_h'), await h(before.slice(1)), await h([...before, { account: 'x', key: ada.key }])]) assert.notEqual(other, await h(before));
});
test('a list that says another number than the one it’s sent under, or isn’t one, isn’t taken', async () => {
  const l = (n: number) => ({ v: 1, n, all: [{ account: 'acc_maya', key: maya.key }] }), join: About = { kind: 'join', chat: 'cht_g', id: 'msg_1', n: 2 }; await assert.rejects(sealSaid(maya, join, l(2 ** 40), all), why('invalid'));
  // somebody's own program, sealing what this one won't: every list after it would have looked old
  const { lock, context, join: put, b64u, utf8 } = await import('../src/bytes.ts'), { shared } = await import('../src/pairs.ts'), k = crypto.getRandomValues(new Uint8Array(32)), parts = ['join', 'cht_g', 'msg_1', 2], x = await lock(k, null, context('inflite2/chat/1', 'body', ...parts, tom.key), utf8(JSON.stringify(l(2 ** 40)))), body = put(x.iv, x.box), hash = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', body)));
  const salt = crypto.getRandomValues(new Uint8Array(16)), w = await lock(await shared(tom.pair.privateKey, maya.pair.publicKey), salt, context('inflite2/chat/1', 'wrap', ...parts, tom.key, maya.key, hash), k); await assert.rejects(openSaid([maya], join, tom.key, b64u(body), b64u(put(salt, w.iv, w.box))), why('unsupported'));
  for (const bad of [null, {}, { ...l(2), v: 2 }, { ...l(2), all: {} }, { ...l(2), all: [] }, { ...l(2), all: [null] }, { ...l(2), all: [{ account: 'acc_tom', key: 'x' }] }, { ...l(2), all: [{ account: 1, key: tom.key }] }, { ...l(2), n: '2' }, { ...l(2), n: 0 }, { ...l(2), all: [...l(2).all, ...l(2).all] }]) await assert.rejects(async () => takeList({ n: 1, all: l(1).all as List['all'] }, bad as never, maya.key, {}, []), why('unsupported'), JSON.stringify(bad));
  assert.deepEqual(takeList(null, l(1) as Listed, maya.key, { constructor: [tom.key] }, ['toString', 'constructor']), { no: 'stranger' });
});
test('a device that’s behind takes in what was so before a key it has agreed to since', async () => {
  const { m, t, post } = await group('acc_tom', 'acc_ada'), next = await someone(); assert.ok(await m.say('One')); post.bare({ now: { who: 'acc_ada', key: next.key } }); await m.catchUp(); assert.ok(await m.add('acc_sam')); assert.ok(await m.say('Two') === false, 'its own list first'); await m.catchUp(); assert.ok(await m.say('Two'));
  t.agree('acc_ada', next.key); assert.equal(await t.say('Behind'), false, 'nothing’s locked with Ada’s earlier key'); assert.deepEqual(await t.catchUp(), ['right', 'taken', 'taken', 'right']);
  // …and a key nobody's agreed to stops it there, until somebody has
  const s = new Device('acc_tom', tom, keysOf('acc_maya', 'acc_ada', 'acc_sam'), ['acc_maya'], post); await s.catchUp(1); assert.deepEqual(takeBare(s.held!, 2, { who: 'acc_ada', now: next.key }, s.trusted), { no: 'key', who: ['acc_ada'] });
});
test('thousands of changes, messages and arrivals, in any order, and nobody’s ever warned', async () => {
  const folk = Array.from({ length: 9 }, (_, i) => `acc_${i}`), spare = await Promise.all(Array.from({ length: 40 }, someone)), did: Record<string, number> = {}, count = (is: string) => { did[is] = (did[is] ?? 0) + 1; };
  for (let run = 1; run <= 3; run++) {
    let seed = run, used = folk.length; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; }, post = new Post(false), known = Object.fromEntries(folk.map((w, i) => [w, spare[i]!.key]));
    // (not everyone chats with everyone: the first with all of them, each of the others with those near them)
    const near = (i: number) => folk.filter((_, j) => j !== i && (!i || !j || Math.abs(i - j) < 4)), devices = folk.map((w, i) => new Device(w, spare[i]!, Object.fromEntries(near(i).map((x) => [x, known[x]!])), near(i), post));
    await devices[0]!.change(folk.slice(0, 4).map((w) => ({ account: w, key: known[w]! })), folk.slice(1, 4));
    for (let i = 0; i < 1000; i++) {
      const d = devices[rnd(folk.length)]!, what = rnd(20); if (what < 6) { await d.catchUp(rnd(6)); continue; }
      for (let go = 0; go < 2; go++) {
        if (!d.held?.all.length || !post.in.includes(d.who)) { await d.catchUp(); if (!post.in.includes(d.who)) break; }
        const has = inIt(d), may = d.friends.filter((w) => !has.includes(w)), others = has.filter((w) => w !== d.who); let ok, is = 'said';
        if (what > 6 && what < 11 && may.length) { is = 'added'; ok = await d.add(may[rnd(may.length)]!); } else if (what === 11 && others.length > 2) { is = 'out'; ok = await d.out(others[rnd(others.length)]!); } else if (what === 12 && others.length > 2) { is = 'left'; ok = await d.out(d.who); }
        else if (what === 13 && post.in.length > 3) { is = 'deleted'; post.bare({ left: d.who }); ok = true; }
        // (a new key: everyone who knows them has agreed to it already, though they may still be catching up with the group)
        else if (what === 14 && used < spare.length) { is = 'key'; await d.catchUp(); if (!post.in.includes(d.who)) break; const key = (d.me = spare[used++]!).key; post.bare({ now: { who: d.who, key } }); for (const o of devices) if (o.trusted[d.who]) o.agree(d.who, key); await d.catchUp(); ok = true; }
        else ok = await d.say(`${i}`);
        if (ok) { count(is); break; } await d.catchUp(); count('again');
      }
    }
    for (const d of devices) await d.catchUp(); assert.deepEqual(devices.flatMap((d) => d.no.map((x) => `run ${run}, ${d.who}: ${x}`)), []); for (const d of devices) if (post.in.includes(d.who)) { assert.equal(d.held!.n, post.n); assert.deepEqual(inIt(d), [...post.in].sort()); } else assert.ok(!d.held?.all.length);
  }
  for (const is of ['said', 'added', 'out', 'left', 'deleted', 'key', 'again']) assert.ok((did[is] ?? 0) > 20, `${is}: ${did[is]}`);
});
