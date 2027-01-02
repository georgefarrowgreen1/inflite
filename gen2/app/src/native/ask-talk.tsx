// What Ask has put forward in the middle of a conversation, for the app to draw from 14 on: everything a yes, a no and a switch do is Ask's own (../screens/ask/talk.ts).
import { useEffect } from 'preact/hooks';
import { online, useRoute } from '../data.ts';
import { say as pass } from '@inflite/ui';
import { useShown } from '../parts/days.tsx';
import { useUnlock } from '../parts/locked.tsx';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { ChangeSheet, useHere } from '../screens/ask/offer.tsx';
import { again, doOffer, drop, keepFact, patch, patchOffer, replace, startAfresh, talk, undoOffer, type Turn } from '../screens/ask/talk.ts';
import type { Does, MakerProps } from './made.ts';
import { knotPage } from './near-talk.ts';
import { dayOfIt } from './near-yes.ts';
import { sheet, usePaper, useShellSaid } from './wires.tsx';

export function Knot({ at, say, of: t, last, others, bring, send }: MakerProps & { of: Turn; last: boolean; others: readonly Turn[]; /** shows one further back. '': the last */ bring: (turn: string) => void; send: (words: string) => Promise<void> }) {
  const o = t.offer, open = o?.state === 'open' || o?.state === 'busy', clock = useNow(), here = useHere(o?.steps ?? [], open), day = o && open ? dayOfIt(o.steps, here, clock.zone) : undefined, days = useRoute('day.get', day ? { query: { from: day, to: addDays(day, 1) } } : null), show = useShown(), moments = day && days.data ? show(days.data.days).find((x) => x.date === day)?.moments : undefined, notes = useShellSaid(at).filter((p) => p.id !== 'offline');
  const lock = useUnlock(() => { void (t.unlock === 'open' ? again(t.id) : keepFact(t.unlock!).then((p) => patch(t.id, { unlock: undefined, ...p }))); }), trouble = (lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message, near = { offer: o!, also: [], clock, online: online.value || !!o?.here, busy: o?.state === 'busy' }; useEffect(() => { if (trouble) pass(trouble); }, [trouble]);
  const turns: Does = Object.fromEntries((o?.steps ?? []).map((s) => [s.id, (v?: string) => { /* (as it is now, and not as it was drawn: two can be switched before it's drawn again) */ const rest = (talk.peek().turns.find((x) => x.id === t.id)?.offer?.off ?? []).filter((x) => x !== s.id); patchOffer(t.id, { off: v === 'on' ? rest : [...rest, s.id] }); }]));
  const change = () => sheet((shut) => <ChangeSheet of={o!} onClose={shut} onDrop={() => { shut(); void drop(t.id); }} onSave={async (steps) => { await replace(t.id, steps); shut(); }} />);
  usePaper(say, knotPage({ t, last, others, notes, ...(t.unlock ? { key: { busy: lock.busy, ...(trouble ? { wrong: trouble } : {}) } } : {}), ...(open ? { yes: { ...near, plan: o!.plan ?? { id: o!.id }, here, ...(moments ? { moments } : {}), unread: false, clash: [], heeds: [], by: '', words: '' } } : o ? { done: { ...near, not: [] } } : {}) }), {
    ...turns, ...Object.fromEntries(others.map((x) => [`front:${x.id}`, () => bring(x.id)])), back: () => bring(''), new: startAfresh, again: () => again(t.id), ask: (v) => { if (v) void send(v); }, open: lock.open, change, no: () => drop(t.id), 'yes:go': () => doOffer(t.id), ...(o ? { [`undo:${o.id}`]: () => undoOffer(t.id).then(() => {}) } : {}),
  }); return <>{lock.sheet}</>;
}
