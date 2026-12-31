// The household says.test.ts and heard.test.ts are about: scene.ts's own, with two friends of Maya's in Chat who share no space with anyone, and what answers for the internet.
import { Response as Said } from 'miniflare'; import type { AnswerOf } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { addDays, dayAt } from '../../app/src/parts/words.ts';
import { device, join } from './people.ts'; import { outside, scene, ZONE, type Someone } from './scene.ts'; import { stack, type Options } from './stack.ts'; import { usual, watching } from './says.ts'; import { insideOf, type World } from './says-ways.ts';

/** `page`: Maya's own browser is left open, and nobody's answers are watched from here. */
export async function household({ page = false, ...o }: Options & { page?: boolean } = {}): Promise<{ x: World; stop(): Promise<void> }> {
  /** what's in the calendar that's joined by its link */ const fixtures = { titles: ['Darts'] }, day = addDays(dayAt(ZONE, Date.now()), 1).replaceAll('-', '');
  const ics = () => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Darts//EN\r\nX-WR-CALNAME:Darts\r\n${fixtures.titles.map((t, i) => `BEGIN:VEVENT\r\nUID:${i}@darts.example\r\nSUMMARY:${t}\r\nDTSTART:${day}T1${5 + i}0000Z\r\nDTEND:${day}T1${6 + i}0000Z\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
  const [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', ...o, outside: (u) => u.href === 'https://darts.example/all.ics' ? new Said(ics(), { headers: { 'content-type': 'text/calendar' } }) : outside(u) }), launch()]), stop = async () => { await b.close(); await s.stop(); };
  try {
    const c = await scene(s, b, { open: page ? ['maya'] : [] }), { maya, tom, ada, ids } = c, p = await b.newPage({ viewport: { width: 240, height: 240 } }), jpeg = new Uint8Array(await p.screenshot({ type: 'jpeg' })); await p.close();
    // (as if Chat had always lived here)
    const chat = await s.db('chat'); await chat.batch([chat.prepare("UPDATE facts SET v = 'here' WHERE k = 'home'"), chat.prepare("UPDATE facts SET v = 'here' WHERE k = 'told'")]); let n = 0;
    const friend = async (name: string): Promise<Someone> => {
      const { url } = await maya.ok('invite.make', '/v2/invites', { method: 'POST', body: { role: 'member', friend: true } }), d = await device(b, s), { account } = await join(d, url, name), k = (await d.context.cookies()).find((y) => y.name === '__Host-inflite')!, cookie = `${k.name}=${k.value}`, ip = `198.51.100.${200 + ++n}`; await d.close();
      const ok: Someone['ok'] = async (_, path, { method = 'GET', body } = {}) => { const raw = body instanceof Uint8Array, r = await fetch(s.url + path, { method, headers: { cookie, 'cf-connecting-ip': ip, ...(method === 'GET' ? {} : { origin: s.url }), ...(body === undefined ? {} : { 'content-type': raw ? 'application/octet-stream' : 'application/json' }) }, body: body === undefined ? undefined : raw ? body as Uint8Array<ArrayBuffer> : JSON.stringify(body) }), text = await r.text(); if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`); return JSON.parse(text) as never; };
      return { name, account, cookie, device: d, ok, make: async (it) => (await ok('items.make', '/v2/items', { method: 'POST', body: it }) as AnswerOf<'items.make'>).item, file: () => Promise.reject(new Error('No files of theirs are wanted.')) };
    };
    const jo = await friend('Jo Reyes'), ben = await friend('Ben Nolan'), all = [maya, tom, ada, jo, ben];
    // (Fitness begins for somebody when it's first opened, and settles a few seconds later: that's been done long ago)
    for (const who of all) { await who.ok('fitness.get', '/v2/fitness'); await who.ok('astra.home', '/v2/astra'); if (who !== ben) await who.ok('astra.open', '/v2/astra/open', { method: 'POST' }); }
    // (a photo each, so that whose anybody may see shows)
    for (const who of [tom, jo, ben]) await who.ok('photo.put', '/v2/photos/me', { method: 'PUT', body: jpeg });
    const threads = (await maya.ok('mail.list', '/v2/mail/threads')).threads;
    await new Promise((r) => setTimeout(r, 7000));
    const x: Omit<World, 'w'> = { ...c, s, jo, ben, jpeg, got: {}, fixtures, inside: insideOf(s) }; if (page) return { x: x as World, stop };
    const w = await watching(s, all, usual({ items: [ids.dinner, ids.lisbon, ids.vote, ids.longRide, ids.shopping, ids.warranty, ids.folder], people: [ids.nan, ids.tomPerson, jo.account], sessions: [], rides: [], threads: threads.map((t) => t.id) }, ZONE));
    return { x: { ...x, w }, stop: async () => { w.close(); await stop(); } };
  } catch (e) { await stop(); throw e; }
}
