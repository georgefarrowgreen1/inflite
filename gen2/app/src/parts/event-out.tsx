// What anyone who can see an event may do with it, whether or not it can be changed here: have a copy of their own, or give
// it to someone as a file any calendar opens. Both are made on this device, so neither needs a connection.
import { useState } from 'preact/hooks';
import { say, type MenuItem } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { me } from '../data.ts';
import { AddSheet } from './add.tsx';
import { draftOf, onlyThis, type Draft } from './draft.ts';
import { plainOf } from './facts.ts';
import { fileName, givable, icsOf } from './ics.ts';
import { useNow } from './now.ts';
import { useWhyNot } from './where.tsx';

type Event = Extract<Item, { type: 'event' }>;
/** A copy, ready to be looked over in Add. Opened from a day it's that one time; otherwise it's all of a repeat. Who's in it is known only to whoever's event it is. */
export function copyDraft(item: Event, on: string | undefined, a: { zone: string; now: number }, mine: boolean): Draft {
  const zone = item.data.zone ?? a.zone, one = on && item.data.repeat ? onlyThis(item, on, a).item : item, d = draftOf(one, { ...a, zone: one.data.repeat ? zone : a.zone });
  return { ...d, space: 'me', notes: plainOf(one.data.notes), vote: false, times: [], ...(mine ? {} : { people: [], alerts: [] }), ...(one.data.repeat && one.data.except ? { except: one.data.except } : {}) };
}
function download(file: File) { const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); say(`“${file.name}” is with your downloads`); }
const shares = () => { try { return navigator.canShare?.({ files: [new File([''], 'Event.ics', { type: 'text/calendar' })] }) ?? false; } catch { return false; } };
/** What goes in an event's menu, and the sheet one of them opens. Nothing for anything else. `on`: the day it was opened from. */
export function useEventOut(item: Item, on?: string): { menu: MenuItem[]; sheet: preact.JSX.Element | null } {
  const { zone, now } = useNow(), fixed = useWhyNot(item), [open, set] = useState(false); if (!givable(item)) return { menu: [], sheet: null };
  const can = shares();
  // (some browsers say they can and then won't: it's saved instead. Closing the share sheet is nothing going wrong)
  const give = () => { const file = new File([icsOf(item, { zone, now })], fileName(item.title), { type: 'text/calendar' }); if (can) navigator.share({ files: [file] }).catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') download(file); }); else download(file); };
  return { menu: [...(fixed ? [{ label: 'Make my own copy', glyph: 'plus' as const, onPick: () => set(true) }] : []), { label: can ? 'Share' : 'Save as a file', glyph: can ? 'share' as const : 'file' as const, onPick: give }],
    sheet: open ? <AddSheet kind="event" of={item} over={copyDraft(item, on, { zone, now }, item.owner === me.value?.account)} onClose={() => set(false)} onDone={() => set(false)} /> : null };
}
