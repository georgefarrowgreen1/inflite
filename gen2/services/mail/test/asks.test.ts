// Asking people to something in a message: each one's own link, what they say, their calendar's answer, and what they're told when it moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FoundJob } from '@inflite/contract';
import { eml, proved, world, type World } from './fakes.ts';
import { tick } from '../src/timer.ts';
import { invite, letter, card } from '../src/look.ts';

const DAY = 864e5, soon = (ms = 40_000) => Date.now() + ms, at = (days: number, hour = 9) => { const d = new Date(Date.now() + days * DAY); d.setUTCHours(hour, 30, 0, 0); return d.toISOString(); };
const plan = (o: object = {}) => ({ item: 'itm_ride', title: 'Ride', starts: at(3), zone: 'Europe/London', place: 'The Old Mill, Marsh Lane', ask: true, ...o });
const mail = (o: object = {}) => ({ to: ['tom@reed.example'], subject: 'Saturday', text: 'Fancy a ride?\n\nIt should be dry.', ...o });
async function made(o: object = {}) { const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); const m = await w.t.ok(w.ada, 'mail.send', { body: mail({ plan: plan(), ...o }) as never }); await tick(w.env, soon()); w.jobs.length = 0; return { w, m }; }
const linkIn = (s: string) => /https:\/\/inflite\.ai\/coming#([\w.-]+?)(?:\.(?:yes|no|\d))?(?=["\s]|$)/.exec(s)![1]!, tellIn = (w: World) => w.jobs.flatMap((j) => (j as FoundJob).tell ?? []);
const anyone = null as never, why = (r: { ok: boolean }) => r.ok ? 'ok' : (r as unknown as { error: { code: string } }).error.code;

test('each person gets a message of their own, with a link that is only theirs', async () => {
  const { w, m } = await made({ to: ['tom@reed.example', 'jo@lane.example'], cc: ['eve@hill.example'], bcc: ['sam@secret.example'] }); assert.equal(w.sent.length, 4);
  assert.deepEqual(w.sent.map((s) => [s.to, s.cc, s.bcc]), ['tom@reed.example', 'jo@lane.example', 'eve@hill.example', 'sam@secret.example'].map((a) => [[a], undefined, undefined]));
  const links = w.sent.map((s) => linkIn(s.html)); assert.equal(new Set(links).size, 4); for (const [i, s] of w.sent.entries()) { assert.equal(linkIn(s.text), links[i]); for (const [k, l] of links.entries()) assert.equal(s.html.includes(l), k === i); assert.ok(s.html.includes('I’m coming') && s.html.includes('The Old Mill, Marsh Lane') && s.html.includes('Ride at ')); }
  // (nobody's told of whoever was in Bcc, by the message or by the page)
  for (const s of w.sent.slice(0, 3)) assert.ok(!JSON.stringify([s.html, s.text]).includes('sam@secret')); const seen = await w.t.ok(anyone, 'coming.look', { body: { code: links[0]! } }); assert.deepEqual([...seen.others!].sort(), ['eve@hill.example', 'jo@lane.example']); assert.equal(seen.from, 'Ada Marsh'); assert.equal(seen.state, 'open'); assert.equal(seen.answer, null);
  const ics = new TextDecoder().decode(w.sent[0]!.attachments![0]!.content); assert.match(ics, /METHOD:REQUEST/); assert.match(ics, /UID:itm_ride@inflite\.ai/); assert.match(ics, /ATTENDEE;ROLE=REQ-PARTICIPANT/); assert.ok(!ics.replace(/\r\n /g, '').includes('jo@lane'));
  const t = (await w.t.ok(w.ada, 'mail.thread', { params: { id: m.id }, query: {} as never })).messages[0]!; assert.equal(t.plan?.title, 'Ride'); assert.ok(!t.text.includes('coming#') && !t.text.includes('The Old Mill')); assert.equal(t.state, 'sent');
});
test('looking answers nothing; saying does, once, and can be changed', async () => {
  const { w } = await made(), code = linkIn(w.sent[0]!.html), asked = async () => (await w.t.ok(w.ada, 'mail.asked', { query: { item: 'itm_ride' } })).asks[0]!.guests[0]!;
  await w.t.ok(anyone, 'coming.look', { body: { code } }); assert.equal((await asked()).answer, null); assert.equal(w.jobs.length, 0);
  const said = await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', note: 'Can I\u202e bring Jo?\u0000' } }); assert.equal(said.answer, 'yes'); assert.equal((await asked()).note, 'Can I bring Jo?'); assert.match(tellIn(w)[0]!.title, /^tom@reed\.example’s coming on /); assert.equal(tellIn(w)[0]!.url, '/item/itm_ride');
  await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', note: 'Can I bring Jo?' } }); assert.equal(tellIn(w).length, 1); await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'no', note: '' } }); assert.equal(tellIn(w).length, 2); assert.equal((await asked()).answer, 'no');
  for (let i = 0; i < 28; i++) await w.t.ok(anyone, 'coming.say', { body: { code, answer: i % 2 ? 'no' : 'yes', note: '' } }); assert.equal(why(await w.t.call(anyone, 'coming.say', { body: { code, answer: 'yes', note: '' } })), 'slow_down'); assert.equal((await asked()).answer, 'no');
});
test('a link that is not quite one opens nothing, and neither does another person’s', async () => {
  const { w } = await made({ to: ['tom@reed.example', 'jo@lane.example'] }), [a, b] = w.sent.map((s) => linkIn(s.html)) as [string, string], no = async (code: string) => why(await w.t.call(anyone, 'coming.look', { body: { code } }));
  assert.equal(await no(`${a.split('.')[0]}.${b.split('.')[1]}`), 'not_found'); assert.equal(await no(`gst_aaaaaaaaaaaa.${a.split('.')[1]}`), 'not_found'); await assert.rejects(no('gst_x')); assert.equal((await w.t.ok(w.tom, 'mail.asked', { query: { item: 'itm_ride' } })).asks.length, 0);
  // (without Mail, whoever asked has nothing here to answer)
  await w.env.DB.prepare("UPDATE allowed SET mail = 0 WHERE account = 'acc_ada'").run(); assert.equal(await no(a), 'not_found');
});
test('it stops when the thing is over, and says nothing of it', async () => {
  const { w } = await made(), code = linkIn(w.sent[0]!.html); await w.env.DB.prepare('UPDATE asks SET until = 1').run();
  assert.deepEqual(await w.t.ok(anyone, 'coming.look', { body: { code } }), { state: 'over', from: '', answer: null, note: '' }); assert.equal((await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', note: '' } })).state, 'over'); assert.equal(w.jobs.length, 0);
  await tick(w.env, Math.ceil(Date.now() / DAY + 100) * DAY); for (const t of ['asks', 'guests', 'copies']) assert.equal(await w.env.DB.prepare(`SELECT count(*) n FROM ${t}`).first('n'), 0, t);
});
test('times to pick from: one is picked, and goes in the day of whoever asked', async () => {
  const times = [{ starts: at(4) }, { starts: at(2), ends: at(2, 10) }], { w } = await made({ plan: plan({ item: undefined, starts: undefined, times }) }), code = linkIn(w.sent[0]!.html), seen = await w.t.ok(anyone, 'coming.look', { body: { code } });
  assert.deepEqual(seen.times!.map((t) => t.starts), [at(2), at(4)]); assert.equal(w.sent[0]!.attachments, undefined); assert.ok(w.sent[0]!.html.includes(`${code}.1`) && w.sent[0]!.html.includes('None of these'));
  assert.equal(why(await w.t.call(anyone, 'coming.say', { body: { code, answer: 'yes', starts: at(3), note: '' } })), 'bad_request'); await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', starts: at(2), note: '' } });
  const j = w.jobs[0] as FoundJob; assert.equal(j.items[0]!.starts, at(2)); assert.match(j.items[0]!.ref, /^ask:ask_/); assert.equal((j.items[0]!.data as { asked?: boolean }).asked, true); const a = (await w.t.ok(w.ada, 'mail.asked', { query: { item: j.items[0]!.ref } })).asks[0]!; assert.equal(a.starts, at(2)); assert.equal(a.ref, j.items[0]!.ref);
  assert.equal(why(await w.t.call(w.ada, 'mail.send', { body: mail({ to: ['a@b.example', 'c@d.example'], plan: plan({ starts: undefined, times }) }) as never })), 'cannot');
});
test('it moves, comes back or is called off, and everyone asked is told in the same conversation', async () => {
  const { w } = await made({ to: ['tom@reed.example', 'jo@lane.example'] }), code = linkIn(w.sent[0]!.html), sys = { ...w.ada, via: 'system' as const }, now = (o: object = {}) => ({ id: 'itm_ride', gone: false, title: 'Ride', starts: at(3), ends: at(3, 10), zone: 'Europe/London', place: 'The Old Mill, Marsh Lane', ...o }), tell = async (o: object = {}) => { await w.t.ok(sys, 'mail.moved', { body: { items: [now(o)] } }); await tick(w.env, soon()); };
  await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', note: 'Lovely' } }); await tell(); assert.equal(w.sent.length, 2);
  await tell({ starts: at(4), ends: at(4, 10) }); assert.equal(w.sent.length, 4); const m = w.sent[2]!; assert.match(m.subject, /^Moved: Ride, /); assert.deepEqual(m.to, ['tom@reed.example']); assert.equal(linkIn(m.html), code); assert.ok(m.headers!['In-Reply-To']); assert.match(new TextDecoder().decode(m.attachments![0]!.content), /SEQUENCE:1/);
  assert.equal((await w.t.ok(anyone, 'coming.look', { body: { code } })).answer, null); await tell({ starts: at(4), ends: at(4, 10) }); assert.equal(w.sent.length, 4);
  await tell({ starts: at(4), ends: at(4, 10), gone: true }); assert.equal(w.sent.length, 6); assert.match(w.sent[4]!.subject, /^Called off: Ride/); assert.match(new TextDecoder().decode(w.sent[4]!.attachments![0]!.content), /METHOD:CANCEL/); assert.ok(!w.sent[4]!.html.includes('coming#')); assert.equal((await w.t.ok(anyone, 'coming.say', { body: { code, answer: 'yes', note: '' } })).state, 'off');
  await tell({ starts: at(4), ends: at(4, 10) }); assert.match(w.sent[6]!.subject, /^Back on: Ride/); assert.equal(await w.env.DB.prepare('SELECT count(DISTINCT thread) n FROM messages').first('n'), 1);
});
test('an answer from their own calendar counts, when it is proved to be theirs', async () => {
  const { w } = await made(), ics = (part: string, who = 'tom@reed.example') => `BEGIN:VCALENDAR\nMETHOD:REPLY\nBEGIN:VEVENT\nUID:itm_ride@inflite.ai\nATTENDEE;CN="Tom: Reed";PARTSTAT=${part}:mailto:${who}\nEND:VEVENT\nEND:VCALENDAR`, from = (domain: string, body: string, o: object = {}) => eml({ From: `Tom Reed <tom@${domain}>`, Subject: 'Accepted', 'Authentication-Results': proved(domain), 'Content-Type': 'text/calendar; method=REPLY; charset=utf-8', body, ...o });
  const said = async () => (await w.t.ok(w.ada, 'mail.asked', { query: { item: 'itm_ride' } })).asks[0]!.guests[0]!;
  await w.deliver(from('reed.example', ics('ACCEPTED'), { 'Authentication-Results': null }), 'ada@inflite.ai', 'tom@reed.example'); assert.equal((await said()).answer, null); await w.deliver(from('other.example', ics('ACCEPTED')), 'ada@inflite.ai', 'tom@other.example'); assert.equal((await said()).answer, null);
  await w.deliver(from('reed.example', ics('TENTATIVE')), 'ada@inflite.ai', 'tom@reed.example'); assert.equal((await said()).answer, null); w.jobs.length = 0;
  await w.deliver(from('reed.example', ics('ACCEPTED')), 'ada@inflite.ai', 'tom@reed.example'); assert.deepEqual([(await said()).answer, (await said()).by], ['yes', 'calendar']); assert.equal(tellIn(w).length, 1); assert.match(tellIn(w)[0]!.title, /coming on/);
});
test('one that cannot be reached is said, and the rest still go; a busy minute sends nobody two', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); let n = 0; w.mood.send = () => { if (++n === 2) throw Object.assign(new Error('x'), { code: 'E_RECIPIENT_NOT_ALLOWED' }); if (n === 3) throw Object.assign(new Error('x'), { code: 'E_RATE_LIMIT_EXCEEDED' }); };
  await w.t.ok(w.ada, 'mail.send', { body: mail({ to: ['a@b.example', 'c@d.example', 'e@f.example'], plan: plan({ place: undefined }) }) as never }); await tick(w.env, soon()); assert.equal(w.sent.length, 1); await tick(w.env, soon(5 * 60_000)); assert.deepEqual(w.sent.map((s) => s.to![0]), ['a@b.example', 'e@f.example']); assert.match(tellIn(w).at(-1)!.title, /reach c@d\.example/);
  assert.deepEqual((await w.t.ok(w.ada, 'mail.asked', { query: { item: 'itm_ride' } })).asks[0]!.guests.map((g) => [g.address, g.reached]), [['a@b.example', true], ['c@d.example', false], ['e@f.example', true]]);
});
test('through a connected mailbox, a copy at a time', async () => {
  const w = world(); await w.t.ok({ ...w.ada, via: 'connector' as const }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@marsh.example', name: 'Ada M', state: 'on', host: 'imap.marsh.example' } });
  const m = await w.t.ok(w.ada, 'mail.send', { body: mail({ from: 'ada@marsh.example', to: ['tom@reed.example', 'jo@lane.example'], plan: plan() }) as never }); await tick(w.env, soon()); const c = { ...w.ada, via: 'connector' as const }, a = await w.t.raw(c, 'mail.out', { params: { id: m.id } }), one = await a.text(), copy = a.headers.get('x-copy')!;
  assert.equal(a.headers.get('x-more'), '1'); assert.match(one, /^To: tom@reed\.example/m); assert.doesNotMatch(one, /jo@lane\.example>/); assert.match(one, /Content-Type: text\/calendar; charset=utf-8; method=REQUEST/); const b = await w.t.raw(c, 'mail.out', { params: { id: m.id }, query: { copy } }), two = await b.text(); assert.equal(b.headers.get('x-more'), null); assert.match(two, /^To: jo@lane\.example/m);
  const id = (s: string) => /^Message-ID: (.+)$/im.exec(s)![1]; assert.equal(id(one), id(two)); await w.t.ok({ ...w.ada, via: 'system' as const }, 'mail.sent', { params: { id: m.id }, body: { ok: true } }); assert.deepEqual((await w.t.ok(w.ada, 'mail.asked', { query: { item: 'itm_ride' } })).asks[0]!.guests.map((g) => g.reached), [true, true]);
});
test('taken back before it goes, nobody is asked anything; a plan is kept in a draft', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); const m = await w.t.ok(w.ada, 'mail.send', { body: mail({ plan: plan() }) as never }); await w.t.ok(w.ada, 'mail.unsend', { params: { id: m.id } }); await tick(w.env, soon()); assert.equal(w.sent.length, 0); assert.equal(await w.env.DB.prepare('SELECT count(*) n FROM asks').first('n'), 0);
  assert.equal((await w.t.ok(w.ada, 'mail.thread', { params: { id: m.id }, query: {} as never })).messages[0]!.plan?.place, 'The Old Mill, Marsh Lane');
});
test('not asked: the card and a calendar file, one message to all, and nothing kept', async () => {
  const { w } = await made({ to: ['tom@reed.example', 'jo@lane.example'], plan: plan({ ask: false }) }); assert.equal(w.sent.length, 1); assert.ok(w.sent[0]!.html.includes('Ride at') && !w.sent[0]!.html.includes('coming#')); assert.match(new TextDecoder().decode(w.sent[0]!.attachments![0]!.content), /METHOD:PUBLISH/); assert.equal(await w.env.DB.prepare('SELECT count(*) n FROM asks').first('n'), 0);
});
test('words cannot be made to look like a card, a line of a calendar or a tag', () => {
  const x = card({ title: '<script>x</script>', place: '"><img src=x>', starts: Date.now(), zone: 'Europe/London', link: 'https://inflite.ai/coming#a' }); assert.doesNotMatch(x.html, /<script|<img/);
  const i = invite({ uid: 'a@b', title: 'Ride\r\nATTENDEE:mailto:x@y.example; and, more', place: 'é'.repeat(200), seq: 0, now: 0, method: 'REQUEST', starts: 1e12, zone: 'Europe/London', from: { name: 'Ada "A"\r\nX:1', address: 'ada@b.example' }, to: { name: '', address: 'c@d.example' } }); assert.equal(i.split('\r\n').filter((l) => /^(ATTENDEE|X)/.test(l)).length, 1); assert.ok(i.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  const l = letter({ text: 'Hello\n\nAda Marsh\nMarsh & Co', signature: 'Ada Marsh\nMarsh & Co' }); assert.equal(l.html.split('Ada Marsh').length, 2); assert.equal(l.text, 'Hello\n\nAda Marsh\nMarsh & Co'); assert.doesNotMatch(l.html, /Sent with|<img|background:/);
});
