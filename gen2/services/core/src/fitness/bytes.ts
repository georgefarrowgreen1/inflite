// Recordings: kept as they came, read back before anyone's told they're kept, and given out again. One is read at a time in each Worker; the rest wait in line here.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const byteViews: Pick<Handlers<'core', Env>, 'fitness.streams' | 'fitness.file' | 'fitness.ingest' | 'fitness.out'> = { 'fitness.streams': notYet, 'fitness.file': notYet, 'fitness.ingest': notYet, 'fitness.out': notYet };
