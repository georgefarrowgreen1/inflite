// The nine shared types. Apps keep their own detailed data and publish a summary here, so a new kind of record
// appears in Day, search and Ask without custom work.
import { z } from 'zod';

/** An instant, ISO 8601 with an offset or Z. */
export const Instant = z.iso.datetime({ offset: true });
/** A calendar day, YYYY-MM-DD, with no time zone. */
export const Day = z.iso.date();
export const Id = z.string().regex(/^[a-z][a-z0-9]{1,11}_[A-Za-z0-9_-]{1,80}$/);
/** 'me' is your private space; any other is a shared one. */
export const SpaceId = z.union([z.literal('me'), z.string().regex(/^spc_[A-Za-z0-9_-]{1,80}$/)]);
export const Zone = z.string().min(1).max(64);
const text = (max: number) => z.string().max(max);

/* what each type adds, in `data` */
export const Repeat = z.object({ every: z.enum(['day', 'week', 'month', 'year']), interval: z.int().min(1).max(99).default(1), on: z.array(z.int().min(1).max(7)).max(7).optional().describe('ISO weekdays, Monday is 1; only with every: week'), until: Day.optional().describe('the last day it may fall on, included'), count: z.int().min(1).max(999).optional(), day: z.int().min(1).max(31).optional().describe('the day of the month it’s meant for, when a short month has moved it; with every: month or year') });
export const Poll = z.object({ options: z.array(z.object({ id: z.string().max(40), starts: Instant, ends: Instant.optional(), yes: z.array(Id).max(200).default([]) })).min(2).max(8), settled: z.string().max(40).optional() });
/** The same vote, as an app is told of it: how many said yes to each, and never who. */
export const Counted = Poll.extend({ options: z.array(Poll.shape.options.element.extend({ yes: z.int().min(0).describe('how many can come'), mine: z.boolean().optional().describe('whether it suits whoever’s app it is') })).min(2).max(8) });
const Lat = z.number().min(-90).max(90), Lon = z.number().min(-180).max(180);
/* a route's, which the planner answers in the same shapes: each ends where the next begins, or with the route */
export const RouteBy = z.enum(['road', 'quiet', 'gravel', 'mtb']);
export const Ground = z.array(z.tuple([z.int().min(0), z.enum(['paved', 'gravel', 'rough', 'unknown'])])).max(400);
export const Busy = z.array(z.tuple([z.int().min(0), z.int().min(0)])).max(100);
export const Turns = z.array(z.tuple([z.int().min(0), z.enum(['left', 'right', 'slight-left', 'slight-right', 'sharp-left', 'sharp-right', 'back', 'roundabout'])])).max(1000);
export const data = {
  person: z.object({ kind: z.enum(['person', 'business']).default('person'), emails: z.array(z.email()).max(20).default([]), phones: z.array(text(40)).max(20).default([]), birthday: z.string().regex(/^(\d{4}|--)-?\d{2}-\d{2}$/).optional().describe('YYYY-MM-DD, or --MM-DD without a year'), address: text(500).optional(), notes: text(5000).optional(), account: Id.optional().describe('their InFlite account, if they have one'), same: z.array(Id).max(20).optional().describe('others here who are this person too, as you’ve said') }),
  event: z.object({ zone: Zone.optional(), location: text(300).optional(), notes: text(20000).optional(), repeat: Repeat.optional(), except: z.array(Instant).max(500).optional().describe('starts of repeats that were removed or moved'), series: Id.optional().describe('the repeating event this one was moved out of'), people: z.array(Id).max(100).optional(), leave: Instant.optional().describe('when to set off'), poll: Poll.optional(), alerts: z.array(z.int().min(0).max(40320)).max(5).optional().describe('minutes before'), asked: z.literal(true).optional().describe('people were asked to it by email, and are told when it changes') }),
  task: z.object({ due: z.union([Day, Instant]).optional(), done: Instant.optional(), notes: text(20000).optional(), list: Id.optional().describe('the note or list it belongs to'), repeat: Repeat.optional(), alert: Instant.optional(), from: Id.optional().describe('the message it came from') }),
  place: z.object({ lat: Lat, lon: Lon, address: text(500).optional(), saved: z.boolean().default(false), home: z.boolean().optional() }),
  document: z.object({ kind: z.enum(['note', 'list', 'file', 'folder', 'route']), body: text(400000).optional().describe('a note: safe HTML; sealed notes hold only `sealed`'), sealed: text(600000).optional().describe('ciphertext, base64url; only your devices can open it'), checks: z.array(z.object({ id: z.string().max(40), text: text(500), done: z.boolean() })).max(500).optional(), mime: text(200).optional(), size: z.int().min(0).optional(), file: z.string().max(200).optional(), folder: Id.optional(), expires: Day.optional(), distance: z.number().optional().describe('metres'), climb: z.number().optional().describe('metres'), line: text(200000).optional().describe('a route: where it goes, as an encoded polyline to five places'), heights: z.array(z.number()).max(500).optional().describe('a route: metres above the sea, evenly along it'),
    by: RouteBy.optional().describe('a route: what it was planned for'), through: z.array(z.object({ lat: Lat, lon: Lon, label: text(100).optional(), at: z.int().min(0).optional().describe('metres along') })).max(25).optional().describe('a route: the places it goes through, in order; it can be changed from these'),
    ground: Ground.optional().describe('a route: from how many metres along, and what it’s on from there'), busy: Busy.optional().describe('a route: stretches on main roads, metres from and to'), turns: Turns.optional().describe('a route: metres along, and which way'),
    stops: z.array(z.object({ lat: Lat, lon: Lon, kind: z.enum(['cafe', 'pub', 'shop', 'water', 'toilet', 'bike', 'station', 'other']), label: text(100).optional(), at: z.int().min(0) })).max(40).optional().describe('a route: places to stop, metres along'), made: z.enum(['planned', 'file', 'ridden', 'older']).optional().describe('a route: where it came from'),
    outside: text(500).optional().describe('its page at the service it’s kept in, for a file that stays there') }),
  message: z.object({ kind: z.enum(['mail', 'chat', 'pigeon']), from: text(400).optional(), thread: z.string().max(200), preview: text(300).optional(), unread: z.boolean().optional(), lands: Instant.optional(), miles: z.number().optional() }),
  activity: z.object({ sport: z.enum(['ride', 'run', 'swim', 'walk', 'row', 'strength', 'other']), planned: z.boolean(), minutes: z.number().min(0).max(2880).optional(), distance: z.number().min(0).optional().describe('metres'), climb: z.number().optional().describe('metres'), effort: text(60).optional().describe('Endurance, Tempo, Race…'), load: z.number().optional(), power: z.number().optional().describe('average watts'), heart: z.number().optional(), route: Id.optional(), notes: text(5000).optional(), indoor: z.boolean().optional(), done: z.boolean().optional(), outside: text(200).optional().describe('its page at the service it came from') }),
  money: z.object({ kind: z.enum(['bill', 'subscription', 'payment', 'income', 'holding', 'account', 'watch', 'isa']).describe('watch: something followed and not owned, whose amount is 0; isa: a payment into one, on its day, in the category cash or shares'), amount: z.int().describe('minor units, e.g. pence; negative is money out. A holding: what it was worth when it was last written'), currency: z.string().length(3), due: Day.optional(), paid: Instant.optional(), payee: text(200).optional(), repeat: Repeat.optional(), from: Id.optional(), account: text(100).optional(), units: z.number().optional().describe('how many there are, and never fewer than none'), symbol: text(20).optional(), cost: z.int().min(0).optional().describe('a holding: what all of it cost, in minor units of its currency'), category: text(60).optional(),
    split: z.array(Id).max(20).optional().describe('a shared bill: the accounts who share it, evenly unless `shares` says otherwise'), owed: z.array(z.object({ who: Id, to: Id, amount: z.int().min(1), on: Day })).max(200).optional().describe('what’s still owed for it: put down when someone pays, and taken off as each is settled'),
    shares: z.array(z.object({ id: Id, amount: z.int().min(0).optional(), parts: z.number().positive().max(1000).optional() })).max(20).optional().describe('a shared bill that isn’t split evenly: what someone in `split` pays, or how many parts of the rest'), pays: z.object({ bill: Id, on: Day }).optional().describe('a payment: the bill it settled, and which of its days'),
    sort: z.object({ as: text(40).min(1).describe('one of InFlite’s own sorts by its id, such as food; `moved`, for money that only went between their own accounts; or a sort of their own, in their words'), all: z.literal(true).optional().describe('and so is every other payment to the same payee'), at: Instant.describe('when they said so: the newest counts') }).optional().describe('a payment: what it was spent on, where someone has said. `category` stays as the bank wrote it'),
    payday: z.object({ is: z.enum(['month', 'four', 'varies', 'no']).describe('month: paid each month; four: every four weeks; varies: no one day; no: it isn’t their pay'), next: Day.optional(), at: Instant.describe('when they said so: the newest counts') }).optional().describe('a payment of money in: whether it’s their pay, and when the next one is'),
    /* a holding, or something followed */
    trades: z.array(z.object({ id: z.string().max(40), on: Day, units: z.number().optional().describe('fewer than none for a sale'), price: z.number().min(0).max(1e9).optional().describe('each, in `quoted`, in its main unit: pounds, never pence'), times: z.number().positive().max(10000).optional().describe('a share split: how many each one became') })).max(500).optional().describe('buys and sales. With any, `units` and `each` are worked out from them, whatever is sent. The one called `start` is what there was before the first of them'),
    quoted: z.string().length(3).optional().describe('the currency it’s sold in, which `each` and the prices in `trades` are in'), each: z.number().min(0).optional().describe('what one cost on average, in `quoted`'), since: Day.optional().describe('when it was bought, where there are no trades'), held: z.enum(['isa', 'sipp', 'gia']).optional().describe('what it’s held in: an ISA, a pension or an ordinary account'), order: z.int().optional().describe('where it goes in their own order'),
    alerts: z.array(z.object({ id: Id.describe('whose it is'), pct: z.number().min(0.5).max(50).optional(), above: z.number().positive().optional(), below: z.number().positive().optional() })).max(1000).optional().describe('when someone wants to be told of its price. Each person sees, sets and is told of only their own'),
    /* savings */
    interest: z.object({ rate: z.number().min(0).max(100).describe('per cent a year'), above: z.object({ limit: z.int().min(1).describe('minor units'), rate: z.number().min(0).max(100) }).optional().describe('another rate for what’s over a limit'), paid: z.object({ on: Day, every: z.enum(['month', 'quarter', 'year', 'once']), end: z.boolean().optional().describe('at the end of the month') }).optional() }).optional() }),
  trip: z.object({ place: text(200).optional(), notes: text(20000).optional(), parts: z.array(z.object({ id: z.string().max(40), kind: z.enum(['flight', 'train', 'ferry', 'coach', 'car', 'stay', 'activity', 'other']), title: text(200), starts: Instant, ends: Instant.optional(), from: text(200).optional(), to: text(200).optional(), reference: text(80).optional(), ticket: Id.optional(), notes: text(2000).optional() })).max(100).default([]), packing: Id.optional().describe('the list to pack from') }),
} as const;
export type ItemType = keyof typeof data;
export const itemTypes = Object.keys(data) as [ItemType, ...ItemType[]];
export type ItemData = { [T in ItemType]: z.infer<(typeof data)[T]> };
export const prefixOf = (t: ItemType) => ({ person: 'per', place: 'plc' } as Partial<Record<ItemType, string>>)[t] ?? 'itm';

/** Who or what put it where it is, and how to put it back. */
export const Because = z.object({ title: text(200), text: text(500).optional(), by: z.enum(['you', 'member', 'rule', 'ask', 'connector', 'token']), at: Instant, journal: Id.optional(), undo: z.boolean().default(false), other: z.boolean().optional().describe('it was somebody else’s rule, plan or app, and not one of whoever’s reading') });
const envelope = {
  id: Id, title: text(500), space: SpaceId, owner: Id,
  source: text(40).describe("the connector it came from; 'inflite' if it was made here"), ref: text(400).optional().describe('its id at the source, told only to whoever it’s from'),
  sealed: z.boolean().default(false), readonly: z.boolean().optional().describe('the source won’t take changes'),
  starts: Instant.optional(), ends: Instant.optional(), allDay: Day.optional(), allDayUntil: Day.optional().describe('the last day, included; only when there’s more than one'),
  links: z.array(Id).max(200).default([]), because: Because.optional(),
  version: z.int().min(1), created: Instant, updated: Instant, deleted: Instant.optional(),
};
/* (only what's told differs: what's sent in is always the first, so nothing here that writes ever meets the second) */
const heard = { ...data, event: data.event.extend({ poll: z.union([Poll, Counted]).optional().describe('a vote on when. An app or a key is told how many said yes to each time and whether you did, as `yes` and `mine`, and never who') }) as unknown as typeof data.event };
const one = <T extends ItemType>(t: T) => z.object({ ...envelope, type: z.literal(t), data: heard[t] });
export const Item = z.discriminatedUnion('type', [one('person'), one('event'), one('task'), one('place'), one('document'), one('message'), one('activity'), one('money'), one('trip')]);
export type Item = z.infer<typeof Item>;
export type ItemOf<T extends ItemType> = Extract<Item, { type: T }>;

/** What you send to make one. `id` lets a device name it before it has a connection; sending it twice makes one. */
const make = <T extends ItemType>(t: T) => z.object({ type: z.literal(t), id: Id.optional(), title: text(500), space: SpaceId.default('me'), sealed: z.boolean().default(false), starts: Instant.optional(), ends: Instant.optional(), allDay: Day.optional(), allDayUntil: Day.optional(), links: z.array(Id).max(200).default([]), data: data[t] });
export const NewItem = z.discriminatedUnion('type', [make('person'), make('event'), make('task'), make('place'), make('document'), make('message'), make('activity'), make('money'), make('trip')]);
export type NewItem = z.input<typeof NewItem>;
/** What you send to change one: only what changes, and the version you were looking at. `null` clears a field. */
export const ItemPatch = z.object({ version: z.int().min(1), title: text(500).optional(), space: SpaceId.optional(), starts: Instant.nullable().optional(), ends: Instant.nullable().optional(), allDay: Day.nullable().optional(), allDayUntil: Day.nullable().optional(), links: z.array(Id).max(200).optional(), data: z.record(z.string(), z.unknown()).optional().describe('merged into `data`, one level deep, then checked against the type') });
export type ItemPatch = z.infer<typeof ItemPatch>;

/** A row of a list: enough to draw it, not to edit it. */
export const Brief = z.object({ id: Id, type: z.enum(itemTypes), title: text(500), kind: text(20).optional().describe('Which sort, of a type that has several: note, list, file, folder or route; person or business; bill, subscription and so on'), detail: text(300).optional(), end: text(80).optional(), space: SpaceId, sealed: z.boolean().optional(), shared: z.boolean().optional(), source: text(40), updated: Instant });
export type Brief = z.infer<typeof Brief>;
