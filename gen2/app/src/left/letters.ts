// A message someone pressed Send on in the older Mail, with no connection, is a draft here: so there are two that could send it, and it must only ever go once.
// Before it's sent from here it's marked in the older Mail's own queue on this device, whose page then drops it before it sends anything, should the address be
// given back. And one the older Mail has sent since says so on its draft. The mark is the only thing ever written to what the first generation kept.
import type { AnswerOf } from '@inflite/contract';
import { CallFailed, failed } from '@inflite/client';
import { OUTBOX, asked, opened, small, type Queue } from './read.ts';
import { names, type Done, type Look } from './send.ts';
import { sentThere, type Notes, type Outcome } from './state.ts';

export const SENT = 'The older InFlite has already sent this, so it hasn’t gone again. To send it again, copy it into a new message.';
export const TWIN = 'This has already been sent from the other draft of it. To send it again, copy it into a new message.';
export type Ask = (of: { ids: string[]; keys: string[] }) => Promise<AnswerOf<'mail.left'>>;
type Row = 'waiting' | 'marked' | 'none'; const MESSAGE = 'message ';
/** Where one stands in the older Mail's queue here, by the name that gave it. `mark` puts the mark on, or takes it off again. */
export async function queued(account: string, key: string, mark?: boolean): Promise<Row> {
  const now = (marked: boolean): Row => marked ? 'marked' : 'waiting', q = small<Queue>(OUTBOX), i = q?.v === 1 && q.owner === account && Array.isArray(q.value) ? q.value.findIndex((x) => (x?.key ?? x?.went) === key) : -1;
  // (its page reads only what has a `key`, and drops the rest as it next writes)
  if (i >= 0) { const { key: k, went: _, ...rest } = q!.value[i]!; if (mark === undefined || mark === !k) return now(!k); q!.value[i] = mark ? { went: key, ...rest } : { key, ...rest }; localStorage.setItem(OUTBOX, JSON.stringify(q)); return now(mark); }
  // (and the Mail that had an address of its own drops what's older than two weeks, before anything else)
  const d = await opened('mail-outbox'); if (!d) return 'none'; try {
    const t = d.transaction('outbox', mark === undefined ? 'readonly' : 'readwrite'), end = new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); }), s = t.objectStore('outbox'), r = await asked(s.get([account, key])) as { at: number; went?: number } | undefined, had = r?.went !== undefined;
    if (r && mark !== undefined && mark !== had) { const { went, ...rest } = r; s.put(mark ? { ...rest, at: 0, went: r.at } : { ...rest, at: went }); } await end; return r ? now(mark ?? had) : 'none';
  } finally { d.close(); }
}
/** Which of this account's messages each draft was, by the draft's id. */
const lettersOf = (notes: Notes, account: string) => notes.get<Record<string, string>>(names(account).letters).then((x) => x ?? {});
const find = async (notes: Notes, who: string, id: string) => { const account = (await notes.get<Look>(`look ${who}`))?.account, work = account ? (await lettersOf(notes, account))[id] : undefined; return account && work ? { account, work, key: work.slice(MESSAGE.length) } : null; };
const told = (id: string, as: 'sent' | 'maybe' | null) => { const { [id]: _, ...rest } = sentThere.peek(); sentThere.value = as ? { ...rest, [id]: as } : rest; };

/** Just before one's sent from here. Null when it was never the older Mail's; throws when that has sent it. Gives what takes the mark off, for when this didn't go after all. */
export async function leaving(id: string, who: string, notes: Notes, ask: Ask): Promise<(() => Promise<unknown>) | null> {
  const m = await find(notes, who, id); if (!m) return null; const { account, work, key } = m, row = await queued(account, key); let there: string[] = [];
  // (still in its queue, and it can't be asked: it hasn't gone from there, as far as anyone could know)
  try { there = (await ask({ ids: [], keys: [key] })).there ?? []; } catch (e) { if (row === 'none' || ['offline', 'signed_out'].includes(failed(e).code)) throw e; }
  const of = names(account).of(work), o = await notes.get<Outcome>(of), by = async (x?: string) => { const now = await notes.get<Outcome>(of); if (now) { const { by: _, ...rest } = now; await notes.set(of, x ? { ...rest, by: x } : rest); } };
  if (there.includes(key)) { if (o) await notes.set(of, { ...o, there: true }); told(id, 'sent'); throw new CallFailed('cannot', SENT); }
  // (the older Mail may have saved a draft of its own before the connection went, so there can be two of it here)
  if (row === 'marked' && o?.by && o.by !== id) throw new CallFailed('cannot', TWIN);
  if (row !== 'waiting') return async () => {}; await by(id); await queued(account, key, true); return async () => { await queued(account, key, false); await by(); };
}
/** It's been taken back: it's a draft again, and still waits there as it did. */
export async function back(id: string, who: string, notes: Notes): Promise<void> { const m = await find(notes, who, id); if (!m) return; await queued(m.account, m.key, false); const of = names(m.account).of(m.work), o = await notes.get<Outcome>(of); if (o?.by) { const { by: _, ...rest } = o; await notes.set(of, rest); } }

/** Looks at each that's still a draft, as far as this device knew: one sent or thrown away from another device is marked here too, and one the older Mail has sent is
 *  said to be. True when any of them needs nobody any more. */
export async function look(account: string, notes: Notes, ask: Ask): Promise<boolean> {
  const k = names(account), all: { id: string; at: string; key: string; o: Outcome; row: Row }[] = [], said: Record<string, 'sent' | 'maybe'> = {}; let settled = false;
  for (const [id, work] of Object.entries(await lettersOf(notes, account))) if (!id.startsWith('g1_')) { const at = k.of(work), o = await notes.get<Outcome>(at); if (o?.is === 'draft') all.push({ id, at, key: work.slice(MESSAGE.length), o, row: await queued(account, work.slice(MESSAGE.length)) }); }
  for (let i = 0; i < all.length; i += 50) {
    const some = all.slice(i, i + 50), got = await ask({ ids: some.map((x) => x.id), keys: some.map((x) => x.key) }).catch(() => null);
    for (const { id, at, key, o, row } of some) {
      const now = got && (got.here.find((x) => x.id === id)?.state ?? 'gone'), there = !!o.there || !!got?.there?.includes(key);
      if (now && now !== 'draft' && row === 'waiting') await queued(account, key, true);
      // (one sent as the older Mail is kept there, not here, so it's gone from here: only what was going is marked)
      if (now === 'sent' || now === 'gone') { await notes.set(at, { ...o, is: now === 'sent' || row === 'marked' ? 'sent' : 'left' } satisfies Outcome); settled = true; continue; }
      if (there && !o.there) await notes.set(at, { ...o, there } satisfies Outcome); if (there) said[id] = 'sent'; else if (row === 'none' && !got?.there) said[id] = 'maybe';
    }
  }
  sentThere.value = said; if (settled) { const d = await notes.get<Done>(k.done); if (d) await notes.set(k.done, { ...d, looked: 0 }); } return settled;
}
