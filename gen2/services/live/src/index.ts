// The live service: streams, timers, jobs and connections. (The only file that needs Cloudflare's own modules.)
import { DurableObject } from 'cloudflare:workers';
import { connect } from 'cloudflare:sockets';
import { connectors, older } from '@inflite/connectors';
import { service } from '@inflite/server/service.ts';
import { Account as Inside } from './account.ts';
import { handlers } from './handlers.ts';
import { work } from './jobs.ts';
import { Pair as InsidePair } from './pair.ts';
import { buried } from './running.ts';
import { lookup } from './safe.ts';
import type { Deps, Env, Job, Op, Said } from './types.ts';
import { World as InsideWorld } from './world.ts';

const get: Deps['fetch'] = (url, init) => fetch(url, init);
const deps: Deps = {
  connectors, older, fetch: get, lookup: lookup(get), now: () => Date.now(), random: () => Math.random(),
  // (587 opens in the clear, and is turned secure once the server has agreed to it)
  async connect(hostname, port) {
    const later = port === 587, s = connect({ hostname, port }, { secureTransport: later ? 'starttls' : 'on', allowHalfOpen: false }), part = (x: Socket) => ({ readable: x.readable, writable: x.writable, close: () => x.close() }); await s.opened;
    return { ...part(s), ...later && { secure: async () => { const t = s.startTls(); await t.opened; return part(t); } } };
  },
};

export default class Live extends service('live', handlers(deps)) {
  override queue(batch: MessageBatch<unknown>) { const b = batch as MessageBatch<Job>; return batch.queue.endsWith('-dead') ? buried(b, this.env, deps) : work(b, this.env, deps); }
}
/** Its sockets are answered when they ask if anyone's there, without waking it. */
const answering = (ctx: DurableObjectState) => ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
export class Account extends DurableObject<Env> {
  private me: Inside;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.me = new Inside(ctx, env, deps); answering(ctx); }
  run(account: string, op: Op, args: unknown[]): Promise<Said> { return this.me.run(account, op, args); }
  override fetch(r: Request) { return this.me.fetch(r); }
  override alarm() { return this.me.alarm(); }
  // (a stream only ever speaks: what comes back is a ping, answered without waking this, or nothing that matters)
  override webSocketMessage() { /* nothing to do */ }
  override webSocketClose(ws: WebSocket) { try { ws.close(); } catch { /* already closed */ } }
}
/** Where people ride together: one for the open road, and one for each race. */
export class World extends DurableObject<Env> {
  private me: InsideWorld;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.me = new InsideWorld(ctx, env, deps); answering(ctx); }
  override fetch(r: Request) { return this.me.fetch(r); }
  override alarm() { return this.me.alarm(); }
  override webSocketMessage(ws: WebSocket, m: string | ArrayBuffer) { return this.me.webSocketMessage(ws, m); }
  override webSocketClose(ws: WebSocket) { this.me.webSocketClose(ws); }
  override webSocketError(ws: WebSocket) { this.me.webSocketClose(ws); }
}
/** Someone's ride and the phones beside it: one for each account. */
export class Pair extends DurableObject<Env> {
  private me: InsidePair;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.me = new InsidePair(ctx, env, deps); answering(ctx); }
  override fetch(r: Request) { return this.me.fetch(r); }
  override alarm() { return this.me.alarm(); }
  override webSocketMessage(ws: WebSocket, m: string | ArrayBuffer) { return this.me.hear(ws, m); }
  override webSocketClose(ws: WebSocket, code: number) { try { ws.close(); } catch { /* already closed */ } return this.me.left(ws, code); }
  override webSocketError(ws: WebSocket) { return this.me.left(ws, 1006); }
}
