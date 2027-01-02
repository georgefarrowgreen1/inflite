// What's theirs, for the app to draw: every change and the way back, a copy of it all, deleting the account, and the keys of a keyboard. Each asks just as the web's own page does (../screens/settings/data.tsx).
import { useRef, useState } from 'preact/hooks';
import { sifted } from '@inflite/client';
import { call, me, online, useRoute } from '../data.ts';
import { home } from '../chat/home.ts';
import { putBack } from '../parts/acts.tsx';
import { useCopy } from '../parts/copy.ts';
import { useDoing } from '../parts/doing.tsx';
import type { Entry } from '../parts/kinds.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { useSpaces } from '../parts/where.tsx';
import { GOES, KEYS, SURE, deleting, useDeleting, warnings } from '../screens/settings/data.tsx';
import { older } from './bits.ts';
import { changesPaper, deletePaper, exportPaper, keysPaper } from './data-paper.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP } from './settled-bits.ts';
import { FIRST, settledAs, useOver, coming } from './settled.tsx';
import { usePaper } from './wires.tsx';

function ChangesPage({ at, say }: MakerProps) {
  const { spaces } = useSpaces(), shared = spaces.filter((s) => s.kind !== 'private'), [space, set] = useState(''), first = useRoute('journal.list', { query: { limit: 50, space: space || undefined } }), [rest, add] = useState<{ entries: Entry[]; next: string | null } | null>(null), /* (what's been read on to is in this page's own hands: what's locked since isn't in it) */ more = sifted('journal.list', rest), doing = useDoing(), clock = useNow(), [undoing, undo] = useState(''), seeing = useRef(space), putting = useRef(false); seeing.current = space;
  const next = more ? more.next : first.data?.next, get = async () => { if (!next) return; const r = await doing.run(() => call('journal.list', { query: { limit: 50, space: space || undefined, cursor: next } }), 'more'); /* (they may be looking at another space's by now) */ if (r.ok && seeing.current === space) add({ entries: [...rest?.entries ?? [], ...r.got.entries], next: r.got.next }); };
  const seen = new Set<string>(), entries = first.data ? [...first.data.entries, ...more?.entries ?? []].filter((e) => !seen.has(e.id) && seen.add(e.id)) : null, over = useOver(at, doing.error), back = async (id: string) => { if (putting.current) return; putting.current = true; undo(id); try { if (await putBack(id)) add(null); } finally { putting.current = false; undo(''); } };
  usePaper(say, !entries && first.error && !first.waiting ? lost('Your changes', first.error, online.value, { up: UP }) : changesPaper({ ...over, waits: coming(first), notes: [...over.notes, ...(entries ? older(first, online.value, clock) : [])], entries, spaces: shared.map((s) => ({ id: s.id, name: s.name })), space, more: !!next, busy: undoing || doing.busy, ...clock }),
    { [AGAIN]: () => first.refresh(), space: (to) => { if (to === undefined) return; set(to); add(null); }, more: get, ...Object.fromEntries((entries ?? []).filter((e) => e.undo === 'can').map((e) => [`undo:${e.id}`, () => back(e.id)])) });
  return null;
}
function ExportPage({ at, say }: MakerProps) { const copy = useCopy(); usePaper(say, exportPaper({ ...useOver(at, copy.error), busy: copy.busy, label: copy.label, said: copy.said }), { ...FIRST, get: copy.get }); return null; }
function DeletePage({ at, say }: MakerProps) {
  const { text, set, sure, left, others, doing, end } = useDeleting();
  usePaper(say, deletePaper({ ...useOver(at, doing.error), lead: deleting.lead, goes: GOES.slice(0, me.value?.has.older === 'here' ? 4 : 3), warns: warnings(left, others), word: SURE, text, sure, busy: !!doing.busy }), { ...FIRST, type: (v) => { if (v !== undefined) set(v); }, 'type:enter': end, delete: end }); return null;
}
function KeysPage({ at, say }: MakerProps) { const mail = !!useMayMail(); usePaper(say, keysPaper({ ...useOver(at), off: false, groups: KEYS.filter((g) => (mail || !g.mail) && (!g.here || home.value === 'here')), mail })); return null; }
export const Changes = settledAs(ChangesPage), Export = settledAs(ExportPage), Delete = settledAs(DeletePage), Keys = settledAs(KeysPage);
