// Workouts: the library, their own, and files of them.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const workoutViews: Pick<Handlers<'core', Env>, 'workouts.list' | 'workouts.get' | 'workouts.set' | 'workouts.remove' | 'workouts.read' | 'workouts.file'> = { 'workouts.list': notYet, 'workouts.get': notYet, 'workouts.set': notYet, 'workouts.remove': notYet, 'workouts.read': notYet, 'workouts.file': notYet };
