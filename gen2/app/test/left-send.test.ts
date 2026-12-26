// Sending what the first generation hadn't: against a pretend InFlite that keeps what it's given, by the names it's given it by, as the real one does.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import { LeftThing, NewItem, routes, type AnswerOf } from '@inflite/contract';
import { looks } from '../src/left/find.ts'; import { BYTES, EMAIL, only, run, settle, type Letter, type Ways } from '../src/left/send.ts'; import { how as shown, needsYou, notesIn, numbers, seen, type How, type Notes } from '../src/left/state.ts';
import { DAY, MAYA, TOM, WHO, caught, change, device, file, half, its, letter, posted, reminder, type World } from './left-world.ts';

type Said = AnswerOf<'left.send'>['done'][number]; const no = (code: string, message = 'No.') => Object.assign(new Error(message), { code });
/** What InFlite and the first generation have, and every time they were asked. */
class There {
  account: string | null = MAYA; on = true; /** what stops them being reached */ down: string | null = null; asked: string[] = []; sizes: number[] = []; records = new Map<string, number>(); ops = new Map<string, Said>(); actions: LeftThing[] = []; items = new Map<string, NewItem>(); files = new Map<string, { words: string; folder?: string; replaces?: string }>(); drafts = new Map<string, Letter>(); attached = 0; told: object[] = []; sent = 0;
  says = (_: LeftThing): Partial<Said> | null => null; /** called before each thing's done: throwing is the page going */ step = (_: string) => {}; refuses = (_: LeftThing[]): boolean => false; tooBig = (_: File) => false;
  ways(): Ways {
    const did = (what: string) => { this.asked.push(what); if (this.down) throw no(this.down); this.step(what); };
    return {
      look: async () => { did('look'); return { account: this.account, on: this.on }; }, seen: async (n) => { this.told.push(n); }, find: async (part, ref) => { did('find'); return ref === 'f1' ? '/library/folder/itm_folder1' : ref === 'old1' ? '/file/itm_old1' : null; },
      send: async (things) => {
        did('send'); routes['left.send'].body!.parse({ things }); this.sizes.push(things.length); if (this.refuses(things)) throw no('bad_request', 'That request isn’t right.');
        const done = things.map((t): Said => { const was = this.ops.get(t.key); if (was) return { ...was, state: was.state === 'sent' ? 'had' : was.state }; const own = this.says(t); if (own?.state === 'later') return { key: t.key, state: 'later' }; const now: Said = { key: t.key, state: 'sent', ...own };
          if (t.as === 'record' && now.state === 'sent') { if ((this.records.get(t.id) ?? t.version ?? 0) !== (t.version ?? 0)) now.state = 'clash'; else this.records.set(t.id, (t.version ?? 0) + 1); } if (t.as === 'action' && now.state === 'sent') this.actions.push(t); if (now.state === 'sent') { this.sent++; this.ops.set(t.key, now); } return now; });
        this.step('sent'); return done;
      },
      make: async (x) => { did('make'); NewItem.parse(x); this.items.set(x.id!, x); this.step('made'); }, file: async (f, o) => { did('file'); assert.ok(o.from, 'without its name a second try would make a second file'); const id = `itm_${o.from}`; this.files.set(id, { words: await f.text(), ...o }); this.step('filed'); return id; },
      attach: async (f) => { did('attach'); if (this.tooBig(f)) throw no('too_big'); return `fil_${++this.attached}`; }, draft: async (id, m) => { did('draft'); routes['mail.draft'].body!.parse(m); this.drafts.set(id, m); this.step('drafted'); }, chat: null, fitness: null, goal: null,
    };
  }
}
let w: World, notes: Notes, t: There, now = 1e12, last: How | null; beforeEach(() => { w = device(); notes = notesIn(); t = new There(); now = 1e12; last = null; });
const go = async (over: Partial<Ways> = {}, all = false) => run({ ways: { ...t.ways(), ...over }, notes, left: (await looks())!, who: WHO, now: () => now, tell: (h) => { last = h; }, all }), is = () => Object.fromEntries((last!.things ?? []).map((x) => [x.title, x.is]));
const lot = async (world = w) => {
  await its(MAYA, [change('notes', 'Paint'), change('calendar', 'Dentist', { begun: 'Dentist?' }), change('people', 'Ada'), reminder('Ring Nan'), file('list.txt', 'milk', { folderId: 'f1' }), file('plan.txt', 'two', { replacement: { id: 'old1', version: 2 } }), half('Half a thought'), caught('Buy a ladder', 'reminder')]);
  await posted(world, letter('a', MAYA, { attachments: [1, 2].map((n) => ({ filename: `${n}.txt`, type: 'text/plain', size: 1, bytes: new TextEncoder().encode(String(n)).buffer })) }));
};
const sums = (h: How) => assert.equal(h.found, h.sent + h.kept + h.waiting);

test('everything goes, each where it belongs, and is counted', async () => {
  await lot(); assert.equal(await go(), 'done'); sums(last!); assert.deepEqual([last!.found, last!.sent, last!.waiting, last!.busy], [9, 9, 0, false]); assert.deepEqual(t.told, [{ found: 9, sent: 9, kept: 0, waiting: 0 }]); assert.equal(t.actions.length, 1);
  assert.deepEqual([...t.files.values()].map((f) => [f.words, f.folder, f.replaces]).sort(), [['milk', 'itm_folder1', undefined], ['two', undefined, 'itm_old1']]); assert.deepEqual([...t.items.values()].map((i) => i.type).sort(), ['document', 'task']); assert.deepEqual([...t.records.values()].sort(), [2, 2, 3], 'the second change to the dentist went after the first');
  // nothing's opened or asked for again, until there's something new
  t.asked = []; w.idb.opened = []; assert.equal(await go(), 'done'); assert.deepEqual(t.asked, ['look']); assert.equal(last!.things, null); assert.equal(last!.sent, 9); assert.equal(last!.until, now + 30 * DAY); assert.equal(t.told.length, 1);
  await its(MAYA, [change('notes', 'Later')]); await go(); assert.equal(is().Later, 'sent'); assert.equal(t.sizes.at(-1), 1);
});
test('someone who hasn’t been given Mail: a message stays here whole, and is a draft with its files once they have', async () => {
  await posted(w, letter('a', MAYA, { attachments: [{ filename: 'map.txt', type: 'text/plain', size: 1, bytes: new ArrayBuffer(1) }] })); const none = async () => { throw no('not_allowed', 'You don’t have Mail here.'); };
  assert.equal(await go({ attach: none, draft: none }), 'done'); const [x] = last!.things!; assert.deepEqual([x!.is, x!.say, t.files.size], ['refused', 'You don’t have Mail here.', 0]); await settle([x!.id], 'waiting', { ways: t.ways(), notes, left: (await looks())!, who: WHO }); await go(); assert.deepEqual(last!.things!.map((y) => [y.is, y.files, y.say]), [['draft', [{ id: 'fil_1' }], undefined]]); assert.equal(t.drafts.size, 1);
});
test('old mail is a draft, never sent', async () => {
  await posted(w, letter('a', MAYA, { to: [{ email: 'tom@reyes.example' }, { email: 'nobody' }], attachments: [{ filename: 'map.txt', type: 'text/plain', size: 1, bytes: new ArrayBuffer(1) }, { filename: 'film.mov', type: 'video/quicktime', size: 5, bytes: new ArrayBuffer(5) }, { filename: 'old.pdf', type: '', size: 5, bytes: null }] })); t.tooBig = (f) => f.size > 2;
  await go(); const [big] = t.files.keys(), [[id, m]] = [...t.drafts] as [[string, Letter]]; assert.match(id, /^msg_[a-z0-9]{20}$/); assert.deepEqual([m.to, m.subject, m.files], [['tom@reyes.example'], 'Lunch', ['fil_1']]); assert.ok(t.asked.every((x) => ['look', 'attach', 'file', 'draft'].includes(x))); assert.equal(t.files.size, 1);
  const [x] = last!.things!; assert.equal(x!.is, 'draft'); assert.deepEqual(x!.files, [{ id: 'fil_1' }, { to: big }, null], 'the card says whether its files are with it'); assert.equal(x!.to, `/mail/${id}`); assert.equal(x!.say, 'One of its files was too big for Mail, so it’s in Files. old.pdf couldn’t come with it, as it wasn’t on this device. This wasn’t an email address, so it was left out: nobody.'); assert.ok(EMAIL.test('a.b+c@reyes.example'));
});
test('a draft whose files were let go while it waited has them again, from this device', async () => {
  const bytes = new TextEncoder().encode('a map').buffer; await posted(w, letter('a', MAYA, { attachments: [{ filename: 'map.txt', type: 'text/plain', size: 5, bytes }, { filename: 'film.mov', type: 'video/quicktime', size: 9, bytes: new ArrayBuffer(9) }] })); t.tooBig = (f) => f.size > 5; const ways = t.ways();
  assert.equal(await go({ draft: async () => { throw no('offline'); } }), 'later'); assert.equal(t.attached, 1); now += 3 * DAY;
  // (Mail lets a file with no message go after a day)
  await go({ draft: async (id, m) => { if (m.files.includes('fil_1')) throw no('not_found', 'One of the files isn’t here any more.'); return ways.draft(id, m); } }); assert.deepEqual(is(), { Lunch: 'draft' }); assert.deepEqual([...t.drafts.values()][0]!.files, ['fil_2']); assert.equal(t.files.size, 1, 'and the one in Files is there once');
});
test('files that come to more than a message may have in Mail: the message goes with what fits, and the rest are in Files', async () => {
  await posted(w, letter('a', MAYA, { attachments: [10, 9, 1].map((mb, i) => ({ filename: `${i}.bin`, type: '', size: mb << 20, bytes: new ArrayBuffer(mb << 20) })) })); await go(); assert.deepEqual([...t.drafts.values()][0]!.files.length, 2); assert.equal(t.files.size, 1); assert.match(last!.things![0]!.say!, /^One of its files was too big for Mail/);
});
test('what InFlite would call an address is what goes on a draft: one it wouldn’t doesn’t stop the message', async () => {
  const odd = ['a&b@reyes.example', 'josé@reyes.example', 'a..b@reyes.example', 'x@a_b.example', 'tom@reyes.example.'], fine = ['tom@reyes.example', 'o\'neil+x@reyes.example']; for (const a of [...odd, ...fine]) assert.equal(EMAIL.test(a), routes['mail.draft'].body!.safeParse({ to: [a] }).success, a);
  await posted(w, letter('a', MAYA, { to: [...odd, ...fine] })); await go(); assert.deepEqual(is(), { Lunch: 'draft' }); assert.deepEqual([...t.drafts.values()][0]!.to, fine);
});
test('a file whose folder can’t be put in, or whose older copy can’t be replaced, is kept all the same', async () => {
  await its(MAYA, [file('a.txt', 'a', { folderId: 'f1' }), file('b.txt', 'b', { replacement: { id: 'old1', version: 2 } })]); const { file: put } = t.ways(); assert.equal(await go({ file: async (f, o) => { if (o.folder || o.replaces) throw no('cannot', 'That folder is in another space.'); return put(f, o); } }), 'done'); assert.deepEqual(is(), { 'a.txt': 'sent', 'b.txt': 'sent' });
});
test('InFlite not knowing how to send yet isn’t the first one saying no', async () => {
  await its(MAYA, [change('notes', 'Paint'), change('notes', 'Plants')]); for (const code of ['not_found', 'not_allowed']) { assert.equal(await go({ send: async () => { throw no(code); } }), 'later'); assert.deepEqual(is(), { Paint: 'waiting', Plants: 'waiting' }); }
});
test('what’s kept there after it was all done is waiting, and it’s not over any more', async () => {
  await its(MAYA, [change('notes', 'Paint')]); await go(); const at = now; now += 20 * DAY; await its(MAYA, [change('notes', 'Later')]); t.down = null; assert.equal(await go({ send: async () => { throw no('busy'); } }), 'later'); assert.equal(await notes.get(`done ${MAYA}`), undefined); assert.equal(await go(), 'done'); assert.equal(last!.until, at + 50 * DAY, 'a month from when the last of it went');
});
test('stopped after each step and gone on: the same as straight through', { timeout: 120_000 }, async () => {
  await lot(); await go(); const whole = (x: There) => JSON.stringify([[...x.records].sort(), x.actions, [...x.items].sort(), [...x.files].sort(), [...x.drafts].map(([id, m]) => [id, { ...m, files: m.files.length }]), x.sent]), want = whole(t), bases = structuredClone([...w.idb.bases].filter(([n]) => n !== 'inflite2-left').map(([n, b]) => [n, b.version, [...b.stores]] as const));
  let steps = 0; for (let at = 1; ; at++) {
    w = device(); for (const [n, version, stores] of structuredClone(bases)) w.idb.bases.set(n, { version, stores: new Map(stores) }); notes = notesIn(); t = new There(); let n = 0, over = false; t.step = () => { if (++n >= at) { over = true; throw no('gone'); } };
    await go().catch(() => {}); if (!over) break; steps++; t.step = () => {}; notes = notesIn(); assert.equal(await go(), 'done', `stopped at ${at}`); assert.equal(whole(t), want, `stopped at ${at}`); sums(last!); assert.equal(last!.waiting, 0);
  } assert.ok(steps > 15, String(steps));
});
test('25 at a time, or 900 KB, and a big one by itself', async () => {
  const big = (title: string, kb: number) => change('notes', title, { value: { title, text: 'x'.repeat(kb * 1000), checklist: [], links: [] } }); await its(MAYA, Array.from({ length: 60 }, (_, i) => change('notes', `N${i}`))); await go(); assert.deepEqual(t.sizes, [25, 25, 10]);
  w = device(); notes = notesIn(); t = new There(); await its(MAYA, [big('A', 300), big('B', 300), big('C', 300), big('D', 450)]); const sizes: number[] = []; t.refuses = (x) => { sizes.push(JSON.stringify(x).length); return false; }; await go(); assert.ok(t.sizes.length >= 2); assert.ok(sizes.every((s) => s < BYTES + 1000), String(sizes));
});
test('one that isn’t right doesn’t stop the rest', async () => {
  await its(MAYA, ['One', 'Bad', 'Two'].map((x) => change('notes', x))); t.refuses = (x) => JSON.stringify(x).includes('Bad'); await go(); assert.deepEqual(is(), { One: 'sent', Bad: 'refused', Two: 'sent' }); assert.deepEqual([last!.sent, last!.kept], [2, 1]); assert.equal(last!.things!.find((x) => x.is === 'refused')!.say, 'That request isn’t right.');
});
test('one the first generation breaks on waits by itself; when nothing’s answered, nothing more is asked', async () => {
  await its(MAYA, Array.from({ length: 30 }, (_, i) => change('notes', `N${i}`))); t.says = (x) => x.as === 'record' && (x.value as { title: string }).title === 'N3' ? { state: 'later' } : null; assert.equal(await go(), 'later'); assert.deepEqual([last!.sent, last!.waiting], [29, 1]); sums(last!);
  t.says = () => ({ state: 'later' }); t.sizes = []; await its(MAYA, Array.from({ length: 40 }, (_, i) => change('notes', `M${i}`))); await go(); assert.deepEqual(t.sizes, [25]); t.says = () => null; now += 60e3; assert.equal(await go(), 'done'); assert.equal(last!.waiting, 0);
});
test('its own words when it says no, and a second change goes from where the first left it', async () => {
  const e = change('calendar', 'Now fine', { begun: 'Bad' }); await its(MAYA, [e, reminder('Ring Nan')]); t.says = (x) => x.as === 'action' ? { state: 'refused', say: 'Choose a valid reminder date.' } : (x.value as { title: string }).title === 'Bad' ? { state: 'refused', say: 'No.' } : null;
  await go(); assert.deepEqual(is(), { 'Now fine': 'sent', 'Ring Nan': 'refused' }); assert.equal(t.records.get(e.id), 2); shown.value = last; seen.value = false; assert.equal(needsYou.value, 1); assert.match(last!.needs.join(), /^action /);
  const [r] = last!.things!.filter((x) => x.is === 'refused'); await settle([r!.id], 'left', { ways: t.ways(), notes, left: (await looks())!, who: WHO }); await go({}, true); assert.equal(is()['Ring Nan'], 'left'); shown.value = last; assert.equal(needsYou.value, 0); shown.value = null;
});
test('something linked to what hasn’t gone yet is tried again after it', async () => {
  const link = change('notes', 'Links', { value: { title: 'Links', text: '', checklist: [], links: [{ app: 'notes', id: 'x' }] } }); await its(MAYA, [link, change('notes', 'Other'), reminder('Ring Nan')]); let tries = 0; t.says = (x) => x.as === 'record' && x.id === link.id && !tries++ ? { state: 'refused', say: 'Not there.' } : null; await go(); assert.deepEqual(is(), { Links: 'sent', Other: 'sent', 'Ring Nan': 'sent' });
});
test('something linked to what has to wait waits with it, and isn’t taken for one that’s refused', async () => {
  const ada = change('people', 'Ada'), link = change('notes', 'Links', { value: { title: 'Links', text: '', checklist: [], links: [{ app: 'people', id: ada.id }] } }); await its(MAYA, [ada, link, ...Array.from({ length: 25 }, (_, i) => change('calendar', `E${i}`))]); let busy = true;
  t.says = (x) => x.as !== 'record' ? null : x.id === ada.id ? busy ? { state: 'later' } : null : x.id === link.id && !t.records.has(ada.id) ? { state: 'refused', say: 'That linked item is no longer available.' } : null;
  assert.equal(await go(), 'later'); assert.deepEqual([is().Ada, is().Links, last!.sent], ['waiting', 'waiting', 25]); busy = false; assert.equal(await go(), 'done'); assert.deepEqual([is().Links, last!.sent], ['sent', 27]);
});
test('it had changed in InFlite too: both are kept, and something removed there isn’t removed here', async () => {
  const c = change('notes', 'Paint'); await its(MAYA, [c, change('people', 'Tom Reyes', { deleted: true })]); t.says = () => ({ state: 'clash', say: 'This item changed.' }); await go(); assert.deepEqual(is(), { Paint: 'clash', 'Tom Reyes': 'clash' }); assert.equal(t.items.size, 1); const [n] = [...t.items.values()]; assert.equal(n!.title, 'Paint'); assert.match(JSON.stringify(n!.data), /Paint, in words/); assert.equal(last!.things!.find((x) => x.title === 'Paint')!.to, `/note/${n!.id}`);
});
test('with no connection it says how many are waiting, and asks nothing more', async () => {
  await lot(); t.down = 'offline'; assert.equal(await go(), 'later'); assert.equal(last, null, 'nobody knows whose they are yet'); t.down = null; t.step = (x) => { if (x === 'send') t.down = 'offline'; }; assert.equal(await go(), 'later'); assert.ok(last!.waiting > 0); sums(last!); t.step = () => {}; t.asked = []; assert.equal(await go(), 'later'); assert.deepEqual(t.asked, ['look']); assert.equal(last!.busy, false); t.down = null; assert.equal(await go(), 'done');
});
test('InFlite that can’t do a thing yet, or is busy, keeps it waiting', async () => { await its(MAYA, [file('a.txt', 'a'), half('Half')]); assert.equal(await go({ file: async () => { throw no('cannot', 'InFlite can’t do that yet.'); } }), 'later'); assert.deepEqual(is(), { 'a.txt': 'waiting', Half: 'sent' }); assert.equal(last!.things!.find((x) => x.is === 'waiting')!.say, 'InFlite can’t do that yet.'); assert.equal(await go({ file: async () => { throw no('too_big', 'That’s too big.'); } }), 'done'); assert.equal(is()['a.txt'], 'refused');
  // (there may be room for it now)
  await settle([last!.things!.find((x) => x.is === 'refused')!.id], 'waiting', { ways: t.ways(), notes, left: (await looks())!, who: WHO }); assert.equal(await go(), 'done'); assert.equal(is()['a.txt'], 'sent'); });
test('the older InFlite is closed: what was for it can be kept as notes, and the rest goes', async () => {
  await lot(); t.on = false; assert.equal(await go(), 'done'); assert.equal(last!.waiting, 4); assert.ok(!t.asked.includes('send')); assert.equal(t.files.size, 2); shown.value = last; seen.value = false; assert.equal(needsYou.value, 2, 'the draft, and those'); shown.value = null;
  const ids = last!.things!.filter((x) => x.is === 'waiting').map((x) => x.id), had = t.items.size, o = { ways: t.ways(), notes, left: (await looks())!, who: WHO }; await settle(ids, 'noted', o); await settle(ids, 'noted', o); await go({}, true); assert.equal(last!.waiting, 0); assert.equal(last!.kept, 4); assert.equal(t.items.size, had + 4); sums(last!);
});
test('another person’s are counted, left where they are, and go when they’re the one signed in', async () => {
  await its(TOM, [change('notes', 'Tom’s'), reminder('His')]); assert.equal(await go(), 'done'); assert.deepEqual([last!.found, last!.others], [0, 2]); assert.ok(!t.asked.includes('send')); t.account = null; await go(); assert.deepEqual([last!.account, last!.others], [null, 2]);
  t.account = TOM; await go(); assert.deepEqual([last!.sent, last!.others], [2, 0]);
  // and Maya isn't told of them any more, though they're here for a month yet
  t.account = MAYA; await go(); assert.deepEqual([last!.found, last!.others], [0, 0]);
});
test('what goes by a module of its own waits until there is one, and until it says it’s all across', async () => {
  await w.put('inflight', 'kv', [{ id: 'm' }], `outbox:${MAYA}`); w.small.setItem('markets:plan', '{"goal":250}'); assert.equal(await go(), 'done'); assert.deepEqual([last!.found, last!.waiting], [2, 2]); let over = false; const chat = async () => over, goal = async () => true; assert.equal(await go({ chat, goal }), 'later'); assert.equal(last!.waiting, 1); assert.equal(await notes.get('chats'), undefined); over = true; assert.equal(await go({ chat, goal }), 'done'); assert.equal(last!.waiting, 0); assert.deepEqual(await notes.get('chats'), ['m']);
});
test('a second ride, or more messages, left there once the first were dealt with are something new', async () => {
  const ride = (start: number, n: number, more: object = {}) => w.put('fitness', 'files', { ride: { start, s: { t: Array.from({ length: n }, (_, i) => i) } }, ...more }, ['ride-in-progress', MAYA]), says = (yes: boolean) => async () => { t.asked.push('way'); return yes; }, had = () => t.asked.filter((x) => x === 'way').length;
  await ride(1, 3); assert.equal(await go({ fitness: says(true) }), 'done'); assert.deepEqual([last!.sent, last!.until], [1, now + 30 * DAY]); const until = last!.until!; now += 5 * DAY; await go({ fitness: says(true) }, true); assert.equal(last!.until, until, 'the same one, still there, is nothing new'); assert.equal(had(), 1);
  await ride(99, 3); assert.equal(await go({ fitness: says(false) }), 'later'); assert.equal(had(), 2); assert.deepEqual([last!.sent, last!.waiting, last!.needs.length], [0, 1, 1]); await go({ fitness: says(true) }); assert.equal(last!.until, now + 30 * DAY, 'its 30 days are its own');
  await w.put('fitness', 'files', JSON.stringify({ v: 1, id: MAYA, at: 7, parts: ['plan'] }), 'me:outbox'); await go({ fitness: says(false) }); assert.equal(last!.waiting, 1, 'and so is a change'); await go({ fitness: says(true) }); assert.equal(last!.waiting, 0);
  const chat = (...ids: string[]) => w.put('inflight', 'kv', ids.map((id) => ({ id })), `outbox:${MAYA}`), all = (yes: boolean) => go({ chat: says(yes), fitness: says(true) }); await chat('m1'); await all(true); assert.equal(last!.waiting, 0); await chat(); await all(true);
  t.asked = []; await chat('m2'); assert.equal(await all(false), 'later'); assert.equal(had(), 1); assert.equal(last!.waiting, 1); await all(true); assert.deepEqual(await notes.get('chats'), ['m1', 'm2']);
});
test('what the older Mail calls one that waited there goes with its draft, but not for one that was still being written', async () => {
  await posted(w, letter('a1b2c3d4', MAYA)); w.small.setItem('mail:unsent:v1', JSON.stringify({ v: 1, owner: MAYA, value: { subject: 'Half', to: [], text: 'x', at: 8 } })); await go(); assert.deepEqual([...t.drafts.values()].map((m) => [m.subject, m.older]).sort(), [['Half', undefined], ['Lunch', 'a1b2c3d4']]);
});
test('once somebody else is signed in, nothing more is done as them', async () => {
  await lot(); let who = WHO; const guarded = () => only(t.ways(), () => who === WHO), again = () => run({ ways: guarded(), notes, left: { ...left }, who: WHO, now: () => now, tell: (h) => { last = h; } }), left = (await looks())!; t.step = (x) => { if (x === 'filed') who = 'acc_tom'; };
  assert.equal(await again(), 'later'); const asked = t.asked.length; assert.equal(t.files.size, 1); assert.equal(t.drafts.size, 0); assert.equal(await again(), 'later'); assert.equal(t.asked.length, asked); t.step = () => {}; who = WHO; assert.equal(await again(), 'done'); assert.equal(last!.waiting, 0); assert.equal(t.files.size, 2);
});
test('what couldn’t be saved, or read, is known without opening it all again, and when a message was written is kept', async () => {
  await its(MAYA, [change('notes', 'Bad')]); await posted(w, letter('a', MAYA)); t.says = () => ({ state: 'refused', say: 'No.' }); await go(); assert.equal(last!.things!.find((x) => x.sort === 'message')!.at, Date.UTC(2026, 2, 3, 9)); assert.equal(last!.open, 1); const needs = last!.needs; assert.equal(needs.length, 2); await go(); assert.deepEqual([last!.things, last!.open, last!.unread], [null, 1, 0]); assert.deepEqual(last!.needs, needs); shown.value = last; seen.value = false; assert.equal(needsYou.value, 2, 'Day still says so the next time InFlite’s opened'); shown.value = null;
});
test('while something waits, how it stands is said once a day, so that the device isn’t taken for one that’s gone', async () => {
  await lot(); t.says = () => ({ state: 'later' }); const again = async () => { assert.equal(await go(), 'later'); return t.told.length; };
  assert.equal(await again(), 1); assert.ok((t.told[0] as { waiting: number }).waiting > 0); assert.equal(await again(), 1); now += DAY; assert.equal(await again(), 2); assert.equal(await again(), 2);
});
test('Chat’s own unsent things are brought once Chat can bring them', async () => {
  // (go.ts names nothing for them while there's no such module, and they're counted as waiting for good: whoever adds it has to name it there)
  const at = (f: string) => new URL(`../src/${f}`, import.meta.url); if (existsSync(at('chat/bring.ts'))) assert.doesNotMatch(readFileSync(at('left/go.ts'), 'utf8'), /^ *chat: null/m, 'src/chat/bring.ts is here, and src/left/go.ts still says there’s nothing to bring Chat’s with');
  assert.match(readFileSync(at('left/go.ts'), 'utf8'), /^ *chat[:(]/m);
});
test('found is always sent, kept and waiting together', () => { assert.deepEqual(numbers((['waiting', 'sent', 'clash', 'refused', 'draft', 'noted', 'left'] as const).map((x) => ({ is: x })), 2), { found: 9, sent: 3, kept: 5, waiting: 1 }); });
