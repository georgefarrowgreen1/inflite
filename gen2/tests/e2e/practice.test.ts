// The practice that's done on staging before anybody's diary moves (docs/staging.md), done here each time: a whole InFlite 2 beside the
// stand-in for the first generation, with everything in tools/older/diary.mjs. The same against the real one: move-gen1.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import * as diary from '../../tools/older/diary.mjs'; import { standIn, type StandIn } from './older.ts'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import { IMPORTED, back, calendarsAt, change, comes, counts, here, imported, later, move, named, notified, once, pretend, same, seal, start, until, wait, type There } from './moving.ts'; import type {} from './hands.ts';
let s: Stack, b: Browser, g: StandIn, d: Device, tom: Device, there: There;
const practice = (what: 'late' | 'stop' | 'back', o: { as?: string; after?: number; times?: number | null } = {}) => g.order({ area: 'diary', do: what, ...o }), state = () => g.state('diary');
before(async () => {
  // (nobody here has minutes to wait for what the older one only answers so many times in: that's in its own test)
  g = await standIn({ diary }); state().put('pace', 1e6); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { live: { MOVES: 'diary:all' } }, outside: calendarsAt(state()) }), launch()]);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); });
const reminders = (m: { parts: { id: string }[] }) => m.parts.find((p) => p.id === 'gen1-reminders') as { needs?: string; note?: string };

// (first, while nobody else is there to use up any of the answers it gives before it stops)
test('stopped half way, both have everything, and it goes on from where it was', { timeout: 200_000 }, async () => {
  tom = await device(b, s); const his = pretend(state(), 'tom'); try {
    await practice('stop', { as: '503', after: 12 }); await join(tom, await s.invite(), 'Tom');
    // (once none of it's on its way: until then, each of the rest is still being asked for the first time)
    const half = await until('some of it is here, and the rest has stopped', async () => { const m = await move(tom); return m?.state === 'waiting' && m.parts.some((p) => p.state === 'moved') && m; }); const n = g.asked.length; await wait(6000);
    const still = (await move(tom))!; assert.deepEqual([still.state, still.canGoBack, still.parts[3]!.state, still.parts[3]!.note], ['waiting', true, 'waiting', 'The older InFlite isn’t answering. This carries on when it does.'], JSON.stringify([half, still])); assert.ok(g.asked.length - n < 20, 'and it isn’t asked over and over'); assert.equal((await here(tom, 'person')).length, 2); await same(tom, { ...his, records: (k) => k === 'people' ? his.records(k) : [], actions: () => [] }, (await Promise.all((['event', 'document', 'task'] as const).map((t) => here(tom, t)))).flat().map((i) => i.title)); assert.equal(his.actions().filter((a) => a.notify).length, 2, 'nothing’s quiet there yet');
    // (left alone, it goes on within five minutes)
    await practice('back'); await notified(tom); await start(tom); const m = await comes(tom, 'moved', 120); assert.deepEqual(counts(m).map((c) => c[1]), [2, 3, 2, 3]); await same(tom, his);
  } finally { await practice('back'); }
});
test('a whole diary moves, both sides counted, and nothing’s told twice', { timeout: 300_000 }, async () => {
  there = pretend(state(), 'maya'); const rang = there.actions().filter((a) => a.status === 'open' && a.notify).length; d = await device(b, s); await join(d, await s.invite(), 'Maya');
  // (it begins by itself. Its reminders wait until something here can ring instead)
  const waits = await comes(d, 'waiting', 120); assert.equal(reminders(waits).needs, 'notify'); assert.ok(there.actions().some((a) => a.notify), 'and they still ring there'); await notified(d); await start(d);
  const m = await comes(d, 'moved', 120); assert.deepEqual(counts(m), [['People', 40, 40], ['Calendar', 260, 260], ['Notes', 180, 180], ['Reminders', 519, 519]]); assert.equal(m.canGoBack, true); assert.deepEqual(m.left, ['5 links from your notes to other things in the older InFlite, like chats and rides', 'One link from your reminders to other things in the older InFlite, like chats and rides']);
  await same(d, there); await once(d, there, rang); assert.equal(there.rides(), 'quiet'); assert.equal(await d.page.evaluate(async () => (await hands.data.call('rules.list')).rules.find((r) => r.id === 'ride-weather')!.mode), 'suggest');
  const note = (await named(d, 'document', 'Everything about the kitchen'))!, rent = (await named(d, 'task', 'Pay the rent'))!, card = (await named(d, 'task', 'Buy a birthday card'))!, ivy = (await named(d, 'document', 'Ivy’s visit'))!; assert.ok(note.data.body!.length > 30_000); assert.deepEqual([rent.data.repeat!.every, new Date(rent.data.due!).getTime()], ['month', there.actions().find((a) => a.title === 'Pay the rent')!.dueAt]); assert.match(card.data.due!, /^\d{4}-\d\d-\d\d$/, 'a day with no time still has none'); assert.ok(ivy.links.length >= 3, 'and what’s linked still is');
  assert.deepEqual(d.errors, []);
});
test('calendars from elsewhere: a file’s is theirs here, a followed one is read from its own address, and one that can’t be still arrives', { timeout: 120_000 }, async () => {
  assert.deepEqual(await imported(d), IMPORTED); const cal = await until('the calendars settle', async () => { const p = (await move(d))!.parts.find((x) => x.id === 'gen1-calendar')!; return p.needs === 'calendars' && p; }, 90); assert.match(cal.note!, /^“Club fixtures” couldn’t be read directly\. It still arrives through the older InFlite\./);
  const links = await d.page.evaluate(async () => (await hands.data.call('connections.list')).connections.filter((c) => c.id.startsWith('calendar-link~')).map((c) => [c.name, c.state])); assert.deepEqual(links.map((x) => x.join()).sort(), ['Bank holidays in Scotland,on', 'Bank holidays,on']);
  await until('each holiday is there once for each calendar', async () => { const all = (await here(d, 'event')).filter((e) => e.title === 'Christmas Day' && e.readonly); return new Set(all.map((e) => e.source)).size === 2 && all.every((e) => e.source.startsWith('calendar-link~')); }, 60); assert.ok((await here(d, 'event')).some((e) => e.title === 'The final' && e.source === 'gen1-calendar'));
  // (the lines that say the older copies went offer no way back: it would be a second one here, and a new one there)
  const lines = await d.page.evaluate(async () => { const all: { say: string; undo: string; reason?: string }[] = []; for (let cursor: string | undefined; ;) { const r = await hands.data.call('journal.list', { query: { limit: 100, ...cursor ? { cursor } : {} } }); all.push(...r.entries); if (!r.next) return all.filter((e) => e.say === 'Removed “Christmas Day”'); cursor = r.next; } });
  assert.ok(lines.length >= 2); assert.ok(lines.every((e) => e.undo === 'cannot' && /^It came from a calendar you follow .*, and can’t be put back from here\.$/.test(e.reason ?? '')), JSON.stringify(lines)); assert.ok(!there.records('calendar').some((r) => r.title === 'Christmas Day'));
});
// (it's read again when somebody's here, looked at once in a minute, and this asks for that twice: 116 s when all's well, so two minutes was too near)
test('what a phone that was asleep did there arrives, once, and what’s changed here stays here', { timeout: 240_000 }, async () => {
  const mine = await named(d, 'document', 'Everything about the kitchen'); await change(d, mine!, { title: 'The new kitchen' }); await practice('late'); await later(d, s); await until('the note', () => named(d, 'document', 'Written on the train')); await until('the reminder', () => named(d, 'task', 'Charge the lights')); await until('the event', () => named(d, 'event', 'Coffee with Noor')); assert.ok((await named(d, 'person', 'Rowan Ash')) && there.records('notes').some((n) => n.title === 'Everything about the kitchen'), 'and nothing went back there');
  await until('the reminder rings here alone', async () => !there.actions().some((a) => a.status === 'open' && a.notify)); const m = (await move(d))!; assert.ok(m.parts.reduce((n, p) => n + p.late, 0) >= 3); assert.ok(await named(d, 'event', 'Fireworks'), 'one that’s missing there isn’t believed until it’s been missing an hour');
  // (and an hour later it is)
  await (await s.db('live')).prepare("UPDATE moves SET was = json_replace(was, '$.missing', (SELECT json_group_object(key, value - 3600001) FROM json_each(was, '$.missing'))) WHERE json_type(was, '$.missing') = 'object'").run(); await later(d, s); await until('it’s gone', async () => !await named(d, 'event', 'Fireworks')); await same(d, there, ['The new kitchen', 'Everything about the kitchen']);
});
test('a note sealed here afterwards is gone from there', { timeout: 90_000 }, async () => {
  const key = (await named(d, 'document', 'Where the spare key is'))!; assert.ok(there.records('notes').some((n) => n.title === key.title)); await seal(d, key); await until('it’s gone there', async () => !there.records('notes').some((n) => n.title === key.title)); assert.ok(!JSON.stringify(there.records('notes')).includes('Under the third pot'));
});
test('going back, and moving again, with everything there once each time', { timeout: 300_000 }, async () => {
  const rings = () => there.actions().filter((a) => a.status === 'open' && a.notify).length, late = (await here(d, 'task')).filter((t) => t.data.alert && !t.data.done && Date.parse(t.data.alert) > Date.now()).length; await change(d, (await named(d, 'document', 'Gift ideas'))!, { title: 'Gift ideas for Tom' });
  // (it's a while since they came in, so it's only for someone who shows that it's them: `back` does, when it's asked)
  await (await s.db('identity')).prepare('UPDATE sessions SET proved = 0').run(); await assert.rejects(d.page.evaluate(() => hands.data.call('moves.back', { params: { id: 'diary' } })), /Confirm it’s you/); assert.equal((await move(d))!.state, 'moved'); await back(d);
  await until('it’s back', async () => (await move(d))?.state === 'offered', 120); await until('it has what was changed here', async () => there.records('notes').some((n) => n.title === 'Gift ideas for Tom')); await until('it rings again there', async () => rings() === late); assert.equal(there.rides(), 'suggest'); assert.deepEqual(await imported(d), IMPORTED, 'what came from a file is still theirs here, and isn’t here twice');
  await same(d, there); await start(d); const m = await comes(d, 'moved', 120), n = there.actions().length - 1, notes = there.records('notes').length; assert.deepEqual(counts(m), [['People', 40, 40], ['Calendar', 260, 260], ['Notes', notes, notes], ['Reminders', n, n]]); await same(d, there); assert.deepEqual(await imported(d), IMPORTED); await until('it’s quiet there', async () => rings() === 0); assert.deepEqual(d.errors, []);
});
test('each way it can go wrong while something moves, and nothing’s lost, doubled or taken away', { timeout: 280_000 }, async () => {
  const his = pretend(state(), 'tom'), was = JSON.stringify([his.records('notes'), his.records('people'), his.records('calendar')].map((x) => x.map((r) => r.title).sort())), away = async () => { await back(tom); await until('it’s back', async () => (await move(tom))!.state === 'offered'); };
  // (his reminders move only once something here can ring, whatever became of the first test)
  await notified(tom); try {
    for (const as of ['429', '409', 'half', 'lost', 'change', 'short', '401']) {
      await away(); await practice('stop', { as, after: 6, times: as === 'change' ? 3 : 8 }); await start(tom); await wait(2500); await practice('back'); if ((await move(tom))!.state !== 'moved') await start(tom); await comes(tom, 'moved', 90).catch((e: Error) => { throw new Error(`${as}: ${e.message}`); }); await same(tom, his);
    }
    // (saying there's nothing, where there was something, isn't believed: it asks)
    await away(); await practice('stop', { as: 'empty', after: 0 }); await start(tom); const m = await comes(tom, 'stuck', 60); assert.ok(m.parts.some((p) => p.needs === 'answer'), JSON.stringify(m)); assert.deepEqual([(await here(tom, 'person')).length, (await here(tom, 'document')).length], [2, 2]); await practice('back'); await start(tom); await comes(tom, 'moved', 90); await same(tom, his);
    assert.equal(JSON.stringify([his.records('notes'), his.records('people'), his.records('calendar')].map((x) => x.map((r) => r.title).sort())), was);
  } finally { await practice('back'); await tom.close(); }
});
test('someone who has disconnected Notes and paused People keeps it that way', { timeout: 200_000 }, async () => {
  const ada = await device(b, s), hers = pretend(state(), 'ada'); try {
    await join(ada, await s.invite(), 'Ada'); await notified(ada); await comes(ada, 'moved'); await back(ada); await until('it’s back', async () => (await move(ada))!.state === 'offered'); await ada.page.evaluate(async () => { await hands.data.call('connections.end', { params: { id: 'gen1-notes' } } as never); await hands.data.call('connections.set', { params: { id: 'gen1-people' }, body: { paused: true } }); });
    await start(ada); await until('the rest is here', async () => (await move(ada))!.parts.filter((p) => p.id === 'gen1-calendar' || p.id === 'gen1-reminders').every((p) => p.state === 'moved'), 90); await wait(1500);
    const m = (await move(ada))!, at = (id: string) => m.parts.find((p) => p.id === id)!; assert.equal(at('gen1-people').needs, 'resume', JSON.stringify(m)); assert.equal((await here(ada, 'document')).length, 0, 'nothing of Notes came'); assert.equal(hers.records('notes').length, 4);
    await ada.page.evaluate(async () => { await hands.data.call('connections.set', { params: { id: 'gen1-people' }, body: { paused: false } }); }); await start(ada); await until('and People, once it’s started again', async () => (await move(ada))!.parts.find((p) => p.id === 'gen1-people')!.state === 'moved', 90); assert.equal((await here(ada, 'person')).length, 3);
    // (as docs/staging.md has it done, word for word: she goes at once, and whoever is next to join as her has her things)
    assert.deepEqual(await ada.page.evaluate(async () => (await fetch('/v2/me', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sure: 'delete my account', now: true }) })).json()), { ok: true, leaves: null }); await until('her name is free', async () => !(await practice('back')).people.ada);
    const next = await device(b, s); try { await join(next, await s.invite(), 'Ada'); await until('her things are the new Ada’s', async () => (await here(next, 'person')).length === 3); } finally { await next.close(); }
  } finally { await ada.close(); }
});
test('nothing was asked of it that the older one would have refused', () => { assert.deepEqual(Object.keys(g.noted()).filter((k) => /broke at|another GEN2_KEY|organise|system\/|rules/.test(k)), []); });
