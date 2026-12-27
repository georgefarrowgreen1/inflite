import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { handlers } from './handlers.ts';
export default class Core extends service<'core', Env>('core', handlers) {}
