// What someone wants from Weather: where to be told of rain and warnings, and what they like to be outside for.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const choiceViews: Pick<Handlers<'core', Env>, 'weather.choices' | 'weather.choose' | 'weather.bring'> = { 'weather.choices': notYet, 'weather.choose': notYet, 'weather.bring': notYet };
