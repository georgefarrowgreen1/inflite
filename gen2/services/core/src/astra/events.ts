// Rides and races arranged with others. Each is in the diary of whoever has joined it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const eventViews: Pick<Handlers<'core', Env>, 'astra.events' | 'astra.event' | 'astra.event.make' | 'astra.event.enter' | 'astra.event.leave' | 'astra.event.cancel' | 'astra.event.rule' | 'astra.event.captain' | 'astra.event.plan' | 'astra.base'> = { 'astra.events': notYet, 'astra.event': notYet, 'astra.event.make': notYet, 'astra.event.enter': notYet, 'astra.event.leave': notYet, 'astra.event.cancel': notYet, 'astra.event.rule': notYet, 'astra.event.captain': notYet, 'astra.event.plan': notYet, 'astra.base': notYet };
