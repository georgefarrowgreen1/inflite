// Lock with Face ID as the app has it (../src/native/lock-paper.ts), and what the other pages say where something's locked: that it is, the way in, and nothing of what's in it.
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts'; import { shelfPage } from './native-shelf-good.ts'; import { shelfOf } from './native-shelf-made.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Paper } from '../src/native/paper.ts'; import type { Again, Area, LocksNow } from '../src/native/locks.ts';
import { AGAINS, againOf, lockable, lockEnd, lockPaper, lockTitle, type LockIn } from '../src/native/lock-paper.ts'; import { peoplePaper } from '../src/native/people-paper.ts'; import { searchPaper } from '../src/native/search-paper.ts'; import { settingsPaper } from '../src/native/settings-paper.ts'; import { askPaper } from '../src/native/ask-parts.ts'; import { groupsOf } from '../src/screens/settings/rows.ts';
const made = (o: Partial<LockIn> = {}): Paper => ({ at: '/settings/lock', ...lockPaper({ on: ['money', 'chats'], again: 'minute', how: 'face', mail: true, busy: false, notes: [], ...o }) }), part = <K extends Paper['parts'][number]['k']>(p: Paper, k: K, id: string) => p.parts.find((x) => x.k === k && x.id === id) as Extract<Paper['parts'][number], { k: K }> | undefined, turns = (p: Paper) => part(p, 'list', 'areas')!.rows.map((r) => [r.title, r.turn!.id, r.turn!.on, r.turn!.off]), pick = (p: Paper) => part(p, 'set', 'again')!.rows[0]!.pick!;

test('the three switches, when they lock again, and what it does and doesn’t do', () => {
  const p = made(); isPaper(p); fixture('lock', p); assert.deepEqual([p.title, p.up], ['Lock with Face ID', { href: '/settings', label: 'Settings' }]); assert.deepEqual(turns(p), [['Money', 'lock:money', true, undefined], ['Mail', 'lock:mail', false, undefined], ['Chats', 'lock:chats', true, undefined]]);
  assert.deepEqual(pick(p).items.map((i) => i.label), ['At once', 'After a minute', 'After 15 minutes', 'When InFlite’s closed']); assert.deepEqual([pick(p).on, pick(p).off], ['minute', undefined]); assert.match(JSON.stringify(p), /stays out of Today, search, widgets and notifications until you open it\./); assert.match(JSON.stringify(p), /It isn’t encryption, and InFlite in a browser isn’t locked\./);
});
test('while a face is being asked for nothing can be turned, and with none locked there’s nothing to lock again', () => {
  assert.ok(turns(made({ busy: true })).every((t) => t[3])); assert.equal(pick(made({ busy: true })).off, true); assert.equal(pick(made({ on: [] })).off, true);
});
test('it’s called what this iPhone has: a face, a finger or a passcode', () => {
  assert.deepEqual((['face', 'touch', 'code'] as LocksNow['how'][]).map((how) => made({ how }).title), ['Lock with Face ID', 'Lock with Touch ID', 'Lock with a passcode']); assert.ok(!/Face/.test(JSON.stringify(made({ how: 'touch' }))) && !/Face|Touch/.test(JSON.stringify(made({ how: 'code' }))));
});
test('Mail isn’t there for whoever hasn’t got it, unless it’s locked and wants turning off', () => {
  assert.deepEqual(lockable({ on: [], mail: false }), ['money', 'chats']); assert.deepEqual(lockable({ on: ['mail'], mail: false }), ['money', 'mail', 'chats']); assert.deepEqual((['now', 'closed', 'never', undefined] as (string | undefined)[]).map(againOf), ['now', 'closed', null, null] satisfies (Again | null)[]); assert.equal(AGAINS.length, 4);
});
test('Settings has a row for it after the look, which says what’s locked; and none in a browser or an older app', () => {
  const of = (lock: { title: string; end: string } | null) => groupsOf({ lock, theme: 'auto', morning: null, notifying: 'on', guest: false, mails: true, chats: null, moved: null, mail: null, fitness: null, people: null, running: null, storage: null, on: [], hurt: '', unwritten: null, recovery: true, trusted: 0, deleting: '' });
  const on = (lock: Parameters<typeof of>[0]) => settingsPaper({ name: 'Ada Lind', first: 'Keswick', face: { id: 'acc_ada', name: 'Ada Lind' }, phone: 'Widgets', groups: of(lock), left: [], leaving: false, notes: [], glassy: true }).parts.flatMap((x) => x.k === 'list' ? x.rows.map((r) => ({ part: x.id, ...r })) : []), rows = on({ title: lockTitle('face'), end: lockEnd(['chats', 'money']) }), at = rows.findIndex((r) => r.id === 'lock');
  assert.deepEqual(rows[at], { part: 'phone', id: 'lock', title: 'Lock with Face ID', end: 'Money and Chats', glyph: 'lock', href: '/settings/lock' }); assert.equal(rows[at - 1]!.id, 'look'); assert.equal(lockEnd([]), 'Off'); assert.ok(!on(null).some((r) => r.id === 'lock')); assert.ok(!JSON.stringify(of(null)).includes('/settings/lock'));
});

/* ---- what the others say ---- */
test('People says which are locked, first, each with a way in, and never that nobody’s written', () => {
  const page = (shut: Area[]) => peoplePaper({ shut, at: '/people', talks: [], most: 8, all: 8, letters: 0, everyone: [{ id: 'per_ada', name: 'Ada Lind', what: '', birthday: null }] as never, shared: [], near: [], here: true, mails: false, chats: false, requests: [], away: false, standing: null, notes: [], glassy: true, whole: true, clock: { now: Date.parse('2026-12-22T09:00:00Z'), zone: 'Europe/London' }, face: () => undefined, photo: () => undefined, asker: () => undefined });
  const p = { at: '/people', ...page(['mail', 'chats']) } as Paper, l = p.parts[0]!; isPaper(p); assert.ok(l.k === 'list'); assert.deepEqual(l.rows.map((r) => [r.title, r.acts![0]!.id]), [['Mail is locked', 'lock:mail'], ['Chats are locked', 'lock:chats']]); assert.doesNotMatch(JSON.stringify(p), /written lately/); assert.match(JSON.stringify(page([])), /written lately/); assert.ok(!JSON.stringify(page([])).includes('locked'));
});
test('Search says what wasn’t looked in, and only once something’s looked for', () => {
  const says = (shut: Area[], on = true) => { const x = searchPaper({ q: 'boots', s: 'boots', on, busy: false, sort: '', all: [], line: () => '', face: () => undefined, sealed: [], chats: [], mail: [], recent: [], locked: 'no', away: '', mails: false, notes: [], shut }).parts.find((y) => y.id === 'shut'); return x?.k === 'say' ? x.text : undefined; };
  assert.deepEqual([says(['money']), says(['chats']), says(['mail', 'chats']), says(['money', 'mail', 'chats']), says([]), says(['mail'], false)], ['Money is locked, so it wasn’t searched.', 'Chats are locked, so they weren’t searched.', 'Mail and Chats are locked, so they weren’t searched.', 'Money, Mail and Chats are locked, so they weren’t searched.', undefined, undefined]);
});
test('Library has a way in on the page of each that’s locked, and no card for it in All', () => {
  const p = shelfOf({ purse: { none: 'locked' }, post: { none: 'locked' } }); isPaper(p); for (const [k, id, title] of [['shelfMoney', 'money', 'Money is locked'], ['shelfMail', 'mail', 'Mail is locked']] as const) { const x = shelfPage(p, k); assert.deepEqual(x.none, { title, acts: [{ id: `lock:${id}`, label: 'Open with Face ID', kind: 'go' }] }); assert.equal(x.says, `${title.split(' ')[0]}, locked`); assert.ok(!('got' in x) && !('waits' in x)); }
  const all = shelfPage(p, 'shelfAll').got!; assert.equal(all.money, undefined); assert.ok(!all.lines.some((l) => l.to === 'mail')); assert.equal(all.title, 'Money and Mail are locked'); assert.doesNotMatch(JSON.stringify(p), /£|Hollin|Ben Nolan/);
  // (one that's open still says what wants doing, as it would)
  assert.notEqual(shelfPage(shelfOf({ purse: { none: 'locked' } }), 'shelfAll').got!.title, 'Money is locked'); assert.equal(shelfPage(shelfOf({ mail: false, post: null, purse: { none: 'locked' } }), 'shelfAll').got!.title, 'Money is locked');
});
test('Ask, where there’s no mind in the phone: what it says of something locked has the way to open it, and not to try again', () => {
  const of = (wrong: string) => askPaper({ turns: [{ id: 'key_1', asked: 'what’s due this week', at: 0, wrong }], named: () => undefined, made: undefined, openers: [], plans: [], past: false, shell: [], valley: () => undefined, glass: true, whole: true } as never)!.paper, acts = (p: ReturnType<typeof of>) => p.parts.flatMap((x) => x.k === 'acts' ? x.acts.map((a) => a.id) : []);
  assert.deepEqual([of('Money is locked.').says, acts(of('Money is locked.')), acts(of('Mail is locked.')), acts(of('You’re offline.'))], ['Money is locked.', ['lock:money'], ['lock:mail'], ['again']]);
});
