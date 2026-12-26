// Everyone's chats moved here from the older InFlite, gone back, and moved again, with every Worker real and three people at their own devices. First against the
// stand-in (tools/older/chat.mjs), where it can be made to stop half way and somebody can be late, and where every clock is the test's; then against a real first
// generation, talked in through its own client, when there's one to be had (GEN1_STATE, as in gen1.test.ts).
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import { olderBeside, type OlderBeside } from './older-chat.ts'; import { notified, postbox, type Notified } from './pushed.ts'; import { meet, ready as chatsReady, sync, tell } from './chatting.ts'; import type {} from './chat-move-hands.ts';

const HOUR = 3600e3, DAY = 24 * HOUR;
interface Someone { name: string; d: Device; p: Page; account: string }
const until = async <T>(what: string, f: () => Promise<T | undefined | null | false>, ms = 60_000): Promise<T> => { let last: unknown; for (const end = Date.now() + ms; ; await new Promise((ok) => { setTimeout(ok, 150); })) { try { const x = await f(); if (x) return x; last = x; } catch (e) { last = e; } if (Date.now() > end) assert.fail(`never happened: ${what}${last instanceof Error ? ` (${last.message})` : ''}`); } };

/** Each goes on from where the last left everybody: once one hasn't worked, the rest say only that. (`stuck` prints where a page had got to) */
const steps = (stuck: () => Promise<string>) => { let broke = ''; return (name: string, o: { timeout: number }, go: () => Promise<void>) => test(name, o, async () => { if (broke) assert.fail(`it goes on from “${broke}”, which didn’t work`); try { await go(); } catch (e) { broke = name; console.log(await stuck().catch(String)); throw e; } }); };

/* ---- what people do, and what's asked of a page ---- */
const main = (p: Page) => p.locator('body'), sheet = (p: Page) => p.getByRole('dialog'), press = (x: Page | ReturnType<typeof sheet>, name: string) => x.getByRole('button', { name, exact: true }).click(), toast = (p: Page, t: string) => p.locator('.i-toast', { hasText: t }).first().waitFor();
const at = async (p: Page, path: string) => { await p.evaluate((x) => { hands.router.go(x); }, path); await p.waitForFunction((x) => location.pathname === x, path); };
/** How moving's going, as the page has it. */
const how = (x: Someone) => x.p.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'chat')!), counts = async (x: Someone) => { const { parts: [c] } = await how(x); return { there: c!.there, here: c!.here }; };
/** "Try now", for everyone whose copying has nobody pressing it: looked at again at once. */
const again = (x: Someone) => x.p.evaluate(async () => { await hands.data.confirmThen(() => hands.data.call('moves.start', { params: { id: 'chat' }, body: {} })); });
const ready = (x: Someone) => until(`${x.name}’s are ready`, async () => { const m = await how(x); return m.state === 'waiting' && /ready/.test(m.parts[0]!.note ?? '') && m; });
/** The page they've had open all along has changed over by itself. */
const isHome = (x: Someone, home: 'here' | 'gen1') => x.p.waitForFunction((h) => moved.home.value === h && (h === 'gen1' || talk.standing.value === 'ready' && !!talk.chats.value), home, { timeout: 60_000 });
const opened = (x: Someone) => until(`${x.name}’s are opened`, () => x.p.evaluate(() => moved.brought.value.state === 'done' ? moved.brought.value : null));
/** What's gone wrong on their pages: not that this browser can't really be notified, which it says of itself. */
const wrong = (all: Someone[]) => all.flatMap((x) => x.d.errors.filter((e) => !e.includes('support the Push API')).map((e) => `${x.name}: ${e}`));
/** A message on the screen, by any of its words. */
const msg = (p: Page, words: string) => p.locator('#pane .i-talk-msg').filter({ has: p.locator('.i-talk-words', { hasText: words }) }).last();
const chatOf = (x: Someone, name: string) => until(`${x.name} has ${name}`, () => x.p.evaluate((n) => talk.chats.value?.find((c) => c.name === n)?.id, name));
/** Every message of a chat that has these words in it, by its id. */
const found = (x: Someone, words: string) => x.p.evaluate(async (w) => (await talk.search(w)).map((f) => f.msg), words);
const older = (x: Someone, to: string) => x.p.evaluate((to) => olderWay.all(to), to);

/* ---- what's behind the pages ---- */
const behind = (s: () => Stack) => {
  const someone = async (b: Browser, name: string, how = {}): Promise<Someone> => { const d = await device(b, s(), how), { account } = await join(d, await s().invite(), name); d.context.setDefaultTimeout(20_000); await d.page.evaluate(() => { (globalThis as { since?: string }).since = 'the first'; }); return { name, d, p: d.page, account }; };
  const rows = async <T>(sql: string, ...with_: unknown[]) => (await (await s().db('chat')).prepare(sql).bind(...with_).all<T>()).results;
  /** Live's clock comes round for somebody, with InFlite open nowhere, and all there is in the older Chat by then is here. (Twice, as one that was already going may have asked before the last of it was said) */
  const comesRound = async (x: Someone) => {
    const all = await s().mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<{ ok: boolean }> } }, been = async () => { const [r] = await rows<{ run: number; open: number }>("SELECT place->>'run' AS run, place->>'open' AS open FROM moved WHERE account = ?1", x.account); return r && !r.open ? r.run : 0; };
    for (let i = 0; i < 2; i++) { const was = await until('no other’s going', been); assert.equal((await all.get(all.idFromName(x.account)).run(x.account, 'stir', ['chat'])).ok, true); await until(`it’s been looked at again for ${x.name}`, async () => await been() > was); }
  };
  /** Somebody's new device: they sign in on it with their recovery key, and all that InFlite has of theirs opens there, `these` among it. */
  const newDevice = async (b: Browser, x: Someone, these: string[]) => {
    const code = await x.p.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }), d = await device(b, s(), { path: '/signin' }); d.context.setDefaultTimeout(20_000); await d.page.evaluate(async (code) => { await hands.session.recoverWith(code); hands.router.go('/people'); }, code);
    const on: Someone = { ...x, d, p: d.page }; await isHome(on, 'here'); const o = await opened(on); assert.deepEqual([o.open, o.all, o.why], [o.all, (await counts(x)).here, undefined]); for (const t of these) assert.equal((await found(on, t)).length, 1, t); assert.deepEqual(wrong([on]), []); await d.close();
  };
  return { someone, rows, comesRound, newDevice };
};

describe('against the stand-in', () => {
  let old: OlderBeside, s: Stack, b: Browser, maya: Someone, tom: Someone, ada: Someone, phone: Notified; const { someone, rows, comesRound, newDevice } = behind(() => s), post = postbox(), P = () => [maya, tom, ada], /** the ones that are looked at again, by what they were called in the older Chat */ q: Record<string, string> = {};
  /** Said in the older Chat, by somebody who has it open somewhere. */
  const saysThere = async (x: Someone, to: string, t: string, o: Parameters<typeof olderWay.say>[2] = {}) => x.p.evaluate(([to, t, o]) => olderWay.say(to, t, o), [to, t, o] as const);
  const step = steps(async () => (await Promise.all(P().map(async (x) => `${x.name} ${x.p.url()} ${JSON.stringify(await how(x))}\n${await x.p.locator('body').innerText()}`))).join('\n\n'));
  before(async () => {
    // (nothing's copied until they've said all that's to be copied)
    old = await olderBeside(); for (const w of ['maya', 'tom', 'ada']) old.shut.add(w); [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-move-hands.ts', gen1: old.folder, outside: post.outside, vars: { live: { MOVES: 'chat:all' } } }), launch()]);
    maya = await someone(b, 'Maya'); tom = await someone(b, 'Tom', PHONE); ada = await someone(b, 'Ada'); await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(maya.account).run(); phone = await notified(tom.d, s, post);
    // (a month of it. What the three had said to each other is said over again by themselves, since nobody else could lock it so that it opens)
    await old.g.order({ area: 'chat', do: 'fill' }); const all = old.g.state('chat'); for (const k of ['u maya tom', 'u ada maya', 'u ada tom']) { all.put(`said/${k}`, []); all.put(`marks/${k}`, []); }
    const id = await saysThere(tom, 'Maya', 'Is the gate still stuck'), me = await tom.p.evaluate(async () => (await olderWay.sync()).me.id); q.gate = id; await saysThere(maya, 'Tom', 'It is, so bring the oil', { re: { id, from: me, t: 'Is the gate still stuck' } });
    for (const [x, to, t] of [[tom, 'Maya', 'Grüße from the 你好 café'], [maya, 'Tom', 'Kettle’s on at half past'], [ada, 'Maya', 'Found your blue hat'], [maya, 'Ada', 'Keep it, it suits you'], [tom, 'Ada', 'Are the lamps charged'], [ada, 'Tom', 'Both of them are']] as const) await saysThere(x, to, t);
    q.route = await saysThere(tom, 'Maya', 'Here’s the way round', { file: 'over the hill, left at the barn' }); await saysThere(tom, 'Maya', 'Only for you', { file: 'a secret', once: true }); await maya.p.evaluate((id) => olderWay.mark('Tom', id, '❤️'), id); await tom.p.evaluate((id) => olderWay.mark('Maya', id, '😂'), q.route);
    // (and one of Tom's by the slow way, which lands in an hour)
    q.slow = await saysThere(tom, 'Maya', 'By the slow way'); all.put('said/u maya tom', all.get<{ id: string; sent: number }[]>('said/u maya tom')!.map((m) => m.id === q.slow ? { ...m, instant: false, land: m.sent + HOUR } : m));
  }, { timeout: 240_000 });
  after(async () => { await b?.close(); await s?.stop(); await old?.stop(); });

  step('they’re copied while everyone goes on in the older Chat, and it stopping half way only makes it later', { timeout: 200_000 }, async () => {
    await old.g.order({ area: 'chat', do: 'stop', as: '503', after: 3 }); old.shut.delete('maya'); await at(maya.p, '/settings/moved'); await again(maya);
    const here_ = async () => (await rows<{ n: number }>('SELECT count(*) AS n FROM wraps WHERE account = ?1', maya.account))[0]!.n; await main(maya.p).getByText('The older Chat isn’t answering. Nothing’s lost: it carries on from here by itself.').waitFor(); const half = await until('some of it’s here', here_); await old.g.order({ area: 'chat', do: 'back' }); old.shut.delete('tom'); await again(maya); await again(tom); await again(ada);
    await ready(maya); await ready(tom); const { there, here } = await counts(maya), now = (await old.g.order({ area: 'chat', do: 'back' })).holds; assert.ok(await here_() > half); assert.equal(there, now['Maya’s messages']); assert.equal(there! - here!, 1, 'all but the one that’s on its way');
    assert.ok((await how(maya)).left.some((x) => /1 message is still in the air/.test(x)) && (await how(maya)).left.some((x) => /1 photo to see once stays in the older Chat/.test(x))); assert.deepEqual(await counts(tom), { there: now['Tom’s messages'], here: now['Tom’s messages']! - 1 });
    // (nobody's have moved, and InFlite has told nobody of anything that was said there)
    for (const x of P()) assert.equal(await x.p.evaluate(() => moved.home.value), 'gen1'); await s.tick('chat'); assert.deepEqual(await phone.look(), []); assert.equal(old.told('tom').kinds.messages, true);
    // (and what Tom's browser has that no server does: something he wrote with no connection, something that went and nobody told it so, and something he's only begun)
    await tom.p.evaluate(async (gone) => { await olderWay.unsent('Maya', 'Written on the train'); await olderWay.unsent('Maya', 'Is the gate still stuck', gone); await olderWay.begun('Ada', 'I was about to say'); }, q.gate);
  });
  step('whoever runs InFlite is told who’d be left out, and may move everyone all the same; every page that’s open changes over by itself', { timeout: 200_000 }, async () => {
    const { p } = maya; await at(tom.p, '/settings/moved'); await main(tom.p).getByText('Everyone’s move at the same moment, when whoever runs InFlite says so').waitFor(); assert.equal(await main(tom.p).getByRole('button', { name: 'Move everyone’s chats here' }).count(), 0);
    // (who else is ready isn't news to her page: it's as old as when it was last asked for)
    await p.evaluate(() => hands.data.refresh((n) => n === 'moves.list')); await main(p).getByText(/^2 of 12 are ready\. Still to come: Ada, /).waitFor(); await press(p, 'Move everyone’s chats here'); await press(sheet(p), 'Move them'); await sheet(p).getByText(/ haven’t opened the new InFlite yet\. What’s sent to them would wait 30 days, and no longer\. Ada’s messages aren’t all here yet\.$/).waitFor(); await press(sheet(p), 'Not yet'); await sheet(p).waitFor({ state: 'detached' }); assert.equal((await how(maya)).parts[0]!.state, 'waiting');
    await press(p, 'Move everyone’s chats here'); await press(sheet(p), 'Move them'); await press(sheet(p), 'Move them anyway'); await toast(p, 'Everyone’s chats are here now'); for (const x of P()) { await isHome(x, 'here'); assert.equal(await x.p.evaluate(() => (globalThis as { since?: string }).since), 'the first', 'nobody opened it again'); }
  });
  step('the older one goes quiet for whoever’s told here, and goes on for whoever isn’t until they are', { timeout: 120_000 }, async () => {
    await until('Tom’s is quiet', async () => !old.told('tom').kinds.messages); assert.deepEqual(old.told('tom'), { kinds: { messages: false, landed: false, asks: false }, emails: { messages: false }, names: true }); assert.equal(old.told('maya').kinds.messages, true);
    await main(maya.p).getByText('Nothing here can tell you about new messages yet').waitFor(); await notified(maya.d, s, post); await until('hers is too, now that something here tells her', async () => !old.told('maya').kinds.messages); assert.equal(old.told('ada').kinds.messages, true);
    assert.deepEqual((await phone.look()).map((n) => n.title), [], 'moving is no news');
  });
  step('every message opens, with its file, its marks and what it answers', { timeout: 200_000 }, async () => {
    for (const x of [maya, tom]) { const o = await opened(x), { here } = await counts(x); assert.deepEqual([o.open, o.left, o.why], [o.all, 0, undefined], x.name); assert.equal(o.all, here); }
    for (const t of ['Is the gate still stuck', 'It is, so bring the oil', 'Grüße from the 你好 café', 'Kettle’s on at half past', 'Here’s the way round']) for (const x of [maya, tom]) assert.equal((await found(x, t)).length, 1, `${x.name}: ${t}`); assert.deepEqual(await found(maya, 'Is the gate still stuck'), [`msg_${q.gate}`]);
    const chat = await chatOf(maya, 'Tom'), way = await maya.p.evaluate(async ([chat, id]) => { const f = (await talk.allOf(chat!, 'files')).find((x) => x.line === `msg_${id}`)!; return { name: f.file!.name, words: await (await talk.fileOf(f.line, f.file!.id)).text() }; }, [chat, q.route!] as const); assert.deepEqual(way, { name: 'words.txt', words: 'over the hill, left at the barn' });
    await at(maya.p, `/people/chat/${chat}`); const line = msg(maya.p, 'It is, so bring the oil'); await line.locator('.i-talk-quote', { hasText: 'Is the gate still stuck' }).waitFor(); await msg(maya.p, 'Is the gate still stuck').locator('.i-talk-marks', { hasText: '❤️' }).first().waitFor(); await msg(maya.p, 'Here’s the way round').locator('.i-talk-marks', { hasText: '😂' }).waitFor();
    await msg(maya.p, 'Only for you').getByText('It stayed in the older Chat').waitFor();
    await at(maya.p, '/settings/chats'); await main(maya.p).getByText(/^All \d+ of your messages are here, and open\.$/).waitFor();
  });
  step('what one browser still had of the older Chat comes too: what was waiting goes once, what had gone isn’t sent again, and what was begun is there to finish', { timeout: 90_000 }, async () => {
    await until('it’s all brought', async () => (await tom.p.evaluate(() => olderWay.has())).join() === 'drafts'); await until('Maya has it', async () => (await found(maya, 'Written on the train')).length); assert.equal((await found(maya, 'Is the gate still stuck')).length, 1); for (const x of [maya, tom]) assert.equal((await found(x, 'Written on the train')).length, 1, x.name);
    await at(tom.p, `/people/chat/${await chatOf(tom, 'Ada')}`); await tom.p.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('#pane textarea')?.value === 'I was about to say');
    // (it went from here, so the older Chat hasn't got it)
    assert.equal((await older(maya, 'Tom')).some((m) => m.t === 'Written on the train'), false);
  });
  step('a device that’s never been here has all of it as well', { timeout: 120_000 }, () => newDevice(b, maya, ['Is the gate still stuck', 'Grüße from the 你好 café', 'Written on the train']));
  step('somebody whose copying was late finds everything there too, once it’s come', { timeout: 200_000 }, async () => {
    old.shut.clear(); await again(ada); await until('hers are here', async () => { const { state, parts: [c] } = await how(ada); return state === 'moved' && c!.here && c!.here === c!.there; }); const { here } = await counts(ada);
    // (her page has been open since the first of them came, so what it counted then is of those: it's looked at again)
    await at(ada.p, '/settings/chats'); await press(ada.p, 'Look again'); await main(ada.p).getByText(`All ${here} of your messages are here, and open.`).waitFor(); const all = await opened(ada); assert.deepEqual([all.open, all.all], [here, here]);
    for (const t of ['Found your blue hat', 'Keep it, it suits you', 'Both of them are']) assert.equal((await found(ada, t)).length, 1, t); assert.equal((await found(maya, 'Found your blue hat')).length, 1);
  });
  step('what’s still said in the older Chat comes here with InFlite open nowhere: there once, and told once', { timeout: 200_000 }, async () => {
    await tom.p.evaluate((id) => olderWay.unmark(id), q.route!); await tom.p.close(); const had = (await phone.look()).length; await saysThere(maya, 'Tom', 'Still in the old one'); await saysThere(maya, 'Tom', 'Are you getting these'); await maya.p.evaluate((id) => olderWay.mark('Tom', id, '🙏'), q.gate!); await comesRound(tom); await s.tick('chat');
    const n = await phone.next(); assert.deepEqual([n.title, n.body], ['Maya', 'Sent you 2 messages']); await comesRound(tom); await comesRound(maya); await s.tick('chat'); assert.equal((await phone.look()).length, had + 1);
    tom.p = await tom.d.tab('/people'); await tom.p.evaluate(() => { (globalThis as { since?: string }).since = 'the first'; }); await isHome(tom, 'here'); await until('both are there', async () => (await found(tom, 'Still in the old one')).length === 1 && (await found(tom, 'Are you getting these')).length === 1);
    // (a mark that's been changed there is, and one that's been taken off goes)
    await at(maya.p, `/people/chat/${await chatOf(maya, 'Tom')}`); const marks = (t: string) => msg(maya.p, t).locator('.i-talk-marks').allInnerTexts().then((l) => l.join(' ')); await until('it’s the new one', async () => (await marks('Is the gate still stuck')).includes('🙏')); assert.doesNotMatch(await marks('Is the gate still stuck'), /❤/); await until('it’s off', async () => !(await marks('Here’s the way round')).includes('😂'));
    // (and Tom hears of it here alone)
    assert.equal(old.told('tom').kinds.messages, false);
  });
  /** Everything that's been said between Maya and Tom that should be there once, whichever way it's come. */
  const once: string[] = ['Is the gate still stuck', 'It is, so bring the oil', 'Written on the train', 'Still in the old one', 'Are you getting these'], due = Date.now() + 2 * DAY;
  step('everyone goes back: what each said here is in the older Chat, once, and what can’t go is listed for them to copy', { timeout: 240_000 }, async () => {
    const chat = await chatOf(maya, 'Tom'), walk = await chatOf(maya, 'Saturday walk');
    await maya.p.evaluate(async ([chat, walk, re, due]) => {
      const file = new File(['under the third stone'], 'key.txt', { type: 'text/plain' }), c = new OffscreenCanvas(40, 30); c.getContext('2d')!.fillRect(0, 0, 40, 30); const photo = await c.convertToBlob({ type: 'image/png' }), later = [...'ab'].map(() => crypto.randomUUID());
      await talk.say(chat, { t: 'Said in the new one', re }); await talk.say(chat, { t: 'Nine it is' }); await talk.say(chat, { t: 'Said by mistake' }); await talk.say(chat, { t: 'Where the key is', files: [{ id: later[0]!, file, kind: 'file', name: 'key.txt' }] }); await talk.say(chat, { t: 'Look quickly', files: [{ id: later[1]!, file: photo, kind: 'photo', once: true }] });
      await talk.say(walk, { t: 'Who has the rope' }); await talk.later(chat, { t: 'Happy Friday' }, due); await talk.later(walk, { t: 'See you all there' }, due);
    }, [chat, walk, `msg_${q.route}`, due] as const);
    await until('it’s all gone', async () => (await rows('SELECT id FROM later WHERE "by" = ?1', maya.account)).length === 2 && (await Promise.all(['Said in the new one', 'Nine it is', 'Said by mistake', 'Where the key is', 'Look quickly'].map((t) => found(tom, t)))).every((l) => l.length === 1));
    await maya.p.evaluate(async ([nine, not]) => { await talk.edit(nine, { t: 'Ten it is' }); await talk.takeBack(not); }, [(await found(maya, 'Nine it is'))[0]!, (await found(maya, 'Said by mistake'))[0]!] as const); await tom.p.evaluate((id) => talk.say(id, { t: 'I have it here' }), await chatOf(tom, 'Maya'));
    await until('Tom has both', async () => (await found(tom, 'Ten it is')).length === 1 && !(await found(tom, 'Said by mistake')).length); await until('Maya has his', async () => (await found(maya, 'I have it here')).length === 1); assert.equal((await older(maya, 'Tom')).some((m) => m.t === 'Said in the new one'), false);

    const { p } = maya; await at(p, '/settings/moved'); await press(p, 'Go back to the older Chat'); await sheet(p).getByText(/^Everyone goes back\./).waitFor(); await press(sheet(p), 'Go back'); await toast(p, 'Everyone’s chats are in the older InFlite again'); for (const x of P()) { await isHome(x, 'gen1'); assert.equal(await x.p.evaluate(() => (globalThis as { since?: string }).since), 'the first'); }
    const said = ['Said in the new one', 'Ten it is', 'Where the key is', 'Look quickly', 'I have it here', 'Written on the train', 'Happy Friday'], all = await until('it’s all there', async () => { const l = await older(maya, 'Tom'); return said.every((t) => l.some((m) => m.t === t)) && l; }); for (const t of said) assert.equal(all.filter((m) => m.t === t).length, 1, t); once.push(...said.filter((t) => t !== 'Happy Friday'));
    for (const t of ['Nine it is', 'Said by mistake', 'See you all there']) assert.equal(all.some((m) => m.t === t), false, t); assert.deepEqual(((m) => [m.name, m.bytes])(all.find((m) => m.t === 'Where the key is')!), ['key.txt', 'under the third stone']); assert.equal(all.find((m) => m.t === 'Look quickly')!.file, false);
    // (booked there for the time it was to go, and only there)
    const booked = all.find((m) => m.t === 'Happy Friday')!; assert.ok(booked.waits && Math.abs(booked.goes - due) < 1000); await until('it’s only there', async () => (await rows('SELECT id FROM later WHERE "by" = ?1', maya.account)).length === 1);
    // (each opens there for whoever it's to, under the id it had here, and the walkers' too)
    const his = await until('Tom’s own client opens them', async () => { const l = await older(tom, 'Maya'); return ['Said in the new one', 'Ten it is', 'I have it here'].every((t) => l.some((m) => m.t === t)) && l; }); assert.equal(his.some((m) => m.t === 'Happy Friday'), false); assert.equal((await older(tom, 'Saturday walk')).filter((m) => m.t === 'Who has the rope').length, 1);
    // What couldn't is on the page that says how it went, with why, until she's done with it.
    const left = p.getByRole('region', { name: 'Not sent' }); await left.waitFor(); await until('both are listed', async () => (await p.evaluate(() => moved.notSent.value.length)) === 2); await left.getByRole('button', { name: /See you all there/ }).click(); await sheet(p).getByText(/The older Chat can’t send something later to a group\.$/).waitFor(); await p.keyboard.press('Escape'); await sheet(p).waitFor({ state: 'detached' }); await left.getByRole('button', { name: /^Photo/ }).click(); await sheet(p).getByText(/It was to be seen once, so it can’t be sent again\.$/).waitFor(); await p.keyboard.press('Escape'); await sheet(p).waitFor({ state: 'detached' });
    await until('the older one tells Tom again, of all he’d chosen', async () => old.told('tom').kinds.messages); assert.deepEqual(old.told('tom'), { kinds: { messages: true, landed: true, asks: true }, emails: { messages: true }, names: true }); assert.equal((await rows<{ n: number }>('SELECT count(*) AS n FROM members WHERE owed IS NOT NULL OR held > 0'))[0]!.n, 0); q.had = String((await phone.look()).length);
  });
  step('while everyone’s there again it’s the older one that tells them, and InFlite sends nothing for them', { timeout: 90_000 }, async () => {
    q.back = await saysThere(maya, 'Tom', 'Back where we were'); once.push('Back where we were'); await comesRound(tom); await comesRound(maya); await s.tick('chat'); assert.equal((await phone.look()).length, Number(q.had)); assert.equal((await rows('SELECT id FROM later WHERE "by" = ?1 AND stuck IS NULL', maya.account)).length, 1); assert.equal((await older(tom, 'Maya')).filter((m) => m.t === 'Back where we were').length, 1);
  });
  step('moved again, nothing’s doubled, nobody’s told twice, and what waited still waits', { timeout: 240_000 }, async () => {
    const { p } = maya; await at(p, '/settings'); await at(p, '/settings/moved'); await press(p, 'Move everyone’s chats here'); await press(sheet(p), 'Move them'); await press(sheet(p), 'Move them anyway'); await toast(p, 'Everyone’s chats are here now'); for (const x of P()) await isHome(x, 'here');
    await until('what was said there is here', async () => (await Promise.all([maya, tom].map((x) => found(x, 'Back where we were')))).every((l) => l.length === 1)); const twice = async () => { for (const x of [maya, tom]) for (const t of once) assert.equal((await found(x, t)).length, 1, `${x.name}: ${t}`); }; await twice(); for (const x of P()) assert.equal((await found(x, 'Who has the rope')).length, 1, x.name); assert.equal((await found(maya, 'Nine it is')).length, 0); assert.equal((await found(tom, 'Said by mistake')).length, 0);
    const all = () => rows<{ n: number }>("SELECT (SELECT count(*) FROM said WHERE form <> 1 OR body <> '') || ' ' || (SELECT count(*) FROM marks) || ' ' || (SELECT count(*) FROM wraps) || ' ' || (SELECT count(*) FROM files) || ' ' || (SELECT count(*) FROM later) AS n"), was = await all(); for (let i = 0; i < 2; i++) { for (const x of P()) await comesRound(x); await s.tick('chat'); } assert.deepEqual(await all(), was, 'done again, it changes nothing'); await twice();
    assert.equal((await phone.look()).length, Number(q.had)); assert.equal((await rows('SELECT id FROM later WHERE "by" = ?1 AND stuck IS NULL', maya.account)).length, 1); await until('the older one’s quiet again', async () => !old.told('tom').kinds.messages); assert.equal(await p.evaluate(() => moved.notSent.value.length), 0);
    // (and what's said here goes as ever)
    await maya.p.evaluate((id) => talk.say(id, { t: 'And here again' }), await chatOf(maya, 'Tom')); await until('Tom has it', async () => (await found(tom, 'And here again')).length === 1);
  });
  step('what was booked there goes from there, once; what they’ve said to each other is nobody else’s; and somebody blocked here is blocked there', { timeout: 180_000 }, async () => {
    assert.equal((await found(maya, 'By the slow way')).length, 0); old.ahead(2 * HOUR); await comesRound(maya); await until('it’s landed', async () => (await found(maya, 'By the slow way')).length === 1); await comesRound(tom); await until('it’s his too', async () => (await found(tom, 'By the slow way')).length === 1);
    const had = (await phone.look()).length; for (const x of [maya, tom]) assert.equal((await found(x, 'Happy Friday')).length, 0, x.name); old.ahead(2 * DAY); for (let i = 0; i < 2; i++) { await comesRound(tom); await comesRound(maya); await s.tick('chat'); } for (const x of [maya, tom]) await until(`${x.name} has it`, async () => (await found(x, 'Happy Friday')).length === 1); const all = await phone.look(); assert.equal(all.length, had + 1); assert.equal(all.at(-1)!.title, 'Maya');
    for (const t of [...once, 'By the slow way', 'Happy Friday']) assert.deepEqual(await found(ada, t), [], t);
    await ada.p.evaluate((who) => talk.block(who, true), tom.account); await comesRound(ada); await until('it’s so there', async () => old.g.state('chat').get<{ a: string; b: string; is: string }[]>('links')!.some((l) => l.is === 'blocked' && l.a === 'ada' && l.b === 'tom')); await assert.rejects(saysThere(tom, 'Ada', 'Are you there'));
    assert.deepEqual(wrong(P()), []); assert.deepEqual(Object.keys(old.g.noted()).filter((x) => !x.startsWith('Nothing here answers')), [], 'nobody was marked as there, and no photo to see once was opened');
  });
});

/* The same with InFlite 1.0 itself: its own server, and its own client in each of their browsers, which is what says things there and what opens what's put back. */
describe('against a real first generation', { skip: process.env.GEN1_STATE ? false : 'GEN1_STATE isn’t set' }, () => {
  let s: Stack, b: Browser, maya: Someone, tom: Someone, /** each one's name for the other's chat there */ to = '', back = '', q: Record<string, string> = {}; const { someone, comesRound, newDevice } = behind(() => s), P = () => [maya, tom];
  /** What 1.0's own client makes of their chat: each thing that's been said. */
  const there = (x: Someone) => x.p.evaluate(async (id) => (await chats.ask<{ msgs: { id: string; from: string; text?: string; kind: string; reactions: Record<string, number>; replyTo?: string; flight?: { waiting: boolean } }[] }>('open', id)).msgs, x === maya ? to : back);
  const step = steps(async () => (await Promise.all(P().map(async (x) => `${x.name} ${x.p.url()} ${JSON.stringify(await how(x))}\n${await x.p.locator('body').innerText()}`))).join('\n\n')), move = async (button: string, sure: string, said: string) => { await at(maya.p, '/settings'); await at(maya.p, '/settings/moved'); await maya.p.evaluate(() => hands.data.refresh((n) => n === 'moves.list')); await press(maya.p, button); await press(sheet(maya.p), sure); await toast(maya.p, said); };
  before(async () => {
    [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-move-hands.ts', gen1: process.env.GEN1_STATE!, vars: { live: { MOVES: 'chat:all' } } }), launch()]); maya = await someone(b, 'Maya'); tom = await someone(b, 'Tom', PHONE); await (await s.db('identity')).prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(maya.account).run(); ({ to, back } = await meet({ page: maya.p }, { page: tom.p, account: tom.account }));
  }, { timeout: 150_000 });
  after(async () => { await b?.close(); await s?.stop(); });

  step('what they’ve said to each other there is copied, counted, and everyone moved', { timeout: 200_000 }, async () => {
    ({ id: q.gate } = await tell(maya.p, to, 'Is the gate still stuck')); await until('Tom has it there', async () => { await sync(tom.p); return (await there(tom)).some((m) => m.id === q.gate); }); ({ id: q.oil } = await tell(tom.p, back, 'It is, so bring the oil', { replyTo: q.gate })); await tell(maya.p, to, 'Grüße from the 你好 café'); await tom.p.evaluate(([to, id]) => chats.ask('react', to, id, '❤️'), [back, q.gate] as const);
    q.file = (await maya.p.evaluate((to) => chats.ask<{ id: string }>('sendBlob', to, new File(['over the hill, left at the barn'], 'way.txt'), 'file'), to)).id;
    await until('Maya has all of it there', async () => { await sync(maya.p); const l = await there(maya); return l.length >= 4 && l.find((m) => m.id === q.gate)?.reactions['❤️'] === 1 && l.every((m) => !m.flight?.waiting); });
    // (what 1.0's client is still holding for Tom when the time comes: it was never sent, or never finished)
    await tom.d.context.route(/\/api\/pigeon\/messages$/, (r) => r.request().method() === 'POST' ? r.abort() : r.fallback()); await tell(tom.p, back, 'Written on the train').catch(() => {}); await tom.p.evaluate((id) => chats.ask('draft', id, 'I was about to say'), back); await until('it’s kept in his browser', async () => (await tom.p.evaluate(() => olderWay.has())).join() === 'outbox,drafts');
    for (const x of P()) { await comesRound(x); await ready(x); const c = await counts(x); assert.ok(c.here! >= 4); assert.equal(c.there, c.here, x.name); } await move('Move everyone’s chats here', 'Move them', 'Everyone’s chats are here now'); for (const x of P()) await isHome(x, 'here'); await tom.d.context.unrouteAll();
  });
  step('every message opens, the file with them; what was waiting has gone, once, and what was begun is there to finish', { timeout: 120_000 }, async () => {
    for (const x of P()) { const o = await opened(x), { here } = await counts(x); assert.deepEqual([o.open, o.all, o.why], [o.all, here, undefined], x.name); }
    await until('what was waiting is Maya’s', async () => (await found(maya, 'Written on the train')).length === 1); assert.deepEqual(await found(tom, 'Is the gate still stuck'), [`msg_${q.gate}`]); const chat = await chatOf(tom, 'Maya');
    assert.deepEqual(await tom.p.evaluate(async ([chat, id]) => { const f = (await talk.allOf(chat, 'files')).find((x) => x.line === id)!; return [f.file!.name, await (await talk.fileOf(f.line, f.file!.id)).text()]; }, [chat, `msg_${q.file}`] as const), ['way.txt', 'over the hill, left at the barn']);
    await at(tom.p, `/people/chat/${chat}`); await msg(tom.p, 'It is, so bring the oil').locator('.i-talk-quote', { hasText: 'Is the gate still stuck' }).waitFor(); await msg(tom.p, 'Is the gate still stuck').locator('.i-talk-marks', { hasText: '❤️' }).waitFor(); await tom.p.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('#pane textarea')?.value === 'I was about to say');
  });
  step('a device that’s never been here has all of it as well', { timeout: 120_000 }, () => newDevice(b, maya, ['Is the gate still stuck', 'It is, so bring the oil', 'Grüße from the 你好 café', 'Written on the train']));
  step('what’s said there afterwards is here too', { timeout: 90_000 }, async () => { await maya.p.evaluate(() => olderWay.say('Tom', 'Still in the old one')); await comesRound(tom); await until('Tom has it here', async () => (await found(tom, 'Still in the old one')).length === 1); });
  step('gone back: 1.0’s own client opens what was said here, and sends what was to go later when its time comes', { timeout: 300_000 }, async () => {
    const chat = await chatOf(maya, 'Tom'); await maya.p.evaluate(async ([chat, re]) => { await talk.say(chat, { t: 'Said in the new one', re }); await talk.say(chat, { t: 'Nine it is' }); }, [chat, `msg_${q.oil}`] as const); await until('Tom has both', async () => (await found(tom, 'Nine it is')).length === 1); await maya.p.evaluate((id) => talk.edit(id, { t: 'Ten it is' }), (await found(maya, 'Nine it is'))[0]!); await until('and as it was changed', async () => (await found(tom, 'Ten it is')).length === 1);
    await maya.p.evaluate((chat) => talk.later(chat, { t: 'By the clock' }, Date.now() + 100e3), chat); await until('it waits here', async () => (await (await s.db('chat')).prepare('SELECT count(*) AS n FROM later').first<{ n: number }>())!.n === 1); await move('Go back to the older Chat', 'Go back', 'Everyone’s chats are in the older InFlite again'); for (const x of P()) { await isHome(x, 'gen1'); await chatsReady(x.p); }
    const one = async (t: string) => { await sync(tom.p); return (await there(tom)).filter((m) => m.text === t); }, said = ['Said in the new one', 'Ten it is', 'Written on the train']; await until('it’s all there', async () => (await Promise.all(said.map(one))).every((l) => l.length === 1)); assert.equal((await one('Said in the new one'))[0]!.replyTo, q.oil); assert.equal((await one('Nine it is')).length, 0);
    await until('it’s booked there, and only there', async () => (await (await s.db('chat')).prepare('SELECT count(*) AS n FROM later').first<{ n: number }>())!.n === 0); assert.equal((await one('By the clock')).length, 0, 'not before its time'); assert.deepEqual(await maya.p.evaluate(() => moved.notSent.value), []); await until('it’s gone by itself', async () => (await one('By the clock')).length === 1, 150_000);
    await tell(tom.p, back, 'Back where we were');
  });
  step('moved again, and nothing’s doubled', { timeout: 200_000 }, async () => {
    for (const x of P()) { await comesRound(x); await ready(x); } await move('Move everyone’s chats here', 'Move them', 'Everyone’s chats are here now'); for (const x of P()) await isHome(x, 'here'); for (let i = 0; i < 2; i++) for (const x of P()) await comesRound(x);
    await until('all of it’s here', async () => (await Promise.all(P().map((x) => found(x, 'Back where we were')))).every((l) => l.length === 1)); for (const x of P()) for (const t of ['Is the gate still stuck', 'It is, so bring the oil', 'Written on the train', 'Still in the old one', 'Said in the new one', 'Ten it is', 'By the clock']) assert.equal((await found(x, t)).length, 1, `${x.name}: ${t}`); assert.equal((await found(maya, 'Nine it is')).length, 0); assert.deepEqual(wrong(P()), []);
  });
});
