// The one door to Money's sums (app/src/parts/purse.ts), with InFlite pretended: not sure until the months agree, nothing of it there once Money's locked, nothing read under a finger, and what each button writes.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { signal } from '@preact/signals';
import { CallFailed, failed, patched, type Patch } from '@inflite/client'; import type { Item, NewItem } from '@inflite/contract';
import { add, balance, bill, ME, paid, pays, steady, yearly } from '../../packages/purse/test/life.ts'; import type { Cash, Purse } from '@inflite/purse'; import { monthsIn } from '@inflite/purse';

/* ---- InFlite, pretended: what's on this device, and what it's told ---- */
const TODAY = '2026-12-22', at = (d = TODAY, t = '10:00') => Date.parse(`${d}T${t}:00Z`), ZONE = 'Europe/London', me = signal<{ account: string; zone: string; role: string } | null>(null), online = signal(true), stirred = signal(0), changes = signal(new Map<string, unknown>()), waiting = signal(0);
/** what's on the device and nothing on the page has named yet: it isn't to hand the first time it's wanted (packages/client, `held`) */ const unheld = new Set<string>();
let here = new Map<string, Item>(), table = new Map<string, unknown>(), reads = 0, n = 0, slow: Promise<void> | undefined, isShut = false; const said: [string, (() => void) | undefined][] = [], undone: string[] = [], by = new Map<string, () => void>();
const change = (id: string, go: () => void) => { const was = here.get(id), c = `c${++n}`; go(); by.set(c, () => { if (was) here.set(id, was); else here.delete(id); }); return { id, saved: Promise.resolve({ id, item: null }), kept: Promise.resolve(), undo: async () => {}, c }; };
const items = {
  all: async (want: (i: Item) => boolean) => { reads++; const now = [...here.values()]; await slow; return now.filter(want); }, make: (x: NewItem) => { const id = `tsk_new${++n}`; return change(id, () => here.set(id, { owner: ME, source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '', ...x, id } as Item)); },
  now: (id: string) => { const is = unheld.has(id) ? undefined : here.get(id) ?? null; void Promise.resolve().then(() => unheld.delete(id)); return is; },
  change: (id: string, p: Patch, from?: Item) => { const i = here.get(id); if (!i || !from && unheld.has(id)) throw new CallFailed('not_found'); return change(id, () => here.set(id, patched(i, p))); }, remove: (id: string) => { if (unheld.has(id)) throw new CallFailed('not_found'); return change(id, () => here.delete(id)); }, undo: async (c: { c: string }) => { undone.push(c.c); by.get(c.c)!(); },
};
const kept = { get: async (k: string) => table.get(k), set: async (k: string, v: unknown) => { table.set(k, v); } }, ears = new Map<string, Set<(e: unknown) => void>>(), on = globalThis as unknown as Record<string, unknown>; on.addEventListener = (k: string, f: (e: unknown) => void) => { ears.set(k, (ears.get(k) ?? new Set()).add(f)); }; on.removeEventListener = (k: string, f: (e: unknown) => void) => { ears.get(k)?.delete(f); };
Object.assign(globalThis, { pretend: { changes, failed, items, kept, me, online, shut: () => isShut, stirred, useRoute: () => ({}), waiting, disk: { all: async () => [] }, say: (t: string, go?: () => void) => { said.push([t, go]); } } });
registerHooks({ resolve: (s, c, next) => /\/app\/src\//.test(c.parentURL ?? '') && (/^(\.\.\/)+data\.ts$/.test(s) || s === '@inflite/ui') ? { url: 'pretend:all', shortCircuit: true } : next(s, c), load: (u, c, next) => u === 'pretend:all' ? { format: 'module', shortCircuit: true, source: 'export const { changes, failed, items, kept, me, online, shut, stirred, useRoute, waiting, disk, say } = globalThis.pretend;' } : next(u, c) });
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: at() }); const D = await import('../src/parts/purse.ts'), L = await import('../src/native/locks.ts');

const turn = async () => { for (let i = 0; i < 12; i++) await new Promise((ok) => setImmediate(ok)); }, wait = async (ms: number) => { await turn(); mock.timers.tick(ms); await turn(); }, press = async (name: string, e: object) => { for (const f of [...ears.get(name) ?? []]) f({ type: name, ...e }); await turn(); };
const base = () => [...pays('2026-08-28', '2026-12-01'), ...steady('2026-09-01', '2026-12-21', 1000), balance('2026-12-21', 90000)], monthsOf = (all: Cash[] = [...here.values()].filter((i) => i.type === 'money')) => [...monthsIn(all)].map(([k, v]) => ({ month: k.slice(0, 7), currency: k.slice(8), ...v }));
let again = async () => {}; const tell = (months = monthsOf(), good = true) => D.tellPurse({ months, today: TODAY, good, again: () => again() }), now = () => D.purseNow(TODAY, ZONE); let leave = () => {};
/** Somebody new, with this on their device, and the page open. */
async function begins(all: Item[] = base(), was: Record<string, unknown> = {}): Promise<void> { leave(); me.value = null; await turn(); mock.timers.setTime(at()); here = new Map(all.map((i) => [i.id, i])); table = new Map(Object.entries(was)); said.length = undone.length = reads = 0; slow = undefined; isShut = false; online.value = true; waiting.value = 0; changes.value = new Map(); again = async () => {}; me.value = { account: ME, zone: ZONE, role: 'member' }; leave = D.keepPurse(); await wait(0); }
afterEach(() => { unheld.clear(); leave(); leave = () => {}; });
const tasks = () => [...here.values()].flatMap((i) => i.type === 'task' ? [i] : []), is = (p: Purse | null | undefined): Purse => { assert.ok(p); return p; };

test('nothing’s said till it’s read, and it isn’t sure until what came in and went out is the same as InFlite has it, every month and currency', async () => {
  leave(); me.value = { account: ME, zone: ZONE, role: 'member' }; assert.equal(now(), undefined); await begins(); assert.equal(now(), undefined); assert.equal(reads, 1);
  // one payment that hasn't come yet; a currency there's nothing of here; and then all of it
  const all = monthsOf(); tell(all.map((m) => m.month === '2026-10' ? { ...m, out: m.out + 5 } : m)); assert.equal(now(), null); tell([...all, { month: '2026-10', currency: 'EUR', in: 0, out: 5 }]); assert.equal(now(), null); tell(all.slice(1)); assert.equal(now(), null, 'and one InFlite has nothing of'); tell(all); assert.equal(is(now()).payday!.title, 'Alder Dental'); assert.equal(table.get('purse.sure'), true); assert.equal(now(), now(), 'made once');
  // the months before these twelve are neither's to say
  await begins([...base(), paid('2025-11-03', 'Market', -5)]); tell(all); assert.ok(now());
});
test('once sure, it’s trusted with no connection; and it takes two looks ten seconds apart to say otherwise', async () => {
  await begins(base(), { 'purse.sure': true }); assert.ok(now(), 'before InFlite’s said anything'); online.value = false; tell([], false); assert.ok(now()); online.value = true;
  tell([]); assert.ok(now()); await wait(9000); assert.ok(now()); let asked = 0; again = async () => { asked++; }; await wait(1000); assert.equal(asked, 1); assert.equal(now(), null); assert.equal(table.get('purse.sure'), false);
  // the second look agrees: nothing was ever amiss
  await begins(base(), { 'purse.sure': true }); tell([]); again = async () => { tell(); }; await wait(10000); assert.ok(now()); assert.equal(table.get('purse.sure'), true); await wait(10000); assert.ok(now());
  // what hasn't been sent yet is no reason
  await begins(base(), { 'purse.sure': true }); waiting.value = 1; tell([]); await wait(20000); assert.ok(now()); await begins(); waiting.value = 1; tell(); assert.equal(now(), null);
});
test('locking Money drops it at once, and so does signing out; somebody else has none of it', async () => {
  const locks = (n: number, shut: ('money' | 'mail')[]) => L.take({ n, on: ['money', 'mail'], shut, again: 'now', how: 'face' }, async () => {}, () => new Promise((ok) => setImmediate(ok)));
  await begins(base(), { 'purse.sure': true }); assert.ok(now()); await locks(1, ['mail']); assert.ok(now(), 'only Mail’s locked'); let go = () => {}; slow = new Promise((ok) => { go = ok; }); reads = 0; stirred.value++; await wait(1000); assert.equal(reads, 1);
  const t = locks(2, ['mail', 'money']); assert.equal(now(), undefined); go(); slow = undefined; await turn(); assert.equal(now(), undefined, 'what was being read then goes too'); await t; reads = 0; stirred.value++; await wait(5000); assert.equal(reads, 0);
  await locks(3, []); assert.equal(now(), undefined, 'none of it was kept'); await wait(0); assert.ok(now(), 'opened again'); me.value = null; assert.equal(now(), undefined); me.value = { account: 'acc_ben', zone: ZONE, role: 'member' }; table = new Map(); here = new Map(); assert.equal(now(), undefined); D.keepPurse()(); await wait(1000); assert.equal(now(), undefined);
});
test('it’s read again a second after things last changed, and never while a finger’s down', async () => {
  await begins(base(), { 'purse.sure': true }); reads = 0; stirred.value++; await wait(900); stirred.value++; await wait(900); assert.equal(reads, 0); await wait(100); assert.equal(reads, 1);
  await press('touchstart', { touches: [1] }); stirred.value++; await wait(5000); assert.equal(reads, 1); await press('touchend', { touches: [1] }); await wait(0); assert.equal(reads, 1, 'another’s still down'); await press('touchend', { touches: [] }); await wait(0); assert.equal(reads, 2); await press('pointerdown', { pointerType: 'mouse' }); stirred.value++; await wait(2000); assert.equal(reads, 2); await press('pointerup', { pointerType: 'mouse' }); await wait(0); assert.equal(reads, 3);
  // one that goes down while it's being read isn't shown anything new
  const was = now(); let go = () => {}; slow = new Promise((ok) => { go = ok; }); here.set('itm_new', paid('2026-12-21', 'Market', -700, { id: 'itm_new' })); stirred.value++; await wait(1000); await press('touchstart', { touches: [1] }); go(); await turn(); assert.equal(now(), was); slow = undefined; await press('touchend', { touches: [] }); await wait(0); assert.notEqual(now(), was); assert.equal(is(now()).left, is(was).left - 700);
  // and with nobody looking, not at all
  leave(); leave = () => {}; reads = 0; stirred.value++; await wait(5000); assert.equal(reads, 0); leave = D.keepPurse(); await wait(0); assert.equal(reads, 1);
});
const sorts = () => is(now()).sorts ?? [], data = (id: string) => (here.get(id) as Cash).data;
test('a payment sorted, every one to that payee, and put back as it was', async () => {
  const a = paid('2026-12-05', 'Northside Cycles', -19000), b = paid('2026-11-05', 'NORTHSIDE CYCLES 4417', -2000); await begins([...base(), a, b], { 'purse.sure': true }); D.sortAs(a.id, 'Bikes', true); assert.equal(said.at(-1)![0], 'Northside Cycles is Bikes from now on'); await wait(0); assert.deepEqual(sorts().map((s) => s.label), ['Bikes', 'Food']); assert.deepEqual(data(a.id).sort, { as: 'Bikes', at: new Date(at()).toISOString(), all: true });
  // only this one now: what was said of the rest still goes for them
  await wait(60000); D.sortAs(a.id, 'giving', false); await wait(0); assert.deepEqual([data(a.id).sort!.as, data(b.id).sort], ['giving', { as: 'Bikes', at: new Date(at()).toISOString(), all: true }]); assert.equal(said.at(-1)![0], 'Northside Cycles is Giving'); said.at(-1)![1]!(); await turn(); assert.deepEqual([data(a.id).sort!.as, data(b.id).sort], ['Bikes', undefined]);
  await wait(0);
  // let InFlite sort it: from either, all they've said of them goes, in one
  D.sortAs(b.id, 'Home', false); await wait(0); D.unsort(b.id); assert.deepEqual([data(a.id).sort, data(b.id).sort], [undefined, undefined]); said.at(-1)![1]!(); await turn(); assert.deepEqual([data(a.id).sort!.as, data(b.id).sort!.as], ['Bikes', 'Home']);
  const shared = paid('2026-12-05', 'Market', -900, { space: 'spc_home', owner: 'acc_ben' }); await begins([...base(), shared], { 'purse.sure': true }); D.sortAs(shared.id, 'Food', true); assert.equal(data(shared.id).sort, undefined); assert.equal(said.at(-1)![0], 'You can look at this one, but not change it.'); D.sortAs(shared.id, '  ', true); D.sortAs('itm_nobody', 'Food', true); assert.equal(said.at(-1)![1], undefined);
});
test('the payday’s on the last there was from them, and it’s never a bill', async () => {
  await begins([...pays('2026-10-30', '2026-12-01'), ...steady('2026-11-01', '2026-12-21', 1000)], { 'purse.sure': true }); assert.equal(is(now()).offer!.is, 'payday'); const all = [...here.values()] as Cash[], pay = all.filter((i) => i.data.amount > 0); D.payIs(pay[0]!.id, 'month', '2026-12-31'); await wait(0); assert.equal(data(pay[0]!.id).payday, undefined); assert.deepEqual(data(pay[1]!.id).payday, { is: 'month', next: '2026-12-31', at: new Date(at()).toISOString() });
  assert.equal(is(now()).payday!.next, '2026-12-31'); assert.equal(said.at(-1)![0], 'Payday is 31 December'); assert.equal(here.size, all.length); assert.ok(pay.every((p) => !(here.get(p.id) as Cash).data.due)); D.payIs(pay[1]!.id, 'varies', '2026-12-31'); assert.deepEqual(data(pay[1]!.id).payday, { is: 'varies', at: new Date(at()).toISOString() });
});
const TITLE = 'Have a look in Money';
test('reminders: one for a day however many reasons there are, each of them called the same, and put back with what they were for', async () => {
  const ins = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }); await begins([...base(), ins], { 'purse.sure': true }); D.remindOn('2026-12-31', 12000); await wait(0); assert.deepEqual(tasks().map((t) => [t.title, t.space, t.links, t.data]), [[TITLE, 'me', [], { due: '2026-12-31', alert: '2026-12-31T09:00:00.000Z' }]]); assert.equal(said.at(-1)![0], 'You’ll be reminded on 31 December'); const one = tasks()[0]!.id; assert.deepEqual(table.get('money.tried'), [{ cost: 12000, task: one }]);
  D.remindOn('2026-12-31', 12000); D.putBy(is(now())); D.putBy(is(now())); await wait(0); assert.equal(said.at(-1)![0], 'You’ll be reminded on each of the next three paydays'); assert.deepEqual(tasks().map((t) => [t.title, t.data.due, t.links]), ['2026-12-31', '2027-01-29', '2027-02-26'].map((d) => [TITLE, d, [ins.id]])); assert.ok(tasks().every((t) => !/£|\d|bike|insurance/i.test(`${t.title} ${t.data.notes ?? ''}`))); assert.deepEqual([is(now()).by!.each, is(now()).by!.tasks.length], [11500, 3]); D.putBy(is(now())); assert.equal(tasks().length, 3, 'not twice');
  // no more of that: the one that's for a cost as well stays, for that alone; and it can all be put back
  D.stopBy(is(now())); await wait(0); assert.deepEqual(tasks().map((t) => [t.id, t.links]), [[one, []]]); said.at(-1)![1]!(); await turn(); assert.equal(tasks().length, 3); await wait(0);
  // on the day, it's done for both
  mock.timers.setTime(at('2026-12-31')); const p = is(D.purseNow('2026-12-31', ZONE)), o = p.offer!; assert.ok(o.is === 'today' && o.by && o.cost === 12000); D.didToday(p); assert.equal(tasks().filter((t) => t.data.done).length, 1); await wait(0); assert.notEqual(is(D.purseNow('2026-12-31', ZONE)).offer?.is, 'today');
  // a cost that was thought of is let go of, a week after its day or when its reminder's gone
  await begins([...base()], { 'purse.sure': true, 'money.tried': [{ cost: 5, task: 'tsk_gone' }] }); assert.deepEqual(table.get('money.tried'), []); D.remindOn('2026-12-31', 900); said.at(-1)![1]!(); await turn(); assert.deepEqual([tasks().length, table.get('money.tried')], [0, []]);
});
test('not now is no, on this device: but a newer statement’s asked for once more, from the next payday', async () => {
  const all = [...base(), ...steady('2026-09-01', '2026-12-05', 500, { in: 'Second' })]; await begins(all, { 'purse.sure': true }); const o = is(now()).offer!; assert.equal(o.is, 'statement'); D.notNow(o); await wait(0); assert.notEqual(is(now()).offer?.is, 'statement'); assert.equal((table.get('money.away') as Record<string, string>)['statement:Second'], '2026-12-30'); assert.equal(said.at(-1)![0], 'You won’t be asked again until 31 December'); said.at(-1)![1]!(); await turn(); assert.equal(is(now()).offer!.is, 'statement');
  D.notNow(o); D.notNow(o); assert.equal((table.get('money.away') as Record<string, string>)['statement:Second'], '9999-12-31'); D.notNow({ key: 'payday', is: 'payday', found: [] }); assert.equal((table.get('money.away') as Record<string, string>).payday, '9999-12-31');
  // a guest, or with no connection, is asked for none
  await begins(all, { 'purse.sure': true }); online.value = false; assert.notEqual(is(now()).offer?.is, 'statement'); void add;
});
test('a second press leaves the Undo that’s there for the first; what’s gone on another device doesn’t stop the rest', async () => {
  const ins = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }); await begins([...base(), ins], { 'purse.sure': true }); const p = is(now()); D.putBy(p); D.putBy(p); assert.deepEqual([tasks().length, said.length], [3, 1]); said[0]![1]!(); await wait(0); assert.equal(tasks().length, 0, 'the one Undo puts back all of it');
  D.remindOn('2026-12-31', 900); D.remindOn('2026-12-31', 900); assert.equal(said.length, 2); said[1]![1]!(); await wait(0); assert.deepEqual([tasks().length, table.get('money.tried')], [0, []]); D.remindOn('2026-12-31', 900); assert.equal(tasks().length, 1); D.remindOn('2026-12-31', 500); said.at(-1)![1]!(); await turn(); assert.deepEqual((table.get('money.tried') as { cost: number }[]).map((t) => t.cost), [900]);
  // one of three was taken off somewhere else, before they stop it and before they undo that
  await begins([...base(), ins], { 'purse.sure': true }); D.putBy(is(now())); await wait(0); const q = is(now()), [one, two] = tasks(); here.delete(one!.id); D.stopBy(q); assert.equal(said.at(-1)![0], 'You won’t be reminded about Bike insurance'); assert.equal(tasks().length, 0); const back = said.at(-1)![1]!; by.set([...by.keys()].at(-1)!, () => { throw new CallFailed('not_found'); }); back(); await turn(); assert.deepEqual(tasks().map((t) => t.id), [two!.id]); assert.equal(said.at(-1)![0], new CallFailed('not_found').message);
  // and the reminder that was to have this put on it
  await begins([...base(), ins], { 'purse.sure': true }); D.remindOn('2026-12-31'); await wait(0); here.delete(tasks()[0]!.id); D.putBy(is(now())); assert.deepEqual(tasks().map((t) => t.data.due), ['2026-12-31', '2027-01-29', '2027-02-26']);
});
test('two made for one day on two devices are one payday, and one given a time is for its day where they are', async () => {
  const ins = bill('Bike insurance', '2027-08-14', -34000, { data: yearly }), look = (id: string, due: string, done = false) => ({ id, type: 'task', title: TITLE, space: 'me', owner: ME, source: 'inflite', sealed: false, links: [ins.id], version: 1, created: '', updated: '', data: { due, ...(done ? { done: '2026-12-01T09:00:00.000Z' } : {}) } }) as unknown as Item;
  await begins([...base(), ins, look('tsk_a', '2027-06-30', true), look('tsk_b', '2027-06-30'), look('tsk_c', '2027-07-29T23:30:00.000Z')], { 'purse.sure': true }); const b = is(now()).by!; assert.deepEqual([b.each, b.on, b.done, b.tasks], [17000, ['2027-06-30', '2027-07-30'], 1, ['tsk_a', 'tsk_b', 'tsk_c']]);
});
test('having InFlite sort it again leaves what somebody else has said of theirs', async () => {
  const a = { as: 'Ours', at: '2026-12-01T00:00:00.000Z', all: true as const }, said = (x: Cash): Cash => ({ ...x, data: { ...x.data, sort: a } }), x = said(paid('2026-12-05', 'Market', -900)), theirs = said(paid('2026-12-06', 'Market', -700, { space: 'spc_home', owner: 'acc_ben' })); await begins([...base(), x, theirs], { 'purse.sure': true });
  D.tellSpaces([{ id: 'spc_home', name: 'Home', kind: 'shared', role: 'edit', members: [] }] as unknown as Parameters<typeof D.tellSpaces>[0]); D.unsort(x.id); assert.deepEqual([data(x.id).sort, data(theirs.id).sort], [undefined, a]); D.unsort(theirs.id); assert.equal(data(theirs.id).sort, undefined, 'unless that’s the one they mean'); D.tellSpaces([]);
});
test('a guest’s asked for nothing, here or in the app, and can still stop what they’d said they would do', async () => {
  const ins = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }); await begins([...base(), ins], { 'purse.sure': true }); assert.ok(is(now()).by && is(now()).ahead[0]!.by); me.value = { account: ME, zone: ZONE, role: 'guest' }; const p = is(now()); assert.deepEqual([p.offer, p.by, p.ahead.map((a) => [a.title, a.by])], [null, null, [['Bike insurance', undefined]]]);
  me.value = { account: ME, zone: ZONE, role: 'member' }; D.putBy(is(now())); await wait(0); me.value = { account: ME, zone: ZONE, role: 'guest' }; assert.equal(is(now()).by!.tasks.length, 3); mock.timers.setTime(at('2026-12-31')); assert.equal(is(D.purseNow('2026-12-31', ZONE)).offer, null);
});
test('reminders set another day, which nothing else on the page has named, are done with and stopped at the first press', async () => {
  const ins = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }); await begins([...base(), ins], { 'purse.sure': true }); D.putBy(is(now())); await wait(0); const made = tasks(); assert.ok(made.length > 1);
  // (InFlite's opened again: they're on the device, and that's all)
  const opened = async () => { for (const t of made) unheld.add(t.id); await begins([...base(), ins, ...made], { 'purse.sure': true }); }; await opened(); D.stopBy(is(now())); assert.equal(said.at(-1)![0], 'You won’t be reminded about Bike insurance'); assert.equal(tasks().length, 0);
  await opened(); const p = is(now()); D.didToday({ ...p, offer: { is: 'today', tasks: made.map((t) => t.id) } as Purse['offer'] & object }); assert.equal(said.at(-1)![0], 'Done'); assert.ok(tasks().every((t) => t.data.done));
});
