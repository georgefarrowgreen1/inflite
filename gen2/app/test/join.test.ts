// What several screens say, said once: which things are news, where a thing opens from its name alone, and an answer's words.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import { oldPlace } from '@inflite/contract/old.ts'; import { FROM_WEATHER, NOT_LATELY, backTo, cameInto, foundThere, forThem, forgetInvite, joinSaid, keepInvite, keptInvite, olderSite, type There } from '../src/parts/coming-in.ts'; import { hrefOf, kindName, kindOf } from '../src/parts/kinds.ts'; import { worthSaying } from '../src/parts/said.ts'; import { askedHere, backParts, didSaid, earlierDays, latelySaid, movedSaid, newKeyUntil, openedBy, sixIn, toOpen } from '../src/parts/coming-back.ts'; import { linked } from '../../packages/ui/src/more/linked.ts';

type Because = NonNullable<Item['because']>; const because = (by: Because['by'], title: string): Because => ({ by, title, at: '2026-12-21T09:00:00Z' }) as Because;
test('a card says why only when it’s news', () => {
  assert.equal(worthSaying(undefined), false); assert.equal(worthSaying(because('you', 'You changed this')), false, 'what someone did isn’t news to them');
  assert.equal(worthSaying(because('member', 'Tom added this')), false); assert.equal(worthSaying(because('token', 'My script added this')), false, 'and its chip says where it’s from');
  assert.equal(worthSaying(because('member', 'Tom changed this')), true); assert.equal(worthSaying(because('rule', 'Moved from 17:30')), true); assert.equal(worthSaying(because('ask', 'Moved from Sunday')), true);
});
test('something known only by its name opens where it belongs', () => {
  const brief = (type: Item['type'], kind?: string) => ({ id: 'itm_1', type, title: 'It', ...(kind ? { kind } : {}) }) as Parameters<typeof hrefOf>[0];
  for (const [type, kind, to] of [['document', 'note', '/note/itm_1'], ['document', 'list', '/list/itm_1'], ['document', 'file', '/file/itm_1'], ['document', 'folder', '/library/folder/itm_1'], ['document', 'route', '/fitness/routes/itm_1'], ['person', 'business', '/people/itm_1'], ['trip', undefined, '/trip/itm_1'], ['event', undefined, '/item/itm_1']] as const) assert.equal(hrefOf(brief(type, kind)), to, `${type} ${kind ?? ''}`);
  assert.equal(kindName(brief('document', 'list')), 'List'); assert.equal(kindOf(brief('document', 'route')), 'route');
});
test('addresses in someone’s words are found, and nothing else about them means anything', () => {
  assert.deepEqual(linked('See https://club.example/a_(b)). Or not.'), [{ text: 'See ' }, { text: 'https://club.example/a_(b)', href: 'https://club.example/a_(b)' }, { text: '). Or not.' }]);
  assert.deepEqual(linked('javascript:alert(1) <b>hello</b>'), [{ text: 'javascript:alert(1) <b>hello</b>' }]); assert.deepEqual(linked('ada@lind.example').length, 1); assert.equal(linked('Ask ada@lind.example.', (a) => `/mail/new?to=${encodeURIComponent(a)}`)[1]!.href, '/mail/new?to=ada%40lind.example');
});
test('finding the addresses in someone else’s words takes no longer than reading them, however they’re written', () => {
  const N = 2e6, shapes: Record<string, string> = {
    'closing brackets': 'https://a.example/' + ')'.repeat(N), 'brackets and full stops': 'https://a.example/' + ').'.repeat(N / 2), 'full stops': 'https://a.example/' + '.'.repeat(N) + 'x', 'full stops at the end': 'https://a.example/' + '.'.repeat(N), 'open brackets': 'https://a.example/' + '('.repeat(N / 2) + ')'.repeat(N / 2),
    'letters': 'a'.repeat(N), 'underscores': '_'.repeat(N), 'full stops and letters': 'a.'.repeat(N / 2), 'hyphens after an @': 'a@' + '-'.repeat(N), 'names after an @': 'a@' + 'b.'.repeat(N / 2), 'one @ after another': 'a@'.repeat(N / 2), 'one web address in another': 'https://'.repeat(N / 8), 'nothing but spaces': ' '.repeat(N), 'nothing but email addresses': 'a@b.example '.repeat(N / 12),
  };
  for (const [what, text] of Object.entries(shapes)) {
    const from = performance.now(), bits = linked(text, (a) => `/mail?to=${a}`), took = performance.now() - from;
    assert.equal(bits.map((b) => b.text).join('') === text, true, `every word of ${what} is kept`); assert.ok(took < 1500, `${what} took ${Math.round(took)} ms`); assert.ok(bits.length <= 2001, `${what} makes a page of ${bits.length} parts`);
  }
});
test('an address is taken whole, without what’s only around it', () => {
  const only = (t: string) => linked(t, (a) => `to:${a}`).filter((b) => b.href).map((b) => b.href);
  assert.deepEqual(only('(see https://club.example/a?b=(c)&d=[e]), or “https://two.example/x”. Ask ann.o+club@mail.club.example, or (tom@club.example).'), ['https://club.example/a?b=(c)&d=[e]', 'https://two.example/x', 'to:ann.o+club@mail.club.example', 'to:tom@club.example']);
  assert.equal(only(`https://club.example/${'a'.repeat(1900)}`).length, 1); assert.deepEqual(only(`https://club.example/${'a'.repeat(3000)} then https://club.example/b`), ['https://club.example/b'], 'one too long to be an address stays as words'); assert.deepEqual(only('https:// and @club.example and a@b'), []);
});

/* ---- coming in: an invitation for someone who's here already, and the older InFlite ---- */
const garden = { name: 'Allotment', kind: 'group' }, there = (o: Partial<There> = {}): There => ({ name: 'Maya', known: true, same: true, at: '2026-12-23T08:55:00Z', ...o }), NOW = Date.parse('2026-12-23T09:00:00Z');
test('an invitation says what’s in it for someone who has an account, and nothing is an answer', () => {
  assert.equal(forThem({ space: garden, role: 'member' }, 'member'), 'space'); assert.equal(forThem({ space: garden, role: 'guest' }, 'guest'), 'space'); assert.equal(forThem({ space: null, role: 'member' }, 'guest'), 'more');
  assert.equal(forThem({ space: null, role: 'member' }, 'member'), null); assert.equal(forThem({ space: null, role: 'member' }, 'owner'), null); assert.equal(forThem({ space: null, role: 'guest' }, 'guest'), null);
  assert.equal(joinSaid({ space: garden }), 'You’ll join Allotment, a group. You can leave at any time.'); assert.equal(joinSaid({ space: null }), 'You’re a guest now. This gives you all of InFlite.');
});
test('the space they’ve come into is the one that wasn’t there before, though two have one name', () => {
  const one = { id: 'spc_1', ...garden }, two = { id: 'spc_2', ...garden }, home = { id: 'spc_h', name: 'Allotment', kind: 'household' as const }, at = (before: object[], after: object[] | null) => cameInto(garden, before as never, after as never);
  assert.deepEqual(at([home], [home, one]), { to: '/space/spc_1', said: 'You’re in Allotment' }); assert.deepEqual(at([one], [one, two]), { to: '/space/spc_2', said: 'You’re in Allotment' });
  assert.deepEqual(at([one], [one]), { to: '/space/spc_1', said: 'You’re already in Allotment' }); assert.deepEqual(at([one, two], [one, two]), { to: '/', said: 'You’re already in Allotment' }, 'and it doesn’t guess which');
  assert.deepEqual(at([], null), { to: '/', said: 'You’re in Allotment' }, 'they’re in, though it can’t be shown yet'); assert.equal(at([home], [home]), null, 'they couldn’t be let in');
});
test('a sign-in to the older InFlite counts only if it’s theirs, and they’ve just made it', () => {
  assert.equal(foundThere(there(), null, 'Maya', NOW), 'carry'); assert.equal(foundThere(there({ at: '2026-12-23T08:49:00Z' }), null, 'Maya', NOW), NOT_LATELY); assert.equal(foundThere(there({ at: null }), null, 'Maya', NOW), NOT_LATELY); assert.equal(foundThere(there({ name: null, same: false, at: null }), null, 'Maya', NOW), null);
  assert.equal(foundThere(there({ name: 'Tom', same: false }), null, 'Maya', NOW), 'The older InFlite is signed in as Tom in this browser. Sign in there as Maya.'); assert.match(foundThere(there({ same: false }), null, 'Maya', NOW)!, /another account called Maya/, 'never told to sign in as who they look to be already');
});
test('a clock that’s wrong here doesn’t stop someone who’s just signed in there', () => {
  const late = NOW + 3600e3, old = there({ at: '2026-12-01T08:00:00Z' }), nobody = there({ name: null, same: false, at: null });
  assert.equal(foundThere(there(), null, 'Maya', late), NOT_LATELY); assert.equal(foundThere(there(), old, 'Maya', late), 'carry'); assert.equal(foundThere(there(), nobody, 'Maya', late), 'carry'); assert.equal(foundThere(there(), there(), 'Maya', late), NOT_LATELY, 'the same one as before is no newer');
  assert.equal(foundThere(there(), there({ name: 'Tom', same: false, at: '2026-12-23T08:59:00Z' }), 'Maya', late), 'carry', 'whoever was there before them says nothing about theirs');
});
test('the older InFlite is offered only where a sign-in there can be seen from here', () => {
  assert.equal(olderSite('2.inflite.ai', false), 'https://inflite.ai/auth'); assert.equal(olderSite('2.inflite.ai', true), null, 'the iPhone app doesn’t share Safari’s'); assert.equal(olderSite('2-next.inflite.ai', false), null, 'staging has none'); assert.equal(olderSite('inflite.ai', true), null); assert.equal(olderSite('1.2-next.inflite.ai', false), null);
  // (its sign-in stays where it was when inflite.ai is this InFlite's, and brings them back to it. All it's for there: nobody can use the code it brings)
  const u = new URL(olderSite('inflite.ai', false)!); assert.equal(u.origin + u.pathname, 'https://inflite.ai/auth/'); assert.match(u.hash, /^#signin=today&ask=[A-Za-z0-9_-]{43}$/); assert.deepEqual(oldPlace('today', '/', '#signin=a-code&name=Max'), { to: '/signin' }, 'and what it brings opens the way in here');
  assert.equal(olderSite('inflite.ai', false, true), 'https://inflite.ai/auth', 'to show it’s them, it’s where they can sign out first: signed in there already, they’d only be sent straight back');
});
test('an invitation is kept until it’s used, even where a browser keeps nothing', () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage'), kept = new Map<string, string>(), put = (value: unknown) => Object.defineProperty(globalThis, 'sessionStorage', { value, configurable: true });
  try {
    put({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); assert.equal(keptInvite(), null); keepInvite('an-invitation'); assert.equal(keptInvite(), 'an-invitation'); assert.equal(kept.size, 1); forgetInvite(); assert.equal(keptInvite(), null); assert.equal(kept.size, 0);
    const no = () => { throw new DOMException('', 'SecurityError'); }; put({ getItem: no, setItem: no, removeItem: no }); keepInvite('another-one'); assert.equal(keptInvite(), 'another-one'); forgetInvite(); assert.equal(keptInvite(), null);
  } finally { if (real) Object.defineProperty(globalThis, 'sessionStorage', real); else delete (globalThis as { sessionStorage?: unknown }).sessionStorage; }
});
/* ---- coming back, and what can get in ---- */
const LONDON = 'Europe/London', SPRING = Date.parse('2027-03-22T09:00:00Z');
test('a link that lets someone back in is taken whole or not at all', () => {
  assert.deepEqual(backParts('#bk_4f7q.s3cret-Code_x'), { id: 'bk_4f7q', code: 's3cret-Code_x' }); assert.deepEqual(backParts(' https://in.example/welcome/back#bk_4f7q.s3cretCode '), { id: 'bk_4f7q', code: 's3cretCode' });
  for (const no of ['', '#', '#bk_4f7q', '#bk_4f7q.', '#.s3cretCode', '#bk_4f7q.s3cret Code', '#bk_4f7q.a.b', '#bk 4.s3cretCode', '#notify=1']) assert.equal(backParts(no), null, no);
});
test('a code is six digits, however it was copied', () => {
  for (const s of ['123456', ' 123 456 ', '123-456', 'Your InFlite code is 123456', '１２３４５６']) assert.equal(sixIn(s), '123456', s);
  for (const no of ['', '12345', '1234567', 'abcdef', '12 34']) assert.equal(sixIn(no), null, no);
});
test('what a tool has done is said as it was, and never more than is known', () => {
  const w = (o: object) => ({ created: '2027-03-01T09:00:00Z', here: false, ...o }), said = (o: object) => didSaid(w(o), SPRING, LONDON), day = { say: 'Read your day', n: 12 }, found = { say: 'Searched', n: 3 };
  assert.equal(said({ used: '2027-03-22T07:00:00Z', lately: [day] }), 'Read your day at 07:00'); assert.equal(said({ used: '2027-03-22T08:59:50Z', lately: [day] }), 'Read your day just now');
  assert.equal(said({ used: '2027-03-22T07:00:00Z', lately: [day, found] }), 'Read your day and searched, last at 07:00', 'which of the two was last isn’t known'); assert.equal(said({ used: '2027-03-22T08:59:50Z', lately: [day, found, { say: 'Proposed a plan', n: 1 }] }), 'Read your day, searched and more, just now');
  assert.equal(said({ used: '2027-03-22T07:00:00Z' }), 'Used at 07:00'); assert.equal(said({}), 'Not used yet'); assert.equal(said({ used: '2027-03-03T07:00:00Z', lately: [day, found] }), 'Read your day and searched, last on 3 March'); assert.equal(said({ used: '2027-03-22T08:55:00Z', lately: [found] }), 'Searched 5 min ago');
  assert.equal(latelySaid([day, found]), 'Read your day 12 times, searched 3 times'); assert.equal(latelySaid([{ say: 'Proposed a plan', n: 1 }, { say: 'Searched', n: 2 }]), 'Proposed a plan once, searched twice'); assert.equal(latelySaid(undefined), ''); assert.equal(latelySaid([]), '');
});
test('a tool that was let in at the earlier address is said to have stopped, and any other isn’t', () => {
  const gone = 'Connected at InFlite’s earlier address, which has gone, so it can’t reach you any more. Connect it again at inflite.ai/mcp, then end this one.';
  assert.equal(movedSaid({ kind: 'app', site: 'https://2.inflite.ai' }, 'inflite.ai'), gone);
  assert.equal(movedSaid({ kind: 'app' }, 'inflite.ai'), gone, 'one from before InFlite noted it was let in there too');
  assert.equal(movedSaid({ kind: 'app', site: 'https://2.inflite.ai' }, 'weather.inflite.ai'), gone, 'and it’s inflite.ai it’s sent to, wherever it’s read');
  for (const [w, host] of [[{ kind: 'app', site: 'https://inflite.ai' }, 'inflite.ai'], [{ kind: 'app', site: 'https://inflite.ai/mcp' }, 'inflite.ai'], [{ kind: 'app', site: 'https://inflite.ai' }, 'weather.inflite.ai'], [{ kind: 'app', site: 'https://inflite.ai' }, '2.inflite.ai'], [{ kind: 'app' }, '2.inflite.ai'], [{ kind: 'app' }, 'in.example'], [{ kind: 'token' }, 'inflite.ai'], [{ kind: 'device' }, 'inflite.ai']] as const) assert.equal(movedSaid(w, host), null, `${JSON.stringify(w)} at ${host}`);
});
test('an earlier key is only offered while something of theirs could open it, whichever of them that is', () => {
  const w = (kind: string, left?: true) => ({ id: 'w', kind, for: 'x', alg: 'a', box: 'b', epoch: 1, ...(left ? { left } : {}) }), e = (epoch: number, ...wraps: object[]) => ({ epoch, until: '2027-04-21T09:00:00Z', keys: { box: 'b', sign: 's' }, wraps, sealed: [] }), of = (earlier: object | null, ...others: object[]) => ({ earlier, ...(others.length ? { others } : {}) }) as unknown as NonNullable<Parameters<typeof toOpen>[0]>;
  assert.equal(toOpen(of(e(1, w('passkey', true), w('recovery'))))?.epoch, 1); assert.equal(toOpen(of(e(1, w('passkey', true), w('recovery', true)))), undefined); assert.equal(toOpen(of(e(1, w('trusted')))), undefined); assert.equal(toOpen(of(null)), undefined); assert.equal(toOpen(undefined), undefined);
  const two = of(e(2, w('passkey', true)), e(1, w('recovery'))); assert.equal(toOpen(two)?.epoch, 1, 'one nobody can use doesn’t hide it'); assert.equal(openedBy(two, 'recovery'), true); assert.equal(openedBy(two, 'passkey'), false);
});
test('a new key somebody else asked for is never taken for this device’s own', () => {
  const h = (how: 'key' | 'owner', from: string) => ({ id: from, how, by: 'A phone', asked: from, from }) as unknown as NonNullable<Parameters<typeof askedHere>[1]>[number], held = [h('key', '2027-04-21T09:00:00Z'), h('owner', '2027-04-23T09:00:00Z'), h('key', '2027-04-22T09:00:00Z')];
  assert.equal(askedHere({ made: true }, held), undefined); assert.equal(askedHere(null, held), undefined); assert.equal(askedHere({ made: true, asked: true }, held)?.from, '2027-04-22T09:00:00Z'); assert.equal(askedHere({ asked: true }, [held[1]!]), undefined); assert.equal(askedHere({ asked: true }, undefined), undefined);
});
test('an earlier key’s days are counted from the one it runs out on', () => {
  assert.deepEqual(earlierDays('2027-04-21T09:00:00Z', SPRING, LONDON), { until: '21 April', began: '22 March' }); assert.equal(newKeyUntil(SPRING, LONDON), '21 April');
  // (the clocks go forward between the two: just after midnight on one, and not yet midnight on the other)
  assert.deepEqual(earlierDays('2027-04-20T23:30:00Z', SPRING, LONDON), { until: '21 April', began: '21 March' });
});
test('somebody Weather sent here goes back to its own address, by a word that can only mean that', () => {
  assert.deepEqual(['inflite.ai', '2.inflite.ai', '2-next.inflite.ai', '1.2-next.inflite.ai'].map((h) => backTo(h, FROM_WEATHER)), ['https://weather.inflite.ai', 'https://weather.inflite.ai', 'https://1-weather.2-next.inflite.ai', 'https://1-weather.2-next.inflite.ai']);
  for (const odd of ['', '?for=', '?for=mail', '?for=Weather', '?for=//elsewhere.example', '?for=https://elsewhere.example', '?to=weather']) assert.equal(backTo('inflite.ai', odd), null, odd); assert.equal(backTo('localhost', FROM_WEATHER), null);
});
