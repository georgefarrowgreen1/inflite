// For tests: storage, a queue, a sender and the first generation's Mail, each as small as it can be and still say no.
import { join } from 'node:path';
import type { Actor } from '@inflite/contract';
import { testActor, testDb, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { incoming } from '../src/receive.ts';
import type { Env, Job } from '../src/env.ts';

const enc = new TextEncoder(), wait = globalThis.setTimeout;
// (a message waits to be taken back: that wait never keeps a finished test from ending)
globalThis.setTimeout = ((f: () => void, ms?: number) => { const t = wait(f, ms); if ((ms ?? 0) > 10_000) t.unref(); return t; }) as typeof setTimeout;
export class Bucket {
  all = new Map<string, { bytes: Uint8Array<ArrayBuffer>; meta?: Record<string, string>; at: number }>(); broken = false;
  private got(key: string, range?: { offset: number; length: number }) {
    const o = this.all.get(key); if (!o) return null; const b = range ? o.bytes.slice(range.offset, range.offset + range.length) : o.bytes;
    return { key, size: o.bytes.length, uploaded: new Date(o.at), customMetadata: o.meta, get body() { return new Blob([b]).stream(); }, arrayBuffer: async () => b.slice().buffer, json: async () => JSON.parse(new TextDecoder().decode(b)), text: async () => new TextDecoder().decode(b) };
  }
  async get(key: string, o?: { range?: { offset: number; length: number } }) { return this.got(key, o?.range); }
  async put(key: string, v: unknown, o?: { customMetadata?: Record<string, string> }) { if (this.broken) throw new Error('storage is down'); this.all.set(key, { bytes: new Uint8Array(typeof v === 'string' ? enc.encode(v) : v as Uint8Array), meta: o?.customMetadata, at: Date.now() }); }
  async delete(k: string | string[]) { for (const x of [k].flat()) this.all.delete(x); }
  async list(o: { prefix?: string; limit?: number }) { const keys = [...this.all.keys()].filter((k) => k.startsWith(o.prefix ?? '')).sort(), n = o.limit ?? 1000; return { objects: keys.slice(0, n).map((k) => this.got(k)!), truncated: keys.length > n }; }
}
export type Sent = { from: { email: string; name: string } | string; to?: unknown[]; cc?: unknown[]; bcc?: unknown[]; subject: string; text: string; html: string; headers?: Record<string, string>; attachments?: { filename: string; content: Uint8Array }[] };
export function world(o: Partial<Env> = {}) {
  const bucket = new Bucket(), jobs: Job[] = [], sent: Sent[] = [], mood = { send: null as null | (() => unknown), queue: true };
  const env: Env = {
    DB: testDb(join(import.meta.dirname, '../migrations')), MAIL: bucket as unknown as R2Bucket, KEEP_KEY: 'k'.repeat(40), HOLD: '30',
    EMAIL: { async send(m) { await mood.send?.(); sent.push(m as unknown as Sent); return { messageId: `<out-${sent.length}@inflite.ai>` }; } }, FOUND: { async send(j) { if (!mood.queue) throw new Error('the queue is down'); jobs.push(structuredClone(j)); } }, ...o,
  };
  // (everyone the tests bring has been given Mail, but for those in ./allowed.test.ts)
  void env.DB.exec("INSERT OR IGNORE INTO allowed (account, mail, at) VALUES ('acc_ada', 1, 1), ('acc_tom', 1, 1), ('acc_eve', 1, 1), ('acc_eva', 1, 1), ('acc_other', 1, 1)");
  const t = tester('mail', handlers, env);
  return {
    env, bucket, jobs, sent, mood, t, ada: testActor({ account: 'acc_ada', name: 'Ada Marsh' }), tom: testActor({ account: 'acc_tom', name: 'Tom Reed' }),
    /** as Cloudflare's Email Routing hands it over; answers with why it was turned away, if it was */
    async deliver(raw: string | Uint8Array, to: string, from = 'sender@shop.example', now = Date.now()) { const b = typeof raw === 'string' ? enc.encode(raw.replace(/\r?\n/g, '\r\n')) : new Uint8Array(raw); let no: string | null = null; await incoming(env, { from, to, rawSize: b.length, raw: new Blob([b]).stream(), setReject: (w) => { no = w; } }, now); return no; },
    /** as live hands over a message from a connected mailbox */
    async ingest(a: Actor, raw: string, mailbox: string, uid: string, seen = false, sent = false) { const r = await t.raw({ ...a, via: 'connector' }, 'mail.ingest', { query: { mailbox, uid, seen: seen ? '1' : '0', sent: sent ? '1' : '0' }, raw: raw.replace(/\r?\n/g, '\r\n') }); return { status: r.status, body: await r.json() as { id: string; fresh: boolean }, after: JSON.parse(decodeURIComponent(r.headers.get('x-inflite-after') ?? '%7B%7D')) as { tell?: { title: string; body?: string }[] } }; },
  };
}
export type World = ReturnType<typeof world>;
let n = 0;
/** A message as it comes. A header given as null is left out. */
/** Maya, whom `eml` is from, is somebody Ada knows: what comes from her is told of. */
export const knowsMaya = (w: World) => w.env.DB.prepare("INSERT INTO senders (account, address, known) VALUES ('acc_ada', 'maya@lane.example', 1)").run();
export function eml(o: Record<string, string | null | undefined> & { body?: string } = {}): string {
  const { body = 'Hello there.', ...h } = o, all: Record<string, string | null | undefined> = { From: 'Maya Lane <maya@lane.example>', To: 'ada@inflite.ai', Subject: 'Hello', Date: new Date().toUTCString(), 'Message-ID': `<m${++n}@lane.example>`, 'MIME-Version': '1.0', 'Content-Type': 'text/plain; charset=utf-8', ...h };
  return `${Object.entries(all).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${body}\n`;
}
export const proved = (domain: string) => `mx.cloudflare.net; dkim=pass header.d=${domain}; dmarc=pass header.from=${domain} policy.dmarc=reject; spf=pass`;
