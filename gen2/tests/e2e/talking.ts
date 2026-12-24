// People talking, each at a device of their own, on a whole InFlite whose chats live here: every Worker real, the app as it's built, and
// what's done done by its screens. Shared by the tests of chats from end to end.
//
//   const t = await town(), maya = await person(t, 'Maya Lind'), tom = await person(t, 'Tom Reyes', { phone: true, friend: maya });
//   const chat = await friends(maya, tom)          the chat they have, made if they've none;   group(maya, 'Saturday walk', [tom, ada])
//   await maya.open(chat); await maya.say('Eight at the bridge?')      typed in the box and sent;   await tom.open(chat); await tom.heard('Eight at')
//   await maya.menu('Eight at', 'Edit')            a message's menu, by mouse or finger;   maya.button('Send')   maya.sheet   maya.toast('Sent')
//   await maya.attach('File', { name, mimeType, buffer })   put with what she's writing
//   await maya.cut(true)                           no connection, until false;   await maya.shut(); await maya.back('/people')   the app closed, and opened again
//   const desk = await another(maya)               the same person at a device of their own that they've just signed in on
//   await stranger(t, chat, sam)                   someone put in a group by the service, behind everyone's back;  false: taken out as quietly
//   await searched(t, ['the brass key'])           where any of these words are to be found in anything InFlite keeps: nowhere, for what's been said
import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as at } from 'node:path';
import type { Browser, BrowserContextOptions, Locator, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { PHONE, WIDE, device, join, type Device } from './people.ts'; import { services, stack, type Options, type Stack } from './stack.ts'; import type {} from './chat-people-hands.ts';

export interface Town { s: Stack; b: Browser; db: D1Database; /** where all of it is kept */ state: string; stop(): Promise<void> }
/** `outside`: what answers for the internet. The browser can film and record: what it hears and sees is made up. */
export async function town(o: Options = {}): Promise<Town> {
  const state = mkdtempSync(at(tmpdir(), 'town-')), started = await Promise.allSettled([stack({ entry: 'tests/e2e/chat-people-hands.ts', state, ...o }), launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })]), [s, b] = started;
  if (s.status === 'rejected' || b.status === 'rejected') { if (s.status === 'fulfilled') await s.value.stop(); if (b.status === 'fulfilled') await b.value.close(); rmSync(state, { recursive: true, force: true }); throw (started.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason; }
  const db = await s.value.db('chat'); for (const k of ['home', 'told']) await db.prepare("UPDATE facts SET v = 'here' WHERE k = ?1").bind(k).run();
  return { s: s.value, b: b.value, db, state, async stop() { try { await b.value.close(); } finally { await s.value.stop(); rmSync(state, { recursive: true, force: true }); } } };
}

/** Waits for something to be so, and gives it. What it's waiting for is always the thing itself, never a time. */
export async function until<T>(what: string, f: () => Promise<T | null | undefined | false> | T | null | undefined | false, ms = 20_000): Promise<T> {
  for (const end = Date.now() + ms; ; await new Promise((ok) => { setTimeout(ok, 60); })) { const x = await f(); if (x) return x; if (Date.now() > end) throw new Error(`It never came to this: ${what}.`); }
}

export type Person = ReturnType<typeof handsOf>;
/** Everything a person does, on whichever page of theirs is open now. */
function handsOf(t: Town, d: Device, name: string, account: string, phone: boolean) {
  const here = { t, d, name, account, phone, first: name.split(' ')[0]!, /** the page they're at */ p: d.page,
    get pane(): Locator { return here.p.locator('#pane'); }, get main(): Locator { return here.p.locator('#main'); }, get sheet(): Locator { return here.p.getByRole('dialog').last(); },
    /** the box they write in, and what's been said */ get box(): Locator { return here.pane.locator('textarea'); }, get log(): Locator { return here.pane.getByRole('log'); },
    /** by finger on a phone, and by mouse elsewhere: a mouse that's left where it was holds a toast there */ hit: (x: Locator) => phone ? x.tap() : x.click(), /** a button in the open item, such as a chat's own */ press: (label: string | RegExp) => here.hit(here.pane.getByRole('button', { name: label, exact: typeof label === 'string' })), button: (label: string | RegExp, exact = true): Locator => here.p.getByRole('button', { name: label, exact }), item: (label: string | RegExp): Locator => here.p.getByRole('menuitem', { name: label, exact: typeof label === 'string' }),
    /** somebody's line in People, or a group's */ line: (who: string): Locator => here.main.locator('.i-people-line', { hasText: who }),
    /** a message, by any of its words */ msg: (words: string | RegExp): Locator => here.log.locator('.i-talk-msg', { hasText: words }), /** the words of every message drawn, in order */ all: (): Promise<string[]> => here.log.locator('.i-talk-words').allTextContents(),
    /** Every sheet that's open is closed, by its own button. (Escape, once too often, closes the chat.) */
    async close() { const all = here.p.getByRole('dialog'); await until('nothing’s open over it', async () => { const n = await all.count(); if (n) await here.hit(all.last().getByRole('button', { name: 'Close', exact: true })).catch(() => {}); return !await all.count(); }); },
    toast: (words: string | RegExp) => here.p.locator('.i-toast', { hasText: words }).last().waitFor(), says: (words: string | RegExp) => here.p.getByText(words).first().waitFor(),
    go: (to: string) => here.p.evaluate((x) => { hands.router.go(x); }, to), async path(is: string | RegExp) { await here.p.waitForFunction((x) => new RegExp(x).test(location.pathname + location.search), typeof is === 'string' ? `^${is}$` : is.source); },
    /** in the app and connected, with everything there is for them here */ async ready() { await here.p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && talk.standing.value === 'ready' && !!talk.chats.value, undefined, { timeout: 40_000 }); await here.look(); },
    /** asks InFlite for whatever's new, and has it */ look: () => here.p.evaluate(() => talk.caughtUp()),
    /** what this device makes of a chat */ chat: (id: string) => here.p.evaluate((id) => talk.chats.value?.find((c) => c.id === id) ?? null, id),
    async open(chat: string) { await here.p.waitForFunction((id) => talk.chats.value?.some((c) => c.id === id), chat); const kind = (await here.chat(chat))!.kind; await here.go(`/people/${kind === 'group' ? 'group' : 'chat'}/${chat}`); await here.pane.locator('.i-chat-head h2', { hasText: (await here.chat(chat))!.name }).waitFor(); await here.box.or(here.pane.getByRole('alert')).first().waitFor(); },
    /** Put in the box, once nothing's open over it: nobody can write there until then, and what a test puts there is lost. */
    async write(words: string) { await here.p.waitForFunction(() => !document.querySelector('dialog')); await here.box.fill(words); },
    /** Written and sent, as they'd do it: by Enter, or by the button on a phone. It's on their screen when this is done, and may still be on its way. */
    async say(words: string) { await here.write(words); if (phone) await here.press('Send'); else await here.box.press('Enter'); await here.msg(words).last().waitFor(); },
    heard: (words: string | RegExp) => here.msg(words).last().waitFor(), /** what's said under it, or under the last of several together: Sent, Delivered, Read */ foot: (words: string | RegExp, is: string | RegExp) => here.log.locator('.i-talk-run', { has: here.p.locator('.i-talk-msg', { hasText: words }) }).last().locator('.i-talk-foot > :last-child', { hasText: is }).waitFor(),
    /** how it's going with one that isn't there yet; null once it is */ state: (words: string | RegExp, is: 'going' | 'waiting' | 'lost' | null) => until(`“${words}” is ${is ?? 'sent'}`, async () => (await here.msg(words).last().getAttribute('data-state')) === is),
    /** What can be done with a message, opened from the message itself, and one of them chosen. */
    async menu(words: string | RegExp, choose?: string | RegExp) {
      await here.msg(words).last().focus(); await here.p.keyboard.press('Enter'); const all = phone ? here.sheet : here.p.getByRole('menu'), o = { name: choose, exact: typeof choose === 'string' }; await all.waitFor(); if (choose !== undefined) await here.hit(phone ? all.getByRole('button', o) : all.getByRole('menuitem', o).or(all.getByRole('menuitemcheckbox', o)));
    },
    /** Files put with what they're writing, by the button for them: 'Photos and videos', 'Photo, seen once' or 'File'. */
    async attach(what: string, ...files: { name: string; mimeType: string; buffer: Buffer }[]) { await here.press('Add something'); const [c] = await Promise.all([here.p.waitForEvent('filechooser'), here.press(what)]); await c.setFiles(files); await here.pane.getByRole('list', { name: 'What’s about to go' }).getByRole('listitem').nth(files.length - 1).waitFor(); },
    async cut(on: boolean) { await d.context.setOffline(on); await here.p.waitForFunction((on) => hands.data.online.value === !on, on); },
    /** Closed, with nothing of it open. */ async shut() { await Promise.all(d.context.pages().map((p) => p.close())); },
    /** Opened again. With no connection it comes from what's on the device. */ async back(path = '/people', connected = true) { here.p = d.page = settled(await d.tab(path)); if (connected) await here.ready(); else await here.p.waitForFunction(() => !!talk.chats.value); return here; },
    /** Nothing's gone wrong on any page of theirs. */ fine() { assert.deepEqual(d.errors, [], name); },
  }; return here;
}
const settled = (p: Page) => { p.setDefaultTimeout(15_000); return p; };

// (each is at an address of their own, as they'd be, so that a minute of everybody at once isn't a minute of anyone's)
let homes = 0; const comes = async (t: Town, o: { phone?: boolean; path?: string } & BrowserContextOptions): Promise<Device> => { const { phone, ...more } = o, d = await device(t.b, t.s, { ...(phone ? PHONE : WIDE), ...more }); await d.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `192.0.2.${++homes}` }); settled(d.page); return d; };
/** Someone joins. `friend`: invited by them, and so in a chat with them as soon as they're here. `link`: a link of its own to join by. */
export async function person(t: Town, name: string, { friend, link, ...o }: { phone?: boolean; friend?: Person; link?: string; path?: string } & BrowserContextOptions = {}): Promise<Person> {
  const by = link ?? (friend ? await friend.p.evaluate(async () => { const go = () => hands.data.call('invite.make', { body: { role: 'member', friend: true } }); return (await go().catch(async () => { await hands.session.confirm(); return go(); })).url; }) : await t.s.invite()), d = await comes(t, o), { account } = await join(d, by, name), x = handsOf(t, d, name, account, !!o.phone); await x.ready(); return x;
}
/** The same person at another device, signed in there by their recovery key. `first`: what's to be done with the device before they have. */
export async function another(x: Person, { first, ...o }: { phone?: boolean; first?: (d: Device) => Promise<unknown> } & BrowserContextOptions = {}): Promise<Person> {
  const code = await x.p.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }), d = await comes(x.t, { ...o, path: '/signin' }); await first?.(d); await d.page.evaluate(async (code) => { await hands.session.recoverWith(code); hands.router.go('/people'); }, code); const y = handsOf(x.t, d, x.name, x.account, !!o.phone); await y.ready(); return y;
}

/** The chat these two have. If they've none, one asks and the other says yes. */
export async function friends(a: Person, b: Person): Promise<string> {
  const has = () => a.p.evaluate((who) => talk.chats.value?.find((c) => c.kind === 'friend' && !c.over && c.people.some((p) => p.account === who))?.id, b.account); await a.p.evaluate(() => talk.caughtUp());
  if (!await has()) { await a.p.evaluate((account) => talk.ask({ account }), b.account); const id = await until(`${b.first} is asked`, () => b.p.evaluate((who) => talk.asks.value.find((x) => x.account === who)?.id, a.account)); await b.p.evaluate((id) => talk.answer(id, true), id); }
  const id = await until(`${a.first} has a chat with ${b.first}`, has); await b.p.waitForFunction((id) => talk.chats.value?.some((c) => c.id === id), id); return id;
}
/** A group, once everybody in it has it. */
export async function group(by: Person, name: string, who: Person[]): Promise<string> {
  for (const x of who) await friends(by, x); const id = await by.p.evaluate(([name, who]) => talk.group(name, who), [name, who.map((x) => x.account)] as [string, string[]]); await Promise.all([by, ...who].map((x) => x.p.waitForFunction((id) => talk.chats.value?.some((c) => c.id === id), id))); return id;
}
/** The service puts someone in a group that nobody there added, or takes them out. Nobody's told: each of their devices finds out as it next looks. */
export async function stranger(t: Town, chat: string, who: Person, there = true): Promise<void> {
  const told = [...new Set([...(await t.db.prepare('SELECT account FROM members WHERE chat = ?1 AND left IS NULL').bind(chat).all<{ account: string }>()).results.map((x) => x.account), who.account])], tell = (a: string, kind: string, id: string) => [
    t.db.prepare('UPDATE people SET seq = seq + 1 WHERE account = ?1').bind(a), t.db.prepare('INSERT INTO feed (account, kind, id, chat, seq) SELECT account, ?2, ?3, ?4, seq FROM people WHERE account = ?1 ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq').bind(a, kind, id, chat)];
  await t.db.batch([there ? t.db.prepare('INSERT INTO members (chat, account, joined, "read") SELECT id, ?2, last + 1, last FROM chats WHERE id = ?1').bind(chat, who.account) : t.db.prepare('DELETE FROM members WHERE chat = ?1 AND account = ?2').bind(chat, who.account), ...told.flatMap((a) => [...tell(a, 'chat', chat), ...(a === who.account ? [] : tell(a, 'person', who.account))])]);
}

/** Every place where any of these is to be found, as it is or in base64: each row of every service's database, each file by its name, and then every byte
 *  on the disk under them all, which has what the first two don't: a row that's been deleted, and what's kept for the devices that are connected. */
export async function searched(t: Town, words: string[]): Promise<string[]> {
  const enc = new TextEncoder(), forms = words.flatMap((w) => { const raw = Buffer.from(enc.encode(w)), wide = Buffer.from(w, 'utf16le'), as = [raw, wide, Buffer.from(JSON.stringify(w).slice(1, -1))];
    // (base64 has three ways to write the same bytes, by where they fall. The ends of each, which their neighbours change, are left off)
    for (const n of [0, 1, 2]) { const t = Buffer.concat([Buffer.alloc(n), raw]).toString('base64').replace(/=+$/, '').slice(n ? n + 1 : 0, -2); as.push(Buffer.from(t), Buffer.from(t.replaceAll('+', '-').replaceAll('/', '_'))); } return as.map((b) => ({ w, b })); }), found = new Set<string>(), look = (where: string, b: Buffer) => { for (const f of forms) if (b.includes(f.b)) found.add(`${where}: ${f.w}`); };
  for (const service of services) {
    const db = await t.s.db(service).catch(() => null); if (db) for (const { name } of (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").all<{ name: string }>()).results) for (const r of (await db.prepare(`SELECT * FROM "${name}"`).all()).results) for (const [k, v] of Object.entries(r)) look(`${service} ${name}.${k}`, Array.isArray(v) || v instanceof ArrayBuffer ? Buffer.from(v as number[]) : Buffer.from(String(v)));
  }
  // (a database puts its side file away once what's in it is in its main one, which may have been read before that: so with one gone, all of them are read again)
  const disk = () => { for (const f of readdirSync(t.state, { recursive: true, withFileTypes: true })) if (f.isFile()) look('the disk', readFileSync(at(f.parentPath, f.name))); };
  for (let i = 1; ; i++) try { disk(); break; } catch (e) { if (i > 5 || (e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; await new Promise((ok) => { setTimeout(ok, 200); }); }
  return [...found].sort();
}
