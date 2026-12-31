// What was put forward is about something that's been changed since, by somebody else or on another device: it can't be kept as it is, however often gold's pressed. Where all it does is move that, and it's as long as it
// was, it's worked out again beside things as they are now, said to be, and waits for gold again. Nothing's done by it. Where it's anything else it has to be asked for again, and the foot says so (native/mind-line.ts).
import type { Item } from '@inflite/contract';
import { load } from '../../../load.ts';
import { remade } from './change.ts';
import { notesBlock } from './reply.ts';
import { noting } from './step-from.ts';
import type { Change, Ctx, Minded } from './types.ts';

/** What's said of one that can't be kept for that reason (../talk.ts, and ./coach-session.ts): a test holds this to it. */
export const isStale = (wrong: string | undefined): boolean => !!wrong?.startsWith('Something in it has changed since');
/** There’s nothing in it left to do, or its time has gone: pressing gold again would only say so again. */
export const isSpent = (wrong: string | undefined): boolean => !!wrong && /^(?:That’s how it is already, so|The time for part of this has gone)/.test(wrong);
const long = (i: Item): number => i.starts && i.ends ? Date.parse(i.ends) - Date.parse(i.starts) : 0, isWhen = new Set(['version', 'starts', 'ends', 'allDay', 'allDayUntil']);
/** Which of them have changed, where moving them is all it does to them. Null: there's more to it than that. */
export function movedOnly(c: Change, now: (id: string) => Item | undefined): string[] | null {
  const out: string[] = []; for (const was of c.from ?? []) {
    const its = c.steps.filter((s) => s.target === was.id), i = now(was.id); if (!its.length) continue; if (!i || i.space !== was.space) return null; if (i.version === was.version) continue;
    if (its.some((s) => s.do !== 'change' || !s.patch || Object.keys(s.patch).some((k) => !isWhen.has(k))) || long(i) !== long(was) || !!i.starts !== !!was.starts || (i.data as { repeat?: unknown }).repeat) return null; out.push(i.title);
  } return out.length ? out : null;
}
/** The page with it worked out again. Null: it has to be asked for afresh. */
export async function freshened(m: Minded): Promise<Partial<Minded> | null> {
  const c = m.change; if (!c?.from?.length || c.acts?.length) return null; const { reads } = await load.quietly(() => import('../reads.ts')), r = reads(), all = new Map((await r.things()).map((i) => [i.id, i])), moved = movedOnly(c, (id) => all.get(id)); if (!moved) return null;
  const { from: _, ...was } = c, ctx = { r, signal: new AbortController().signal, asked: '', before: [], on: m.on, known: [], read: () => Promise.reject(new Error('nothing’s read')), write: () => Promise.resolve(null) } as unknown as Ctx, change = await noting((await remade(was, {}, ctx)).change, r); if (!change.blocks.length) return null;
  const had = new Set(c.blocks.map((b) => b.id)), note = notesBlock(change), rest = (m.reply?.blocks ?? []).filter((b) => !had.has(b.id) && b.id !== 'notes'), its = m.reply && (({ says: ___, ...x }) => x)(m.reply);
  return { change, ...(its ? { reply: { ...its, blocks: [...change.blocks, ...(note ? [note] : []), ...rest] } } : {}), picture: change.picture, finds: [], ...(change.day ? { day: change.day } : {}), wrong: `${moved.length === 1 ? moved[0] : 'Some of this'} has changed since this was suggested, so it’s been looked at again. Nothing’s been done yet.` };
}
