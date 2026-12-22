// The live service: streams, timers, jobs and connections. (The only file that needs Cloudflare's own modules.)
import { DurableObject } from 'cloudflare:workers';
import { connect } from 'cloudflare:sockets';
import * as given from '@inflite/connectors';
import { service } from '@inflite/server/service.ts';
import { Account as Inside } from './account.ts';
import { handlers } from './handlers.ts';
import { work } from './jobs.ts';
import { buried } from './running.ts';
import { lookup } from './safe.ts';
import type { Deps, Env, Job, Older, Op, Said } from './types.ts';

const get: Deps['fetch'] = (url, init) => fetch(url, init);
const deps: Deps = {
  connectors: given.connectors, older: (given as { older?: Older }).older, fetch: get, lookup: lookup(get), now: () => Date.now(), random: () => Math.random(),
  // (587 opens in the clear, and is turned secure once the server has agreed to it)
  async connect(hostname, port) {
    const later = port === 587, s = connect({ hostname, port }, { secureTransport: later ? 'starttls' : 'on', allowHalfOpen: false }), part = (x: Socket) => ({ readable: x.readable, writable: x.writable, close: () => x.close() }); await s.opened;
    return { ...part(s), ...later && { secure: async () => { const t = s.startTls(); await t.opened; return part(t); } } };
  },
};

export default class Live extends service('live', handlers(deps)) {
  override queue(batch: MessageBatch<unknown>) { const b = batch as MessageBatch<Job>; return batch.queue.endsWith('-dead') ? buried(b, this.env, deps) : work(b, this.env, deps); }
}
export class Account extends DurableObject<Env> {
  private me: Inside;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.me = new Inside(ctx, env, deps); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  run(account: string, op: Op, args: unknown[]): Promise<Said> { return this.me.run(account, op, args); }
  override fetch(r: Request) { return this.me.fetch(r); }
  override alarm() { return this.me.alarm(); }
  // (a stream only ever speaks: what comes back is a ping, answered without waking this, or nothing that matters)
  override webSocketMessage() { /* nothing to do */ }
  override webSocketClose(ws: WebSocket) { try { ws.close(); } catch { /* already closed */ } }
}
