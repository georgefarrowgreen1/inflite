import type { Call } from '@inflite/contract';
import { handle, handleRaw } from '@inflite/server';
import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { joined } from './first.ts';
import { handlers } from './handlers.ts';
import { sweep } from './sweep.ts';
export default class extends service<'identity', Env>('identity', handlers) {
  // (the first generation is left out of everything here, in this one place, once it's been stopped)
  override async call(c: Call) { return handle('identity', handlers, await joined(this.env), c, (p) => this.ctx.waitUntil(p)); }
  override async fetch(r: Request) { return handleRaw('identity', handlers, await joined(this.env), r, (p) => this.ctx.waitUntil(p)); }
  override async scheduled() { console.log(JSON.stringify({ where: 'identity:sweep', ...await sweep(await joined(this.env)) })); }
}
