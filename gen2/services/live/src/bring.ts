// A calendar or an address book brought in from a file.
import { notYet, type Handlers } from '@inflite/server';
import type { Deps, Env } from './types.ts';

export const bringViews = (_d: Deps): Pick<Handlers<'live', Env>, 'import.file'> => ({ 'import.file': notYet });
