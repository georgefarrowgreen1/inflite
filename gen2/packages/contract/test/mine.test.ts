// The one rule for what's done with nobody looking: each thing that would have to wait for a yes, by itself, in a plan that's otherwise fine.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Item, Plan, mine } from '../src/index.ts';

type Was = Record<string, unknown>; type Step = Record<string, unknown>;
const at = '2026-12-26T09:00:00Z', envelope = { space: 'me', owner: 'acc_maya', source: 'inflite', sealed: false, links: [], version: 3, created: at, updated: at };
const event = (data: Was = {}, more: Was = {}) => ({ ...envelope, id: 'itm_1', type: 'event', title: 'Lunch', starts: '2026-12-29T12:00:00Z', ends: '2026-12-29T13:00:00Z', data, ...more });
const holiday = (more: Was = {}) => { const { starts: _, ends: __, ...e } = event({}, { allDay: '2027-01-04', allDayUntil: '2027-01-08', ...more }); return e; };
const task = (data: Was = {}, more: Was = {}) => ({ ...envelope, id: 'itm_1', type: 'task', title: 'Post the parcel', data, ...more });
const note = (data: Was = {}, more: Was = {}) => ({ ...envelope, id: 'itm_1', type: 'document', title: 'Party', data: { kind: 'note', ...data }, ...more });
const [cake, jam, eggs] = [{ id: 'a', text: 'Cake', done: false }, { id: 'b', text: 'Jam', done: true }, { id: 'c', text: 'Eggs', done: false }];

/* as core gives a plan back: said by InFlite, with what the contract fills in */
const plan = (...steps: Step[]) => ({ id: 'pln_1', title: 'Add “Milk”', said: 'Milk', state: 'proposed', journal: [], results: [], created: at, by: 'app', steps: steps.map((s, i) => ({ id: `s${i + 1}`, say: 'Add the to-do “Milk”.', said: 'Milk', ...s })) }) as unknown as Parameters<typeof mine>[0];
const milk = { type: 'task', title: 'Milk', space: 'me', sealed: false, links: [], data: { due: '2026-12-29' } }, gym = { ...milk, type: 'event', title: 'Gym', starts: '2026-12-29T18:00:00Z', data: {} }, idea = { ...milk, type: 'document', title: 'Ideas', data: { kind: 'note', body: '<p>Balloons</p>' } };
const adds = (item: Step, more: Step = {}) => mine(plan({ do: 'create', item, ...more }), new Map(), { mail: false });
const changes = (was: Was, patch: Step, more: Step = {}) => mine(plan({ do: 'change', target: 'itm_1', patch: { version: 3, ...patch }, ...more }), new Map([['itm_1', was as unknown as Item]]), { mail: false });
const says = (was: Was, data: Step) => changes(was, { data });
const each = (want: boolean, all: Record<string, boolean>) => { for (const [what, is] of Object.entries(all)) assert.equal(is, want, `${what} ${want ? 'is done at once' : 'waits'}`); };

test('what these tests start from is what the contract allows', () => {
  for (const i of [event(), holiday(), task(), note({ body: '<p>x</p>' }), note({ kind: 'list', checks: [cake] })]) Item.parse(i); for (const item of [milk, gym, idea]) Plan.parse(plan({ do: 'create', item }));
});
test('their own thing is added at once: an event, a task, a note or a list', () => each(true, {
  'a task': adds(milk), 'an event': adds(gym), 'one all day': adds({ ...gym, starts: undefined, allDay: '2027-01-04', allDayUntil: '2027-01-08' }), 'a note': adds(idea), 'a list': adds({ ...idea, data: { kind: 'list', checks: [cake, jam] } }), 'a note with no title': adds({ ...idea, title: '' }),
  'one with everything a person would say of it': adds({ ...gym, id: 'itm_new1', data: { zone: 'Europe/London', location: 'Lewes', notes: 'Bring a towel', repeat: { every: 'week', interval: 1, on: [2] }, alerts: [10] } }), 'a task that repeats': adds({ ...milk, data: { due: '2026-12-29', notes: 'Oat', repeat: { every: 'week', interval: 1 }, alert: '2026-12-29T09:00:00Z' } }),
  'as Ask puts it': adds(milk, { when: 'Tue 29 Dec', said: undefined }),
}));
test('their own thing is changed at once: its title, time, place, notes, or that it’s done', () => each(true, {
  title: changes(event(), { title: 'Late lunch' }), 'to where it is already': changes(event(), { space: 'me', title: 'Late lunch' }), time: changes(event(), { starts: '2026-12-29T13:00:00Z', ends: '2026-12-29T14:00:00Z' }), 'only its end': changes(event(), { ends: '2026-12-29T14:00:00Z' }), 'its days': changes(holiday(), { allDay: '2027-01-11' }), 'its last day': changes(holiday(), { allDayUntil: '2027-01-06' }),
  place: says(event({ location: 'Lewes' }), { location: 'Brighton' }), 'a place where there was none': says(event(), { location: 'Brighton' }), 'notes where there were none': says(event(), { notes: 'Bring cake' }), done: says(task(), { done: at }), 'done, for one that comes round': says(task({ due: '2026-12-29', repeat: { every: 'week', interval: 1 } }), { done: at }),
  'the day it’s due': says(task({ due: '2026-12-29' }), { due: '2026-12-30' }), 'one with nobody in it any more': changes(event({ people: [] }), { title: 'Late lunch' }), 'a repeat’s title': changes(event({ repeat: { every: 'week', interval: 1 } }), { title: 'Late lunch' }), 'a day that was moved out of a repeat': changes(event({ series: 'itm_9' }), { title: 'Late lunch' }),
  'clearing what was never there': changes(event(), { allDay: null, data: { location: null, notes: '' } }), 'what isn’t said at all': changes(event(), { title: 'Late lunch', space: undefined, links: undefined, data: { people: undefined } }),
}));

test('an assistant that can read Mail always waits, and so does one that can’t be told apart from it', () => {
  const p = plan({ do: 'create', item: milk }); assert.equal(mine(p, new Map(), { mail: false }), true); assert.equal(mine(p, new Map(), { mail: true }), false); assert.equal(mine(p, new Map(), {} as { mail: boolean }), false);
});
test('five at the most, and one at least; and one that would wait makes them all wait', () => {
  const n = (k: number, ...more: Step[]) => mine(plan(...Array.from({ length: k }, () => ({ do: 'create', item: milk })), ...more), new Map(), { mail: false }); assert.deepEqual([0, 1, 5, 6].map((k) => n(k)), [false, true, true, false]);
  assert.equal(n(2, { do: 'draft', draft: { to: ['tom@post.example'], text: 'Hello', via: 'mail' } }), false);
});
test('it only adds and changes', () => {
  const was = new Map([['itm_1', event() as unknown as Item]]), go = (s: Step) => mine(plan(s), was, { mail: false });
  each(false, { removing: go({ do: 'remove', target: 'itm_1', args: { version: 3 } }), drafting: go({ do: 'draft', draft: { to: ['tom@post.example'], text: 'Hello', via: 'mail' } }), 'moving a session': go({ do: 'move-session', target: 'itm_1', args: { starts: at, version: 3 } }), voting: go({ do: 'rsvp', target: 'itm_1', args: { option: 'a', yes: true } }), 'something new': go({ do: 'share', target: 'itm_1' }), 'nothing said': go({}), 'an add with nothing in it': go({ do: 'create' }), 'a change with nothing in it': go({ do: 'change', target: 'itm_1' }) });
});
test('a step that says anything more than it should waits', () => each(false, {
  'args on an add': adds(milk, { args: { ref: 'parcel:1' } }), 'args on a change': changes(event(), { title: 'x' }, { args: { version: 9 } }), 'a target on an add': adds(milk, { target: 'itm_1' }), 'an item on a change': changes(event(), { title: 'x' }, { item: milk }), 'a draft too': adds(milk, { draft: { to: [], text: '', via: 'chat' } }), 'a key nobody knows': adds(milk, { link: 'https://post.example' }),
}));
test('only the kinds of thing it’s for', () => {
  for (const type of ['person', 'place', 'message', 'activity', 'money', 'trip', 'photo', 'constructor']) { assert.equal(adds({ ...milk, type, data: {} }), false, type); assert.equal(changes({ ...event(), type }, { title: 'x' }), false, type); }
  for (const kind of ['file', 'folder', 'route', 'scan', undefined]) { assert.equal(adds({ ...idea, data: { kind } }), false, String(kind)); assert.equal(changes(note({ kind }), { title: 'x' }), false, String(kind)); }
});
test('only in their own space, before and after', () => each(false, {
  'added to a shared one': adds({ ...milk, space: 'spc_home' }), 'added nowhere in particular': adds({ ...milk, space: undefined }), 'one that’s shared': changes(event({}, { space: 'spc_home' }), { title: 'x' }), 'a private event moved to a shared space': changes(event(), { space: 'spc_home' }), 'a shared one brought home': changes(event({}, { space: 'spc_home' }), { space: 'me' }),
}));
test('only what’s here, as it is now', () => {
  const go = (key: string, was: Was) => mine(plan({ do: 'change', target: 'itm_1', patch: { version: 3, title: 'x' } }), new Map([[key, was as unknown as Item]]), { mail: false }); assert.equal(go('itm_1', event()), true);
  each(false, { 'one that isn’t known': go('itm_2', event()), 'another under its name': go('itm_1', event({}, { id: 'itm_2' })), 'one that’s been removed': go('itm_1', event({}, { deleted: at })), 'one that’s moved on since': go('itm_1', event({}, { version: 4 })), 'one an earlier step makes': mine(plan({ do: 'create', item: { ...milk, id: 'itm_new1' } }, { do: 'change', target: 'itm_new1', patch: { version: 1, title: 'x' } }), new Map(), { mail: false }) });
  for (const version of [3, 4]) assert.equal(mine(plan({ do: 'change', target: 'itm_1', patch: { version: 3, title: 'x' } }, { do: 'change', target: 'itm_1', patch: { version, title: 'y' } }), new Map([['itm_1', event() as unknown as Item]]), { mail: false }), false, 'a second change to one thing isn’t to what’s known of it');
});
test('nothing from a connected service, from mail, that’s read-only or that’s sealed', () => each(false, {
  'a connected calendar': changes(event({}, { source: 'google' }), { title: 'x' }), 'one from mail': changes(event({}, { source: 'mail', ref: 'booking:1' }), { title: 'x' }), 'one from the older InFlite': changes(event({}, { source: 'gen1-calendar' }), { title: 'x' }), 'one tied to somewhere': changes(event({}, { ref: 'x1' }), { title: 'x' }), 'a task from a message': says(task({ from: 'itm_7' }), { done: at }), 'read-only': changes(event({}, { readonly: true }), { title: 'x' }),
  'a sealed note': changes(note({}, { sealed: true }), { title: 'x' }), 'one with something sealed in it': changes(note({ sealed: 'abc' }), { title: 'x' }), 'a note that’s a file': changes(note({ file: 'k' }), { title: 'x' }), 'or kept somewhere else': changes(note({ outside: 'https://files.example/1' }), { title: 'x' }), 'adding a sealed one': adds({ ...idea, sealed: true }), 'sealing in the data': adds({ ...idea, data: { kind: 'note', sealed: 'abc' } }), 'sealing one that’s here': says(note({ body: '<p>x</p>' }), { sealed: 'abc' }), 'adding one that says where it’s from': adds({ ...milk, source: 'google' }), 'or its id there': adds({ ...milk, ref: 'x1' }), 'a task that says it’s from a message': adds({ ...milk, data: { from: 'itm_7' } }),
}));
test('nothing with other people in it', () => {
  const poll = { options: [{ id: 'a', starts: at, yes: [] }, { id: 'b', starts: at, yes: [] }] };
  each(false, { 'one with Tom in it': changes(event({ people: ['acc_tom'] }), { title: 'x' }), 'one with a vote': changes(event({ poll }), { title: 'x' }), 'one with an account': changes(event({ account: 'acc_tom' }), { title: 'x' }), 'asking Tom': says(event(), { people: ['acc_tom'] }), 'even nobody': says(event(), { people: [] }), 'starting a vote': says(event(), { poll }), 'an account': says(event(), { account: 'acc_tom' }), 'adding one with Tom': adds({ ...gym, data: { people: ['acc_tom'] } }), 'with a vote': adds({ ...gym, data: { poll } }), 'with an account': adds({ ...gym, data: { account: 'acc_tom' } }) });
});
test('what isn’t known of a thing, or isn’t of that type, waits', () => {
  for (const k of ['ref', 'source', 'remind', 'readonly', 'owner', 'because', 'deleted', 'constructor']) { assert.equal(adds({ ...milk, [k]: 'x' }), false, k); assert.equal(changes(event(), { [k]: 'x' }), false, k); }
  for (const k of ['series', 'except', 'leave', 'list', 'from', 'folder', 'expires', 'file', 'outside', 'remind', 'link', 'toString', '__proto__']) { const data = JSON.parse(`{"${k}":"itm_9"}`) as Step; assert.equal(says(event(), data), false, k); assert.equal(says(task(), data), false, k); assert.equal(says(note(), data), false, k); assert.equal(adds({ ...gym, data }), false, k); }
  each(false, { 'an add tied to other things': adds({ ...milk, links: ['itm_9'] }), 'tying one to another': changes(event(), { links: ['itm_9'] }), 'untying them all': changes(event({}, { links: ['itm_9'] }), { links: [] }), 'a time on a task': adds({ ...milk, starts: at }), 'a time given to a note': changes(note(), { starts: at }), 'a day due on an event': says(event(), { due: '2026-12-29' }), 'a body on a task': says(task(), { body: 'x' }), 'another kind of document': says(note(), { kind: 'list' }), 'words that aren’t words': says(event(), { notes: { text: 'x' } }), 'a time that isn’t one': changes(event(), { starts: 'later' }), 'a repeat with something more in it': adds({ ...gym, data: { repeat: { every: 'week', interval: 1, people: [] } } }), 'something more in a tick': adds({ ...idea, data: { kind: 'list', checks: [{ ...cake, who: 'acc_tom' }] } }), 'nothing at all in an add': adds({ ...gym, starts: null }) });
});

test('no field that had something in it is left empty, whatever it’s emptied with', () => {
  const had = event({ location: 'Lewes', notes: 'Bring cake', zone: 'Europe/London', alerts: [10] });
  for (const v of [null, '', '  ', '\n', '\u00a0', '\u200b', '\u2060\ufeff', '\u3164', '\u2800', '\0']) { for (const k of ['location', 'notes', 'zone']) assert.equal(says(had, { [k]: v }), false, `${k}: ${JSON.stringify(v)}`); if (v !== null) assert.equal(changes(had, { title: v }), false, `title: ${JSON.stringify(v)}`); }
  each(false, { 'due: null': says(task({ due: '2026-12-29' }), { due: null }), 'not done after all': says(task({ done: at }), { done: null }), 'no reminder': says(task({ alert: at }), { alert: null }), 'no alerts': says(had, { alerts: [] }), 'no end': changes(event(), { ends: null }), 'no start': changes(event(), { starts: null }), 'no day': changes(holiday(), { allDay: null }), 'one day of five': changes(holiday(), { allDayUntil: null }), 'the same, said another way': changes(holiday(), { allDayUntil: '2027-01-04' }), 'all day, so its time goes': changes(event(), { allDay: '2026-12-29' }), 'a time, so its days go': changes(holiday(), { starts: at }) });
});
test('how something repeats is only ever changed with a yes', () => {
  const yoga = event({ repeat: { every: 'week', interval: 1 } }), bins = task({ due: '2026-12-29', repeat: { every: 'week', interval: 1 } });
  each(false, { 'a day left out': says(yoga, { except: ['2027-01-05T12:00:00Z'] }), 'an end to it': says(yoga, { repeat: { every: 'week', interval: 1, until: '2027-01-05' } }), 'no more of it': says(yoga, { repeat: null }), 'the same for a task': says(bins, { repeat: null }), 'a repeat where there was none': says(event(), { repeat: { every: 'week', interval: 1 } }), 'even nothing where there was none': says(event(), { repeat: null }), 'nor except': says(event(), { except: null }),
    'when it starts, which every day of it goes by': changes(yoga, { starts: '2027-06-01T12:00:00Z' }), 'the day it starts': changes(holiday({ data: { repeat: { every: 'year', interval: 1 } } }), { allDay: '2028-01-04' }), 'whose clocks it goes by': says(yoga, { zone: 'Asia/Tokyo' }), 'when a task comes round': says(bins, { due: '2027-06-01' }), 'one day of a repeat moved': mine(plan({ do: 'create', item: { ...gym, data: { series: 'itm_1' } } }, { do: 'change', target: 'itm_1', patch: { version: 3, data: { except: ['2027-01-05T12:00:00Z'] } } }), new Map([['itm_1', yoga as unknown as Item]]), { mail: false }) });
});
test('notes and a note’s words can be added to at the end, and nothing else', () => {
  const was = '<p>Balloons</p><p>Cake for 15</p>', n = note({ body: was }), e = event({ notes: 'Bring cake for 15' }), t = task({ notes: 'Ring first' });
  each(true, { 'a line at the end': says(n, { body: `${was}<p>Candles</p>` }), 'a list at the end': says(n, { body: `${was}<ul><li>Candles</li></ul>` }), 'the same again': says(n, { body: was }), 'the first of it': says(note(), { body: '<p>Candles</p>' }), 'a line on an event': says(e, { notes: 'Bring cake for 15\nAnd candles' }), 'more on the same line': says(e, { notes: 'Bring cake for 15 and candles' }), 'on a task': says(t, { notes: 'Ring first\n\nThen knock' }) });
  each(false, { 'emptying it': says(n, { body: '' }), 'taking it away': says(n, { body: null }), 'nothing but tags': says(n, { body: '<p></p>' }), 'replacing half of it': says(n, { body: '<p>Balloons</p><p>Candles</p>' }), 'cutting its end off': says(n, { body: '<p>Balloons</p>' }), 'something before it': says(n, { body: `<p>Candles</p>${was}` }), 'something in the middle': says(n, { body: '<p>Balloons</p><p>Candles</p><p>Cake for 15</p>' }), 'hidden in a comment': says(n, { body: `<!--${was}-->` }), 'before an event’s': says(e, { notes: 'No. Bring cake for 15' }), 'in other letters': says(e, { notes: 'BRING CAKE FOR 15' }) });
  each(false, { 'a number made longer': says(e, { notes: 'Bring cake for 150' }), 'with a letter that can’t be seen between': says(e, { notes: 'Bring cake for 15\ufeff0' }), 'a word made longer in a note': says(note({ body: '<p>Cake for <b>15</b>' }), { body: '<p>Cake for <b>15</b>0</p>' }), 'with a tag that’s taken out between': says(note({ body: 'Cake for 15' }), { body: 'Cake for 15<pop>0' }), 'or a comment': says(note({ body: 'Cake for 15' }), { body: 'Cake for 15<!-- -->0' }), 'or a tag that breaks no line': says(note({ body: 'Cake for 15' }), { body: 'Cake for 15<b>0</b>' }) });
  assert.equal(says(note({ body: 'Cake for 15' }), { body: 'Cake for 15<p>Candles</p>' }), true);
});
test('ticks and alerts can be added to at the end, and what was there stays as it was', () => {
  const l = note({ kind: 'list', checks: [cake, jam] }), go = (...checks: unknown[]) => says(l, { checks });
  each(true, { 'one more': go(cake, jam, eggs), 'the same again': go(cake, jam), 'the first': says(note({ kind: 'list' }), { checks: [cake] }), 'said in another order': go({ done: false, text: 'Cake', id: 'a' }, jam, eggs), 'another alert': says(event({ alerts: [10] }), { alerts: [10, 60] }), 'the first alert': says(event(), { alerts: [10] }) });
  each(false, { 'taking one away': go(cake), 'taking away a tick': go(cake, { ...jam, done: false }), 'ticking one': go({ ...cake, done: true }, jam), 'taking them all away': go(), 'null': says(l, { checks: null }), 'in another order': go(jam, cake), 'one put first': go(eggs, cake, jam), 'other words': go({ ...cake, text: 'Pie' }, jam), 'the same id twice': go(cake, jam, { ...eggs, id: 'a' }), 'a tick with more in it': go(cake, jam, { ...eggs, who: 'acc_tom' }), 'not ticks at all': says(l, { checks: 'Cake' }), 'another alert in its place': says(event({ alerts: [10] }), { alerts: [60] }) });
});
