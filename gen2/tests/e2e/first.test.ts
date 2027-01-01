// Bringing everyone across from the older InFlite, coming back in, and doing without it: the practice in tools/older/accounts.mjs (LIST), in its order,
// against the whole of InFlite 2 with the stand-in beside it. Maya runs it, and she and Bea joined here. Tom, Ada and Kit are only there, Sam was made
// from here, and Noor joins there once nobody's looking. What the screens look like is owner-people.test.ts's.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Browser, Locator, Page, Request } from 'playwright'; import type { AnswerOf } from '@inflite/contract';
import { before as beforehand } from '../../tools/across.mjs'; import { launch } from '../../tools/browser.mjs'; import { STAGING } from '../../tools/older/accounts.mjs'; import { invented, PASSWORDS } from '../../tools/older/accounts-stand.mjs';
import { everyone, found, moved, next, wrangler, type Everybody } from './older.ts'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type ServiceName, type Stack } from './stack.ts'; import type {} from './hands.ts';

const DAY = 864e5, nothing = mkdtempSync(path(tmpdir(), 'first-')), idOf = (who: string) => invented(who).id, who: Record<string, string> = {}, on: Record<string, Device> = {};
// (the live one needn’t wait a month for now, as the owner said: NO_MONTH, services/web/wrangler.jsonc. What’s here is how it is without that)
let s: Stack, b: Browser, g: Everybody, p: Page;
before(async () => {
  g = await everyone(); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: g.folder, vars: { web: { NO_MONTH: '' }, live: { MOVES: '' } } }), launch()]);
  on.maya = await fresh('/', false); on.bea = await fresh(); p = on.maya.page; p.on('request', (q) => { asks.push([`${q.method()} ${new URL(q.url()).pathname}`, Date.now()]); });
  who.maya = (await join(on.maya, await s.invite(), 'Maya')).account; who.bea = (await join(on.bea, await s.invite({ email: 'bea@post.example' }), 'Bea')).account; await run("UPDATE accounts SET role = 'owner' WHERE id = ?", who.maya); await p.reload(); await p.waitForFunction(() => globalThis.hands?.data.me.value?.role === 'owner');
  await (await s.db('live')).prepare("INSERT INTO lost (account, hash, name, at) VALUES (?, 'x', 'An old phone', ?)").bind(who.maya, Date.now()).run(); await moved(s, who.maya, [], true); await moved(s, who.bea, ['files']);
}, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); await g?.stop(); rmSync(nothing, { recursive: true, force: true }); });

/* ---- hands ---- */
async function fresh(at = '/', phone = true) { const d = await device(b, s, { ...(phone ? PHONE : {}), path: at }); d.context.setDefaultTimeout(10_000); return d; }
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 20_000): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); };
const run = async (q: string, ...v: unknown[]) => (await s.db('identity')).prepare(q).bind(...v).run(), rows = async <T = Record<string, unknown>>(q: string, service: ServiceName = 'identity') => (await (await s.db(service)).prepare(q).all<T>()).results;
/** (what's there instead is said, since nobody can look once it has failed on another machine) */
const there = (q: Page | Locator, of: Locator, words: string | RegExp, ms?: number) => of.waitFor({ timeout: ms }).catch(async () => { throw new Error(`It doesn’t say “${words}”. It says: ${(await ('url' in q ? q.locator('body') : q).innerText().catch(() => 'nothing')).replace(/\s+/g, ' ').slice(-900)}`); });
const says = (q: Page | Locator, words: string | RegExp) => there(q, q.getByText(words).first(), words), title = (q: Page, name: string | RegExp) => there(q, q.getByRole('heading', { level: 1, name }), name);
const press = (q: Page | Locator, name: string | RegExp) => q.getByRole('button', { name, exact: typeof name === 'string' }).click(), pane = () => p.locator('#pane'), sheet = () => p.getByRole('dialog');
/** Who came from there and is here, by the names they have there. */
const here = async () => { const all = (await rows<{ gen1: string }>('SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL AND gen1_made = 0')).map((r) => r.gen1); return ['maya', 'tom', 'ada', 'sam', 'kit', 'bea', 'noor'].filter((w) => all.includes(idOf(w))); };
const accountOf = async (w: string) => who[w] = (await rows<{ id: string }>(`SELECT id FROM accounts WHERE gen1 = '${idOf(w)}'`))[0]!.id;
/** A test asks more in a minute than anyone would, and would be told to wait: so it waits first, until there's room for `n` more of what it's about to ask. */
const MOST = { 'GET /v2/owner/first': 10, 'PUT /v2/owner/first': 5, 'POST /v2/owner/first/bring': 5 }, asks: [what: string, at: number][] = [];
const room = (what: keyof typeof MOST, n: number) => until(`room for ${what}`, async () => asks.filter(([x, at]) => x === what && Date.now() - at < 61e3).length + n <= MOST[what], 70_000);
/** The owner's page about the older InFlite, looked at afresh. (Every part of InFlite is asked, so on a busy machine it's a while; and it may ask again as the page connects) */
const page = async () => { await room('GET /v2/owner/first', 4); await p.goto('/settings/people/first'); await there(p, pane().getByText(/^Looked at \d\d:\d\d\.|^InFlite hasn’t used the older one since/), 'Looked at', 45_000); };
/** What's left, as the page that's open has it: each row's words. */
const left = async () => (await pane().locator('div:has(> .i-lb)').filter({ has: p.getByRole('heading', { name: 'What’s left', exact: true }) }).last().locator('.i-li').allInnerTexts()).map((x) => x.replace(/\s*\n\s*/g, ' | '));
const cannot = async () => { assert.ok(await pane().getByRole('button', { name: 'Stop using it', exact: true }).isDisabled()); };
/** The address's own command, as far as people go: what it stops for. It reads what's looked at every ten minutes. */
const stops = async () => { await s.tick('web', '*/10 * * * *'); return (await beforehand(next, 'home', { run: wrangler(s), fetch: async () => new Response('', { status: 503 }), state: nothing, status: null })).filter((x) => x.kind === 'switch').map((x) => x.what).filter((x) => /older InFlite|stand-in|isn’t known/.test(x)); };
/** What the server says to it being stopped, whatever the page allows. */
const refused = async () => { await room('PUT /v2/owner/first', 2); return p.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.join', { body: { to: 'shut' } })).then(() => 'stopped', (e: Error) => e.message)); };
/** Pressed on the page that's open. How many it says came. */
const bring = async () => { await room('POST /v2/owner/first/bring', 3); await room('GET /v2/owner/first', 4); await press(pane(), 'Bring them'); const t = pane().getByText(/^\d+ brought\.|^Nobody new was brought\./); await t.waitFor({ timeout: 30_000 }); return Number(/^\d+/.exec(await t.innerText())?.[0] ?? 0); };
/** Stopped, or used again, from its page. */
const turn = async (to: 'shut' | 'on') => { const [name, said] = to === 'shut' ? ['Stop using it', 'InFlite doesn’t use the older one any more'] as const : ['Use it again', 'InFlite uses the older one again'] as const; await page(); await room('PUT /v2/owner/first', 2); await room('GET /v2/owner/first', 4); await press(pane(), name); await press(sheet(), name); await says(p, said); await sheet().waitFor({ state: 'detached' }); };
async function codeTo(email: string) { return until(`a code to ${email}`, async () => /\b(\d{6})\b/.exec((await s.sent()).filter((m) => [m.to].flat().includes(email)).at(-1)?.subject ?? '')?.[1]); }
/** What Maya's been told. (None of her devices can be reached, so it's kept for when she looks: Settings, Notifications) */
const told = async (t: RegExp) => (await p.evaluate(() => hands.data.call('push.list'))).missed.filter((n) => t.test(n.title)).length;

/* ---- bringing them ---- */
test('nobody has looked: neither the address nor the older one can be given up', { timeout: 90_000 }, async () => {
  await page(); assert.match((await left()).join('\n'), /Nobody has looked yet for people who are only in the older InFlite/); await cannot(); await says(pane(), 'InFlite can’t move to inflite.ai yet'); assert.match(await refused(), /^The older InFlite is still needed\./); assert.ok((await stops()).some((x) => /Nobody has looked today/.test(x)));
});
test('brought: the older one stops half-way, and nobody’s half here; then everyone, once each, and not the one who was made from here', { timeout: 150_000 }, async () => {
  assert.match(await found(s, g), /3 new/); await g.order({ area: 'accounts', do: 'stop', after: 5 }); await page(); const some = await bring(); assert.ok(some < 3); assert.equal((await here()).length, some); await says(pane(), `${3 - some} couldn’t be: the older InFlite didn’t answer about them. Try again later.`);
  assert.equal((await rows('SELECT o.account FROM older o JOIN accounts a ON a.id = o.account WHERE a.gen1_made = 0')).length, some, 'and each has what opens their old messages');
  await g.order({ area: 'accounts', do: 'back' }); assert.equal(await bring(), 3 - some); assert.deepEqual(await here(), ['tom', 'ada', 'kit']); await room('POST /v2/owner/first/bring', 2); assert.equal((await p.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.bring')))).brought, 0); assert.equal((await rows('SELECT id FROM accounts')).length, 5);
  for (const w of ['tom', 'ada', 'kit']) await moved(s, await accountOf(w)); await p.goto('/settings/people'); await says(p, '5 people'); await says(p, 'Hasn’t come across yet');
});
test('somebody nobody had heard of stops both, and once she’s brought it’s her things, by name; then one person’s one thing that nobody ever started', { timeout: 150_000 }, async () => {
  await g.order({ area: 'accounts', do: 'late' }); assert.match(await found(s, g), /1 new/); await page(); await says(pane(), /^1 person is only in the older InFlite\./); await cannot(); assert.match(await refused(), /still needed/); assert.ok((await stops()).some((x) => /^1 person in the older InFlite hasn’t been brought here/.test(x)));
  assert.equal(await bring(), 1); await accountOf('noor'); assert.deepEqual(await here(), ['tom', 'ada', 'kit', 'noor']);
  // (MOVES is empty here, so that nothing goes before it's looked at: it says who, and doesn't offer to bring theirs. What it's like once something may be moved is owner-people.test.ts's)
  const whose = async (part: string) => { await press(pane(), new RegExp(`^${part}`)); await says(sheet(), 'Moving things across hasn’t been opened yet'); assert.equal(await sheet().getByRole('button', { name: /^Bring theirs across/ }).count(), 0); const all = await sheet().locator('.i-li .i-li-b > :first-child').allInnerTexts(); await press(sheet(), 'Done'); await sheet().waitFor({ state: 'detached' }); return all; };
  await page(); await cannot(); assert.deepEqual(await whose('Notes'), ['Noor']); assert.deepEqual(await whose('Files'), ['Bea', 'Noor']); assert.match(await refused(), /still needed/); const no = await stops(); assert.ok(no.includes('Notes: one person’s is still only in the older InFlite.'), no.join('\n')); assert.ok(no.includes('Files: 2 people’s are still only in the older InFlite.'));
  await moved(s, who.noor!); await page(); const now = await left(); assert.ok(now.some((x) => /^Files \| One person’s is still only/.test(x)), now.join('\n')); assert.ok(!now.some((x) => /^Notes/.test(x))); assert.deepEqual(await whose('Files'), ['Bea']); await cannot(); assert.match(await refused(), /^The older InFlite is still needed\. Files: one person’s is still only/); assert.deepEqual(await stops(), ['Files: one person’s is still only in the older InFlite.']);
  await moved(s, who.bea!); assert.deepEqual(await stops(), []); await page(); await says(pane(), 'InFlite can move to inflite.ai'); await cannot();
});

/* ---- coming back ---- */
test('Tom comes back with a code, and his old messages open with the password he has there now', { timeout: 150_000 }, async () => {
  await run(STAGING.address.replace('YOUR-ADDRESS', 'tom@post.example')); const d = on.tom = await fresh('/recover'), q = d.page; await press(q, /^An email to the address I used/); await q.getByLabel('Your email address').fill('tom@post.example'); await press(q, 'Send a code'); await q.getByLabel('Six-digit code').fill(await codeTo('tom@post.example')); await press(q, 'Go on');
  await title(q, 'Welcome back, Tom'); await press(q, 'Make a passkey'); await title(q, 'Bring your old messages'); await q.getByLabel('Your old password').fill(PASSWORDS[0]); await press(q, 'Bring them'); await q.locator('[aria-invalid=true]').waitFor(); await q.getByLabel('Your old password').fill(PASSWORDS[1]); await press(q, 'Bring them');
  await title(q, 'Choose a way back in'); assert.equal(await q.evaluate(() => hands.session.keyState.value), 'open'); assert.deepEqual(d.errors, []);
});
test('Ada, whose address nobody proved, comes back by a link: not before its time, not by the one before it, and once', { timeout: 150_000 }, async () => {
  const d = await fresh('/recover'); await press(d.page, /^An email to the address I used/); await d.page.getByLabel('Your email address').fill('ada@home.example'); await press(d.page, 'Send a code'); await says(d.page, 'If that address can be used to get in, a code’s on its way. It works for 15 minutes.');
  const make = async (w: string) => { await p.goto(`/settings/people?person=${who[w]}`); await press(pane(), 'Help them back in'); await press(sheet(), 'Make a link'); await sheet().locator('code').waitFor(); const url = await sheet().locator('code').innerText(), says = await sheet().innerText(); await press(sheet(), 'Done'); await sheet().waitFor({ state: 'detached' }); return { at: url.replace(s.url, ''), says }; };
  const one = await make('ada'), { ready } = (await rows<{ ready: number }>(`SELECT ready FROM backs WHERE account = '${who.ada}'`))[0]!; assert.ok(ready > Date.now() + 2.9 * DAY, 'three days, as her things are here to be seen'); assert.match(one.says, /^Starts working on \w+ at /m);
  const early = await fresh(one.at); await press(early.page, 'Come in'); await title(early.page, 'Not quite yet'); const two = await make('ada'); await press(early.page, 'Try again'); await title(early.page, 'That link’s been used or has run out');
  await run(STAGING.forward); const q = (on.ada = await fresh(two.at)).page; await press(q, 'Come in'); await title(q, 'Welcome back, Ada'); const after = await fresh(two.at); await press(after.page, 'Come in'); await title(after.page, 'That link’s been used or has run out');
  // (and Bea, who was here today: a day, and a letter to the address she was asked at, which stops it for good)
  await make('bea'); const letter = await until('a letter to Bea', async () => (await s.sent()).find((m) => [m.to].flat().includes('bea@post.example') && /\/welcome\/stop#/.test(m.text ?? ''))), stop = /\/welcome\/stop#\S+/.exec(letter.text!)![0]; const x = await fresh(stop); await press(x.page, 'Stop it'); await title(x.page, 'Stopped'); await until('Maya’s told', () => told(/^Bea stopped the way in you made/).then((n) => n === 1));
  await p.goto(`/settings/people?person=${who.bea}`); await press(pane(), 'Help them back in'); await press(sheet(), 'Make a link'); await says(sheet(), /stopped/); assert.equal(await sheet().locator('code').count(), 0); for (const o of [d, early, after, x]) { assert.deepEqual(o.errors, []); await o.close(); }
});
test('Bea starts again with a new key: stopped from her other phone, then done, and her earlier key is put back from there', { timeout: 150_000 }, async () => {
  // (Maya isn't left on her list of people, which asks again at every change to one of them: that's as often in a minute as it may, before the next test has looked at it)
  await p.goto('/');
  const phone = on.bea!.page, note = (q: Page) => q.evaluate(async () => { const [i] = (await hands.data.call('items.list', { query: { type: 'document' } })).items; return hands.session.openSealed(i!).then((n) => n.title, () => 'shut'); }), end = (q: Page) => q.waitForFunction(() => hands.data.state.value === 'out');
  await phone.evaluate(async () => { const id = hands.data.newId('document'); await hands.data.items.make({ id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await hands.session.sealNote({ id, title: 'Present ideas', body: '<p>A kite</p>' }) } }).saved; });
  // (let in by Maya, days after she stopped the last one)
  const enter = async () => {
    await run("UPDATE backs SET stopped = 1 WHERE account = ? AND stopped IS NOT NULL", who.bea); const { url } = await p.evaluate((id) => hands.data.confirmThen(() => hands.data.call('people.help', { params: { id } })), who.bea!); await run("UPDATE backs SET ready = 1 WHERE account = ? AND by = 'owner' AND used IS NULL AND stopped IS NULL", who.bea);
    const d = await fresh(url!.replace(s.url, '')); await press(d.page, 'Come in'); await title(d.page, 'Welcome back, Bea'); await press(d.page, 'Make a passkey'); await title(d.page, 'Open your notes and messages'); await press(d.page, 'I don’t have that'); await press(d.page, 'Start with a new key'); await title(d.page, 'There’s a day’s wait'); return d;
  };
  const one = await enter(); await phone.evaluate(async () => { const { held } = await hands.data.call('access.list'); await hands.data.call('recover.refuse', { params: { id: held![0]!.id } }); }); await end(one.page); await one.close();
  const two = await enter(), q = two.page; await run("UPDATE backs SET ready = 1 WHERE by = 'key' AND used IS NULL AND stopped IS NULL"); await q.evaluate(() => hands.session.startAgain()); assert.equal(await note(q), 'shut');
  await until('her phone has its earlier key', () => phone.evaluate(async () => !!(await hands.session.earlierKey())?.open)); await phone.evaluate(async () => (await hands.session.overEarlier()).save()); assert.equal(await note(phone), 'Present ideas'); await end(q); await two.close(); assert.deepEqual(on.bea!.errors, []);
});
test('a hundred letters at once: each is answered the same, fifty are kept, and Maya’s told once', { timeout: 90_000 }, async () => {
  const send = (i: number) => s.mf.dispatchFetch(`${s.url}/v2/contact`, { method: 'POST', headers: { 'content-type': 'application/json', origin: s.url, 'cf-connecting-ip': `192.0.2.${i}` }, body: JSON.stringify({ name: 'Sam', email: 'sam@post.example', words: `Is anyone there? ${i}` }) }).then(async (r) => `${r.status} ${await r.text()}`);
  assert.deepEqual([...new Set(await Promise.all(Array.from({ length: 100 }, (_, i) => send(i + 1))))], ['200 {"ok":true}']); assert.equal((await rows('SELECT id FROM letters')).length, 50); await until('Maya’s told', () => told(/^The contact form is being flooded/)); assert.equal(await told(/^The contact form is being flooded/), 1);
  await p.goto('/settings/people'); await says(p, '50 messages'); await says(p, /^More came .* than could be kept\./);
});

/* ---- stopping it ---- */
/** What Ada's told of the way in to her account from there, while there is one. */
const adasWay = () => on.ada!.page.evaluate(async () => (await hands.data.call('access.list')).access.find((x) => x.name === 'The older InFlite')?.detail);
/** Somebody who has just signed in there, in this browser, carries on here. */
const carryOn = async (w: string, to = 'Open your notes and messages') => { const d = await fresh('/signin'), value = g.who.sign(w); g.who.keep(g.who.all().map((x) => x.who === w ? { ...x, authAt: Date.now() } : x)); await d.context.addCookies([{ name: 'account', value, url: s.url }]); await press(d.page, 'Carry on from the older InFlite'); await title(d.page, to); return d; };
test('it’s kept until inflite.ai has been here a month, and while anybody’s only way in is through it', { timeout: 240_000 }, async () => {
  await page(); assert.match((await left()).join('\n'), /Ada has no way back in but the older InFlite/); await run("INSERT INTO settings (k, v, at) VALUES ('moved_at', ?1, ?1)", Date.now()); await page(); await says(pane(), 'InFlite is at inflite.ai'); await cannot();
  // (she was let in with a link, and hasn't made a passkey. She is now, but only as she's signed in there)
  await on.ada!.page.evaluate(() => hands.data.call('signout')); const d = await carryOn('ada', 'Welcome, Ada'); await page(); assert.match((await left()).join('\n'), /Ada has no way back in but the older InFlite/, 'being signed in through it isn’t one'); await cannot(); assert.match(await refused(), /Ada has no way back in but the older InFlite/);
  await press(d.page, /^(Make a|Replace my) passkey$/); await title(d.page, 'Bring your old messages'); await on.ada!.close(); on.ada = d;
  await page(); assert.deepEqual(await left(), []); await says(pane(), /^Not yet\. It’s worth waiting until \d+ \w+/); await cannot(); assert.match(await refused(), /^The older InFlite can be stopped from \d+ \w+, once a month has gone by with nothing sent to it\.$/); await run(STAGING.month); await (await s.db('live')).prepare(STAGING.quiet).run(); await page(); assert.ok(await pane().getByRole('button', { name: 'Stop using it', exact: true }).isEnabled());
});
const screens = async (q: Page) => q.evaluate(() => [...new Set(hands.router.ways.filter((w) => !w.bare && !/[:*]/.test(w.at)).map((w) => w.at)), ...['you', 'look', 'notifications', 'rules', 'chats', 'spaces', 'invitations', 'moved', 'storage', 'mail', 'mail/addresses', 'mail/senders', 'mail/who', 'assistants', 'assistants/everyone', 'running', 'people', 'people/first', 'fitness', 'recovery', 'key', 'changes', 'tools', 'export', 'delete', 'shortcuts'].map((x) => `/settings/${x}`)]);
/** Every screen as one of them, until each has all it's going to have. What any of them says is wrong. (But for a map, as none can be drawn here, and what Notifications calls one kind of them) */
const EXPECTED = /: The map couldn’t be|^\/settings\/notifications: .*any of yours that couldn’t be sent$/;
async function everywhere(d: Device): Promise<string[]> {
  const q = d.page, bad: string[] = [], asking = new Set<Request>(), ask = (r: Request) => { asking.add(r); }, had = (r: Request) => { asking.delete(r); }; q.on('request', ask).on('requestfinished', had).on('requestfailed', had);
  // (until nothing's been on its way for a moment. One that never comes holds nothing up)
  const answered = async () => { for (let quiet = 0, end = Date.now() + 5000; quiet < 4 && Date.now() < end; await new Promise((r) => setTimeout(r, 25))) quiet = asking.size ? 0 : quiet + 1; };
  // (a ride and the garage have the whole screen once they're open, with a heading of their own)
  for (const at of await screens(q)) {
    if (q === p && at.endsWith('/first')) await room('GET /v2/owner/first', 4);
    await q.evaluate((x) => hands.router.go(x), at); await answered(); await q.waitForFunction(() => !!document.querySelector('#main h1, #pane h1, #pane h2, main h1, #rr-title') && !document.querySelector('.i-skel'), undefined, { timeout: 20_000 }).catch(async () => { bad.push(`${at} is still waiting: ${(await q.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300)}`); });
    const says = await q.locator('body').innerText(); for (const x of says.match(/[^.\n]*(couldn’t be|isn’t answering|went wrong|can’t be reached|been signed out|stopped working)[^.\n]*/g) ?? []) bad.push(`${at}: ${x.trim()}`);
  } q.off('request', ask).off('requestfinished', had).off('requestfailed', had); return bad.filter((x) => !EXPECTED.test(x));
}
test('stopped: half-way it’s still in use; then nothing asks it for anything, whatever anyone opens, and Noor comes for the first time', { timeout: 420_000 }, async () => {
  const all = async (when: string, who = ['maya', 'bea', 'tom', 'ada']) => { for (const w of who) assert.deepEqual(await everywhere(on[w]!), [], `nothing’s wrong for ${w} ${when}`); }; await all('to begin with');
  // (Ada has shut the way in to her own account from there. That's hers, whatever Maya stops or starts)
  await on.ada!.page.evaluate(() => hands.data.confirmThen(() => hands.data.call('access.older', { body: { open: false } }))); assert.match((await adasWay())!, /^Shut\./);
  // (a month on, everyone's old key was kept long ago, so each is asked for again before it's too late to)
  await run('UPDATE older SET at = 1'); await g.order({ area: 'accounts', do: 'stop', after: 6 }); await page(); await room('PUT /v2/owner/first', 2); await press(pane(), 'Stop using it'); await press(sheet(), 'Stop using it'); await says(sheet(), 'The older InFlite isn’t answering, so nothing’s changed. Try again later.'); await press(sheet(), 'Not yet'); assert.equal((await rows("SELECT v FROM settings WHERE k = 'first' AND v = 'shut'")).length, 0); await g.order({ area: 'accounts', do: 'back' });
  await turn('shut'); await says(pane(), /^InFlite hasn’t used the older one since \d+ \w+\.$/); assert.deepEqual((await rows<{ gen1: string }>('SELECT a.gen1 FROM older o JOIN accounts a ON a.id = o.account WHERE o.at = 1')).map((r) => r.gen1), [idOf('kit')], 'and has what they’d need, but for Kit’s, which goes with him');
  g.shut = true; g.asked.length = 0; const noor = on.noor = await fresh('/recover'), q = noor.page; await press(q, /^An email to the address I used/); await q.getByLabel('Your email address').fill('noor@home.example'); await press(q, 'Send a code'); await q.getByLabel('Six-digit code').fill(await codeTo('noor@home.example')); await press(q, 'Go on'); await title(q, 'Welcome back, Noor'); await press(q, 'Make a passkey'); await title(q, /^(Choose a way back in|Bring your old messages)$/);
  await all('once it’s stopped', ['maya', 'bea', 'tom', 'ada', 'noor']);
  await s.tick('web', '*/10 * * * *'); await s.tick('web', '41 3 * * *'); await s.tick('identity'); await s.tick('live'); assert.deepEqual(g.asked, [], 'nothing asked it for anything'); assert.deepEqual(await here(), ['tom', 'ada', 'kit', 'noor']); for (const d of [on.maya!, on.bea!, on.tom!, on.ada!, noor]) assert.deepEqual(d.errors, []);
});
test('used again: it’s as it was; and stopped and used again once more, it’s the same', { timeout: 300_000 }, async () => {
  const people = () => rows('SELECT id, name, role, email, epoch, gen1, gen1_made, gen1_shut, waiting FROM accounts ORDER BY id'), was = await people(); g.shut = false;
  for (let i = 0; i < 2; i++) { if (i) { g.asked.length = 0; await turn('shut'); } await turn('on'); await says(pane(), /^Looked at/); assert.deepEqual(await left(), []); assert.deepEqual(await people(), was); assert.match((await adasWay())!, /^Shut\./); const d = await carryOn('tom'); assert.deepEqual(d.errors, []); await d.close(); }
  // (InFlite looks by itself for what they could still bring, whenever it's their turn, and this one has nothing to answer that with)
  assert.ok(g.asked.length); assert.deepEqual(Object.keys(g.noted()).filter((x) => !x.startsWith('Nothing here answers')), []);
});
test('Kit’s account there goes: his copy here goes a month after the second night he’s missed, and nobody else’s does', { timeout: 150_000 }, async () => {
  const night = async () => { await s.tick('identity'); await s.tick('web', '41 3 * * *'); await s.tick('web', '*/10 * * * *'); await run('UPDATE accounts SET gone_seen = gone_seen - ?1 WHERE gone_seen IS NOT NULL', DAY); }, all = await here(); await moved(s, await accountOf('kit')); await night(); assert.deepEqual(await here(), all, 'while he’s being deleted there, nothing’s gone'); assert.match(await g.order({ area: 'accounts', do: 'late' }).then((x) => x.words!), /Kit.*gone/);
  await night(); assert.deepEqual(await here(), all); assert.equal(await told(/^Kit deleted their account/), 0, 'missed once isn’t gone'); await night(); await until('Maya’s told', () => told(/^Kit deleted their account in the older InFlite$/)); assert.deepEqual(await here(), all, 'a month is left to say otherwise'); await run(STAGING.goes); await night();
  assert.deepEqual(await here(), all.filter((w) => w !== 'kit')); for (const [service, t] of [['core', 'homes'], ['live', 'moves'], ['chat', 'moved']] as const) assert.equal((await rows(`SELECT 1 FROM ${t} WHERE account = '${who.kit}'`, service)).length, 0, `nor is anything of his in ${service}`);
  for (const w of ['maya', 'bea', 'tom', 'ada', 'noor']) assert.equal(await on[w]!.page.evaluate(() => hands.data.call('me.get').then((m) => m.name.toLowerCase())), w); assert.equal((await s.sent()).filter((m) => [m.to].flat().includes('ada@home.example')).length, 0, 'and nothing ever went to an address nobody proved');
});
