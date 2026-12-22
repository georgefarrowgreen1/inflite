// A file as it was before it was replaced, and copies of files and folders.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const versionViews: Pick<Handlers<'core', Env>, 'file.versions' | 'file.version' | 'file.back' | 'file.copy'> = { 'file.versions': notYet, 'file.version': notYet, 'file.back': notYet, 'file.copy': notYet };
