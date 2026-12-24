// The emails InFlite sends about someone's account: what each says, where its links lead, and what's said when one can't go.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Refused, routes, type BodyOf } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { linkTo, posted } from '../src/notices.ts'; import { world } from './fakes.ts';

type Letter = BodyOf<'mail.notice'>; const HOME = 'https://2-next.inflite.ai', itself = testActor({ account: 'acc_ada', via: 'system' }), KINDS = routes['mail.notice'].body.shape.kind.options;
const stage = () => { const w = world({ ORIGIN: HOME, MAIL_DOMAIN: 'home-next.inflite.ai' }); return { ...w, async letter(kind: Letter['kind'], values: Letter['values'] = {}, to = 'ada@home.example') { await w.t.ok(itself, 'mail.notice', { body: { to, kind, values } }); return w.sent.at(-1)!; } }; };
/** What a person would read of its HTML, and where it would take them. */
const read = (html: string) => html.replace(/<(style|title)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' '), links = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
const no = async (p: Promise<unknown>) => { try { await p; } catch (e) { assert.ok(e instanceof Refused, String(e)); return e; } assert.fail('it went'); };
const quietly = async <T>(f: (said: string[]) => Promise<T>) => { const was = console.error, said: string[] = []; console.error = (s: string) => { said.push(s); }; try { return await f(said); } finally { console.error = was; } };

// (what one is no use without)
const STOP = 'bk_abcd1234.stopstop', NEEDS: Record<string, Record<string, string>> = { 'email-code': { code: '204816' }, 'back-code': { code: '204816' }, 'back-link': { code: 'bk_abcd1234.letmein99', stop: STOP }, 'back-made': { stop: STOP } };
test('every kind there is can be sent with nothing filled in but a code, says so in both forms, and goes from InFlite', async () => {
  const s = stage();
  for (const kind of KINDS) {
    const m = await s.letter(kind, NEEDS[kind] ?? {}); assert.deepEqual(m.from, { email: 'noreply@home-next.inflite.ai', name: 'InFlite' }); assert.equal(m.to as unknown, 'ada@home.example'); assert.ok(m.subject.length > 10 && m.subject.length < 80, m.subject);
    assert.doesNotMatch(m.subject + m.text + read(m.html), /undefined|null|NaN|Invalid|[{}$]/, kind);
    // (the same words in each, so that whichever is shown says all of it)
    const seen = read(m.html); for (const line of m.text.split('\n').filter((l) => l && !l.startsWith('https://'))) assert.ok(seen.includes(line.replace(/:$/, '').replace(/\s+/g, ' ')), `${kind}: ${line}`);
    // (nothing to fetch, so nobody's told it was opened)
    assert.doesNotMatch(m.html, /<img|url\(|@import|<link|<script|src=/i); for (const l of links(m.html)) { assert.ok(l!.startsWith(`${HOME}/`), l); assert.ok(m.text.includes(l!), 'and it’s in the plain one'); }
  }
});
test('a code is in the subject and stands by itself, and somebody else’s address is told only that it’s taken', async () => {
  const s = stage(), m = await s.letter('email-code', { code: '204816' }); assert.equal(m.subject, 'Your InFlite code is 204816'); assert.match(m.text, /^204816$/m); assert.match(m.text, /30 minutes/); assert.match(m.html, />204816</); assert.deepEqual(links(m.html), []);
  const t = await s.letter('email-code', { taken: 'yes', code: '204816' }); assert.match(t.text, /already on another InFlite account/); assert.doesNotMatch(t.subject + t.text + t.html, /204816/);
  // (a letter with a code that isn't one is no use to anyone)
  for (const code of [undefined, '', '12345', 'abcdef']) assert.deepEqual((await no(posted(s.env, { to: 'ada@home.example', kind: 'email-code', values: code === undefined ? {} : { code } }))).code, 'bad_request'); assert.equal(s.sent.length, 2);
});
test('the old address gets a way back that works once, after the # where no log keeps it, and hears of it even without one', async () => {
  const s = stage(), m = await s.letter('email-changed', { code: 'Qw3-rt_y9.b4', to: 'tom@elsewhere.example' }); assert.deepEqual(links(m.html), [`${HOME}/undo#Qw3-rt_y9.b4`]); assert.match(m.text, /seven days/); assert.doesNotMatch(m.text + m.html, /elsewhere/, 'where it goes now isn’t this address’s to know');
  for (const code of ['x"><b>', '/../..', 'a b c d e f']) { const x = await s.letter('email-changed', { code }); assert.deepEqual(links(x.html), [`${HOME}/settings/access`]); assert.ok(!x.html.includes(code)); }
});
test('the day an account goes is the day where they are', async () => {
  const s = stage(), at = '2027-01-05T00:30:00.000Z'; for (const kind of ['leaving', 'leaving-soon'] as const) {
    assert.equal((await s.letter(kind, { leaves: at, zone: 'Europe/London' })).subject, 'Your InFlite account will be deleted on Tuesday 5 January'); assert.equal((await s.letter(kind, { leaves: at, zone: 'America/New_York' })).subject, 'Your InFlite account will be deleted on Monday 4 January');
    assert.equal((await s.letter(kind, { leaves: at, zone: 'Nowhere/AtAll' })).subject, 'Your InFlite account will be deleted on Tuesday 5 January'); const m = await s.letter(kind, { leaves: 'soon' }); assert.equal(m.subject, 'Your InFlite account is going to be deleted'); assert.match(m.text, /will be deleted too, for good|gone for good/); assert.match(m.text, /keep it/); assert.deepEqual(links(m.html), [`${HOME}/`]);
    // (as live passes on what their devices were told)
    const t = await s.letter(kind, { title: 'Your account will be deleted on 5 January', body: 'You asked for it to be deleted.' }); assert.equal(t.subject, 'Your account will be deleted on 5 January'); assert.match(t.text, /You asked for it to be deleted\.[\s\S]*keep it/);
  }
});
test('a safety note is said as their devices would have said it, and leads only to the two pages that help', async () => {
  const s = stage(), m = await s.letter('security', { title: 'A passkey was added', body: 'If that wasn’t you, open this and choose This wasn’t me.', url: '/settings/access' }); assert.equal(m.subject, 'A passkey was added'); assert.match(m.text, /, open InFlite and choose This wasn’t me/); assert.deepEqual(links(m.html), [`${HOME}/settings/access`]);
  assert.deepEqual(links((await s.letter('security', { title: 'Maya has a new key', url: '/settings/recovery' })).html), [`${HOME}/settings/recovery`]);
  for (const url of ['https://bad.example/', '//bad.example', '/\\bad.example', 'javascript:alert(1)', '/settings/access?next=//bad.example', '__proto__', 'constructor']) assert.deepEqual(links((await s.letter('security', { title: 'Hello', url })).html), [`${HOME}/settings/access`], url);
  assert.deepEqual(links((await s.letter('running', { title: 'Several things are failing', body: '6 of them.', url: 'https://bad.example/' })).html), [`${HOME}/settings/running`]);
});
test('what someone called themselves can’t be a link, a tag, a header, or a whole letter', async () => {
  const s = stage(), m = await s.letter('security', { title: 'Tom <img src=x> & "co"\r\nBcc: maya@home.example', body: `Go to https://bad.example/x or www.bad.example or bad.example/y now. \u202egnp.exe ${'word '.repeat(300)}` });
  assert.doesNotMatch(m.subject, /[\r\n]/); assert.ok(m.html.includes('Tom &lt;img src=x&gt; &amp; &quot;co&quot;')); assert.doesNotMatch(m.html, /<img/); assert.doesNotMatch(m.text + m.html, /https?:\/\/bad|www\.|bad\.example|\u202e/); assert.match(m.text, /\(a link\)/);
  const body = m.text.split('\n').find((l) => l.startsWith('Go to'))!; assert.ok(body.length <= 210, String(body.length)); assert.match(body, /word…$/); assert.doesNotMatch((await s.letter('security', { title: '😀'.repeat(150) })).subject, /[\ud800-\udbff](?![\udc00-\udfff])/, 'and it’s never cut through a letter');
});
test('an address in somebody’s words isn’t one a mail app would make a link of, whichever full stop it’s written with', async () => {
  const s = stage(), m = await s.letter('security', { title: 'bad。example has a new key', body: 'Open this, or go to bad．example, bad｡example or tom@bad.example.' }); assert.doesNotMatch(m.text + m.html.replace(/<title>.*?<\/title>/, ''), /bad[.。．｡]example/); assert.match(m.text, /^Open InFlite, or go to bad/m);
});
test('a link in one leads to InFlite, wherever this InFlite is, and to nowhere else', () => {
  assert.equal(linkTo({ ORIGIN: HOME }, '/undo#a'), `${HOME}/undo#a`); assert.equal(linkTo({}, '/'), 'https://2.inflite.ai/'); for (const p of ['//bad.example/x', '/\\bad.example', 'https://bad.example/', 'javascript:alert(1)']) assert.equal(linkTo({ ORIGIN: HOME }, p), `${HOME}/`, p);
});
test('it leads to the address InFlite is at when it’s sent, when that’s one of InFlite’s own', async () => {
  const both = { ORIGIN: 'https://2.inflite.ai', ORIGINS: 'https://2.inflite.ai,https://inflite.ai' }; for (const [origin, is] of [['https://inflite.ai', 'https://inflite.ai'], ['https://2.inflite.ai', 'https://2.inflite.ai'], ['', 'https://2.inflite.ai'], ['https://weather.inflite.ai', 'https://2.inflite.ai'], ['https://bad.example', 'https://2.inflite.ai'], ['https://inflite.ai.bad.example', 'https://2.inflite.ai']] as const) {
    const w = world({ ...both, MAIL_DOMAIN: 'inflite.ai' }); await w.t.ok(itself, 'mail.notice', { body: { to: 'ada@home.example', kind: 'leaving', values: { leaves: '2027-02-01T09:00:00Z' } }, origin }); const all = JSON.stringify(w.sent); assert.ok(all.includes(`${is}/`), origin); for (const x of [...all.matchAll(/https:\/\/[\w.]+/g)]) assert.equal(x[0], is, origin); }
});
test('it goes to one address, and only InFlite itself may ask', async () => {
  const s = stage(); for (const to of ['', 'ada', 'ada@home.example, tom@home.example', 'ada@home.example\r\nBcc: tom@home.example', 'Ada <ada@home.example>', 'ada@home', '@home.example']) assert.equal((await no(posted(s.env, { to, kind: 'left', values: {} }))).code, 'bad_request', to); assert.equal(s.sent.length, 0);
  for (const a of [s.ada, null]) { const r = await s.t.call(a, 'mail.notice', { body: { to: 'ada@home.example', kind: 'left' } }); assert.ok(!r.ok); } assert.equal(s.sent.length, 0);
  await s.t.ok(itself, 'mail.notice', { body: { to: 'ada@home.example', kind: 'left' }, key: 'left-1' }); await s.t.ok(itself, 'mail.notice', { body: { to: 'ada@home.example', kind: 'left' }, key: 'left-1' }); assert.equal(s.sent.length, 1, 'asked twice with one key, it goes once');
});
test('one that can’t go says which it is: not set up, an address that can’t be reached, too many, or just now', async () => {
  const s = stage(), fails = (code?: string) => { s.mood.send = () => { tries++; throw Object.assign(new Error('to ada@home.example'), code ? { code } : {}); }; }, go = () => no(posted(s.env, { to: 'ada@home.example', kind: 'left', values: {} }, { waits: [1, 1] })); let tries = 0;
  await quietly(async (said) => {
    for (const [code, as, times] of [['E_SENDER_NOT_VERIFIED', 'source_down', 1], ['E_SENDER_DOMAIN_NOT_AVAILABLE', 'source_down', 1], ['E_EMAIL_SENDING_NOT_READY', 'source_down', 1], ['E_RECIPIENT_SUPPRESSED', 'cannot', 1], ['E_DELIVERY_FAILED', 'cannot', 1], ['E_DAILY_LIMIT_EXCEEDED', 'slow_down', 1], ['E_RATE_LIMIT_EXCEEDED', 'slow_down', 3], ['E_INTERNAL_SERVER_ERROR', 'busy', 3], [undefined, 'busy', 3]] as const) { tries = 0; fails(code); const e = await go(); assert.equal(e.code, as, code); assert.equal(tries, times, code); assert.match(e.message, /^[A-Z].*\.$/); }
    assert.equal(said.length, 9); for (const x of said) { assert.match(x, /"where":"notice:left"/); assert.doesNotMatch(x, /home\.example/, 'and the log never says whose'); }
  });
  const none = { ...s.env, EMAIL: undefined as never }; await quietly(async () => assert.equal((await no(posted(none, { to: 'ada@home.example', kind: 'left', values: {} }))).code, 'source_down'));
});
test('a moment’s trouble is got over, and one that never answers is given up on', async () => {
  const s = stage(); let n = 0; s.mood.send = () => { if (++n < 3) throw new Error('once'); }; await posted(s.env, { to: 'ada@home.example', kind: 'left', values: {} }, { waits: [1, 1] }); assert.equal(s.sent.length, 1);
  s.mood.send = () => new Promise(() => {}); await quietly(async () => assert.equal((await no(posted(s.env, { to: 'ada@home.example', kind: 'left', values: {} }, { waits: [1], most: 5 }))).code, 'busy'));
});
test('a way back in: held or not, with what stops it, and only the one it’s for has the way in', async () => {
  const s = stage(), v = { stop: STOP, ready: '2026-06-12T13:02:00Z', expires: '2026-06-13T13:02:00Z', zone: 'Europe/London' }, link = await s.letter('back-link', { ...v, ...NEEDS['back-link'], held: 'yes' }); assert.match(link.text, /starts working on Friday at 14:02, and works once, until Saturday at 14:02/); assert.deepEqual(links(link.html), [`${HOME}/welcome/back#bk_abcd1234.letmein99`, `${HOME}/welcome/stop#${STOP}`]);
  const made = await s.letter('back-made', { ...v, held: 'yes', code: 'bk_abcd1234.letmein99' }); assert.match(made.text, /starts working on Friday at 14:02/); assert.deepEqual(links(made.html), [`${HOME}/welcome/stop#${STOP}`]); assert.doesNotMatch(made.text + made.html, /letmein99/); assert.match((await s.letter('back-code', { code: '204816' })).text, /^204816$/m);
  for (const [kind, bad] of [['back-code', { code: '12' }], ['back-link', { stop: STOP }], ['back-link', { code: 'bk_abcd1234.letmein99' }], ['back-made', { stop: 'https://evil.example' }]] as const) await assert.rejects(s.letter(kind, bad), /bad_request/, kind);
});
test('somebody wants to start the account with a new key: when they can, and what stops them', async () => {
  const s = stage(), v = { key: 'yes', stop: STOP, ready: '2026-06-12T13:02:00Z', zone: 'Europe/London' }, m = await s.letter('back-made', { ...v, held: 'yes' }); assert.equal(m.subject, 'Someone wants to start your account with a new key'); assert.match(m.text, /They can start with a new one from Friday at 14:02\./); assert.doesNotMatch(m.text, /made a way/); assert.deepEqual(links(m.html), [`${HOME}/welcome/stop#${STOP}`]); await assert.rejects(s.letter('back-made', { key: 'yes' }), /bad_request/);
});
test('removed by whoever runs InFlite, only they can keep it', async () => { const m = await stage().letter('leaving', { leaves: '2026-06-12T13:02:00Z', zone: 'Europe/London', by: 'owner' }); assert.match(m.text, /will be deleted on Friday 12.June/); assert.match(m.text, /Only they can keep it/); assert.doesNotMatch(m.text, /to keep it/); });
