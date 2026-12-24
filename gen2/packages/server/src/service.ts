// What every service is made of. A service is a table of handlers, one for each of its routes in the contract; this
// adds the checks they'd otherwise each repeat: who may call, doing a write once however often it's sent, and one
// shape of error. Services have no public address: only the front door (and live, for jobs) can reach them.
import { WorkerEntrypoint } from 'cloudflare:workers';
import { handle, handleRaw, type Handlers } from './handle.ts';
import { steadied } from './steady.ts';
import type { Call, Reply, Service } from '@inflite/contract';

export function service<S extends Service, Env extends object>(name: S, handlers: Handlers<S, Env>) {
  return class extends WorkerEntrypoint<Env> {
    constructor(ctx: ExecutionContext, env: Env) { super(ctx, steadied(env)); }
    call(c: Call): Promise<Reply> { return handle(name, handlers, this.env, c, (p) => this.ctx.waitUntil(p)); }
    override fetch(r: Request): Promise<Response> { return handleRaw(name, handlers, this.env, r, (p) => this.ctx.waitUntil(p)); }
  };
}
