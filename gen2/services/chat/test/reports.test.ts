// Reports: the words kept are the ones that were sent, or it's refused, and only whoever runs InFlite reads them.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, say, TOM } from './fakes.ts';
import { mineOf, openSaid, sealSaid, type About, type Mine } from '@inflite/crypto/chat.ts';
import { chat } from './people.ts'; import { befriend, chatsFor, DAILY, put } from '../src/store.ts'; import { ownerOf } from '../src/me.ts'; import { wordsOf } from '../src/reports.ts';
import type { Actor } from '@inflite/contract';

const own = async (): Promise<Mine> => mineOf(await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair), OWNER: Actor = { ...as('acc_owner'), role: 'owner' };
/** Maya and Tom with keys of their own, and Tom saying things that Maya's device can open, and so give the key to. */
async function talk() {
  const w = await chat(), maya = await own(), tom = await own(), id = (await befriend(w.DB, MAYA, TOM, NOW))!; await w.ok(OWNER, 'chat.start'); let n = 0;
  const says = async (what: object, o: { form?: 2 | 3; kind?: 'said' | 'later' } = {}) => {
    const a: About = { kind: o.kind ?? (o.form === 3 ? 'later' : 'said'), chat: id, id: `msg_${++n}`, n: 0 }, s = await sealSaid(tom, a, what, { [MAYA]: maya.key, [TOM]: tom.key }); await w.DB.batch(put(w.DB, { id: a.id, chat: id, by: TOM, now: NOW + n, key: s.key, body: s.body, wraps: s.wraps, form: o.form ?? 2 }));
    return { msg: a.id, k: (await openSaid([maya], a, tom.key, s.body, s.wraps[MAYA]!)).k, at: new Date(NOW).toISOString(), by: TOM, t: 'whatever the page says' };
  };
  return { ...w, w, id, maya, tom, says, reports: async () => (await w.ok(OWNER, 'chat.reports')).reports };
}
const about = (said: object[] = [], o: object = {}) => ({ body: { about: TOM, why: 'threats', said, ...o } as never });

test('the words kept are the ones that were sent, whatever the page says they were', async () => {
  const { w, says, reports } = await talk(), one = await says({ v: 1, t: 'Pay me or else' }), two = await says({ v: 1, t: 'I mean it' }, { form: 3 }), other = await says({ v: 1, t: 'Something she didn’t tick' });
  await w.ok(MAYA, 'chat.report', about([{ ...one, by: ADA, at: '2020-01-01T00:00:00.000Z' }, two, one], { note: ' Please look ' })); assert.deepEqual(w.told, ['acc_owner: Someone’s reported a chat: Have a look when you can']); assert.deepEqual(w.touched, ['acc_owner'], 'and Tom hears nothing');
  const [r] = await reports(); assert.deepEqual([r!.by, r!.about, r!.why, r!.note, r!.done], [{ account: MAYA, name: 'Maya' }, { account: TOM, name: 'Tom' }, 'threats', 'Please look', undefined]); assert.deepEqual(r!.said.map((s) => [s.msg, s.by, s.t, s.checked, +new Date(s.at) >= NOW]), [[one.msg, TOM, 'Pay me or else', true, true], [two.msg, TOM, 'I mean it', true, true]]);
  const kept = JSON.stringify([await all(w.DB, 'SELECT * FROM reports'), await all(w.DB, 'SELECT * FROM once')]); for (const k of [one.k, two.k, other.k, other.msg]) assert.equal(kept.includes(k), false, 'and no key to anything');
});
test('something that was to go later and has been changed since is opened as it is now, and what only happened isn’t anybody’s words', async () => {
  const { w, id, maya, tom, says, reports } = await talk(), was = await says({ v: 1, t: 'At nine' }, { form: 3 }), a: About = { kind: 'said', chat: id, id: was.msg, n: 1 }, s = await sealSaid(tom, a, { v: 1, t: 'At ten' }, { [MAYA]: maya.key, [TOM]: tom.key }); await w.DB.prepare('UPDATE said SET body = ?2, n = 1 WHERE id = ?1').bind(was.msg, s.body).run();
  await w.ok(MAYA, 'chat.report', about([{ ...was, k: (await openSaid([maya], a, tom.key, s.body, s.wraps[MAYA]!)).k }])); assert.deepEqual((await reports())[0]!.said.map((x) => [x.t, x.checked]), [['At ten', true]]);
  await w.ok(TOM, 'chat.fade', { params: { id }, body: { days: 7 } }); const [n] = await all<{ id: string }>(w.DB, 'SELECT id FROM said WHERE note IS NOT NULL'); assert.match(await w.no(MAYA, 'chat.report', about([{ ...was, msg: n!.id, k: undefined, t: 'I’ll find you' }])), /^bad_request/);
});
test('one that the key shown doesn’t open is refused, and so is the whole report', async () => {
  const { w, says, reports } = await talk(), one = await says({ v: 1, t: 'Hello' }), two = await says({ v: 1, t: 'Hi' }); for (const bad of [{ ...one, k: two.k }, { ...one, k: undefined }, { ...one, k: 'AAAA' }]) assert.match(await w.no(MAYA, 'chat.report', about([two, bad])), /^cannot: One of those messages has changed since/);
  await w.DB.prepare('UPDATE said SET n = 1 WHERE id = ?1').bind(one.msg).run(); assert.match(await w.no(MAYA, 'chat.report', about([one])), /^cannot/, 'a word that was changed since'); assert.deepEqual(await reports(), []); assert.equal((await all(w.DB, "SELECT 1 FROM counts WHERE what = 'reports'")).length, 0);
});
test('nobody can put words in anyone’s mouth: what can’t be opened is said to be in the reporter’s own', async () => {
  const { w, says, id, reports } = await talk(), back = await says({ v: 1, t: 'Gone now' }); await w.DB.prepare('UPDATE said SET back = 1, body = NULL WHERE id = ?1').bind(back.msg).run(); await w.DB.batch([w.DB.prepare("INSERT INTO said (id, chat, \"by\", \"at\", form, body, size, hash, was) VALUES ('msg_old', ?1, ?2, ?3, 1, '{}', 2, 'h', '{}')").bind(id, TOM, NOW + 99), w.DB.prepare("INSERT INTO wraps (msg, account, box) VALUES ('msg_old', ?1, '')").bind(MAYA)]);
  await w.ok(MAYA, 'chat.report', about([{ ...back, t: 'It said gone now' }, { ...back, msg: 'msg_old', k: undefined, t: 'From before' }])); assert.deepEqual((await reports())[0]!.said.map((s) => [s.t, s.checked, s.by]), [['It said gone now', false, TOM], ['From before', false, TOM]]);
});
test('only what she can see, about someone she’s met', async () => {
  const { w, says } = await talk(), g = await group(w.DB, [TOM, ADA]), hidden = await say(w.DB, g, TOM, [ADA], NOW), at = new Date(NOW).toISOString(), one = await says({ v: 1, t: 'Hello' });
  assert.equal(await w.no(MAYA, 'chat.report', about([{ msg: hidden, at, by: TOM, t: 'x' }])), await w.no(MAYA, 'chat.report', about([{ msg: 'msg_never', at, by: TOM, t: 'x' }]))); assert.match(await w.no(MAYA, 'chat.report', { body: { about: ADA, why: 'spam' } }), /^not_found: They aren’t in any of your chats/); assert.match(await w.no(MAYA, 'chat.report', { body: { about: MAYA, why: 'spam' } }), /That’s you/); assert.match(await w.no(ADA, 'chat.report', about([one])), /^not_found/);
  // (someone she's blocked or stopped chatting with, and with nothing ticked)
  await w.ok(MAYA, 'chat.block', { params: { account: TOM } }); await w.ok(MAYA, 'chat.report', about([one])); await w.ok(MAYA, 'chat.unblock', { params: { account: TOM } });
  await w.ok(MAYA, 'chat.block', { params: { account: ADA } }); await w.ok(MAYA, 'chat.report', { body: { about: ADA, why: 'spam' } }); await w.ok(MAYA, 'chat.end', { params: { id: (await chatsFor(w.DB, MAYA))[0]!.id } }); await w.ok(MAYA, 'chat.report', about([one]));
});
test('only the owner reads them, and says one’s dealt with', async () => {
  const { w, reports } = await talk(); await w.ok(MAYA, 'chat.report', about()); const [r] = await reports(); for (const [n, a] of [['chat.reports', {}], ['chat.report.done', { params: { id: r!.id } }]] as const) assert.match(await w.no(MAYA, n, a), /^not_allowed/); await w.ok(OWNER, 'chat.report.done', { params: { id: r!.id } }); const [d] = await reports(); assert.ok(d!.done); await w.ok(OWNER, 'chat.report.done', { params: { id: r!.id } }); assert.equal((await reports())[0]!.done, d!.done); assert.match(await w.no(OWNER, 'chat.report.done', { params: { id: 'rpt_no' } }), /^not_found/);
  await w.DB.prepare('DELETE FROM people WHERE account = ?1').bind(TOM).run(); assert.equal((await reports())[0]!.about.name, 'Someone who’s left');
});
test('pressed again after an answer that was lost, it’s the one report; something more is another', async () => {
  const { w, says, reports } = await talk(), told: number[] = [], one = await says({ v: 1, t: 'Pay me or else' }), two = await says({ v: 1, t: 'I mean it' }); for (const x of [about([one]), about([one]), about([one, two]), about([one], { note: 'And again today' })]) { await w.ok(MAYA, 'chat.report', x); told.push(w.told.length); }
  const all = await reports(); assert.deepEqual(all.map((r) => [r.said.length, r.note]).sort(), [[1, undefined], [1, 'And again today'], [2, undefined]]); assert.deepEqual(told, [1, 0, 1, 1], 'and told of once each');
  for (const r of all) await w.ok(OWNER, 'chat.report.done', { params: { id: r.id } }); await w.ok(MAYA, 'chat.report', about([one])); assert.equal((await reports()).length, 4, 'one that was dealt with, and it’s happened again');
});
test('twenty a day, wherever chats live, and the owner’s known from when they last opened it', async () => {
  const { w } = await talk(); await w.DB.prepare("UPDATE facts SET v = 'gen1' WHERE k = 'home'").run(); for (let i = 0; i < DAILY.reports; i++) await w.ok(MAYA, 'chat.report', about([], { note: `Again, ${i}` })); assert.equal(w.told.length, 1); assert.match(await w.no(MAYA, 'chat.report', about()), /^cannot: That’s all for today/); assert.equal(await ownerOf(w.DB), 'acc_owner'); await w.ok(MAYA, 'chat.start'); assert.equal(await ownerOf(w.DB), 'acc_owner');
});
test('what nobody’s dealt with comes first, and no more at once than can be read, however much was reported', async () => {
  const { w, reports } = await talk(), put = (id: string, at: number, mb: number, done: number | null = null) => w.DB.prepare('INSERT INTO reports (id, "by", who, why, said, "at", done) VALUES (?1, ?2, ?3, \'spam\', ?4, ?5, ?6)').bind(id, MAYA, TOM, JSON.stringify([{ msg: 'msg_1', by: TOM, at: NOW, t: 'x'.repeat(mb * 1e6), checked: true }]), at, done).run();
  await put('rpt_done', 9, 1, 10); for (let i = 1; i <= 6; i++) await put(`rpt_${i}`, i, 1); const ids = async () => (await reports()).map((r) => r.id); const first = await ids(); assert.equal(first[0], 'rpt_6'); assert.ok(first.length >= 3 && first.length < 6, `${first.length}`); for (const params of first.map((id) => ({ id }))) await w.ok(OWNER, 'chat.report.done', { params }); const next = await ids(); assert.deepEqual(next.slice(0, 6 - first.length), ['rpt_6', 'rpt_5', 'rpt_4', 'rpt_3', 'rpt_2', 'rpt_1'].slice(first.length), 'and the rest once those are done');
  await w.DB.prepare('DELETE FROM reports').run(); await put('rpt_big', 1, 9); assert.deepEqual(await ids(), ['rpt_big'], 'one always comes');
});
test('a message in words, whatever it holds: a card’s, and that there were files but not the way in to them', () => {
  assert.equal(wordsOf({ v: 1, t: ' Come ', card: { is: 'event', title: 'Dinner', starts: '2026-12-24T19:00:00Z', place: 'Nan’s' }, files: [{ id: 'cfl_1', k: 'thekey' }] }), 'Come\nDinner\nNan’s\n2026-12-24T19:00:00Z\n(A file, which can’t be opened here)'); assert.equal(wordsOf({ card: { is: 'note', title: 'List', list: [{ t: 'Milk', done: false }, null, { t: 3 }] }, files: [1, 2] }), 'List\n• Milk\n(2 files, which can’t be opened here)'); assert.equal(wordsOf({ card: { is: 'times', title: 'Walk', options: [{ id: 'a', starts: 'Monday' }] } }), 'Walk\n• Monday'); for (const x of [null, 'x', [], { t: 5, card: [], files: {} }]) assert.equal(wordsOf(x), '');
});
