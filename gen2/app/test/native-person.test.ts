// Somebody's own page as the app draws it (../src/native/person-paper.ts), and the made-up one the app's own tests draw: `node --test` with WRITE=1 writes it. Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, writeFileSync } from 'node:fs';
import type { Brief } from '@inflite/contract'; import type { Entry } from '../src/parts/kinds.ts'; import type { MailRow } from '../src/parts/talk.ts';
import type { Act, Paper, Part } from '../src/native/paper.ts'; import { dials, four, menu, personPaper, type PersonIn } from '../src/native/person-paper.ts'; import { isPaper } from './native-good.ts';

const clock = { zone: 'Europe/London', now: Date.parse('2026-10-15T12:10:00Z') }, brief = (id: string, type: string, title: string, o: Partial<Brief> = {}): Brief => ({ id, type, title, space: 'me', source: 'inflite', updated: '2026-10-01T09:00:00.000Z', ...o }) as Brief;
const bare = (o: Partial<PersonIn> = {}): PersonIn => ({ id: 'p_tom', name: 'Tom Bright', business: false, clock, phones: [], emails: [], chat: null, takes: true, away: false, mails: true, letters: [], plans: [], shared: [], before: [], both: [], elsewhere: [], made: false, history: [], shut: false, fixed: null, blocks: false, reports: false, gen1: false, over: [], face: () => undefined, ...o });
const full = bare({
  lead: 'Here now', phones: ['+44 7700 900123'], emails: ['tom@bright.example'], birthday: '1988-03-02', turns: 39, notes: 'Doesn’t eat fish', chat: { is: 'open', href: '/people/chat/p_tom' }, said: { href: '/people/chat/p_tom', detail: 'See you at seven. Bring the maps?', end: '12:02', unread: 0 },
  letters: [{ id: 'thr_1', address: 'tom@bright.example', from: 'Tom Bright', subject: 'Norway, the tickets', preview: 'Three of us on the early boat', at: '2026-10-12T09:00:00.000Z', labels: [], unread: false } as unknown as MailRow],
  plans: [brief('i_dinner', 'event', 'Dinner at Tom’s', { detail: '4 Mill Lane', end: 'Today, 19:00' }), brief('i_norway', 'trip', 'Norway', { detail: 'Three of you', end: '8 May' })], shared: [brief('i_loop', 'document', 'Lakes loop', { kind: 'route', detail: '68 km, 740 m up' })], before: [brief('i_ride', 'activity', 'Sunday ride', { detail: '54 km', end: '11 October' }), brief('i_lunch', 'event', 'Lunch at the mill', { end: '3 October' })],
  both: [{ id: 's_sunday', name: 'Sunday riders', household: false, people: 4, called: 'Tom B' }], inChat: '@tombright, checked', blocks: true, reports: true, history: [{ id: 'j1', at: '2026-10-14T08:00:00.000Z', by: 'you', who: 'You', say: 'You added a birthday', undo: 'can' } as unknown as Entry, { id: 'j2', at: '2026-09-02T08:00:00.000Z', by: 'you', who: 'You', say: 'You added Tom Bright', undo: 'cannot', reason: 'It’s been changed since.' } as unknown as Entry],
});
const ids = (p: { parts: Part[] }) => p.parts.map((x) => x.id), rows = (p: { parts: Part[] }, id: string) => { const x = p.parts.find((y) => y.id === id); return x?.k === 'list' ? x.rows : []; }, labels = (a: Act[]) => a.map((x) => x.label);

test('four at the top, then what’s coming up, what’s shared and their details; and everything the web’s menu has is in the corner', () => {
  const p = personPaper(full); isPaper({ at: '/people/p_tom', ...p }); assert.deepEqual(ids(p), ['do', 'plans', 'said', 'rides', 'shared', 'about', 'reach', 'before', 'history']); assert.deepEqual([p.title, p.says, p.hero!.sort, p.hero!.face], ['Tom Bright', 'Here now', 'person', { id: 'p_tom', name: 'Tom Bright' }]);
  assert.deepEqual(labels(four(full)), ['Chat', 'Call', 'Mail', 'Plan']); assert.deepEqual(rows(p, 'plans').map((r) => [r.title, r.end, r.href]), [['Dinner at Tom’s', 'Today, 19:00', '/item/i_dinner'], ['Norway', '8 May', '/trip/i_norway']]); assert.deepEqual(rows(p, 'about').map((r) => [r.title, r.detail]), [['Birthday', '2 March, turning 39'], ['In Chat', '@tombright, checked'], ['On InFlite', 'Tom B, in Sunday riders'], ['Your notes', 'Doesn’t eat fish']]);
  assert.deepEqual(p.acts![0]!.acts!.map((a) => a.id), ['edit', 'join', 'block', 'report', 'remove']); assert.equal(p.acts![0]!.acts!.at(-1)!.sure!.title, 'Remove Tom Bright?');
});
test('a number is rung and an address written to by the phone itself, and only what there is a way to do is there', () => {
  assert.deepEqual(dials(full), { 'call:0': 'tel:+447700900123', 'write:0': 'mailto:tom@bright.example' }); const none = personPaper(bare()); assert.deepEqual(labels(four(bare())), ['Plan']); assert.deepEqual(ids(none), ['do', 'bare']);
  const quiet = bare({ mails: false, emails: ['a@b.example'] }); assert.deepEqual(labels(four(quiet)), ['Plan']); assert.deepEqual(rows(personPaper(quiet), 'reach').map((r) => [r.press, r.href]), [['write:0', undefined]]);
});
test('somebody who isn’t in a chat yet can be asked, or answered, and one who’s blocked let back', () => {
  const top = (chat: PersonIn['chat'], o: Partial<PersonIn> = {}) => four(bare({ chat, ...o }))[0]!; assert.deepEqual([top({ is: 'ask' }).label, top({ is: 'answer' }).label, top({ is: 'blocked' }).id, top({ is: 'ask' }, { away: true }).off], ['Ask to chat', 'Chat', 'unblock', true]);
  const p = personPaper(bare({ chat: { is: 'asked' } })); assert.equal(rows(p, 'asked')[0]!.acts![0]!.id, 'unask'); assert.equal(rows(personPaper(bare({ chat: { is: 'asked' }, takes: false })), 'asked')[0]!.acts, undefined);
});
test('what can’t be changed here says why instead of asking first, and somebody only known from elsewhere can be kept', () => {
  assert.equal(menu(bare({ fixed: 'It’s kept in iCloud.' })).at(-1)!.sure, undefined); assert.deepEqual(menu(bare({ made: true })).map((a) => a.id), ['keep', 'join']);
});
test('what a rule did, and whether they’re somebody else here, are said before anything', () => {
  const p = personPaper(bare({ because: { text: 'Tom changed this at 09:00.', undo: true }, like: { name: 'Tom Bright', goesBy: 'Tom B', shares: ['Sunday riders'] } })); assert.deepEqual(ids(p).slice(0, 3), ['do', 'because', 'like']); assert.equal(rows(p, 'because')[0]!.acts![0]!.id, 'because:undo'); assert.match(rows(p, 'like')[0]!.detail!, /^Someone who goes by Tom B is in Sunday riders with you\./);
});
test('the made-up person is a page this would say', () => {
  const p: Paper = { at: '/people/p_tom', ...personPaper(full) }, file = new URL('../../ios/Fixtures/papers/paper-person.json', import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text);
});
