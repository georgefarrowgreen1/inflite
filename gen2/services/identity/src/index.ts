import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { handlers } from './handlers.ts';
import { sweep } from './sweep.ts';
export default class extends service<'identity', Env>('identity', handlers) {
  override async scheduled() { console.log(JSON.stringify({ where: 'identity:sweep', ...await sweep(this.env) })); }
}
