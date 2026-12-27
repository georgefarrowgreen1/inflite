// How InFlite is running, in words: what needs whoever runs it, said once each, how each part is, and what people have reported.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { BY_JOB, briefly, checksOf, copied, fromChats, fromPeople, inTurn, jobsOf, latelyOf, needsOf, partsOf, reportSaid, runningSaid, verdictOf, type Look } from '../src/parts/running.ts';

const zone = 'Europe/London', now = Date.parse('2026-12-22T14:02:00Z'), t = { now, zone }, ago = (min: number) => new Date(now - min * 60e3).toISOString(), SILENT = 'It isn’t answering.';
const SERVICES = ['web', 'identity', 'core', 'mail', 'chat', 'live', 'routes'], PEOPLE = 'The part that keeps people’s things isn’t answering.';
const look = (o: Partial<Look> = {}): Look => ({ state: 'fine', parts: SERVICES.map((service) => ({ service, ok: true, ms: 40 })), troubles: [], gave: [], jobs: [{ name: 'Daily tidy', at: '2026-12-22T03:17:00Z', ok: true }], checks: [{ at: ago(4), by: 'itself', ok: true, version: '2.1.2' }], numbers: [], unsure: 0, ...o });
const down = (service: string, say = SILENT) => SERVICES.map((s) => s === service ? { service: s, ok: false, ms: 900, say } : { service: s, ok: true, ms: 40 });
const trouble = (code: string, o: Partial<Look['troubles'][number]> = {}): Look['troubles'][number] => ({ code, what: 'Notifications aren’t being sent.', service: code.split('.')[0]!, first: '2026-12-22T09:12:00Z', last: ago(3), times: 14, state: 'open', ...o });
const gave = (id: string, o: Partial<Look['gave'][number]> = {}): Look['gave'][number] => ({ id, what: 'Telling a webhook what changed', why: 'It failed every time it was tried.', at: ago(60), ...o });
const said = (o: Partial<Look>) => needsOf(look(o), t).map((n) => [n.title, n.detail]);

test('with nothing wrong nothing needs them, and it says when it looked', () => {
  const l = look(); assert.deepEqual(needsOf(l, t), []); assert.deepEqual(verdictOf(l, [], now, t), { state: 'fine', title: 'Everything’s working', detail: 'Nothing’s gone wrong in the last week. Looked just now.' });
  const was = look({ troubles: [trouble('live.push', { state: 'over' })] }); assert.equal(verdictOf(was, [], now - 5 * 60e3, t).detail, 'Looked 5 min ago.', 'something has, so it doesn’t say that nothing did'); assert.equal(verdictOf(was, [], now - 3 * 36e5, t).detail, 'Looked at 11:02.'); assert.equal(verdictOf(was, [], now - 864e5, t).detail, 'Looked yesterday.');
});
test('what keeps going wrong is one line each, with how often and since when', () => {
  const l = look({ state: 'trouble', troubles: [trouble('live.push'), trouble('core.broken', { what: 'Something broke.', times: 1, last: '2026-12-22T09:12:00Z' }), trouble('mail.letter', { what: 'A letter wasn’t sent.', times: 2, first: '2026-12-21T09:12:00Z' })] }), needs = needsOf(l, t);
  assert.deepEqual(needs.map((n) => [n.title, n.detail]), [['Notifications aren’t being sent', '14 times since 09:12.'], ['Something broke', 'Once, at 09:12.'], ['A letter wasn’t sent', 'Twice since yesterday at 09:12.']]); assert.deepEqual(verdictOf(l, needs, now, t), { state: 'trouble', title: '3 things need you', detail: 'Everything else is fine. Looked just now.' }); assert.equal(verdictOf(l, needs.slice(1, 2), now, t).title, '1 thing needs you');
  assert.deepEqual(needs[0]!.facts, [['Part', 'Notifications and connections'], ['First', 'At 09:12'], ['Last', 'At 13:59'], ['Times', '14'], ['Kind', 'live.push']]); assert.deepEqual(said({ troubles: [trouble('live.push', { state: 'watching' }), trouble('mail.letter', { state: 'over' })] }), []);
});
test('a part that’s down is one thing, however many ways it was noticed', () => {
  const l = { parts: down('core'), troubles: [trouble('core.failing', { what: PEOPLE }), trouble('check.failed', { service: 'web', what: `The part that keeps people’s things: ${SILENT}`, times: 1 })] };
  assert.deepEqual(said(l), [['Today and Library aren’t answering', 'Days, notes and files can’t be opened. 14 times since 09:12.']]); assert.deepEqual(latelyOf(look(l), t), [], 'nor is it said again further down');
  assert.deepEqual(said({ parts: down('mail') }), [['Mail isn’t answering', 'Mail can’t be read or sent.']]); assert.deepEqual(said({ parts: down('live', 'It can’t say how it is.') }), [['Notifications and connections can’t say how they are', 'They may still be working.']]);
  assert.deepEqual(said({ parts: down('web', 'Nobody can sign in: it answered 503.') }), [['Nobody can sign in: it answered 503', 'The app']]); assert.deepEqual(said({ parts: down('later').concat({ service: 'later', ok: false, ms: 9, say: SILENT }) }), [['Later isn’t answering', 'What it does will have to wait.']], 'one this page has never heard of'); assert.deepEqual(said({ parts: [{ service: 'chat', ok: false, ms: 9, say: SILENT }] }), [['Chats aren’t answering', 'Messages can’t be sent, or new ones read.']]);
});
test('once it’s answering again it says so, until an hour has gone by', () => {
  assert.deepEqual(said({ troubles: [trouble('core.failing', { what: PEOPLE, times: 3 })] }), [['The part that keeps people’s things isn’t answering', '3 times since 09:12. It’s answering now.']]);
  assert.deepEqual(said({ troubles: [trouble('check.failed', { service: 'web', what: `Mail: ${SILENT}`, times: 1, first: '2026-12-22T13:42:00Z', last: '2026-12-22T13:42:00Z' })] }), [['A check InFlite makes of itself failed', `Mail: ${SILENT} Once, at 13:42.`]]);
});
test('a part that’s only unhappy about one job is that job, and isn’t said to be down', () => {
  const say = 'A message should have gone by now, and hasn’t.', l = look({ parts: down('mail', say), jobs: [{ name: 'Sending mail', at: ago(0), ok: false, say }, { name: 'Daily tidy', at: '2026-12-20T03:17:00Z', ok: false, say: 'The daily tidy has missed a night. Nobody who’s asked to leave goes until it runs.' }] });
  assert.deepEqual(needsOf(l, t).map((n) => [n.title, n.detail]), [['A message should have gone by now, and hasn’t', 'Sending mail'], ['The daily tidy has missed a night', 'Nobody who’s asked to leave goes until it runs. Daily tidy last ran on 20 December at 03:17.']], 'what’s wrong, and under it which job that was'); assert.deepEqual(partsOf(l).find((p) => p.name === 'Mail'), { name: 'Mail', state: 'needs', detail: say });
  assert.deepEqual(jobsOf(l, t).map((j) => [j.name, j.state, j.detail]), [['Sending mail', 'needs', say], ['Daily tidy', 'needs', 'Last ran on 20 December at 03:17. The daily tidy has missed a night. Nobody who’s asked to leave goes until it runs.']]);
  assert.deepEqual(said({ parts: down('mail', 'Something in it needs looking at.'), jobs: [{ name: 'Sending mail', at: ago(0), ok: false }] }), [['Sending mail didn’t finish', '']]);
});
test('what was given up on is put together, and can all be tried again at once', () => {
  const l = look({ gave: [gave('a'), gave('b', { at: ago(5) }), gave('c', { what: 'Sending a message from a connected mailbox' })], troubles: [trouble('live.deliver', { what: 'Webhooks aren’t being told what changed.' })] }), needs = needsOf(l, t);
  assert.deepEqual(needs.map((n) => [n.title, n.detail, n.jobs]), [['Telling a webhook what changed', 'Given up on twice, the last at 13:57. It failed every time it was tried.', ['b', 'a']], ['Sending a message from a connected mailbox', 'Given up on at 13:02. It failed every time it was tried.', ['c']]], 'and that it’s going wrong isn’t another'); assert.deepEqual(latelyOf(l, t), []);
  const dealt = look({ troubles: l.troubles }); assert.deepEqual(needsOf(dealt, t), [], 'dealt with, it isn’t still theirs to do'); assert.deepEqual(latelyOf(dealt, t), [{ title: 'Webhooks aren’t being told what changed', detail: '14 times since 09:12.' }]);
});
test('every job that’s given up on is known here, so that none is counted twice or lost', () => {
  const src = readFileSync(join(import.meta.dirname, '../../services/live/src/running.ts'), 'utf8'), kinds = [.../const WHAT[^{]*\{([^}]*)\}/.exec(src)![1]!.matchAll(/(\w+): '/g)].map((m) => `live.${m[1]}`);
  assert.ok(kinds.length > 3); assert.deepEqual([...BY_JOB].sort(), [...kinds, 'live.unknown'].sort(), 'a new kind in services/live/src/running.ts goes in BY_JOB (app/src/parts/running.ts) too');
});
test('older accounts too many to believe, and a watch that has stopped', () => {
  assert.deepEqual(said({ unsure: 2 }), [['2 people’s older accounts weren’t there', 'Nothing’s been changed for them.']]); assert.deepEqual(said({ unsure: 1 })[0]![0], '1 person’s older account wasn’t there');
  assert.deepEqual(said({ checks: [{ at: '2026-12-22T09:12:00Z', by: 'itself', ok: true }] }), [['InFlite has stopped checking on itself', 'The last time was at 09:12. It should be every ten minutes.']]); assert.deepEqual(said({ checks: [] }), [], 'one that’s never begun hasn’t stopped'); assert.deepEqual(needsOf(look({ checks: [{ at: ago(50), by: 'itself', ok: true }] }), t), []);
  // (only the last day's checks come, and the last release's: once it's been stopped for a day there's no check to see that by)
  const release = (min: number): Partial<Look> => ({ checks: [{ at: ago(min), by: 'release', ok: true, version: '2.1.2' }] }); assert.deepEqual(said(release(3000)), [['InFlite has stopped checking on itself', 'It hasn’t for a day or more. It should be every ten minutes.']]); assert.deepEqual(said(release(20)), [], 'one that’s just been sent hasn’t had time'); assert.equal(said({ ...release(3000), parts: down('live') }).length, 1, 'and with nothing to ask, it isn’t known');
});
test('while what keeps count of trouble isn’t answering, it doesn’t say that the rest is fine', () => {
  for (const say of [SILENT, 'It can’t say how it is.']) { const l = look({ parts: down('live', say), checks: [] }); assert.equal(verdictOf(l, needsOf(l, t), now, t).detail, 'With notifications and connections not answering, what else has gone wrong can’t be seen. Looked just now.'); }
  const l = look({ parts: down('live', 'The database for connections and notifications is over half full.') }); assert.equal(verdictOf(l, needsOf(l, t), now, t).detail, 'Everything else is fine. Looked just now.');
});
test('whatever the server calls trouble is something on the page', () => {
  for (const o of [{ parts: down('core') }, { parts: down('mail', 'Odd.') }, { troubles: [trouble('x.y')] }, { gave: [gave('a')] }, { unsure: 1 }, { jobs: [{ name: 'Room for mail', at: ago(0), ok: false }] }]) assert.equal(needsOf(look(o), t).length, 1, JSON.stringify(o));
});
test('how each part is: a word, how long when it’s slow, and never that something’s down when it’s only full', () => {
  const l = look({ parts: [{ service: 'web', ok: true, ms: 60 }, { service: 'mail', ok: true, ms: 2140 }, { service: 'core', ok: false, ms: 10_000, say: SILENT }, { service: 'live', ok: false, ms: 5, say: 'It can’t say how it is.' }, { service: 'chat', ok: true, ms: 5 }] });
  assert.deepEqual(partsOf(l), [{ name: 'The app', state: 'fine' }, { name: 'Mail', state: 'slow', word: '2.1 s' }, { name: 'Today and Library', state: 'down' }, { name: 'Notifications and connections', state: 'unknown' }, { name: 'Chats', state: 'fine' }]);
  assert.deepEqual(partsOf(look({ parts: down('web', 'Nobody can sign in: it answered 503.') }))[0], { name: 'The app', state: 'down', detail: 'Nobody can sign in: it answered 503.' });
});
test('jobs and checks say when, and what was wrong', () => {
  assert.deepEqual(jobsOf(look({ jobs: [{ name: 'Daily tidy', at: '2026-12-22T03:17:00Z', ok: true }, { name: 'Sending mail', at: ago(0), ok: true }] }), t).map((j) => [j.name, j.state, j.detail]), [['Daily tidy', 'fine', 'At 03:17'], ['Sending mail', 'fine', 'Just now']]);
  const release: Look['checks'][number] = { at: '2026-12-20T11:30:00Z', by: 'release', ok: true, version: '2.1.2' }, own = (min: number, o = {}): Look['checks'][number] => ({ at: ago(min), by: 'itself', ok: true, ...o }), of = (checks: Look['checks']) => checksOf(look({ checks }), t);
  assert.deepEqual(of([own(2), own(12), release]), [{ name: 'The last release', state: 'fine', detail: '2.1.2, on 20 December at 11:30' }, { name: 'The last day', state: 'fine', detail: 'Looked twice, the last at 14:00. All was well.' }]);
  assert.deepEqual(of([own(2), own(12, { ok: false, say: `Mail: ${SILENT}` }), own(22, { ok: false })])[0], { name: 'The last day', state: 'fine', detail: `Looked 3 times. 2 found something, the last at 13:50: Mail: ${SILENT}` }); assert.deepEqual([of([own(2, { ok: false })])[0]!.state, of([own(2, { ok: false })])[0]!.word], ['needs', 'Found something']); assert.equal(of([own(2)])[0]!.detail, 'Looked once, at 14:00. All was well.');
  assert.deepEqual(of([{ ...release, ok: false, say: 'It went back to 2.1.1.' }])[0], { name: 'The last release', state: 'needs', word: 'Didn’t work', detail: '2.1.2, on 20 December at 11:30. It went back to 2.1.1.' }, 'nothing here is theirs to do, so it isn’t said to need them when the top says that nothing does'); assert.deepEqual(of([]), []);
});
test('what’s only been seen a little, or has stopped, is lately', () => {
  assert.deepEqual(latelyOf(look({ troubles: [trouble('core.broken', { what: 'Something broke.', times: 1, state: 'watching' }), trouble('live.push', { state: 'over', first: '2026-12-21T09:12:00Z', last: '2026-12-21T11:00:00Z' })] }), t), [{ title: 'Something broke', detail: 'Once, at 13:59. If it goes on you’ll be told.' }, { title: 'Notifications aren’t being sent', detail: '14 times, the last yesterday at 11:00. It’s stopped.' }]);
});
test('in Settings it’s one line, and a report waiting is never missed', () => {
  assert.equal(runningSaid(0, 0), 'Everything’s working'); assert.equal(runningSaid(2, 0), '2 things need you'); assert.equal(runningSaid(1, 1), '1 thing needs you. 1 report to read'); assert.equal(runningSaid(0, 3), 'Everything’s working. 3 reports to read');
});

const REPORT = { id: 'rep_1', code: 'IF-L-7KQ2M', kind: 'problem', by: { account: 'acc_tom', name: 'Tom Reed' }, words: 'The map is blank', page: '/weather/map', version: '2.1.2', device: 'iPad, Safari 26', state: 'open', at: '2026-12-21T10:00:00Z' } as const;
test('a report says what, who and when, and opens to all of it', () => {
  const r = fromPeople(REPORT); assert.equal(reportSaid(r, t), 'Tom Reed, yesterday. IF-L-7KQ2M'); assert.deepEqual([r.kind, r.done, r.facts], ['A problem', false, [['Page', '/weather/map'], ['Version', '2.1.2'], ['On', 'iPad, Safari 26']]]);
  const p = fromPeople({ ...REPORT, kind: 'person', by: undefined, about: { account: 'acc_ada', name: 'Ada' }, page: undefined, version: undefined, device: undefined, at: ago(5) }); assert.equal(p.kind, 'About Ada'); assert.equal(reportSaid(p, t), 'Someone who’s left, about Ada, 5 min ago. IF-L-7KQ2M'); assert.deepEqual(p.facts, []); assert.equal(fromPeople({ ...REPORT, kind: 'person' }).kind, 'About someone who’s left');
  assert.equal(fromPeople({ ...REPORT, kind: 'crash', detail: 'TypeError: no such day' }).broke, 'TypeError: no such day'); assert.equal(fromPeople({ ...REPORT, kind: 'something-later' }).kind, 'A report'); assert.equal(fromPeople({ ...REPORT, state: 'closed', answer: 'Mended.' }).done, true);
});
test('what’s copied to be mended says nothing of who it was', () => {
  const s = copied(fromPeople({ ...REPORT, kind: 'crash', detail: 'TypeError: no such day', about: { account: 'acc_ada', name: 'Ada' } })); assert.equal(s, 'IF-L-7KQ2M\nThe map is blank\nPage: /weather/map\nVersion: 2.1.2\nOn: iPad, Safari 26\n\nTypeError: no such day'); assert.doesNotMatch(s, /Tom|acc_|Ada/);
});
test('reports from everywhere are one list, newest first', () => {
  const chat = { id: 'rpt_9', kind: 'About Ada', words: 'Threats', by: { account: 'acc_tom', name: 'Tom Reed' }, at: '2026-12-21T12:00:00Z', done: false, facts: [], said: [{ who: 'Ada', words: 'Meet me', at: '2026-12-21T11:00:00Z', checked: true }] } as const;
  const all = inTurn([{ name: 'a', all: [fromPeople(REPORT), fromPeople({ ...REPORT, id: 'rep_2', at: ago(1) })] }, { name: 'b', all: [chat] }, { name: 'c', all: undefined }]); assert.deepEqual(all.map(({ of, from }) => [of.id, from.name]), [['rep_2', 'a'], ['rpt_9', 'b'], ['rep_1', 'a']]);
  assert.equal(copied(chat), 'Threats', 'nor what anyone said');
});
test('one from a chat says who, why and what was ticked, and names nobody else', () => {
  const said = (msg: string, by: string, checked = true) => ({ msg, by, at: ago(90), t: `words of ${msg}`, checked }), row = { id: 'rpt_1', by: { account: 'acc_tom', name: 'Tom Reed' }, about: { account: 'acc_ada', name: 'Ada Voss' }, why: 'threats' as const, note: 'It’s gone on all week', said: [said('msg_1', 'acc_ada'), said('msg_2', 'acc_tom', false), said('msg_3', 'acc_sam')], at: ago(60) }, r = fromChats(row);
  assert.deepEqual([r.kind, r.words, r.done, r.facts], ['About Ada Voss', 'It’s gone on all week', false, [['Why', 'Threats']]]); assert.deepEqual(r.said!.map((m) => [m.who, m.words, m.checked]), [['Ada Voss', 'words of msg_1', true], ['Tom Reed', 'words of msg_2', false], ['Someone else there', 'words of msg_3', true]]); assert.equal(reportSaid(r, t), 'Tom Reed, about Ada Voss, at 13:02');
  assert.equal(fromChats({ ...row, note: undefined, why: 'pretending' }).words, 'Pretending to be someone.', 'with no note, why is what it says'); assert.equal(fromChats({ ...row, done: ago(1) }).done, true); assert.equal(fromChats({ ...row, about: { account: 'acc_ada', name: 'Someone who’s left' } }).kind, 'About someone who’s left'); assert.doesNotMatch(copied(r), /Tom|Ada|acc_|words of/);
});
test('a long report is only begun in the list', () => {
  assert.equal(briefly(' The map\n is blank '), 'The map is blank'); assert.equal(briefly('one two, three', 10), 'one two…'); assert.equal(briefly('a'.repeat(30), 10), `${'a'.repeat(9)}…`); assert.ok(briefly('word '.repeat(400)).length <= 121);
});
