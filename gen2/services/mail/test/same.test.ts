// Mail's reader, and what finds bookings, parcels and bills, came here from the first generation's Mail. While that's still
// beside this, everything's read by both and has to come out the same: a mend made to one is made to the other, or what it
// changed is named in DIFFERS with why. This goes when email/ does; readers.test.ts stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { uncommented } from '../../../tools/source.mjs';
import { corpus } from '../reader/mail-read/tools/compare.mjs';
import { samples, zone } from './samples.ts';

process.env.TZ = 'UTC';   // as a Worker's is
type Module = Record<string, (...given: unknown[]) => unknown>;
const OLD = '../../../../email/', here = join(import.meta.dirname, '../reader'), there = join(import.meta.dirname, OLD, 'src'), skip = !existsSync(join(there, 'reader.js')) && 'the first generation’s Mail is gone';
const NAMES = ['reader', 'read', 'read-rs', 'without-css', 'tags', 'quote', 'time-change', 'attachment-export', 'repeat', 'spot', 'parcels', 'bills'] as const, now = Date.UTC(2026, 11, 20);
const all = async (dir: string) => Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await import(join(dir, `${n}.js`)) as Module]))) as Record<(typeof NAMES)[number], Module>;
const ours = await all(here), theirs = skip ? ours : await all(there);

/** What's been made better here and not there, and why: 'parcels.js RETURNS' for a function or a list, 'mail-read/src/read.rs' for
 *  a file of the reader in Rust. `asks` is for one that's answered otherwise now, and says to which questions, by how they're
 *  asked below: /^parcels: /, say. Nothing else may differ, and one that no longer does is taken out. */
type Differs = Record<string, { why: string; asks?: RegExp }>; const DIFFERS: Differs = {
  'quote.js linkify': { why: 'a link in plain words took in the > or the quote straight after it, so what was sent led nowhere', asks: /^(?:linked|sent): / },
  'quote.js textToHtml': { why: 'linkify is given the words as they were typed, and escapes them itself' },
};
/** What's differed so far, of what's named. */
const met = new Set<string>();
/** Of these, by name, the ones that aren't the same there and aren't named as different. */
function changed(file: string, a: Map<string, string>, b: (name: string, text: string) => boolean, differs = DIFFERS, seen = met): string[] {
  return [...a].filter(([name, text]) => !b(name, text)).filter(([name]) => { const key = `${file}${name}`; if (!differs[key]) return true; seen.add(key); return false; }).map(([name, text]) => `${name}: ${text}`);
}
/** Whether two answers may both stand: they're the same, or it's a question that something named is known to answer otherwise. */
function stands(what: string, a: unknown, b: unknown, differs = DIFFERS, seen = met): boolean {
  if (isDeepStrictEqual(a, b)) return true; const by = Object.keys(differs).filter((k) => differs[k]!.asks?.test(what)); for (const k of by) seen.add(`${k} asks`); return by.length > 0;
}
/** What's named and needn't be: it's the same again, or is asked nothing that shows it. */
const stale = (differs = DIFFERS, seen = met) => Object.entries(differs).flatMap(([k, d]) => [k, ...(d.asks ? [`${k} asks`] : [])]).filter((k) => !seen.has(k));
/** What only the first generation has: what kept things in its own database, and gave them to its own pages. */
const LEFT: Partial<Record<(typeof NAMES)[number], string>> = {
  quote: 'quoteFrom', 'attachment-export': 'exportAttachment', parcels: 'keepParcels parcelsCard threadParcels', bills: 'keepBills billsCard threadBills',
  spot: 'spotOn switches zoneOf keepBookings spotStored readBack setSpot spotState aheadOf spotCard threadSpots hideSpot wrongSpot threadOfSpot ensureSchema',
};
/** What only this has: cleanMessageId was in its db.js, and returnBy was its own business. */
const NEW: typeof LEFT = { read: 'cleanMessageId', parcels: 'returnBy' };

/** Asks both the same thing, and holds them to one answer, or to failing in the same way. */
async function both(what: string, f: (m: typeof ours) => unknown): Promise<unknown> {
  const say = async (m: typeof ours) => { try { return { it: await f(m) }; } catch (e) { if (/is not a function/.test(String(e))) throw e; return { failed: String(e) }; } }, [a, b] = [await say(ours), await say(theirs)];
  if (!stands(what, a, b)) assert.deepEqual(a, b, what);
  return a.it;
}
interface Page { html: string; text: string; subject: string; sender: string; files?: unknown[]; fromName?: string; at?: number }
/** Everything there is to find in one message, in two places' time. */
async function found(what: string, p: Page): Promise<number> {
  let n = 0; const count = (x: unknown) => { n += (x as unknown[] | undefined)?.length ?? 0; };
  for (const z of [zone, 'America/New_York']) {
    const given = { html: p.html, text: p.text, subject: p.subject, sender: p.sender, fromName: p.fromName ?? '', mailDate: p.at ?? now, zone: z };
    count(await both(`bookings: ${what}, ${z}`, (m) => m.spot.spotEmail!({ html: p.html, attachments: p.files ?? [], sender: p.sender, zone: z }))); count(await both(`parcels: ${what}, ${z}`, (m) => m.parcels.parcelsOf!(given))); count(await both(`bills: ${what}, ${z}`, (m) => m.bills.billsOf!(given)));
  }
  return n;
}
/** Every way words and pages are read or written. */
async function worded(what: string, s: string): Promise<void> {
  const quote = { header: 'On 3 Nov 2026 at 14:02, Tom Reed wrote:', html: s, text: '', forward: false };
  for (const [name, f] of Object.entries<(m: typeof ours) => unknown>({
    words: (m) => m.quote.htmlToText!(s), body: (m) => m.quote.bodyInner!(s), linked: (m) => m.quote.textToHtml!(s), preview: (m) => [m.read.snippet!(s, ''), m.read.snippet!('', s)], plain: (m) => [m['without-css'].withoutCss!(s), m.spot.plain!(s), m.spot.cut!(s, 40), m.spot.entities!(s), m.parcels.textOf!(s, ''), m.parcels.textOf!('', s)],
    parts: (m) => [m.spot.jsonLd!(s), m.spot.microdata!(s), m.spot.dropBlocks!(s)], sent: (m) => [m.quote.personalMessage!(s, { name: 'Ada Marsh', from: 'ada@post.example', signature: 'Ada' }, { quote }), m.quote.personalMessage!('Hello', { name: '', from: 'ada@post.example' }, { richHtml: s, quote }), m.quote.withQuote!(s, { ...quote, forward: true })],
    time: (m) => m['time-change'].proposedTime!({ id: 'one', folder: 'inbox', snippet: s }), file: (m) => m['attachment-export'].attachmentDisposition!(s), rule: (m) => m.repeat.parseRule!(s), day: (m) => [m.parcels.dayIn!(s, now, zone), m.parcels.windowIn!(s)], tags: (m) => { const end = m.tags.tagEnds!(s) as (i: number) => number; return [...s.slice(0, 3000).matchAll(/<\w+/g)].map((x) => end(x.index + x[0].length)); },
  })) await both(`${name}: ${what}`, f);
}

test('there’s the same to ask of each, less what kept things in its own database', { skip }, () => {
  const words = (s = '') => s.split(' ').filter(Boolean); for (const n of NAMES) assert.deepEqual(Object.keys(ours[n]).filter((k) => !words(NEW[n]).includes(k)).sort(), Object.keys(theirs[n]).filter((k) => !words(LEFT[n]).includes(k)).sort(), `${n}.js`);
  // (and the couriers, shops, companies and limits they go by)
  const spelt = (m: Module) => new Map(Object.entries(m).filter(([, v]) => typeof v !== 'function').map(([k, x]) => [k, JSON.stringify(x, (_, v: unknown) => typeof v === 'function' || v instanceof RegExp ? String(v) : v instanceof Set ? [...v] : v)])); assert.match([...spelt(ours.parcels).values()].join(), /royalmail.*zara/s);
  for (const n of NAMES) { const b = spelt(theirs[n]); assert.deepEqual(changed(`${n}.js `, spelt(ours[n]), (k, v) => b.get(k) === v), [], `what ${n}.js knows`); }
});
/** Each function and list of a file by itself, with no comments, by its name (or by what it says, if it has none): what's imported, what's exported and where the Rust half is are each folder's own. */
const partsOf = (text: string) => new Map(uncommented(text).split(/\n(?=[^\s)\]}])/).map((x) => x.replace(/^export /, '').replaceAll('../rs/mail-read/', './mail-read/').replace(/\s+/g, ' ').trim()).filter((x) => x && !x.startsWith('import ')).map((x) => [/^(?:async )?(?:function\*?|const|let|class) (\w+)/.exec(x)?.[1] ?? x, x]));
test('every function and list here is written as it is there, so a mend to either shows even where no message below would', { skip }, () => {
  // (cleanMessageId is from db.js)
  const parts = (file: string) => partsOf(readFileSync(file, 'utf8'));
  for (const n of NAMES) { const a = parts(join(here, `${n}.js`)), b = new Set([...parts(join(there, `${n}.js`)).values(), ...(n === 'read' ? parts(join(there, 'db.js')).values() : [])]); assert.ok(a.size); assert.deepEqual(changed(`${n}.js `, a, (_, x) => b.has(x)), [], `${n}.js`); }
});
test('the reader in Rust is byte for byte the same, with everything it’s made from and tried on', { skip }, () => {
  // (what stops one made to be too much, and so what's built from it, is only here: the older Mail is on its way out.) (Otherwise only what says where things are is different: its README and the tools run beside it. And who the samples made for it are to, who's invented here, and as long)
  const list = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name))).filter((f) => /^(src|vendor|fuzz|corpus|pkg)\/|^Cargo\./.test(f)).sort(), a = join(here, 'mail-read'), b = join(there, '../rs/mail-read');
  const same = (f: string) => ['src/read.rs', 'src/text.rs', 'pkg/mail_read_bg.wasm'].includes(f) || existsSync(join(a, f)) && existsSync(join(b, f)) && readFileSync(join(a, f), 'latin1') === readFileSync(join(b, f), 'latin1').replace(/^To: \w{6}@inflite\.ai(?=\r?$)/m, 'To: maya@post.example').replace(/^To: \w@inflite\.ai(?=\r?$)/m, 'To: m@me.example');
  assert.ok(list(a).length > 450); assert.deepEqual(changed('mail-read/', new Map([...list(a), ...list(b)].map((f) => [f, 'not the same'])), same), []);
});
test('every awkward message is read the same by both, whichever way it’s read, and holds the same', { skip }, async () => {
  const crashes = join(here, 'mail-read/fuzz/crashes'), messages = [...corpus(), ...readdirSync(crashes).map((name) => ({ name, raw: new Uint8Array(readFileSync(join(crashes, name))) }))]; assert.ok(messages.length >= 395);
  for (const { name, raw } of messages) {
    let read: { html: string; text: string; subject: string; from: { email: string }; fromName: string; date: number; attachments: { filename: string; type: string; content: unknown; method: string | null }[] } | undefined;
    for (const mode of ['js', 'rust', 'shadow']) read = await both(`${mode}: ${name}`, (m) => m.reader.readIncoming!(raw, { envelopeFrom: 'x@lane.example', id: 'msg_1', domain: 'inflite.ai', now }, mode, { log: () => {} })) as typeof read ?? read;
    if (!read) continue; const { html, text, subject, fromName, date: at } = read, files = read.attachments.map((a) => ({ filename: a.filename, mimeType: a.type, content: a.content, method: a.method }));
    // (as whoever wrote it, and as a courier, a shop and a company whose messages are looked at)
    for (const sender of [read.from.email, 'no-reply@evri.com', 'orders@zara.com', 'hello@octopus.energy']) await found(`${name} from ${sender}`, { html, text, subject, fromName, files, at, sender });
    await worded(name, html || text); await worded(`${name}’s subject`, subject);
  }
});
test('what’s booked, sent and owed is found the same by both', { skip }, async () => {
  for (const s of samples) { assert.ok(await found(s.what, s) >= 1, s.what); await worded(s.what, s.html || s.text); }
  // (one that names a company, from somewhere that only looks like it)
  for (const sender of ['no-reply@evri-redelivery.example', 'hello@octopus.energy.example']) for (const s of samples.filter((x) => x.holds !== 'booking')) assert.equal(await found(`${s.what} from ${sender}`, { ...s, sender }), 0);
});
test('everything the first generation’s own tests say to it is answered the same here', { skip }, async () => {
  // (all that's in quotes in them is asked of every reader: more odd words than anyone would think to write down twice)
  const dir = join(there, '../../tests'), said = new Set(readdirSync(dir).filter((f) => /^mail-.*\.c?m?js$/.test(f)).flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\[\s\S]|[^`\\])*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? ''))); assert.ok(said.size > 1000);
  for (const s of said) { await worded(JSON.stringify(s.slice(0, 80)), s); await found(JSON.stringify(s.slice(0, 80)), { html: s, text: '', subject: s.slice(0, 80), sender: 'hello@octopus.energy' }); }
});
test('repeats, trips, histories and proof come out the same', { skip }, async () => {
  const wall = { y: 2026, mo: 3, d: 1, hh: 9, mi: 30, ss: 0 };
  for (const z of [zone, 'America/New_York', 'Pacific/Auckland']) for (const rule of ['FREQ=WEEKLY;COUNT=12', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH,SA;WKST=SU', 'FREQ=DAILY;UNTIL=20260402T083000Z', 'FREQ=MONTHLY;COUNT=4;BYDAY=-1SU', 'FREQ=MONTHLY;BYMONTHDAY=31', 'FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=2', 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29', 'FREQ=WEEKLY;BYHOUR=9', '']) {
    const seen = await both(`${rule} in ${z}`, (m) => { const r = m.repeat.parseRule!(rule), o = { wall, zone: z, max: 40 }, l = m.repeat.expand!(r, o) as { start: number; day: string }[]; return [r, l, m.repeat.repeatWords!(r, wall), m.repeat.expand!(r, { ...o, ex: [l[0]?.start, l.at(-1)?.day], rd: [Date.UTC(2026, 11, 1)] }), m.repeat.lastOf!(r, o)]; }) as unknown[][]; assert.ok(seen[1]!.length || !rule);
  }
  const leg = (id: string, kind: string, start: number, end: number, from: string | null, to: string | null, city: string) => ({ id, kind, status: 'confirmed', hidden: 0, start_at: start * 36e5, end_at: end * 36e5, from_place: from, to_place: to, from_city: null, city, place: city, lat: null, lon: null, dest_lat: 38.7, dest_lon: -9.1 });
  const legs = [leg('out', 'flight', 0, 3, 'LHR', 'LIS', 'Lisbon'), leg('on', 'train', 5, 8, 'LIS', 'OPO', 'Porto'), leg('stay', 'hotel', 9, 80, null, null, 'Porto'), leg('dinner', 'restaurant', 30, 32, null, null, 'Porto'), leg('back', 'flight', 90, 93, 'OPO', 'LHR', 'London'), leg('later', 'hotel', 900, 950, null, null, 'York')];
  for (let i = 0; i < 1 << legs.length; i++) await both(`trips of ${i}`, (m) => m.spot.tripsOf!(legs.filter((_, n) => i >> n & 1)));
  assert.deepEqual((await both('all of them', (m) => m.spot.tripsOf!(legs)) as { items: string[] }[]).map((t) => t.items), [['out', 'on', 'stay', 'dinner', 'back'], ['later']]);
  const paid = [4200, 4350, 4100, 8420, 4200, 4275, 3990].flatMap((pence, i) => [{ at: now - (420 - i * 60) * 864e5, pence, kind: i === 3 ? 'trial' : 'bill', per: i % 2 ? 'm' : null, cat: 'Home', sender_key: i % 3 ? 'octopus.energy' : 'ee.co.uk' }]);
  for (let i = 0; i <= paid.length; i++) await both(`${i} paid`, (m) => [m.bills.compare!(paid.slice(0, i), now), m.bills.monthly!(paid.slice(0, i), now), m.bills.moneyOf!(paid.slice(0, i), [{ amount: 5 }], now, zone, now - 90 * 864e5)]);
  for (const value of ['mx.cloudflare.net; dmarc=pass header.from=lane.example', 'mx.cloudflare.net; dmarc=fail header.from=lane.example', 'mx.cloudflare.net; dmarc=pass header.from=other.example', 'mx.cloudflare.net; spf=pass', '']) await both(`proof: ${value}`, (m) => [m.spot.dmarcPass!([{ key: 'authentication-results', value }], 'maya@post.lane.example'), m.spot.dmarcPass!([], 'maya@lane.example')]);
  for (const a of ['no-reply@evri.com', 'a@b.co.uk', 'x@gmail.com', 'y@gmail.com', '', 'odd', 'a@evri.com.parcel.example']) for (const b of ['b@c.b.co.uk', 'x@gmail.com', 'track@evri.com']) await both(`${a} and ${b}`, (m) => [m.parcels.sameSender!(a, b), m.parcels.siteOf!(a), m.parcels.domainOf!(a), (m.parcels.courierOf!(a) as { key: string } | null)?.key, m.parcels.returnsOf!(a), m.parcels.trackOf!('evri', 'H01AA2B3C4D5', '', a)]);
});
test('a difference is let through only where it’s named, and its name goes when it does', () => {
  const file = (shops: string, days: number) => partsOf(`import { x } from './x.js';\nexport const SHOPS = [\n  '${shops}',\n];\n// why\nexport function due(at) {\n  return at + ${days};\n}\nfoo();`), was = file('zara', 14), now = file('zara, next', 30), there = (k: string, v: string) => was.get(k) === v, seen = new Set<string>();
  assert.deepEqual([...was.keys()], ['SHOPS', 'due', 'foo();']); const named: Differs = { 'parcels.js SHOPS': { why: 'One more shop.', asks: /^parcels: / } };
  assert.deepEqual(changed('parcels.js ', now, there, {}, seen).length, 2); assert.deepEqual(changed('parcels.js ', now, there, named, seen), ['due: function due(at) { return at + 30; }']); assert.deepEqual(changed('bills.js ', now, there, named, seen).length, 2, 'the same name in another file');
  assert.deepEqual(stale(named, seen), ['parcels.js SHOPS asks'], 'nothing asked has shown it yet'); assert.ok(!stands('bills: a', 1, 2, named, seen)); assert.ok(stands('parcels: a', 1, 1, named, seen)); assert.deepEqual(stale(named, seen).length, 1); assert.ok(stands('parcels: a', 1, 2, named, seen)); assert.deepEqual(stale(named, seen), []);
  assert.deepEqual(stale(named, new Set()), ['parcels.js SHOPS', 'parcels.js SHOPS asks']); assert.ok(!stands('parcels: a', 1, 2, { 'parcels.js SHOPS': { why: 'It only reads better.' } }, seen));
});
// (last, once everything's been asked)
test('what’s named as different still is', { skip }, () => assert.deepEqual(stale(), []));
