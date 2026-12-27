// One kind of connector, for your apps and everyone else's: how it signs in, what it reads, what it can change,
// and how to fetch only what changed. From that one file come the connection screen, the permission check, the
// sync schedule, Day entries, search results and Ask's tools. (connectors/index.ts gives them all to live, as
// `connectors: Connector[]`, in the order they're shown.)
import type { Item, ItemData, ItemType, NewItem } from './items.ts';
import type { Detail, HeartDay, Night, Recording, Sport, Workout } from './fitness.ts';

export type SignIn =
  | { how: 'none' }
  /** OAuth 2 with PKCE where the service has it. `id` and `secret` name settings of the live Worker, never the values. */
  | { how: 'oauth'; authorize: string; token: string; revoke?: string; /** `revoke` is asked with DELETE and the person's own sign-in, not told a token */ letsGo?: 'delete'; scopes: string[]; id: string; secret: string; extra?: Record<string, string>; pkce?: boolean }
  | { how: 'fields'; fields: { id: string; label: string; type: 'text' | 'email' | 'password' | 'url'; hint?: string; /** may be left empty */ optional?: boolean }[] }
  /** InFlite makes a key; the service sends to /v2/in/{id} with it. */
  | { how: 'key' };
export const oauth = (o: Omit<Extract<SignIn, { how: 'oauth' }>, 'how'>): SignIn => ({ how: 'oauth', ...o });
export const fields = (...f: Extract<SignIn, { how: 'fields' }>['fields']): SignIn => ({ how: 'fields', fields: f });
export const key = (): SignIn => ({ how: 'key' });

/** One record as a connector gives it: an item without the parts InFlite adds. `ref` is its id at the source, and never changes.
 *  A field left out of `data` is one the source doesn't hold: what InFlite has there is kept. One it holds, now empty, is given empty or named in `clear`.
 *  `updated` is the source's own mark or time of the last change: the same one as last time, or as a push answered with, means there's nothing new to write.
 *  `detail` is what its list says of an activity that an item has no room for.
 *  `links` are refs of this connector's own records, or `connector-id:ref` for another's; one that isn't here is left out. They're added to the links it has in InFlite. */
export type Found = { [T in ItemType]: { type: T; ref: string; title: string; starts?: string; ends?: string; allDay?: string; allDayUntil?: string; data: ItemData[T]; clear?: string[]; from?: string; readonly?: boolean; updated?: string; links?: string[] } & (T extends 'activity' ? { detail?: Detail } : unknown) }[ItemType];
export interface Pull { items: Found[]; gone?: string[]; cursor: string | null; /** there is more: ask again straight away */ more?: boolean; /** this is everything: anything of this connector's not here has gone. With `more`, the pages together are everything */ whole?: boolean; /** nights' sleep and readings, from what gives them */ nights?: Night[]; /** their heart through the day, from what sends it */ heart?: HeartDay[]; /** the same nights as things for the diary, from what's sent and can't be asked for again: that's where they go until Fitness is here to take them */ diary?: Found[] }
/** What someone's investments and savings come to at a source, to set beside what they come to here before they move (`money.tally`).
 *  By symbol: how many, to six places, and what one cost on average, in the currency it's sold in. `worth` is all of it in pence, by the source's own prices and rates. */
export interface Tally { owned: number; watching: number; sold: number; trades: number; units: Record<string, number>; each: Record<string, number>; cash: { n: number; pence: number }; alerts: number; isa: { year: string; pence: number } | null; worth: number }
export interface Change { did: 'made' | 'changed' | 'removed'; item: Item; before?: Item }
/** Something in a mailbox that should be, or has become, read or not, in the inbox or out of it. */
export interface Mark { uid: string; seen?: boolean; box?: 'inbox' | 'archive' }
/** What a connector may use. It has no database, no other connector's data and no way to reach the rest of InFlite. */
export interface Api {
  /** fetch with this connection's sign-in added and refreshed (an `oauth` one; with `fields`, add your own header); throws SignedOut when the person must sign in again, and TryLater for a 429 or a 503, or when the service can't be reached */
  fetch(url: string, init?: RequestInit): Promise<Response>;
  /** the same, read as JSON; an answer that isn't 2xx throws an Error with its `status` */
  get<T>(url: string, init?: RequestInit): Promise<T>;
  /** what the person typed, for a connector with fields. For one that's moving here from the first generation, also what the move has settled: own, without and silenced, each as JSON (connectors/lib/gen1.ts) */
  fields: Record<string, string>;
  zone: string; now: Date;
  /** a first-generation app, asked as this person. The path starts at the site's root: '/api/account/today/…', or with a site before it, 'fitness:/api/fitness/me' (account, chat, weather, fitness or markets) */
  gen1(path: string, init?: RequestInit): Promise<Response>;
  /** outbound TLS, for mailboxes. On port 587 it opens in the clear, with `secure` to turn TLS on (STARTTLS), which must come before any sign-in */
  connect(host: string, port: number): Promise<{ readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void>; secure?(): Promise<{ readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void> }> }>;
  /** hands a whole message to the mail service */
  mail(raw: Uint8Array, at: { uid: string; seen: boolean; /** it was in the mailbox's Sent folder */ sent?: boolean }): Promise<void>;
  /** whether this person wants reading and archiving kept in step with here. Asked for a mailbox's own sync; false anywhere else */
  mirror: boolean;
  /** whether their Fitness is here. Until it is, nothing takes nights, so they aren't asked for, and two years of rides are enough: the rest of both is read once it is. Known for a connector that `asks`; false anywhere else */
  fitness: boolean;
  /** what's been read, or put away, at the source since */
  seen(changes: Mark[]): Promise<void>;
  log(say: string): void;
}
export class SignedOut extends Error { constructor(m = 'signed out') { super(m); this.name = 'SignedOut'; } }
export class TryLater extends Error { seconds: number; constructor(seconds = 300, m = 'try later') { super(m); this.name = 'TryLater'; this.seconds = seconds; } }
/** There's no room there for any more. */
export class NoRoom extends Error { constructor() { super('no room'); this.name = 'NoRoom'; } }
/** A file kept there: its id, and what the service says is in it. */
export interface InStore { file: string; md5: string; size: number }
/** How a file there is now. */
export interface Seen { file: string; gone?: boolean; trashed?: boolean; md5?: string; size?: number }
/** Somewhere of a person's own that their files can be kept (services/live/src/store.ts). Each is one thing asked of it, and may be asked again. */
export interface Store {
  /** a folder of InFlite's: the one there was, or a new one if that has gone */
  folder(o: { api: Api; had: string | null; name: string; within?: string }): Promise<string>;
  /** where to send a new file, a piece at a time. Throws NoRoom */
  begin(o: { api: Api; folder: string; name: string; mime: string; size: number }): Promise<string>;
  /** how much of it is there now, or that it all is; null when it has forgotten that upload */
  send(o: { api: Api; to: string; from: number; size: number; bytes: Uint8Array<ArrayBuffer> }): Promise<{ at: number } | InStore | null>;
  at(o: { api: Api; to: string; size: number }): Promise<{ at: number } | InStore | null>;
  /** what it is now; null when it isn't there, or can't be seen, which the service doesn't tell apart */
  look(o: { api: Api; file: string }): Promise<Seen | null>;
  /** null: it isn't there */
  read(o: { api: Api; file: string; from?: number; size?: number }): Promise<Response | null>;
  /** gives it this name, takes it out of the bin, and moves it to `folder` if it's in `other`. False: it isn't there */
  put(o: { api: Api; file: string; name: string; folder: string; other: string | null }): Promise<boolean>;
  /** puts it in the service's own bin */
  bin(o: { api: Api; file: string }): Promise<void>;
  /** all that's kept there, of anything; null when it won't say */
  room(o: { api: Api }): Promise<{ used: number; most: number | null } | null>;
  /** what has changed since, by anyone's hand; with nothing to go from, all that's there as it is now. One that isn't among those isn't said to have gone */
  changes(o: { api: Api; since: string | null }): Promise<{ changes: Seen[]; next: string; more: boolean }>;
}
/** What a service can be handed to have ready on someone's device. `start` is where a route begins, and `file` its FIT course. */
export type Takes = 'workout' | 'route';
export type Given = { kind: 'workout'; workout: Workout; /** when it's for */ starts: string; day: string; /** what its steps are shares of: watts, or seconds a kilometre */ ftp?: number; run?: number }
  | { kind: 'route'; id: string; title: string; start: { lat: number; lon: number }; distance: number; climb?: number; file: Uint8Array };
export interface Connector {
  id: string; name: string; kind: 'inflite' | 'calendar' | 'contacts' | 'mail' | 'rides' | 'health' | 'files' | 'other';
  /** one line for the Connections page */
  gives: string;
  /** the chip on a moment, when `from` isn't given */
  label?: string;
  signIn: SignIn; reads: ItemType[]; writes?: ItemType[];
  /** hosts it may reach; anything else is refused. `*.example.com` is any address under it; `*` is any public one, for an address the person types */
  hosts: string[];
  /** those of them that only hand out files, by addresses of their own: the person's sign-in isn't sent there */
  unsigned?: string[];
  /** more than one may be connected at once, each with an id of its own: `calendar-link~` and eight hex characters */
  many?: true;
  /** what it reads goes by whether their Fitness is here (`fitness`, above) */
  asks?: true;
  /** minutes between syncs */
  every?: number;
  /** a setting of live's that has to be there as well: for what a service has to look into before anyone may agree to it */
  needs?: string;
  /** it keeps files, and gives nothing of its own */
  store?: Store;
  /** set while a service still has to approve InFlite: shown as coming, not connectable */
  soon?: string;
  /** who signed in, for the Connections page; also proves the sign-in works */
  who?(o: { api: Api }): Promise<string | { name: string; /** the service's own id for them */ there: string }>;
  /** It says when it has something new, at /v2/in/{id}. `word` names a setting of live's: what it has to say each time to be believed. Only that there's something is taken from it: what it is gets asked for */
  rings?: { word: string; read(body: unknown): { word: string; there: string } | null };
  pull?(o: { since: string | null; api: Api }): Promise<Pull>;
  /** what it has of someone's money, counted afresh, for one that can be moved from */
  tally?(o: { api: Api }): Promise<Tally>;
  /** Makes a change at the source, and answers with its id there (a new one, if moving it changed that; nothing, if the source has no place for it and it stays only in InFlite). Sent twice, it happens once. Throws Refused when it can't be done (its message is for the person), TryLater when it's worth another go. */
  push?(o: { change: Change; api: Api }): Promise<{ ref: string; updated?: string } | void>;
  /** a mailbox that can send: hands over one whole message. Everyone it's for is in its headers, Bcc too, which must be taken out before it goes: `envelope` and `smtpSend` in packages/server/src/smtp.ts do both */
  send?(o: { raw: Uint8Array; api: Api }): Promise<void>;
  /** Makes these so at the source, in any order, more than once without harm. It never deletes. `now`: its new id, if moving it changed that. One left out of `done` is tried again */
  mark?(o: { changes: Mark[]; api: Api }): Promise<{ done: { uid: string; now?: string }[] }>;
  /** the recording behind one of its activities, or null if it has none */
  record?(o: { ref: string; /** when its list said it began */ starts?: string; api: Api }): Promise<{ bytes: Uint8Array; kind: Recording; name?: string } | null>;
  /** hands over a recording made or added here. Sent twice, it's there once */
  upload?(o: { bytes: Uint8Array; kind: 'fit' | 'gpx' | 'tcx'; id: string; title: string; sport: Sport; indoor: boolean; notes?: string; api: Api }): Promise<{ ref: string; had?: boolean }>;
  /** what they've let InFlite put there, by the scopes they agreed to (or undefined, if it didn't say) */
  takes?(scope: string | undefined): Takes[];
  /** puts one there. Given twice, it's there once, as it was the last time */
  give?(o: { what: Given; api: Api }): Promise<void>;
  /** something the service sent, for `key` connectors and webhooks */
  receive?(o: { body: unknown; api: Api }): Promise<Pull>;
}
export const connector = (c: Connector): Connector => c;
export type { NewItem };
