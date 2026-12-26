// What's sent when a training session is changed by hand. Pure.
import type { Item } from '@inflite/contract';
import type { Patch } from '@inflite/client';
import { instantOn, isDay } from './words.ts';

export type Session = Extract<Item, { type: 'activity' }>;
/** What to send for a new name, day, time and length; null when nothing's different. A string says what's wrong. */
export function sessionPatch(i: Session, to: { title: string; day: string; from: string; minutes: string; notes: string }, zone: string): Patch | null | string {
  const title = to.title.trim(), minutes = to.minutes.trim() ? Number(to.minutes) : null, p: Patch = {}, data: Record<string, unknown> = {}; if (!title) return 'Give it a name.'; if (!isDay(to.day)) return 'Choose a day.'; if (minutes !== null && !(minutes > 0 && minutes <= 2880)) return 'Say how long in minutes, up to 2,880.';
  if (title !== i.title) p.title = title; const starts = to.from ? instantOn(zone, to.day, to.from) : null;
  if (starts ? !i.starts || Date.parse(starts) !== Date.parse(i.starts) : i.allDay !== to.day) Object.assign(p, starts ? { starts } : { starts: null, ends: null, allDay: to.day });
  if ((minutes ?? undefined) !== i.data.minutes) { data.minutes = minutes; if (i.ends) p.ends = starts && minutes ? new Date(Date.parse(starts) + minutes * 60e3).toISOString() : null; } if (to.notes.trim() !== (i.data.notes ?? '')) data.notes = to.notes.trim() || null;
  if (Object.keys(data).length) p.data = data; return Object.keys(p).length ? p : null;
}
