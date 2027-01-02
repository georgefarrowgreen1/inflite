// What each thing in the +'s menu does: opens the web's own sheet for that kind, over whatever's here. `addActs(glassy())` goes in a paper's `acts`, and
// `...addDoes({ … })` in what its presses do.
import { load } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import { kindOf, type Draft } from '../parts/draft.ts';
import { nowHere } from '../parts/now.ts';
import { whole } from './here.ts';
import type { Does } from './made.ts';
import { SayIt } from './say-it.tsx';
import { sheet, tried } from './wires.tsx';
export { ADDS, addActs, sayAct, type Adds } from './add-acts.ts';

/** `over`: what a new one starts with, as { day } or { space }. `space`: where a file goes, unless it's theirs alone. (An older app presses `add` itself, and is asked which. The newest says it in a line) */
export const addDoes = (o: { over?: Partial<Draft>; space?: string } = {}): Does => {
  const over = o.over || o.space ? { ...o.over, ...(o.space ? { space: o.space } : {}) } : undefined, add = (kind?: 'event' | 'todo' | 'note' | 'list' | 'trip') => () => sheet((shut) => <AddSheet kind={kind} over={over} onClose={shut} />);
  // (these two aren't asked for until they're wanted, so that Today opens no slower for them)
  const kept = (which: 'files' | 'route') => () => tried(async () => { const { BringSheet, FilesSheet } = await load(() => import('../screens/library/sheets.tsx')); sheet((shut) => which === 'files' ? <FilesSheet files={[]} space={o.space} onClose={shut} /> : <BringSheet files={[]} onClose={shut} />); });
  const says = () => sheet((shut) => <SayIt over={over} also={[{ label: 'File or scan', glyph: 'file', does: kept('files') }, { label: 'Route', glyph: 'route', does: kept('route') }]} onClose={shut} />);
  return { add: () => whole() ? says() : add()(), 'add:event': add('event'), 'add:todo': add('todo'), 'add:note': add('note'), 'add:list': add('list'), 'add:trip': add('trip'), 'add:files': kept('files'), 'add:route': kept('route') };
};
/** What `/new` and `/new/bill` open: the same sheets, with a name for it where the address had one. */
export const addOne = (kind: string, title: string | null): void => { const over = { day: nowHere().today, ...(title ? { title } : {}) }; if (kind || title) sheet((shut) => <AddSheet kind={kindOf(kind || undefined)} over={over} onClose={shut} />); else void addDoes({ over }).add!(); };
