// The made-up papers of the app's Library, by name: Ada, Ben and Jo, and what's kept, on Tuesday 22 December 2026 at 9:41. As the approved pictures have them. Each comes out of what makes a real
// one (../src/native/shelf-paper.ts), from made-up answers: `madeIn` is those, for whichever test wants them a little different.
import { sayFirst } from '../src/native/library-paper.ts'; import type { Paper, Part } from '../src/native/paper.ts'; import type { ShelfParts } from '../src/native/parts-shelf.ts';
import type { Row as Letter } from '../src/parts/mail.ts'; import type { Part as Booked, Trip } from '../src/parts/trip.ts';
import { monthOf, shelfPaper, type Known, type ListIn, type MailIn, type MoneyIn, type MonthIn, type ShelfIn, type Thing } from '../src/native/shelf-paper.ts';
import { COSTS, MADE, TRIED } from '../../packages/purse/test/made.ts'; import type { Purse, Tried } from '../src/parts/purse.ts'; import { withPurse, type Bill, type PurseOf } from '../src/native/purse-paper.ts'; import type { KeptFile, Room } from '../src/native/space-sums.ts';

export const NOW = Date.parse('2026-12-22T09:41:00Z'), TODAY = '2026-12-22', ZONE = 'Europe/London';
const dec = (n: number, time = '12:00') => `2026-12-${String(n).padStart(2, '0')}T${time}:00.000Z`, on = (n: number) => dec(n).slice(0, 10);

/* ---- letters ---- */
export const letter = (id: string, from: string, subject: string, at: string, o: Partial<Letter> = {}): Letter => ({ id, from, address: from === 'Hollin Plumbing' ? 'visits@example.com' : `${from.split(' ')[0]!.toLowerCase()}@example.com`, subject, preview: subject, at, unread: false, count: 1, labels: [], files: 0, found: [], ...o });
export const BEN = letter('t_ride', 'Ben Nolan', 'Saturday', dec(22, '09:01'), { unread: true, preview: 'Are you still on for Saturday’s ride?' }), ADA = letter('t_hall', 'Ada Lind', 'The hall', dec(22, '08:12'), { unread: true, preview: 'The paint for the hall is here, and it’s the pale one.' }), JO = letter('t_keys', 'Jo Reyes', 'Your keys', dec(21, '18:20'), { unread: true, preview: 'Your spare keys are with me until the weekend.' });
const READ = [letter('t_visit', 'Hollin Plumbing', 'Your visit on Monday', dec(21)), letter('t_photos', 'Jo Reyes', 'Photos from Keswick', dec(18)), letter('t_kitchen', 'Ada Lind', 'The kitchen drawings', dec(16)), letter('t_lights', 'Ben Nolan', 'Lights for the way home', dec(14))];
const ASK: NonNullable<MailIn['ask']> = { row: BEN, says: 'Are you still on for Saturday’s ride?', then: 'You’re free, and it’s dry until two.', acts: [{ id: 'ask:yes:t_ride', label: 'I’m in', kind: 'go' }, { id: 'ask:no:t_ride', label: 'Can’t make it' }] };
export const post = (o: Partial<MailIn> = {}): MailIn => ({ rows: [BEN, ADA, JO, ...READ], unread: 3, ask: ASK, updates: 9, answered: new Set(), words: new Map([['t_ride', 'Are you still on for Saturday’s ride? The long way by the lake, and home for lunch.']]), now: NOW, zone: ZONE, who: () => undefined, face: () => undefined, added: () => false, ...o });
const TWO = post({ rows: [ADA, JO, ...READ], unread: 2, ask: null }), QUIET = post({ unread: 0, ask: null, words: new Map(), rows: [letter('t_lights', 'Ben Nolan', 'Lights', dec(21), { preview: 'Lights for the way home, if you want the pair I’ve stopped using.' }), letter('t_photos', 'Ada Lind', 'Keswick', dec(18), { preview: 'Photos from Keswick, and one of you asleep on the train.' }), letter('t_kitchen', 'Jo Reyes', 'The drawings', dec(16), { preview: 'The kitchen drawings are back. The window’s where you wanted it.' }), letter('t_visit', 'Hollin Plumbing', 'Your visit on Monday', dec(15)), letter('t_route', 'Ben Nolan', 'The way round the reservoir', dec(14))] });

/* ---- the month ---- */
const LEFT = [1480, 1475, 1419, 1396, 1390, 1200, 1180, 1165, 1160, 1089, 1060, 1009, 1000, 940, 925, 860, 850, 761, 719, 639, 559, 412], SHOPS = ['Bakery', 'Market', 'Water', 'Coffee', 'Bike shop', 'Bakery', 'Library fine', 'Coffee', 'Market', 'Hardware shop', 'Market', 'Coffee', 'Phone', 'Bakery', 'Market', 'Coffee', 'Rail tickets', 'Market', 'Electricity', 'Shoes', 'Market'];
export const month = (o: Partial<MonthIn> = {}): MonthIn => ({ today: TODAY, long: 31, currency: 'GBP', in: 148000, out: 106800, bills: [{ id: 'bill:visit', day: on(27), amount: -1800 }, { id: 'bill:gym', day: on(29), amount: -3200 }], days: LEFT.map((v, i) => i ? { on: on(i + 1), in: 0, out: (LEFT[i - 1]! - v) * 100, most: { title: SHOPS[i - 1]!, amount: (LEFT[i - 1]! - v) * 100 } } : { on: on(1), in: 148000, out: 0 }), sorts: [{ name: 'Bills', out: 51200 }, { name: 'Groceries', out: 28600 }, { name: 'Shopping', out: 19000 }], ...o });
export const purse = (o: Partial<MoneyIn> = {}, m: Partial<MonthIn> = {}): MoneyIn => ({ value: '£412', over: false, long: 31, days: [], bills: [{ id: 'bill:visit', title: 'Hollin Plumbing', when: 'Sunday', amount: '£18', href: '/item/visit' }, { id: 'bill:gym', title: 'Gym', when: '29 December', amount: '£32', href: '/item/gym' }], month: monthOf(month(m)), ...o });
const DUE = purse({ bills: [{ id: 'bill:visit', title: 'Hollin Plumbing', when: 'Tomorrow', amount: '£18', href: '/item/visit' }, { id: 'bill:gym', title: 'Gym', when: '29 December', amount: '£32', href: '/item/gym' }], soon: { title: 'Hollin Plumbing', when: 'tomorrow' }, pay: 'Mark paid' }, { bills: [{ id: 'bill:visit', day: on(23), amount: -1800 }, { id: 'bill:gym', day: on(29), amount: -3200 }] });

/* ---- and with its sums, from one pay to the next: for an app that can go into them ---- */
/** Trying a cost by the plan's own words (4.7), and where packages/purse/test/made.ts has the answer it's that. Till the sums are built there are none to try one with. */
export const COST: NonNullable<PurseOf['cost']> = {
  costsFor: (p) => p.rate ? COSTS.filter((n) => n <= Math.max(5000, p.rate!.free * 1.5)) : [],
  tried(p, cost): Tried | null {
    if (!p.rate) return null; const { free, days, sure } = p.rate, had = p === MADE.EXAMPLE ? TRIED.find((t) => t.cost === cost) : undefined; if (had) return had; const day = Math.max(0, Math.round((free - cost) / days)), d = Math.round(day / 100), u = Math.round((p.usual ?? 0) / 100), is = cost > free ? 'over' : !sure || p.usual === null ? 'plain' : d >= u ? 'easy' : d >= .85 * u ? 'just' : 'tight';
    return { cost, day, is, wait: (is === 'just' || is === 'tight' || is === 'over') && !!p.payday && (148000 - 56200 - cost) / 29 >= p.usual! - 50 };
  },
};
/** Each bill there is in Money, as it's kept. */
export const BILLS: Bill[] = [['visit', 'Hollin Plumbing', 1800, on(27)], ['gym', 'Gym', 3200, on(29)], ['roof', 'Hollin Roofing', 57000, on(22)], ['bikes', 'Bike insurance', 34000, '2027-03-14'], ['sweep', 'Chimney sweep', 6500, '2027-05-04']].map(([id, title, amount, due]) => ({ id: `itm_${id}`, title: String(title), data: { amount: -Number(amount), currency: 'GBP', due: String(due) } }));
const billsFor = (p: Purse): Bill[] => BILLS.filter((b) => b.id !== 'itm_roof' && p.span.name !== 'January' || [...p.due, ...p.ahead].some((d) => d.id === b.id));
export const pursed = (p: Purse, today = TODAY, o: Partial<PurseOf> = {}): MoneyIn | null => withPurse(p.in || p.out ? purse() : null, { purse: p, today, bills: billsFor(p), guest: false, online: true, cost: COST, ...o });
/** January, with what's left a day, so that it can be gone into in every way from there. */
export const YEARLY: Purse = { ...MADE.JANUARY, rate: { day: 3600, days: 17, free: 61200, sure: true } };

/* ---- what's kept ---- */
export const doc = (id: string, kind: string, title: string, at: string, o: Partial<Thing> = {}): Thing => ({ id, type: 'document', kind, title, space: 'me', updated: at, ...o });
export const LAKE = doc('lake', 'file', 'The lake', dec(21), { detail: '2.1 MB' }), ABOVE = doc('above', 'file', 'Above Keswick', dec(18), { detail: '3.4 MB' }), TICKETS = doc('tickets', 'file', 'Whitby tickets', dec(16), { detail: '240 KB' }), PAPERS = doc('papers', 'folder', 'Papers', dec(9), { detail: '9 things' }), INSIDE = [doc('boiler', 'file', 'Boiler guarantee', dec(8), { detail: 'Expires in March' }), doc('mot', 'file', 'Certificate', dec(3), { detail: '90 KB' })];
const PDF = 'application/pdf', LOOKS = new Map([['lake', { mime: 'image/jpeg', size: 2_100_000, pic: 'made:lake' }], ['above', { mime: 'image/heic', size: 3_400_000, pic: 'made:above' }], ['tickets', { mime: PDF, size: 240_000 }], ['boiler', { mime: PDF, size: 410_000 }], ['mot', { mime: PDF, size: 90_000 }]]);
const NOTE = 'Move the sink under the window, and ask about the worktop. Pale oak or nothing. Sockets: two by the kettle and one on the island. Ask about the wall by the door, and whether the floor can go in before the units do. Tiles are here in March, so the wall has to be done by then or they sit in the hall.';
export const NOTES = [doc('kitchen', 'note', 'Kitchen, second go', dec(20)), doc('fit', 'note', 'Bike fit', dec(18)), doc('jo', 'note', 'Things to ask Jo', dec(14)), doc('shut', 'note', '', dec(9), { sealed: true, detail: 'Only your devices can open this' }), doc('paint', 'note', 'Paint', dec(3)), doc('garden', 'note', 'Garden, spring', '2026-11-29T12:00:00.000Z')], WORDS = new Map([['kitchen', { body: `<p>${NOTE}</p>` }], ['fit', { body: '<p>Saddle up four, bars down</p>' }], ['jo', { body: '<p>Who’s driving, what to bring</p>' }], ['paint', { body: '<p>The hall is the pale one</p>' }], ['garden', { body: '<p>Beans by the wall</p>' }]]);
export const checks = (left: string[], done: string[] = []) => [...left.map((text, i) => ({ id: `l${i}`, text, done: false })), ...done.map((text, i) => ({ id: `d${i}`, text, done: true }))];
const list = (id: string, title: string, at: number, all: ReturnType<typeof checks>): ListIn => { const its = all.map((c, i) => ({ ...c, id: String(i) })), done = its.filter((c) => c.done).length; return { x: doc(id, 'list', title, dec(at), { detail: done === its.length ? 'All done' : `${done} of ${its.length} done` }), checks: its }; };
const BASKET = ['Coffee', 'Bananas', 'Oats', 'Washing powder', 'Lentils', 'Bin bags'], GOT = ['Bread', 'Milk', 'Eggs', 'Rice', 'Onions', 'Butter', 'Tea'], SHOP = checks(BASKET, ['Inner tubes', ...GOT]); SHOP.splice(2, 0, ...SHOP.splice(6, 1));
const PACK = checks(['Waterproofs', 'Lights', 'Gloves', 'Charger', 'Walking boots', 'Books', 'Towels', 'Bird guide', 'Tickets'], ['Map', 'First aid', 'Flask']);
export const LISTS = [list('shopping', 'Shopping', 21, SHOP), list('packing', 'Whitby packing', 19, PACK), list('house', 'House', 12, checks(['Bleed the radiators'], ['Gutters', 'Smoke alarm', 'Hinge', 'Bulbs']))], HELD: ReadonlySet<string> = new Set(['shopping:2']);
export const trip = (id: string, title: string, o: Partial<Trip> = {}, parts: Booked[] = []): Trip => ({ id, type: 'trip', title, space: 'me', owner: 'acc_made', source: 'inflite', sealed: false, links: [], version: 1, created: dec(1), updated: dec(1), data: { parts }, ...o }) as Trip;
const jan = (n: number, time: string) => `2027-01-${String(n).padStart(2, '0')}T${time}:00.000Z`, BOOKED: Booked[] = [
  { id: 'one', kind: 'train', title: 'Leeds to York', starts: jan(8, '10:12'), ends: jan(8, '10:36'), from: 'Leeds', to: 'York' }, { id: 'two', kind: 'train', title: 'York to Whitby', starts: jan(8, '10:49'), ends: jan(8, '12:55'), from: 'York', to: 'Whitby' }, { id: 'stay', kind: 'stay', title: 'Harbour cottage', starts: jan(8, '15:00'), ends: jan(10, '10:00') },
  { id: 'dinner', kind: 'activity', title: 'Dinner with Ada', starts: jan(9, '19:00') }, { id: 'home', kind: 'train', title: 'Whitby to Leeds', starts: jan(10, '14:20'), ends: jan(10, '17:02'), from: 'Whitby', to: 'Leeds' }];
const going = (t: Trip, detail?: string) => ({ x: { id: t.id, type: 'trip' as const, title: t.title, space: t.space, updated: t.updated, ...(detail ? { detail } : {}) }, trip: t });
export const WHITBY = going(trip('whitby', 'Whitby', { allDay: '2027-01-08', allDayUntil: '2027-01-10' }, BOOKED), 'Shared with Ada'), KESWICK = going(trip('keswick', 'Keswick', { allDay: '2027-02-13' }), '13 February');
const TOP = [doc('jobs', 'note', 'House jobs', dec(2)), doc('lease', 'file', 'Lease', dec(2)), doc('keys', 'note', 'Spare keys', dec(2), { sealed: true })];

/** Every file on the device: 112 of them, which come to 620 MB with the Bin and what some were before. */
const MB = 1_000_000, many = (n: number, size: number, title: string, mime: string): KeptFile[] => Array.from({ length: n }, (_, i) => ({ id: `${title.split(' ')[0]!.toLowerCase()}${i}`, title: `${title} ${i + 1}`, mime, size, own: true }));
export const FILES: KeptFile[] = [...many(70, 3 * MB, 'Paper', PDF), ...many(26, 10 * MB, 'Photo', 'image/jpeg'), ...many(12, 2.5 * MB, 'Ride', 'application/gpx+xml'), ...[LAKE, ABOVE, TICKETS].map((x): KeptFile => ({ id: x.id, title: x.title!, mime: x.id === 'tickets' ? PDF : 'image/jpeg', size: LOOKS.get(x.id)!.size, own: true })), { id: 'boiler', title: 'Boiler guarantee', mime: PDF, size: 410_000, expires: '2027-03-14', folder: 'papers', own: true }, { id: 'passport', title: 'Passport', mime: PDF, size: 300_000, expires: on(23), folder: 'papers', own: false }, { id: 'rail', title: 'Railcard', mime: PDF, size: 90_000, expires: on(3), own: false }], ROOM: Room = { used: 620 * MB, limit: 1000 * MB, count: 112 };
/** What's kept with those sums: every file there is, and the room they take. */
export const spaced = (o: { files?: KeptFile[]; room?: Room } = {}): ShelfIn['files'] => ({ is: { items: [LAKE, ABOVE, TICKETS, PAPERS], looks: LOOKS, inside: new Map([['papers', INSIDE]]), all: { files: o.files ?? FILES, folders: new Map([['papers', 'Papers']]) }, room: o.room ?? ROOM } });
/** Everything of theirs, all of it known, but for whatever's said to be otherwise. */
export const madeIn = (o: Partial<ShelfIn> = {}): ShelfIn => ({
  guest: false, mail: true, notes: [], now: [], now_: NOW, today: TODAY, zone: ZONE, pinned: TOP, opened: new Map([['keys', { title: 'Spare keys' }]]), post: { is: post() }, purse: { is: purse() }, files: { is: { items: [LAKE, ABOVE, TICKETS, PAPERS], looks: LOOKS, inside: new Map([['papers', INSIDE]]) } }, jots: { is: { items: NOTES, words: WORDS } },
  lists: { is: { items: LISTS, held: HELD, may: () => true } }, trips: { is: { items: [WHITBY, KESWICK], packs: new Map([['whitby', PACK]]) } }, ...o });
export const shelfOf = (o: Partial<ShelfIn> = {}): Paper => ({ at: '/library', ...shelfPaper(madeIn(o)) });

/* ---- all of them ---- */
const NOTHING: Known<never> = { none: 'empty' }, DONE = list('shopping', 'Shopping', 21, SHOP.map((c) => ({ ...c, done: true }))), sheets = (items: Thing[]): ShelfIn['files'] => ({ is: { items, looks: LOOKS, inside: new Map() } }), OFFLINE: Part[] = [{ id: 'offline', k: 'say', text: 'You’re offline. This is what InFlite knew last.', quiet: true }];
const with2 = (p: Purse, today = TODAY): Paper => shelfOf({ today, now_: Date.parse(`${today}T09:41:00Z`), post: { is: TWO }, purse: { is: pursed(p, today)! }, files: spaced() });
export const madeShelf = (): Record<string, Paper> => {
  // (it's the ninth of January on this one's Trips, and nowhere else: a page that's made has one day all over)
  const later = shelfOf({ post: { is: QUIET }, today: '2027-01-09', now_: Date.parse(jan(9, '09:41')), trips: { is: { items: [WHITBY], packs: new Map([['whitby', PACK]]) } } }), away = shelfOf({ post: { is: QUIET } }), line = (p: Paper) => (p.parts[0] as Extract<ShelfParts, { k: 'shelfAll' }>).got!.lines; away.parts[6] = later.parts[6]!; line(away)[line(away).findIndex((x) => x.to === 'trips')] = line(later).find((x) => x.to === 'trips')!;
  return {
    shelf: shelfOf(),
    'shelf-quiet': shelfOf({ post: { is: QUIET } }),
    'shelf-first': shelfOf({ post: NOTHING, purse: NOTHING, files: NOTHING, jots: NOTHING, lists: NOTHING, trips: NOTHING, pinned: [] }),
    'shelf-guest': shelfOf({ mail: false, post: null, guest: true }),
    'shelf-hidden': shelfOf({ purse: { none: 'hidden' } }),
    'shelf-locked': shelfOf({ purse: { none: 'locked' }, post: { none: 'locked' } }),
    'shelf-sealed': shelfOf({ files: sheets([LAKE, ABOVE]), jots: { is: { items: [doc('shut', 'note', '', dec(21, '08:00'), { sealed: true, detail: 'Only your devices can open this' }), NOTES[1]!, NOTES[2]!], words: WORDS } }, lists: { is: { items: [LISTS[0]!, { x: doc('gifts', 'list', '', dec(10), { sealed: true, detail: 'Only your devices can open this' }) }], held: HELD, may: () => true } } }),
    'shelf-done': shelfOf({ post: { is: TWO }, purse: { is: DUE }, lists: { is: { items: [DONE, LISTS[1]!, LISTS[2]!], held: new Set([0, 1, 2, 3, 4, 5, 6].map((n) => `shopping:${n}`)), may: () => true } } }),
    'shelf-away': away,
    'shelf-half': shelfOf({ post: null, jots: null, lists: null, trips: { none: 'lost' }, files: { is: { items: [LAKE, ABOVE, TICKETS, PAPERS, doc('boiler', 'file', 'Boiler guarantee', '2026-11-02T12:00:00.000Z', { detail: 'Expires in March' })], looks: new Map(), inside: new Map() } }, notes: OFFLINE }),
    'shelf-plain': shelfOf({ post: { is: TWO }, purse: { is: purse({}, { sorts: [{ name: 'Groceries', out: 28600 }] }) } }),
    'shelf-few': shelfOf({ files: sheets([LAKE]), trips: { is: { items: [going(trip('aviemore', 'Aviemore'))], packs: new Map() } }, now: sayFirst({ room: { text: '4.8 GB of 5 GB', bin: true }, stopped: null, coming: null, uploads: [{ id: 1, name: 'Whitby map', said: '40% up', again: false }], online: true }) }),
    // (and the seven for an app that can go into Money's sums)
    'shelf-purse': with2(MADE.EXAMPLE), 'shelf-purse-plain': with2(MADE.PLAIN), 'shelf-purse-behind': with2(MADE.BEHIND), 'shelf-purse-waits': with2(MADE.WAITS, '2026-12-31'), 'shelf-purse-over': with2(MADE.OVER), 'shelf-purse-year': with2(YEARLY, '2027-01-12'), 'shelf-purse-loose': with2(MADE.LOOSE),
  };
};
