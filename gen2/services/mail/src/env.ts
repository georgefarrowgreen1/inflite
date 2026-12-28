// What mail is given, and how a message is kept: its row in D1, its words and files in R2, all under whose they are.
import type { What } from './files.ts';
import type { AskedJob, BodyOf, CrossJob, FoundJob, MarkJob, SendJob, StopJob } from '@inflite/contract';
import { b64u, faultOf } from '@inflite/server';

export type Job = FoundJob | SendJob | MarkJob | StopJob | CrossJob | AskedJob;
export interface Env {
  DB: D1Database; MAIL: R2Bucket;
  /** Cloudflare's own sending, for InFlite addresses */
  EMAIL: { send(m: EmailMessageBuilder): Promise<{ messageId?: string } | void> };
  /** live's queue: what was found in a message, what a connected mailbox has to send or be told, a sender to ask to stop, and Day to bring into line */
  FOUND: { send(j: Job, o?: { delaySeconds?: number }): Promise<unknown> };
  /** the first generation's Mail, while both run */
  GEN1MAIL?: { fetch(r: Request): Promise<Response> };
  /** the first generation's Mail as it's kept, to move it here. Only ./old reads them, and only ./old/back.ts writes */
  OLD_DB?: D1Database; OLD_MAIL?: R2Bucket;
  /** where people reach InFlite, for the links in what it sends */ ORIGIN?: string; /** every address of ours a letter may lead to, comma separated, `ORIGIN` among them: whoever asks says which it’s at just now */ ORIGINS?: string;
  KEEP_KEY: string; /** what InFlite's own letters come from, and what's after the @ in an InFlite address */ MAIL_DOMAIN?: string; /** a whole domain that's the owner's, but for the addresses others have chosen. The same one */ HOME_DOMAIN?: string; MAIL_READER?: string; /** seconds a message can be taken back for */ HOLD?: string;
}
export const MIN = 60e3, HOUR = 36e5, DAY = 864e5, MB = 1024 * 1024;
export const domainOf = (env: Env) => lower(env.MAIL_DOMAIN) || 'inflite.ai';
export const holdOf = (env: Env) => { const n = Number(env.HOLD ?? 10); return Number.isFinite(n) && n >= 0 ? n * 1000 : 10_000; };

export type State = 'received' | 'sending' | 'sent' | 'failed' | 'draft';
export interface Who { name: string; address: string }
export interface Chip { kind: 'bill' | 'parcel' | 'booking' | 'time'; say: string; /** what core knows the item by */ ref?: string; /** they've said it isn't right: kept, so that it can be put back, and not shown */ wrong?: true }
export interface Row {
  account: string; id: string; thread: string; mailbox: string; uid: string | null; state: State; message_id: string | null; reply: string | null; refs: string | null;
  from_name: string; from_address: string; to_json: string; cc_json: string; bcc_json: string; reply_to: string | null; people: string; subject: string; preview: string; at: number;
  unread: number; files: number; size: number; bulk: number; doubt: number; found: string | null; body: string | null; raw: number; leaves: number | null; claimed: number | null; fetched: number | null;
  tries: number; problem: string | null; pass: string | null; word: number | null;
  /** which of their addresses it came to, and any others, as JSON */ came: string | null; also: string | null;
  /** 1 while who it's from is new to them; what's wrong with who it says it is, as JSON (./guard.ts) */ stranger: number; wary: string | null; /** 1 once they've said it's fine, which stops both being said */ fine: number;
  /** 1 an update, 0 a person's, null not decided: then `bulk` says */ news: number | null;
  /** how to unsubscribe, as JSON; '' for no way; null not looked for */ stop: string | null;
  /** 1 when it's from who it says */ proved: number | null;
  /** one being sent: when to say that nobody has answered it */ chase: number | null;
  /** one being written: 0 when its signature is left off */ sign: number | null;
  /** what the older Mail calls it, when it was waiting to be sent there */ older: string | null;
}
/** What a conversation's row has besides. `flag`: when it was flagged. `chase`: when to say nobody has answered `chasing`; `quiet`: when that was said, which its label shows while it's in the inbox. */
export interface Kept { flag: number | null; chase: number | null; chasing: string | null; quiet: number | null }
export interface FileRow { account: string; id: string; message: string | null; name: string; mime: string; size: number; cid: string | null; origin: string | null; pos: number; key: string; at: number; /** what it really is (./files.ts); null when nobody's looked */ what: What | null }
export type Plan = NonNullable<BodyOf<'mail.send'>['plan']>;
/** A message's words. `written` is what was typed here, before a name and the message it answers were added. */
export interface Body { text: string; html: string; /** what it answers, for a mailbox that adds that itself */ quote?: unknown; written?: { text: string; html?: string; /** the message it answers */ reply?: string; quote?: 'none' | 'reply' | 'forward'; plan?: Plan; /** it's InFlite's, to say that what they were asked to has changed */ tells?: { ask: string; off: boolean } }; /** where in each the plan's card is (./look.ts) */ card?: { text: [number, number]; html: [number, number] } }

export const keyOf = {
  all: (account: string) => `a/${account}/`,
  raw: (account: string, id: string) => `a/${account}/raw/${id}`,
  file: (account: string, id: string) => `a/${account}/file/${id}`,
  // (its own name each time: the same key can only be written once a second, and a draft is saved more often than that)
  body: (account: string, id: string) => `a/${account}/body/${id}/${b64u(crypto.getRandomValues(new Uint8Array(9)))}`,
};
export const lower = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
export const parsed = <T>(s: string | null | undefined, or: T): T => { if (!s) return or; try { return JSON.parse(s) as T; } catch { return or; } };
/** What went wrong, for the log: never whose, or what it said. */
export const broke = (where: string, e: unknown) => console.error(JSON.stringify({ service: 'mail', where, ...faultOf(e) }));
export async function bodyOf(env: Env, m: Pick<Row, 'body'>): Promise<Body> {
  const got = m.body ? await env.MAIL.get(m.body) : null; return got ? await got.json<Body>() : { text: '', html: '' };
}
export async function bytesOf(raw: ReadableStream<Uint8Array> | null, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!raw) return new Uint8Array(); const read = raw.getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await read.read(); if (done) break; n += value.byteLength; if (n > most) { await read.cancel().catch(() => {}); return null; } parts.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
/** R2 takes a thousand keys at once. */
export async function binned(env: Env, keys: (string | null | undefined)[]) { const all = keys.filter((k): k is string => !!k); for (let i = 0; i < all.length; i += 1000) await env.MAIL.delete(all.slice(i, i + 1000)); }
