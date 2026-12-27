// The calendars someone follows in the first generation, read here from their own addresses once their diary has moved. The address
// opens a calendar to whoever has it, so that generation says it to nobody but InFlite 2, by a route (functions/_gen2.js) it may not
// have been taught yet. Without it they're asked for by name, and go on arriving through it: whichever it is, that's what's looked at
// here. It needs a running first generation (see gen1.test.ts). Whoever's they are joins InFlite 2 first, so nobody else's is touched.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { randomBytes } from 'node:crypto'; import { globSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
import { Response as Said } from 'miniflare'; import type { Browser } from 'playwright'; import type { AnswerOf } from '@inflite/contract';
import { launch } from '../../tools/browser.mjs'; import { device, join, type Device } from './people.ts'; import { gen1Of, stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null, wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, secs = 90): Promise<T> { for (const end = Date.now() + secs * 1000; Date.now() < end; await wait(700)) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); }

const CLUB = 'https://calendar.google.com/calendar/ical/club%40home.example/private-0123456789abcdef/basic.ics', WORK = 'https://outlook.office365.com/owa/calendar/maya@home.example/0123456789/calendar.ics', SECRET = /private-0123|owa\/calendar|0123456789\/calendar/;
const ymd = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), ics = (...titles: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Example//EN\r\n${titles.map((t, i) => `BEGIN:VEVENT\r\nUID:${t}\r\nSUMMARY:${t}\r\nDTSTART:${ymd(i + 1)}T090000Z\r\nDTEND:${ymd(i + 1)}T100000Z\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
const FEEDS: Record<string, string> = { [CLUB]: ics('Swimming', 'Netball'), [WORK]: ics('Stand-up') };

let s: Stack, b: Browser, d: Device, q: DatabaseSync, user = '', taught = false; const asked: string[] = [];
/** The route, asked as InFlite asks it, or as somebody who isn't. */
const ask = async (key: string | null, id: string) => { const r = await fetch(`http://127.0.0.1:${g!.ports.account}/api/account/gen2/calendars`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://inflite.ai', ...key ? { 'x-gen2-key': key } : {} }, body: JSON.stringify({ id }) }); return { s: r.status, t: await r.text() }; };
before(async () => {
  if (!g) return;
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { live: { MOVES: 'diary:ask' } }, outside: (u) => {
    if (u.pathname === '/dns-query') return Said.json({ Status: 0, Answer: u.searchParams.get('type') === 'A' ? [{ name: u.searchParams.get('name'), type: 1, TTL: 60, data: '151.101.0.144' }] : [] });
    if (FEEDS[u.href]) asked.push(u.href); return FEEDS[u.href] ? new Said(FEEDS[u.href], { headers: { 'content-type': 'text/calendar' } }) : new Said('no', { status: 503 });
  } }), launch()]);
  d = await device(b, s); const { account } = await join(d, await s.invite(), 'Maya'); user = (await (await s.db('identity')).prepare('SELECT gen1 FROM accounts WHERE id = ?').bind(account).first<{ gen1: string }>())!.gen1;
  for (const f of globSync(`${folder}/gf/v3/d1/**/*.sqlite`)) { const x = new DatabaseSync(f); x.exec('PRAGMA busy_timeout = 8000'); try { x.prepare('SELECT COUNT(*) FROM ifl_calendars').get(); q = x; break; } catch { x.close(); } }
  await until('an account there', async () => q.prepare('SELECT 1 FROM pg_users WHERE id = ?').get(user)); const t = Date.now(), add = q.prepare('INSERT INTO ifl_calendars (user_id, id, name, url, contents, version, modified, synced, timezone) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)');
  for (const [name, url, contents] of [['Club fixtures', CLUB, FEEDS[CLUB]], ['Work', WORK, FEEDS[WORK]], ['School terms', '', ics('Term starts')]] as const) add.run(user, randomBytes(16).toString('hex'), name, url, contents!, t, t, 'Europe/London');
  const r = await ask(g.keys.gen2, user); taught = r.s === 200;
  // (one that has been taught, and says this account has gone, is a fault: never taken for one that hasn’t)
  if (!taught) { assert.equal(r.s, 404, r.t); assert.doesNotMatch(r.t, /"account"/); }
}, { timeout: 180_000 });
after(async () => { await b?.close(); await s?.stop(); q?.close(); });

test('it says where someone’s calendars are to InFlite alone', { skip, timeout: 60_000 }, async (t) => {
  if (!taught) return t.skip('this first generation hasn’t been taught to say');
  const { calendars } = JSON.parse((await ask(g!.keys.gen2, user)).t) as { calendars: { id: string; name: string; url: string | null; timezone: string }[] }; assert.deepEqual(calendars.map((c) => [c.name, c.url, c.timezone]), [['Club fixtures', CLUB, 'Europe/London'], ['School terms', null, 'Europe/London'], ['Work', WORK, 'Europe/London']]);
  for (const key of [null, `${g!.keys.gen2}x`]) { const r = await ask(key, user); assert.equal(r.s, 401); assert.doesNotMatch(r.t, SECRET); }
});
test('each is here once after the move: from its own address, or through the older one until it’s connected', { skip, timeout: 400_000 }, async () => {
  type Move = AnswerOf<'moves.list'>['moves'][number]; const move = () => d.page.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'diary')) as Promise<Move | undefined>, calendar = async () => (await move())?.parts.find((p) => p.name === 'Calendar');
  const events = async () => (await d.page.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'event', limit: 100 } })).items)).map((e) => [e.title, e.source.replace(/~.*/, '~')]).sort(([x], [y]) => x! < y! ? -1 : 1), direct = [['Netball', 'calendar-link~'], ['Stand-up', 'calendar-link~'], ['Swimming', 'calendar-link~'], ['Term starts', 'inflite']], through = direct.map(([t, from]) => [t, from === 'inflite' ? from : 'gen1-calendar']);
  await until('they arrive through the older one', async () => (await events()).length === 4); asked.length = 0; await d.page.evaluate(() => hands.data.call('moves.start', { params: { id: 'diary' }, body: { quiet: true } }));
  let last: unknown; const want = taught ? direct : through;
  await until(taught ? 'they come from their own addresses' : 'they’re asked for by name', async () => { const c = await calendar(); last = [c, await events()]; assert.notEqual(c?.state, 'stuck', JSON.stringify(last)); return c?.state === 'moved' && (taught ? !c.needs : c.needs === 'calendars') && JSON.stringify(await events()) === JSON.stringify(want); }, 300).catch((e: Error) => { throw new Error(`${e.message}. It’s ${JSON.stringify(last)}`); });
  const c = (await calendar())!; if (taught) assert.deepEqual([...new Set(asked)].sort(), [CLUB, WORK]); else { assert.match(c.note!, /^Connect “Club fixtures” and “Work” again by their own address\. Until then they still arrive through the older InFlite\./); assert.deepEqual(asked, []); }
  // (the address is a key: no screen has it, and what's kept here has it locked)
  const live = await s.db('live'), kept = [...(await live.prepare('SELECT * FROM moves').all()).results, ...(await live.prepare('SELECT * FROM connections').all()).results], shown = await d.page.evaluate(async () => [await hands.data.call('moves.list'), await hands.data.call('connections.list'), (await hands.data.call('items.list', { query: { type: 'event', limit: 100 } })).items]);
  assert.doesNotMatch(JSON.stringify([kept, shown]), SECRET); assert.deepEqual(d.errors, []);
});
