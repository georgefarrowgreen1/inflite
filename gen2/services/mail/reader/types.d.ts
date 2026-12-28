// What takes a message apart and finds what's booked, sent or owed in it: plain JavaScript that takes a message and answers
// with what's in it, with no storage and no owner. It came from the first generation's Mail and reads just as it did
// (../test/same.test.ts), so what's written here is what those files say.
declare module '*/reader/reader.js' {
  export interface Person { name: string; email: string }
  export interface Part { id: string; filename: string; type: string; size: number; contentId: string | null; disposition: string; method: string | null; content: Uint8Array | ArrayBuffer | string }
  export interface Read { subject: string; references: string; from: Person; to: Person[]; cc: Person[]; replyTo: string | null; messageId: string; ownId: boolean; inReplyTo: string; date: number; text: string; html: string; attachments: Part[]; snippet: string; unsub: string | null; unsubPost: 0 | 1; bulk: boolean; fromName: string; authResults: string[] }
  export const BOUNDS: { bytes: number; lines: number; parts: number };
  export function readerMode(setting?: string | null): 'js' | 'rust' | 'shadow';
  export function loadRust(): Promise<{ readMessage(raw: Uint8Array, o: As): Promise<Read> }>;
  export interface Shape { bytes: number; lines: number; parts: number; depth: number; headers: number; longestLine: number }
  export interface As { envelopeFrom?: string; id: string; domain: string; now?: number }
  export function readIncoming(raw: Uint8Array | ArrayBuffer, o: As, mode?: string, x?: { log?(line: string): void; load?(): Promise<{ readMessageShaped(raw: Uint8Array, o: As): Promise<{ read: Read; shape: Shape }> }> }): Promise<Read>;
}
declare module '*/reader/mail-read/tools/compare.mjs' {
  export const CORPUS: string;
  export function corpus(): { name: string; raw: Uint8Array }[];
  export function survey(): Promise<{ total: number; identical: number; classes: Record<string, string[]>; pairs: Record<string, unknown> }>;
}
declare module '*/reader/read.js' {
  export function snippet(text: string, html?: string): string;
  export function readMessage(raw: Uint8Array | ArrayBuffer, o: import('*/reader/reader.js').As): Promise<import('*/reader/reader.js').Read>;
  export function cleanMessageId(id: string | null | undefined): string;
}
declare module '*/reader/quote.js' {
  export interface Quote { header: string; html: string; text: string; forward: boolean }
  export function personalMessage(text: string, who: { name: string; from: string; signature?: string }, o?: { richHtml?: string; quote?: Quote | null }): { text: string; html: string };
  export function quoteDate(ts: number): string;
  export function htmlToText(html: string): string;
  export function bodyInner(html: string): string;
  export function withQuote(words: string, quote: Quote, html?: string): { text: string; html: string };
}
declare module '*/reader/repeat.js' {
  export interface Rule { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | null; interval: number; count: number | null; until: string | null; byday: { n: number; wd: number }[]; bymonthday: number[]; bymonth: number[]; bysetpos: number[]; wkst: number }
  export interface Wall { y: number; mo: number; d: number; hh: number; mi: number; ss: number }
  export function expand(r: Rule | null, o: { wall: Wall; zone: string; from?: number; to?: number; ex?: (number | string)[]; rd?: number[]; max?: number }): { start: number; day: string }[];
  export function lastOf(r: Rule | null, o: { wall: Wall; zone: string; ex?: (number | string)[]; rd?: number[] }): number | null;
}
declare module '*/reader/spot.js' {
  import type { Rule, Wall } from '*/reader/repeat.js';
  export interface Place { name: string; lat?: number; lon?: number }
  export interface Booking {
    id: string; key: string; kind: 'flight' | 'train' | 'bus' | 'hotel' | 'car' | 'restaurant' | 'event' | 'booking'; title: string; sub: string; facts: [string, string][]; start: number | null; end: number | null; tz: string | null; place: Place | null; ref: string;
    from: string | null; to: string | null; fromCity: string | null; city: string | null; dest: { lat?: number; lon?: number } | null; status: 'confirmed' | 'cancelled'; source: string;
    rule?: { r: Rule | null; w: Wall; z: string; ad: boolean; dur: number | null; ex: (number | string)[]; rd: number[] }; override?: { rid: number; day: string | null };
  }
  /** Whether the server that took it in found it came from where it says. ../src/read.ts asks for more than this (`proof`). */
  export function dmarcPass(headers: { key: string; value: string }[], from: string): boolean;
  export function spotEmail(o: { html?: string; attachments?: { filename: string; mimeType: string; content: Uint8Array | ArrayBuffer | string; method: string | null }[]; sender: string; zone: string }): Promise<Booking[]>;
  export function jsonLd(html: string): unknown[];
  export function microdata(html: string): unknown[];
  export function dropBlocks(html: string, by?: string): string;
  export function entities(s: string): string;
  export interface Leg { id: string; kind: string; status: string; hidden: 0 | 1 | boolean; start_at: number; end_at: number | null; from_place: string | null; to_place: string | null; from_city: string | null; city: string | null; place: string | null; lat: number | null; lon: number | null; dest_lat: number | null; dest_lon: number | null }
  export function tripsOf(rows: Leg[]): { id: string; name: string; start: number; end: number; destination: Place; items: string[] }[];
  export function hashOf(s: string): Promise<string>;
  export function zonedMs(y: number, mo: number, d: number, hh: number, mi: number, ss: number, zone: string): number;
  export function okZone(zone: unknown): boolean;
  export function zoneParts(t: number, zone: string): Wall;
}
declare module '*/reader/parcels.js' {
  export interface Parcel { source: string; carrierKey: string | null; carrier: string; base: string; shop: string; order: string; ref: string; stage: 0 | 1 | 2 | 3; failed?: boolean; window: { from: number; to: number } | null; due: number | null; deliveredAt: number | null; note: string; orderedAt: number | null }
  export function parcelsOf(o: { html: string; text: string; subject: string; sender: string; mailDate: number; zone: string }): Parcel[];
  export function courierOf(sender: string): { key: string } | null | undefined;
  export function sameSender(a: string, b: string): boolean;
  export function siteOf(email: string): string;
  /** The last day to send something back, for a shop whose time to is known: the end of it. */
  export function returnBy(shop: string, orderedAt: number | null, zone: string): number | null;
  export function trackOf(key: string, ref: string, order: string, base: string): string | null;
}
declare module '*/reader/bills.js' {
  export interface Bill { source: string; key: string; sender: string; cat: string; account: string; kind: 'bill' | 'renewal' | 'trial' | 'sub'; amount: number; due: number; auto: boolean; was: number | null; per: 'm' | 'q' | 'h' | 'y' | null }
  export function billsOf(o: { html: string; text: string; subject: string; sender: string; fromName: string; mailDate: number; zone: string }): Bill[];
  export interface Paid { at: number; pence: number; kind: Bill['kind']; per: Bill['per'] }
  /** What one sender usually asks for, what it was a year before, and its last six. `hist` is that sender's, oldest first. */
  export function compare(hist: Paid[], at: number): { usual: number | null; was: number | null; last: number[] };
  export function monthly(hist: Paid[], at: number): number;
  export function moneyOf(rows: (Paid & { sender_key: string; cat: string })[], paid: { amount: number }[], now: number, zone: string, since?: number): { month: number; n: number; months: (number | null)[]; cats: { name: string; pence: number }[]; paidSelf: { n: number; pence: number } };
}
declare module '*/reader/time-change.js' { export function proposedTime(m: { id: string; folder: string; snippet: string }): { time: string; evidence: string; messageId: string } | null }
declare module '*/reader/attachment-export.js' { export function attachmentDisposition(name: string, mode?: string): string }
