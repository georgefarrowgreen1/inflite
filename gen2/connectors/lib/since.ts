// What's new since last time, for a source that only ever answers with everything it has. The cursor keeps a mark for
// each record, so nothing is handed over twice and what has gone can be told from what was never there.
import type { Found } from '@inflite/contract';
import { hash } from './text.ts';

/** a record's mark, and the last day it was on, so that one which only slid out of the past isn't taken for deleted */
export type Marks = Record<string, string>;
const lastDay = (f: Found) => (f.allDayUntil ?? f.allDay ?? f.ends ?? f.starts ?? '').slice(0, 10).replaceAll('-', '');
export async function differing(had: Marks | undefined, items: Found[], from?: string): Promise<{ items: Found[]; gone: string[]; marks: Marks }> {
  const marks: Marks = {}, fresh: Found[] = [], first = (from ?? '').replaceAll('-', '');
  for (const f of items) {
    if (marks[f.ref]) continue;
    const { updated, ...rest } = f, m = await hash(updated ?? JSON.stringify(rest), 12); marks[f.ref] = `${m}.${lastDay(f)}`;
    if (had?.[f.ref]?.split('.')[0] !== m) fresh.push({ ...f, updated: updated ?? m });
  }
  const gone = Object.entries(had ?? {}).filter(([ref, m]) => { if (ref in marks) return false; const day = m.split('.')[1] ?? ''; return !day || !first || day >= first; }).map(([ref]) => ref);
  return { items: fresh, gone, marks };
}
