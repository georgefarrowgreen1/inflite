// What an assistant may see, in words, and what comes of each tick: ../src/parts/reach-said.ts and add-to.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { indirect, scopes, type Area, type Reach, type Scope } from '@inflite/contract'; import { along, areas } from '@inflite/client/scopes.ts';
import { toClaude } from '../src/parts/add-to.ts';
import { barredSaid, betweenSaid, connectedSaid, pausedAt, whyPaused } from '../src/parts/paused-said.ts';
import { answeredSaid, moreSaid, MAIL_ASKS, acting, actsIn, byNow, called, came, cameSaid, chatIn, changes, elsewhere, enough, lasting, lessOf, newest, offered, said, seesOnly, spaced, standing, start, ticked, unchecked, whoseIn } from '../src/parts/reach-said.ts';

const now = Date.parse('2026-12-26T14:05:00Z'), iso = (ms: number) => new Date(now + ms).toISOString(), DAY = 864e5, ALL = Object.keys(scopes) as Scope[], USUAL = indirect(ALL);
const HOME = { id: 'spc_home', name: 'Home' }, CLUB = { id: 'spc_club', name: 'Sunday club' }, both = [HOME, CLUB], at = { now, zone: 'Europe/London' };
const reach = (x: Partial<Reach> = {}): Reach => ({ ...start(USUAL, true, now), ...x });

test('the button opens Claude’s own page with InFlite’s name and address in it', () => {
  const u = new URL(toClaude('https://inflite.ai')); assert.ok(toClaude('https://inflite.ai').endsWith('connectorUrl=https%3A%2F%2Finflite.ai%2Fmcp')); assert.equal(u.origin + u.pathname, 'https://claude.ai/customize/connectors');
  assert.deepEqual(Object.fromEntries(u.searchParams), { modal: 'add-custom-connector', connectorName: 'InFlite', connectorUrl: 'https://inflite.ai/mcp' });
});
test('it starts with no Mail, no Money and nothing shared, asking first; and for a month when nobody can say who made it', () => {
  const s = start(USUAL, true, now); assert.deepEqual(new Set(s.scopes), new Set(['day:read', 'items:read', 'weather:read', 'notes:read', 'people:read', 'rides:read', 'plans:write'])); assert.deepEqual([s.spaces, s.acts, s.until, s.more], [[], 'ask', null, undefined]);
  assert.equal(start(USUAL, false, now).until, iso(30 * DAY)); assert.deepEqual(start(['day:read', 'mail:read'], true, now).scopes, ['day:read'], 'and never what it didn’t ask for');
});
test('nothing that changes things, or that isn’t in an area, is offered or begun with, whatever’s asked for', () => {
  assert.deepEqual(start(ALL, true, now).scopes.filter((s) => !USUAL.includes(s)), []); const asked: Scope[] = ['mail:send', 'items:write', 'rides:write', 'health:write', 'mail:read'];
  assert.deepEqual(start(asked, true, now).scopes, []); assert.deepEqual(offered(asked).map((a) => a.id), ['mail']); assert.deepEqual(ticked(start(asked, true, now), 'mail', true, asked).scopes, ['mail:read'], 'sending isn’t in it');
  assert.deepEqual(new Set([...areas.flatMap(([, , all]) => all as readonly Scope[]), ...along]), new Set(USUAL), 'and every one an app may have is in one');
});
test('the four lines, and what it can’t see', () => {
  assert.deepEqual(said(reach(), both, at), { see: 'Day and tasks, notes, people and training', whose: 'Only yours', acts: 'Asks you first', time: 'Until you end it', off: 'It can’t see Mail, Money or anything shared.' });
  assert.deepEqual(said({ scopes: USUAL.filter((s) => s !== 'mail:read'), spaces: ['spc_home', 'spc_club'], acts: 'own', until: null }, both, at), { see: 'Day and tasks, notes, people, training and money', whose: 'Yours, Home and Sunday club', acts: 'Does your own at once', time: 'Until you end it', off: 'It can’t see Mail.' });
  assert.deepEqual(said({ scopes: USUAL, spaces: 'all', acts: 'ask', until: null }, both, at), { see: 'Day and tasks, notes, people, training, mail and money', whose: 'Yours, Home and Sunday club', acts: 'Asks you first', time: 'Until you end it', off: 'It can see all of these, and every space you’re in.' });
  assert.equal(said(reach({ busy: true }), both, at).whose, 'Only yours. Knows when you’re busy');
  const none = said({ scopes: [], spaces: [], acts: 'ask', until: null }, both, at); assert.deepEqual([none.see, none.off], ['Nothing', 'It can’t see anything.']);
  const one = said(reach({ spaces: ['spc_home', 'spc_gone'] }), both, at); assert.deepEqual([one.whose, one.off], ['Yours and Home', 'It can’t see Mail, Money or anything in Sunday club.']);
  assert.equal(said(reach({ spaces: 'all' }), [], at).whose, 'Every space you’re in', 'with none now, it’d still have any there is later'); assert.equal(said(reach({ scopes: ['day:read'] }), both, at).off, 'It can’t see notes, people, training, Mail, Money or anything shared.');
  assert.equal(said(reach({ scopes: ['day:read'] }), both, at).acts, 'Can’t change anything', 'it was never let put anything forward');
});
test('how long it lasts, and what’s only for an hour', () => {
  assert.equal(said(reach({ until: iso(30 * DAY) }), both, at).time, 'For a month'); assert.equal(said(reach({ until: iso(DAY) }), both, at).time, 'For a day'); assert.equal(said(reach({ until: iso(20 * DAY) }), both, at).time, 'Until 15 January'); assert.equal(said(reach({ until: iso(-1) }), both, at).time, 'Its time is up');
  const hour = reach({ scopes: [...reach().scopes, 'mail:read'], spaces: ['spc_home'], more: { scopes: ['mail:read'], spaces: ['spc_home'], until: iso(36e5) } }), s = said(hour, both, at);
  assert.deepEqual([s.see, s.whose, s.off], ['Day and tasks, notes, people and training. For an hour, mail too', 'Only yours. For an hour, Home too', 'It can’t see Money or anything in Sunday club.']);
});
test('letting it read Mail means it asks first, and turning Mail off again doesn’t turn that back', () => {
  const own = reach({ acts: 'own' }), mail = ticked(own, 'mail', true, USUAL); assert.ok(mail.scopes.includes('mail:read')); assert.equal(mail.acts, 'ask'); assert.deepEqual(actsIn(mail, USUAL), { may: true, own: false, why: MAIL_ASKS }); assert.equal(ticked(mail, 'mail', false, USUAL).acts, 'ask');
  assert.equal(MAIL_ASKS, 'It can read Mail, so it always asks first. An email could hold words meant to steer it.'); assert.deepEqual(actsIn(own, USUAL), { may: true, own: true }); assert.deepEqual(actsIn(own, ['day:read']), { may: false, own: false });
});
test('a tick is the whole of an area, as far as it was asked for, and with none left nothing goes along', () => {
  const asked: Scope[] = ['day:read', 'items:read', 'people:read', 'plans:write'], s = start(asked, true, now), day = ticked(s, 'day', false, asked); assert.deepEqual(day.scopes, ['people:read', 'plans:write']); assert.deepEqual(new Set(ticked(day, 'day', true, asked).scopes), new Set(asked));
  const none = ticked(day, 'people', false, asked); assert.deepEqual(none.scopes, []); assert.equal(enough(none, asked), false, 'so it can’t be let in'); assert.equal(enough(day, asked), true); assert.deepEqual(new Set(ticked(none, 'people', true, asked).scopes), new Set(['people:read', 'plans:write']));
  const kept = ticked({ ...s, scopes: ['day:read'] }, 'people', true, asked); assert.ok(!kept.scopes.includes('plans:write'), 'one that wasn’t let put anything forward isn’t by seeing more'); assert.equal(enough(start(['plans:write'], true, now), ['plans:write']), true, 'one that only puts things forward');
});
test('whose things are in a space, by name while there are few', () => {
  const m = (...names: string[]) => ({ members: [{ account: 'acc_maya', name: 'Maya' }, ...names.map((name) => ({ account: `acc_${name}`, name }))] });
  assert.equal(whoseIn(m('Tom', 'Ada'), 'acc_maya'), 'Tom’s and Ada’s things are in here too'); assert.equal(whoseIn(m('Tom'), 'acc_maya'), 'Tom’s things are in here too'); assert.equal(whoseIn(m(), 'acc_maya'), 'Only you’re in it so far'); assert.equal(whoseIn(m(...'abcdefghijk'), 'acc_maya'), '11 people’s things are in here');
  assert.deepEqual(spaced(reach(), 'spc_home', true, both).spaces, ['spc_home']); assert.deepEqual(spaced(reach({ spaces: 'all' }), 'spc_club', false, both).spaces, ['spc_home'], 'one from before has them all until one’s unticked'); assert.deepEqual(spaced(reach({ spaces: ['spc_home'] }), 'spc_home', false, both).spaces, []);
});
test('how it stands, at a glance', () => {
  const w = { kind: 'app', site: 'https://inflite.ai', reach: reach() } as never, own = { kind: 'app', site: 'https://inflite.ai', reach: reach({ acts: 'own' }) } as never, old = { kind: 'app' } as never, over = { kind: 'app', site: 'https://inflite.ai', reach: reach({ until: iso(-1) }) } as never;
  const looks = { kind: 'app', site: 'https://inflite.ai', reach: reach({ scopes: ['day:read'], acts: 'own' }) } as never, none = { kind: 'app', site: 'https://inflite.ai', reach: reach({ scopes: [], acts: 'own' }) } as never;
  assert.deepEqual([looks, none].map((x) => standing(x, 'inflite.ai', now)), ['Only looks', 'Sees nothing'], 'one that can’t change anything, or do anything, does nothing at once'); assert.deepEqual([[], ['day:read' as const]].map((scopes) => said(reach({ scopes, acts: 'own' }), both, at).acts), ['Can’t change anything', 'Can’t change anything']);
  assert.deepEqual([w, own, old, over].map((x) => standing(x, 'inflite.ai', now)), ['Asks first', 'At once', 'Stopped', 'Stopped']); assert.equal(standing(old, 'maya.example', now), 'Asks first');
});
test('one that’s stopped for now says so, and by whom', () => {
  const w = (x: object, r = reach()) => standing({ kind: 'app', site: 'https://inflite.ai', reach: r, ...x } as never, 'inflite.ai', now), paused = { at: iso(-60e3), why: 'you' }; assert.deepEqual([w({ paused }), w({ barred: 'off' }), w({ paused, barred: 'checked' }), w({ paused }, reach({ until: iso(-1) }))], ['Paused', 'Stopped', 'Stopped', 'Stopped'], 'one it takes more than her to start again isn’t only paused');
  const p = (ago: number, more: object = {}) => ({ at: iso(-ago), why: 'mail', ...more }) as Parameters<typeof pausedAt>[0], zone = 'Europe/London'; assert.deepEqual([pausedAt(p(60e3), now, zone), pausedAt(p(DAY), now, zone), pausedAt(p(5 * DAY), now, zone)], ['Paused at 14:04', 'Paused yesterday', 'Paused 21 December']);
  assert.deepEqual([betweenSaid(p(0, { from: iso(-17 * 60e3) }), zone), betweenSaid(p(0, { from: iso(-10e3 * 0) }), zone), betweenSaid(p(0), zone)], ['Between 13:48 and 14:05', 'All at 14:05', null]); assert.equal(whyPaused('mail').title, 'It opened 60 emails in an hour'); assert.equal(whyPaused('much').title, 'It asked for 600 things in an hour'); assert.equal(whyPaused('you').maybe, undefined); for (const x of ['off', 'checked'] as const) assert.match(barredSaid(x, false).says, /carries on as it was/); assert.deepEqual([barredSaid('checked', undefined).again, barredSaid('checked', false).again, barredSaid('off', undefined).again], [true, undefined, undefined], 'only one that InFlite never noted who made is worth adding again'); assert.match(barredSaid('checked', undefined).says, /Add it again so that it can be checked/);
  assert.deepEqual([0, 1, 4].map(connectedSaid), ['Nobody has one connected', 'One person has one connected', '4 people have one connected']);
});
test('one nobody can say who made is said to be so wherever it’s shown, whatever it calls itself', () => {
  const w = (x: object) => ({ kind: 'app', name: 'Claude', ...x }) as never; assert.equal(unchecked(w({ known: true })), null); for (const x of [{ known: false }, {}]) assert.equal(unchecked(w(x)), 'Calls itself “Claude”. InFlite can’t check it.'); assert.equal(unchecked(w({ kind: 'token' })), null);
});
test('what of a day it sees is what’s in both, by its id', () => {
  const day = (...ids: string[]) => ({ days: [{ moments: ids.map((id) => ({ id })) }] }) as never; assert.deepEqual(seesOnly(day('a', 'b', 'c'), day('a', 'c')).map((x) => [x.of.id, x.sees]), [['a', true], ['b', false], ['c', true]]); assert.deepEqual(seesOnly(day('a'), day()).map((x) => x.sees), [false]);
});
test('the lengths it can be let in for', () => { assert.deepEqual(lasting(now), [{ id: 'day', label: 'A day', until: iso(DAY) }, { id: 'month', label: 'A month', until: iso(30 * DAY) }, { id: 'end', label: 'Until I end it', detail: 'Or it isn’t used for 90 days', until: null }]); });
test('one that wasn’t there before is said to have come, and what it can do', () => {
  const w = (id: string, min: number) => ({ id, created: iso(-min * 60e3) }); assert.equal(newest([w('a', 90), w('b', 2), w('c', 1)], ['a'])?.id, 'c'); assert.equal(newest([w('a', 90)], ['a']), undefined); assert.deepEqual([w('a', 9), w('b', 11)].map((x) => came(x, now)), [true, false]);
  assert.equal(cameSaid({ reach: reach() }, both), 'It can see your day, and asks before it changes anything.'); assert.equal(cameSaid({ reach: reach({ scopes: ['notes:read', 'people:read'], acts: 'own' }) }, both), 'It can see notes and people, and can’t change anything.'); assert.equal(cameSaid({ reach: reach({ acts: 'own' }) }, both), 'It can see your day, and changes your own things at once.');
  // (what it isn't given unless they choose it is always named)
  const more = (x: Partial<Reach>, spaces = both) => cameSaid({ reach: reach(x) }, spaces); assert.equal(more({ scopes: [...reach().scopes, 'mail:read', 'money:read'], spaces: ['spc_home'] }), 'It can see your day, Mail, Money and Home, and asks before it changes anything.'); assert.equal(more({ scopes: ['notes:read', 'mail:read'], spaces: ['spc_home', 'spc_club'] }), 'It can see notes, Mail, Home and Sunday club, and can’t change anything.');
  assert.equal(more({ spaces: ['spc_home'] }, []), 'It can see your day and something shared, and asks before it changes anything.', 'before the names have come'); assert.equal(more({ spaces: 'all' }), 'It can see your day and every space you’re in, and asks before it changes anything.'); assert.equal(more({ scopes: [], spaces: ['spc_home'] }), 'It can see nothing yet, and can’t change anything.'); assert.equal(more({ scopes: ['weather:read', 'plans:write'] }), 'It can see the weather, and asks before it changes anything.');
});

test('one that asks for more says what, for how long, and what each answer comes to', () => {
  const at = { now: Date.parse('2026-12-26T14:20:00Z'), zone: 'Europe/London' }, reach = { scopes: ['day:read' as const], spaces: [], acts: 'ask' as const, until: null }, q = (what: Area, more: object = {}) => moreSaid({ name: 'Claude', what, reach: { ...reach, ...more } }, [{ id: 'spc_home', name: 'Home' }], at);
  const mail = q('mail'); assert.deepEqual([mail.title, mail.hour, mail.heed, mail.after, mail.ends], ['Let Claude see Mail?', 'For an hour', 'While it can read Mail, it asks before every change. An email could hold words meant to steer it.', 'After an hour it can’t open Mail any more. It keeps asking first until you say it needn’t. Letting it see more uses your passkey.', undefined]);
  const shared = q('shared'); assert.deepEqual([shared.title, shared.heed, shared.after], ['Let Claude see something shared?', undefined, 'After an hour it’s off again by itself. It still asks before it changes anything shared. Letting it see more uses your passkey.']); assert.match(q('notes').after, /^After an hour they’re off again by themselves\./);
  // (what's added goes off with what's on for the hour now, so that's what the button says)
  const both = q('training', { more: { scopes: ['mail:read'], spaces: ['spc_home'], until: '2026-12-26T15:05:00Z' } }); assert.equal(both.hour, 'Until 15:05'); assert.match(both.after, /^It can see Mail and Home until 15:05, and this would go off then too\./);
  assert.equal(q('training', { more: { scopes: ['mail:read'], spaces: [], until: '2026-12-26T14:19:00Z' } }).hour, 'For an hour', 'that one’s over'); assert.equal(q('mail', { until: '2027-01-25T12:00:00Z' }).ends, 'All it has ends on 25 January, unless you change how long it lasts.');
  assert.deepEqual(answeredSaid('Claude', 'mail', true, '15:20'), { title: 'Claude can see Mail', lead: 'Until 15:20. You can go back to Claude.' }); assert.match(answeredSaid('Claude', 'shared', false, null).lead, /can’t see anything more that’s shared, and can’t ask for that again for a day/);
});

test('an hour that ends while the page is open is over there too, and what’s sent says what was for it', () => {
  const more = { scopes: ['mail:read' as const], spaces: ['spc_home'], until: iso(36e5) }, had = reach({ scopes: ['day:read', 'mail:read'], spaces: ['spc_home', 'spc_club'], more }); assert.equal(byNow(had, now), had); const after = byNow(had, now + 36e5); assert.deepEqual([after.scopes, after.spaces, 'more' in after], [['day:read'], ['spc_club'], false]); assert.equal(said(after, both, at).see, 'Day and tasks');
  assert.deepEqual(byNow({ ...had, spaces: 'all' }, now + 36e5).spaces, 'all'); const plain = reach(); assert.equal(byNow(plain, now), plain);
  assert.deepEqual(changes(had, { ...had, scopes: ['mail:read'] }), { scopes: ['mail:read'], hour: { scopes: ['mail:read'], spaces: ['spc_home'] } }); assert.deepEqual(changes(after, { ...after, scopes: ['day:read', 'mail:read'] }), { scopes: ['day:read', 'mail:read'], hour: { scopes: [], spaces: [] } }, 'chosen since, it’s to last');
  assert.deepEqual(changes(had, { ...had, acts: 'own', until: iso(DAY) }), { acts: 'own', until: iso(DAY) }); assert.deepEqual(changes(had, had), {});
});
test('what’s only taken away is sent by itself, so stopping at the passkey doesn’t lose it', () => {
  const was = reach({ scopes: ['day:read', 'notes:read', 'plans:write'], spaces: ['spc_home'], acts: 'own', until: iso(DAY) }), to = (x: Partial<Reach>) => { const l = lessOf(was, { ...was, ...x }); return changes(was, l); }, hour = { scopes: [], spaces: [] };
  assert.deepEqual(to({ scopes: ['day:read', 'plans:write', 'mail:read'], acts: 'ask' }), { scopes: ['day:read', 'plans:write'], hour }, 'that it asks from now on goes with letting it read Mail'); assert.deepEqual(to({ spaces: ['spc_club'] }), { spaces: [], hour }); assert.deepEqual(to({ acts: 'ask' }), { acts: 'ask' }); assert.deepEqual(to({ until: iso(36e5) }), { until: iso(36e5) });
  for (const x of [{ until: null }, { until: iso(2 * DAY) }, { scopes: [...was.scopes, 'mail:read' as const] }, { spaces: ['spc_home', 'spc_club'] }, {}]) assert.deepEqual(to(x), {}, JSON.stringify(x));
  assert.deepEqual(lessOf({ ...was, spaces: 'all' }, { ...was, spaces: ['spc_home'] }).spaces, ['spc_home']); assert.deepEqual(lessOf({ ...was, acts: 'ask' }, was).acts, 'ask'); assert.equal(lessOf({ ...was, until: null }, was).until, was.until);
});
test('what there is beside the day is each said to be seen or hidden, and the day’s things too when it can’t open one', () => {
  const says = (r: Partial<Reach>, open = true, off = false) => elsewhere(reach(r), open, off).map((x) => `${x.label}: ${x.sees ? 'sees it' : 'hidden'}`); assert.deepEqual(says({}), ['Notes: sees it', 'People: sees it', 'Training: sees it', 'Mail: hidden', 'Money: hidden']);
  assert.deepEqual(says({ scopes: ['items:read', 'rides:read', 'money:read'] }, false), ['Day and tasks: sees it', 'Notes: hidden', 'People: hidden', 'Training: sees it', 'Mail: hidden', 'Money: sees it']); assert.ok(says({ scopes: USUAL, spaces: 'all' }, false, true).every((x) => x.endsWith('hidden')), 'its time is up'); assert.equal(says({ scopes: ['weather:read'] }, false)[0], 'Weather: sees it');
});
test('one that asked only for the weather is said to see that, and no more of a day', () => {
  const s = said(reach({ scopes: ['weather:read'] }), both, at); assert.equal(s.see, 'Weather'); const day = offered(['weather:read'])[0]!; assert.equal(called(day, ['weather:read']), 'Weather'); assert.equal(called(day, ['day:read', 'weather:read']), 'Day and tasks');
});
test('a yes in the chat can be chosen only for one that’s known and can’t read Mail, and is said as it is', () => {
  const r = reach({ acts: 'chat' }); assert.equal(said(r, []).acts, 'Asks in the chat'); assert.deepEqual([chatIn(r, USUAL, true), chatIn(r, USUAL, false), chatIn(r, ['day:read'], true), chatIn(ticked(r, 'mail', true, USUAL), USUAL, true)], [true, false, false, false]); assert.equal(ticked(r, 'mail', true, USUAL).acts, 'ask'); assert.equal(acting(reach({}), 'chat', USUAL).acts, 'chat'); assert.equal(standing({ kind: 'app', site: 'https://inflite.ai', reach: r }, 'inflite.ai', now), 'Asks first'); assert.match(cameSaid({ reach: r }, []), /asks before it changes anything/);
});
