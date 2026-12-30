// The + in the corner, for an app that can open a menu out of it: what can be added, each its own. An older app has the one act, which opens the web's own
// sheet and asks which. Pure: what each does is in ./add-menu.tsx.
import type { Act } from './paper.ts';

export type Adds = 'event' | 'todo' | 'note' | 'list' | 'files' | 'route' | 'trip';
/** In the order they're offered. */
export const ADDS: { id: Adds; label: string; glyph: string }[] = [
  { id: 'event', label: 'Event', glyph: 'calendar' }, { id: 'todo', label: 'To-do', glyph: 'check' }, { id: 'note', label: 'Note', glyph: 'note' }, { id: 'list', label: 'List', glyph: 'list' },
  { id: 'files', label: 'File or scan', glyph: 'file' }, { id: 'route', label: 'Route', glyph: 'route' }, { id: 'trip', label: 'Trip', glyph: 'trip' },
];
/** The one act for the corner. `glassy`: the app has menus (./here.ts). `only`: some of them, for a page that's about those. */
export const addActs = (glassy: boolean, only?: Adds[]): Act[] => [{ id: 'add', label: 'Add', glyph: 'plus', ...(glassy ? { acts: ADDS.filter((x) => !only || only.includes(x.id)).map((x) => ({ id: `add:${x.id}`, label: x.label, glyph: x.glyph })) } : {}) }];
/** The + of the app that was built from the ground up, on the pages that are about their days: it opens the sheet it's said in at once, and that has the kinds in it (./say-it.tsx). */
export const sayAct = (): Act[] => [{ id: 'add', label: 'Add', glyph: 'plus' }];
