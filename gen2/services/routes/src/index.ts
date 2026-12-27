import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { handlers } from './handlers.ts';
export default class Routes extends service<'routes', Env>('routes', handlers) {}
