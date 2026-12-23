// Mail that's played in the browser: a mailbox of invented letters that answers as InFlite's own does, held to the contract at
// every answer. It's for what a screen says and asks. What the real one does is for services/mail's tests, and mail.test.ts.
import type { BrowserContext, Request } from 'playwright'; import { routes, type AnswerOf } from '@inflite/contract';
type Row = AnswerOf<'mail.list'>['threads'][number]; type Letter = AnswerOf<'mail.thread'>['messages'][number]; type About = NonNullable<AnswerOf<'mail.thread'>['about']>; type Stop = NonNullable<About['stop']>; type Decided = Omit<AnswerOf<'mail.known'>['people'][number], 'address' | 'name'>;
export interface Thread { row: Row; box: string; letters: Letter[]; about: About | null }
export interface Told { path: string; body: Record<string, unknown> }

export const MINE = 'maya@inflite.ai', MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const names: Record<string, string> = { 'ada@lind.example': 'Ada Lind', 'tom@reyes.example': 'Tom Reyes', 'news@seedlings.example': 'Seedlings Weekly', 'hello@bikes.example': 'The Bike Shed', 'help@bank.example': 'Your bank' };
export const about = (address: string, o: Partial<About> = {}): About => ({ address, name: names[address] ?? '', sort: null, pictures: false, sure: true, stop: null, ...o });
export const stopBy = (way: Stop['way'], o: Partial<Stop> = {}): Stop => ({ way, to: way === 'mail' ? 'stop@seedlings.example' : 'seedlings.example', message: 'msg_news', state: 'can', ...(way === 'mail' ? { subject: 'Unsubscribe 48213' } : {}), ...(way === 'page' ? { href: 'https://seedlings.example/stop?u=1' } : {}), ...o });

export class Pretend {
  threads: Thread[] = []; asked: Told[] = []; senders = new Map<string, Decided>(); addresses: AnswerOf<'mail.addresses'>; crossing: AnswerOf<'mail.crossing'>['state'] = 'none'; /** what asking a sender to stop comes to */ stops: Stop['state'] = 'asked'; /** kept back until it's let go */ hold: Promise<unknown> | null = null; /** it can't be reached */ down = false; now = Date.now();
  constructor() { this.addresses = routes['mail.addresses'].output.parse({ addresses: [{ address: MINE, main: true, kind: 'inflite', state: 'on' }], domain: 'inflite.ai' }); }
  add(id: string, from: string, subject: string, o: { box?: string; ago?: number; row?: Partial<Row>; letters?: Partial<Letter>[]; about?: About | null; text?: string } = {}): Thread {
    const at = new Date(this.now - (o.ago ?? HOUR)).toISOString(), who = { name: names[from] ?? '', address: from }, text = o.text ?? `Hello Maya,\n\nThis is about ${subject.toLowerCase()}.`;
    const letters = (o.letters ?? [{}]).map((l, i): Letter => ({ id: `msg_${id}${i || ''}`, from: who, to: [{ name: 'Maya', address: MINE }], cc: [], at, html: null, text, images: 'none', files: [], state: 'received', came: MINE, proved: true, original: true, ...l }));
    const t: Thread = { box: o.box ?? 'inbox', letters, about: o.about === undefined ? about(from) : o.about, row: { id, subject, from: who.name || from, address: from, preview: text.replace(/\s+/g, ' ').slice(0, 120), at, unread: true, count: letters.length, labels: [], files: 0, found: [], ...o.row } }; this.threads.push(t); return t;
  }
  of(id: string) { return this.threads.find((t) => t.row.id === id)!; }
  /** What was asked of it, by route, that changes anything. */
  told(path: RegExp) { return this.asked.filter((a) => path.test(a.path)); }
  async on(c: BrowserContext) {
    await c.route((u) => /^\/v2\/mail(\/|$)/.test(u.pathname) && !u.pathname.startsWith('/v2/mail/files'), async (r) => {
      if (this.down) return r.abort('internetdisconnected'); const q = r.request(); if (this.hold) await this.hold; const x = this.answer(q); if (typeof x === 'string') return r.fulfill({ status: x === 'not_found' ? 404 : 400, json: { error: { code: x, message: x === 'not_found' ? 'That isn’t here.' : 'InFlite couldn’t do that. Try again in a minute.' } } });
      if (x instanceof Buffer) return r.fulfill({ body: x as Buffer, headers: { 'content-type': 'message/rfc822', 'content-disposition': 'attachment' } }); return r.fulfill({ body: JSON.stringify(x), contentType: 'application/json' });
    });
  }
  private answer(q: Request): object | string {
    const u = new URL(q.url()), path = `${q.method()} ${u.pathname.replace('/v2/mail', '')}`, body = (q.postDataJSON() ?? {}) as Record<string, any>, get = (k: string) => u.searchParams.get(k); if (q.method() !== 'GET') this.asked.push({ path, body });
    const id = decodeURIComponent(/^\w+ \/(?:threads|messages)\/([^/]+)/.exec(path)?.[1] ?? ''), t = this.threads.find((x) => x.row.id === id), newsy = (x: Thread) => !!x.row.news, there = (box: string) => this.threads.filter((x) => x.box === box), put = <N extends keyof typeof routes>(n: N, x: unknown) => routes[n].output.parse(x) as object;
    if (path === 'GET /access') return put('mail.access', { on: true });
    if (path === 'GET /threads') {
      const box = get('box') ?? 'inbox', words = get('q'), show = get('show'), sort = get('sort'), person = get('person'), late = this.threads.filter((x) => x.row.later && Date.parse(x.row.later) > this.now);
      let all = words ? this.threads.filter((x) => !['bin', 'spam'].includes(x.box)) : box === 'later' ? late : there(box).filter((x) => !late.includes(x));
      if (words) for (const w of words.toLowerCase().split(/\s+/)) all = all.filter((x) => w.startsWith('from:') ? `${x.row.from} ${x.row.address}`.toLowerCase().includes(w.slice(5)) : w === 'is:unread' ? x.row.unread : `${x.row.from} ${x.row.subject}`.toLowerCase().includes(w));
      if (sort) all = all.filter((x) => newsy(x) === (sort === 'updates')); if (show) all = all.filter(({ row: r }) => show === 'unread' ? r.unread : show === 'flagged' ? r.flag : r.files); if (person) all = all.filter((x) => x.row.address === person);
      all.sort((a, b) => b.row.at.localeCompare(a.row.at)); const from = Number(get('cursor') ?? 0), n = Number(get('limit') ?? 40), inbox = there('inbox'), unread = (news: boolean) => inbox.filter((x) => x.row.unread && newsy(x) === news).length, news = inbox.filter(newsy);
      return put('mail.list', { threads: all.slice(from, from + n).map((x) => x.row), next: all.length > from + n ? String(from + n) : null, unread: unread(true) + unread(false), ...(box === 'inbox' ? { split: { people: unread(false), updates: unread(true), from: [...new Set(news.map((x) => x.row.from))].slice(0, 3) } } : {}) });
    }
    if (path === 'POST /read') { const ids = body.threads as string[] | undefined, hit = this.threads.filter((x) => ids ? ids.includes(x.row.id) : x.box === 'inbox' && x.row.unread && x.row.at <= (body.until as string) && (!body.sort || newsy(x) === (body.sort === 'updates'))); for (const x of hit) x.row.unread = !!body.unread; return put('mail.read', { threads: hit.map((x) => x.row.id), more: false }); }
    if (path === 'POST /empty') { const gone = there(body.box).filter((x) => (x.row.binned ?? x.row.at) <= (body.until as string)); this.threads = this.threads.filter((x) => !gone.includes(x)); return put('mail.empty', { count: gone.length, more: false }); }
    if (path === 'PUT /senders') { const { address, ...what } = body as { address: string }, before = this.senders.get(address) ?? { sort: null, pictures: false, unwanted: false }, now = { ...before, ...what }; this.senders.set(address, now); for (const x of this.threads) if (x.row.address === address) { if (x.about) Object.assign(x.about, { sort: now.sort, pictures: now.pictures }); if (now.sort) x.row.news = now.sort === 'updates'; for (const l of x.letters) if (l.images !== 'none') l.images = now.pictures && l.proved ? 'shown' : 'blocked'; } return put('mail.sender', { before }); }
    if (path === 'GET /senders') return put('mail.known', { people: [...this.senders].map(([address, d]) => ({ address, name: names[address] ?? '', ...d })) });
    if (path === 'PATCH /addresses') { const a = this.addresses.addresses.find((x) => x.address === (body.address as string))!; if (body.mirror !== undefined) a.mirror = body.mirror ? 'on' : 'off'; return put('mail.address.set', this.addresses); }
    if (path === 'PATCH /settings') { if (body.asked) this.addresses.asked = true; return put('mail.settings', this.addresses); } if (path === 'GET /addresses') return put('mail.addresses', this.addresses);
    if (path === 'GET /crossing') return put('mail.crossing', { state: this.crossing, counts: [], same: true, stuck: [], waiting: 0, switched: null, direct: null, old: null, loud: 0, told: true, left: [], problem: null });
    if (/^GET \/messages\/[^/]+\/original$/.test(path)) return Buffer.from('Subject: As it came\n\nHello'); if (!t) return 'not_found';
    if (path.startsWith('DELETE')) { if (!['bin', 'spam'].includes(t.box)) return 'cannot'; this.threads = this.threads.filter((x) => x !== t); return { ok: true }; }
    if (path.startsWith('PATCH')) {
      const b = body as { unread?: boolean; box?: string; later?: string | null; flag?: boolean; chase?: string | null }, before = { unread: t.row.unread, box: t.box, later: t.row.later ?? null, flag: !!t.row.flag, chase: t.row.waits ?? null };
      if (b.unread !== undefined) t.row.unread = b.unread; if (b.box) { t.box = b.box === 'back' ? t.row.was ?? 'inbox' : b.box; delete t.row.binned; delete t.row.was; if (b.box === 'bin') Object.assign(t.row, { binned: new Date().toISOString(), was: before.box }); } if (b.flag !== undefined) t.row.flag = b.flag; for (const [k, v] of [['later', b.later], ['waits', b.chase]] as const) if (v) t.row[k] = v; else if (v === null) delete t.row[k]; return put('mail.change', { thread: t.row, before, box: t.box });
    }
    if (path.endsWith('/unsubscribe')) { const stop = t.about!.stop!, gone = body.archive ? there('inbox').filter((x) => x.row.address === t.row.address) : []; stop.state = this.stops; if (this.stops === 'failed') Object.assign(stop, { way: 'page', href: 'https://seedlings.example/stop?u=1' }); for (const x of gone) x.box = 'archive'; return put('mail.unsubscribe', { stop, threads: gone.map((x) => x.row.id) }); }
    if (path.endsWith('/wrong')) { const kept = this.wrongs.get(t.row.id) ?? []; if (body.undo) { t.row.found.push(...kept); this.wrongs.delete(t.row.id); } else { this.wrongs.set(t.row.id, t.row.found.filter((f) => f.ref === (body.ref as string))); t.row.found = t.row.found.filter((f) => f.ref !== (body.ref as string)); } return put('mail.wrong', { thread: t.row }); }
    return put('mail.thread', { thread: t.row, messages: t.letters.map((l) => get('images') === '1' && l.images === 'blocked' ? { ...l, images: 'shown' } : l), older: null, about: t.about });
  }
  private wrongs = new Map<string, Row['found']>();
}
/** A mailbox with something of everything in it. */
export function household(): Pretend {
  const m = new Pretend(), page = '<h1 style="color:#275">Seedlings</h1><p>What to sow this week.</p><img src="https://seedlings.example/open.png" width="300" height="60">';
  m.add('t_dinner', 'ada@lind.example', 'Dinner on Friday', { ago: 20 * MIN, text: 'Hello Maya,\n\nShall I bring dessert?\n\nAda' }); m.add('t_wheel', 'tom@reyes.example', 'The spare wheel', { ago: 2 * HOUR, row: { unread: false, flag: true } });
  m.add('t_minutes', 'ada@lind.example', 'Minutes of the meeting', { ago: DAY, row: { files: 2, unread: true } }); m.add('t_quote', 'tom@reyes.example', 'A quote for the roof', { ago: 3 * DAY, row: { unread: false, labels: ['No answer yet'] }, letters: [{ state: 'sent', from: { name: 'Maya', address: MINE }, to: [{ name: 'Tom Reyes', address: 'tom@reyes.example' }], text: 'Could you tell me what it would come to?' }], about: null });
  for (let i = 1; i <= 4; i++) m.add(`t_news${i > 1 ? i : ''}`, 'news@seedlings.example', `What to sow, week ${50 - i}`, { ago: (i * 7 - 6) * DAY / 2, row: { news: true, unread: i < 4 }, letters: [{ id: i > 1 ? `msg_news${i}` : 'msg_news', html: page, text: 'What to sow this week.', images: 'blocked' }], about: about('news@seedlings.example', { stop: stopBy('press'), opened: { of: 9, read: 0 } }) });
  m.add('t_booking', 'hello@bikes.example', 'Your bike is booked in', { ago: 5 * HOUR, row: { news: true, labels: ['orders-and-receipts-for-the-marsh-shop@lind.example'], found: [{ kind: 'booking', say: 'Service, 9 January at 09:30', ref: 'booking:b1' }] }, text: 'Your service is on 9 January at 09:30.' });
  m.add('t_bank', 'help@bank.example', 'Your account', { ago: 6 * HOUR, row: { labels: ['Unverified'] }, letters: [{ html: '<p>Sign in <a href="https://bank.example/">here</a></p><img src="https://bank.example/a.png">', text: 'Sign in here', images: 'blocked', proved: false }], about: about('help@bank.example', { sure: false }) });
  m.add('t_old', 'tom@reyes.example', 'An old plan', { box: 'bin', ago: 9 * DAY, row: { unread: false, binned: new Date(m.now - DAY).toISOString() } }); m.add('t_older', 'ada@lind.example', 'An older plan', { box: 'bin', ago: 12 * DAY, row: { unread: false, binned: new Date(m.now - 2 * DAY).toISOString() } }); m.add('t_prize', 'win@prizes.example', 'You have won', { box: 'spam', ago: DAY });
  return m;
}
