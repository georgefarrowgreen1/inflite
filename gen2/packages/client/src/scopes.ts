// What an app may be let do, in words: for Settings and for allowing one, and so not in the first load. As facts.ts is, it's worked out as the app's built,
// and written out as it stands, so nothing in here can be a function.
import { AREAS, scopes, type Scope } from '@inflite/contract';
export const scopeWords: Record<Scope, string> = scopes;
/** The one an app is given less of than a key of theirs: it gets no files. */
export const appNotes = 'Read your notes and lists';
/** What an assistant can be let see, as someone thinks of it, and the permissions each comes to. */
export const areas = [['day', 'Day and tasks', AREAS.day], ['notes', 'Notes', AREAS.notes], ['people', 'People', AREAS.people],
  ['training', 'Training', AREAS.training], ['mail', 'Mail', AREAS.mail], ['money', 'Money', AREAS.money]] as const satisfies readonly (readonly [string, string, readonly Scope[]])[];
/** What goes with any of them, if it was asked for: what it may do with that is chosen apart. */
export const along = ['plans:write'] as const satisfies readonly Scope[];
