// The Library an app from before the new one goes on getting (../src/native/rooms-paper.ts), to the letter: what each of these made-up answers comes to was written down before the new one was begun.
// A change here is a change to every app that's out there already, so it's never made by the way.
import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { test } from 'node:test'; import type { Row as Letter } from '../src/parts/mail.ts';
import type { Kept } from '../src/native/library-paper.ts';
import { monthLine, roomsPaper, type AList, type PostIn, type PurseIn, type RoomsIn } from '../src/native/rooms-paper.ts';

const NOW = Date.parse('2026-12-04T19:20:00Z'), on = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const letter = (id: string, from: string, subject: string, at: string, o: Partial<Letter> = {}): Letter => ({ id, from, address: `${from.split(' ')[0]!.toLowerCase()}@example.com`, subject, preview: '', at: `2026-12-04T${at}:00Z`, unread: true, count: 1, labels: [], files: 0, found: [], ...o });
const ben = letter('th_ben', 'Ben Nolan', 'Saturday', '18:40', { preview: 'Are you still on for Saturday’s ride?' }), ada = letter('th_ada', 'Ada Lind', 'The kitchen drawings, second go', '16:05', { files: 2 }), jo = letter('th_jo', 'Jo Reyes', 'Tickets for the 8th', '11:32'), odd = letter('th_odd', 'Ben Nolan', 'Your account', '12:00', { labels: ['Unverified'] });
const post = (o: Partial<PostIn> = {}): PostIn => ({ rows: [ben, ada, jo], unread: 3, now: NOW, zone: 'Europe/London', who: () => undefined, face: () => undefined, added: () => false, ask: { row: ben, says: 'Are you still on for Saturday’s ride?', then: 'You’re free on Saturday at 10:00, and it’s dry until 14:00', acts: [{ id: 'ask:yes:th_ben', label: 'I’m in', kind: 'go' }, { id: 'ask:no:th_ben', label: 'Can’t make it' }] }, ...o });
const left = [1480, 1475, 1420, 1395, 412], line = monthLine({ days: left.map((v, i) => ({ on: on(i + 1), value: v * 100 })), bills: [{ day: on(27), amount: -1800 }], long: 31, month: '2026-12' })!;
const purse: PurseIn = { value: '£412', over: false, long: 31, last: line.last, days: left.map((v, i) => ({ label: `${i + 1} December`, value: `£${v} left`, part: line.parts[i]! })), bills: [{ id: 'bill:a', title: 'Phone', when: '27 December', amount: '£18', href: '/item/a', at: line.at(on(27))! }, { id: 'bill:b', title: 'Gym', when: 'Late', amount: '£32', href: '/item/b', late: true }] };
const doc = (id: string, kind: string, title: string, o: Partial<Kept> = {}): Kept => ({ id: `itm_${id}`, type: 'document', kind, title, space: 'me', ...o });
const files = [doc('f1', 'file', 'The lake'), doc('f2', 'file', 'Boiler guarantee', { detail: 'Expires in March' }), doc('f3', 'file', 'Lease'), doc('d1', 'folder', 'Papers', { detail: '12 things' })], notes = [doc('n1', 'note', 'Kitchen, second go', { detail: 'Move the sink under the window' }), doc('n2', 'note', 'x', { sealed: true, detail: 'Only your devices can open this' })];
const lists = [doc('l1', 'list', 'Shopping', { detail: '2 of 4 done' }), doc('l2', 'list', 'x', { sealed: true })], trips: Kept[] = [{ id: 'itm_t1', type: 'trip', title: 'Whitby', detail: '18 to 20 December', space: 'me' }];
const shopping: AList = { id: 'itm_l1', title: 'Shopping', space: 'me', held: new Set(['c3']), items: [{ id: 'c1', text: 'Coffee', done: false }, { id: 'c2', text: 'Bananas', done: false }, { id: 'c3', text: 'Inner tubes', done: true }, { id: 'c4', text: 'Bread', done: true }] };
const rooms = (o: Partial<RoomsIn> = {}) => roomsPaper({ post: post(), purse, all: [files[0]!, notes[0]!, lists[0]!, trips[0]!], pinned: [], files, notes, lists, trips, checks: new Map([['itm_l1', shopping]]), looks: new Map([['itm_f1', { pic: 'pic:lake', when: 'August' }], ['itm_f3', { when: 'June' }]]), opened: new Map(), may: () => true, guest: false, notes0: [], ready: true, ...o });

const WAS: [name: string, o: Partial<RoomsIn>, came: string][] = [
  ['all of it', {}, 'ef59c3c5a3469eb44536f273'],
  ['no ask, and a bill by tomorrow', { post: post({ ask: null }), purse: { ...purse, soon: { title: 'Phone', when: 'tomorrow' } } }, 'ff3971a4f8540e496393cdce'],
  ['one letter', { post: post({ ask: null, rows: [ada], unread: 1 }) }, '6ee4c1ab3d8e3526e7073b65'],
  ['one nobody proved', { post: post({ ask: null, rows: [odd], unread: 1 }) }, 'd0d2696f8ffd581d26b6b253'],
  ['nothing new', { post: post({ ask: null, rows: [{ ...ada, unread: false }, { ...jo, unread: false }], unread: 0 }) }, '36830eb1d7b2576fbfdb5750'],
  ['not known yet', { post: null, purse: null, ready: false }, 'eb85da163f9048952f075a92'],
  ['money hidden', { noMoney: true }, '21fd8103e6b70e4c99a0a5d2'],
  ['more out than in, with nothing to draw', { purse: { value: '£90', over: true, days: [], long: 31, bills: [] } }, '4fe5c0b7f5b3d29430a2cc88'],
  ['only bills', { purse: { value: '£50', over: false, says: 'to pay in the next thirty days', days: [], long: 31, bills: purse.bills, soon: { title: 'Gym', when: 'late' } }, post: post({ ask: null }) }, '47fb040d153bdd10cb915bbf'],
  ['a guest', { guest: true, post: undefined, purse: null, files: [] }, 'ddcbea6603274c77a96d3dc3'],
  ['few files, and nothing else', { files: [files[3]!], notes: [], lists: [], trips: [], all: [files[3]!] }, 'ed6ce70de03b893a40b79b4d'],
  ['pinned, a sealed one open, and only to look at', { pinned: [notes[1]!, files[2]!], opened: new Map([['itm_n2', { title: 'Soup', gist: 'Leeks and a potato' }]]), may: () => false, all: [trips[0]!, lists[0]!] }, 'ed00c94d4e2c693b721a144c'],
  ['something to say first', { notes0: [{ id: 'offline', k: 'say', text: 'You’re offline.', quiet: true }] }, 'a85c5f1b448f0ff0eac2a31d'],
];
for (const [name, o, came] of WAS) test(`as it always was: ${name}`, () => { assert.equal(createHash('sha256').update(JSON.stringify(rooms(o))).digest('hex').slice(0, 24), came); });
