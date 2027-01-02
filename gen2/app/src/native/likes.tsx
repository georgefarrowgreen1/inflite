// What Ask remembers, for the app to draw: said, changed, taken away and answered as the web's own page does (../screens/likes.tsx), whose sheets it opens.
import { useRef, useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import { call, failed, me, online, refresh, useRoute } from '../data.ts'; import { useNow } from '../parts/now.ts'; import type { LikeTimes } from '../parts/likes.ts'; import { Before, Clear, Room, Write } from '../screens/likes.tsx';
import { older } from './bits.ts'; import { LONG, likesPaper, without } from './likes-paper.ts'; import { asksMore } from './here.ts'; import type { Does, Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
const again = () => refresh((n) => n === 'likes.get' || n === 'likes.waiting');
/** One of the three InFlite checks, in the web's own sheet: as it is now, so that a second time kept clear goes with the first and not in place of it. */
function Times({ what: What, onClose }: { what: typeof Clear; onClose: () => void }) { const times = useRoute('likes.get', {}).data?.times; return times ? <What of={times} onClose={onClose} /> : null; }
function All({ at, say }: MakerProps) {
  const r = useRoute('likes.get', {}), waits = useRoute('likes.waiting', {}, { keep: false }), clock = useNow(), shell = useShellSaid(at), [, draw] = useState(0), t = useRef({ busy: '', typed: undefined as string | undefined }).current, renew = () => draw((n) => n + 1), has = r.data;
  const doing = async (name: string, f: () => Promise<unknown>, said: string, undo?: () => Promise<unknown>) => { if (t.busy || !online.value) return false; t.busy = name; renew(); const { ok } = await tried(async () => { await f(); await again(); }); t.busy = ''; renew(); if (ok) pass(said, undo && (() => { void undo().then(again).catch((e: unknown) => pass(`It couldn’t be put back. ${failed(e).message}`)); })); return ok; };
  const set = (body: Partial<LikeTimes>) => call('likes.set', { body }), opens = (what: typeof Clear) => () => sheet((shut) => <Times what={what} onClose={shut} />);
  const does: Does = { [AGAIN]: () => { void r.refresh(); void waits.refresh(); }, before: opens(Before), room: opens(Room), clear: opens(Clear),
    // (what couldn't be kept is there to be sent again)
    add: async (v) => { const words = v?.trim().slice(0, LONG); if (!words) return; t.typed = undefined; if (!await doing('add', () => call('likes.add', { body: { say: words } }), 'Your assistants will be told')) { t.typed = words; renew(); } },
    ...Object.fromEntries(has ? ['before', 'room', ...has.times.clear.map((c) => `clear:${c.days.join('')}:${c.from}:${c.to}`)].map((id) => [`away:${id}`, () => { const was = has.times, to = without(was, id); if (!to) return; void doing(id, () => set(to), 'Taken away', () => set(id === 'before' ? { before: was.before } : id === 'room' ? { room: was.room } : { clear: was.clear })); }]) : []),
    ...Object.fromEntries((has?.words ?? []).flatMap((w): [string, Does[string]][] => [[`word:${w.id}`, () => sheet((shut) => <Write of={w} onClose={shut} />)], [`away:word:${w.id}`, () => void doing(w.id, () => call('likes.remove', { params: { id: w.id } }), 'Taken away. No assistant is told that now', w.by === 'person' ? () => call('likes.add', { body: { say: w.say } }) : undefined)]])),
    ...Object.fromEntries((waits.data?.waiting ?? []).flatMap((w): [string, Does[string]][] => [[`yes:${w.id}`, () => void doing(`yes:${w.id}`, () => call('likes.answer', { params: { id: w.id }, body: { yes: true, say: w.say } }), 'Remembered')], [`no:${w.id}`, () => void doing(`no:${w.id}`, () => call('likes.answer', { params: { id: w.id }, body: { yes: false } }), 'It won’t be suggested again')]])) };
  usePaper(say, has ? likesPaper({ times: has.times, words: has.words, waiting: waits.data?.waiting ?? [], ...(t.typed ? { typed: t.typed } : {}), busy: t.busy, off: !online.value, clock, notes: [...shell, ...older(r, online.value, clock)] }) : r.error && !r.waiting ? lost('How you like things', r.error, online.value, { up: { href: '/settings', label: 'Settings' } }) : undefined, does); return null;
}
