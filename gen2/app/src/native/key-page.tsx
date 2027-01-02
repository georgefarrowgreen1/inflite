// A new account key, for the app to draw (../screens/settings/new-key.tsx). The new recovery key is shown once, on a sheet, and nothing has changed until what's there is pressed.
import { useEffect, useRef } from 'preact/hooks';
import { Sheet } from '@inflite/ui';
import { items, online } from '../data.ts';
import { opened } from '../parts/sealed.ts';
import * as session from '../session.ts';
import { Made, useNewKey } from '../screens/settings/new-key.tsx';
import { keyPaper } from './key-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

function Page({ at, say }: MakerProps) {
  const k = useNewKey(), r = session.renewing.value, late = session.late.value, words = opened.value, over = useOver(at, k.doing.error), now = useRef(k), trouble = (k.lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message; now.current = k;
  // (as soon as there's one to write down. Shutting it is leaving things as they are)
  useEffect(() => { const made = k.made; if (!made) return; sheet((shut) => <Sheet of="" title="Your new recovery key" onClose={() => { shut(); now.current.leave(); }}><Made of={made} onSaved={() => { shut(); now.current.saved(); }} onLeave={() => { shut(); now.current.leave(); }} /></Sheet>); }, [k.made]);
  usePaper(say, keyPaper({ ...over, key: k.key, was: k.was, others: k.others, busy: !!k.doing.busy, opening: k.lock.busy, ...(trouble ? { trouble } : {}), ...(r ? { sealing: { left: r.left, stopped: !!r.stopped } } : {}), late: late.map((id) => ({ id, title: words.get(id)?.title || items.now(id)?.title || 'Sealed note' })) }),
    { ...FIRST, others: (v) => { if (v) k.may(v === 'on'); }, make: () => { if (online.value) k.make(); }, unlock: k.lock.open, seal: () => session.renewAll(), seen: () => session.seenLate() });
  return <>{k.lock.sheet}</>;
}
export default settledAs(Page);
