// Signing in, as the app has it (../src/native/signing-paper.ts). Made-up people, and no key of anybody's.
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Way } from '../src/parts/getting-in.ts'; import { signingPaper, type SigningIn } from '../src/native/signing-paper.ts'; import type { Part } from '../src/native/paper.ts';
const now = Date.parse('2026-12-30T09:41:00Z'), way = (id: string, kind: Way['kind'], name: string, o: Partial<Way> = {}): Way => ({ id, kind, name, created: '2026-12-02T09:00:00Z', here: false, ...o }) as Way;
const ways = [way('ses_2', 'device', 'Computer', { used: '2026-12-29T21:40:00Z' }), way('ses_1', 'device', 'iPhone', { here: true, used: '2026-12-30T09:41:00Z' }), way('psk_1', 'key', 'This iPhone', { detail: 'Passkey', used: '2026-12-30T09:41:00Z' }), way('psk_2', 'key', 'The computer at home', { detail: 'Passkey', used: '2026-12-27T18:00:00Z' }), way('wrp_1', 'key', 'Tom', { account: 'acc_tom' }), way('wrp_2', 'key', 'Recovery key')];
const made = (o: Partial<SigningIn> = {}) => signingPaper({ ways, which: () => '', now, zone: 'Europe/London', off: false, busy: false, notes: [], key: true, renew: false, older: false, words: 'amber boat cedar drum elm fern', bring: false, ...o }), set = (p: { parts: Part[] }, id: string) => { const s = p.parts.find((x) => x.id === id); assert.ok(s?.k === 'set', id); return s; };

test('passkeys, where they’re signed in with this phone first, and the ways back in', () => {
  const { paper: p, does } = made(); fixture('signing', { at: '/settings/recovery', ...p }); assert.deepEqual(set(p, 'passkeys').rows.map((r) => r.title), ['This iPhone', 'The computer at home']); assert.ok(set(p, 'passkeys').rows.every((r) => /^Passkey, used /.test(r.detail!)));
  const [here, there] = set(p, 'devices').rows; assert.deepEqual([here!.title, here!.detail, here!.act], ['This iPhone', 'Here', undefined]); assert.equal(there!.detail, 'Yesterday at 21:40'); assert.deepEqual(does[there!.act!.id], { does: 'end', id: 'ses_2' });
  assert.deepEqual(set(p, 'back').rows.map((r) => r.title), ['Tom can help', 'Recovery key']); assert.match(set(p, 'back').says!, /Have at least two\. InFlite can’t open your account for you\./); assert.deepEqual(does[set(p, 'back').rows[1]!.press!], { does: 'end', id: 'wrp_2' });
});
test('each thing that’s pressed is known, and what changes something is off with no connection', () => {
  for (const off of [false, true]) { const { paper: p, does } = made({ off, bring: true }); isPaper({ at: '/settings/recovery', ...p }); const sets = p.parts.flatMap((x) => x.k === 'set' ? [x] : []), acts = sets.flatMap((s) => [...s.rows.flatMap((r) => r.act ?? []), ...s.ends ?? []]).filter((a) => !a.href); for (const r of sets.flatMap((s) => s.rows)) if (r.press) assert.ok(does[r.press], r.press); for (const a of acts) { assert.ok(does[a.id], a.id); if (a.label !== 'Sign out') assert.equal(!!a.off, off, a.label); } assert.equal(p.parts.some((x) => x.id === 'needs'), off); }
});
test('with neither way back it says what each is, and asks for both', () => {
  const p = made({ ways: ways.slice(0, 3) }).paper, back = set(p, 'back'); isPaper({ at: '/settings/recovery', ...p }); assert.ok(back.rows.every((r) => !r.press && /yet\.$/.test(r.detail!))); assert.deepEqual(back.ends!.map((a) => a.label), ['Choose someone you trust', 'Make a recovery key']); const all = made({ ways: [...ways, ...[1, 2, 3, 4].map((n) => way(`wrp_t${n}`, 'key', `Sam ${n}`))] }).paper; assert.deepEqual(set(all, 'back').ends!.map((a) => a.label), ['Make a new recovery key']);
});
test('a key somebody may have had, and one from before the newer lock, are said to be', () => {
  assert.match(set(made({ renew: true }).paper, 'key').rows[0]!.detail!, /Someone else may have had it/); assert.equal(set(made({ older: true }).paper, 'key').rows[0]!.title, 'Make a fresh account key'); assert.ok(!made({ key: false, words: '' }).paper.parts.some((x) => x.id === 'key'));
  const old = made({ ways: [way('psk_3', 'key', 'Laptop', { detail: 'Passkey from the older InFlite' })] }); assert.deepEqual(old.does[set(old.paper, 'passkeys').rows[0]!.act!.id], { does: 'replace', id: 'psk_3' });
});
