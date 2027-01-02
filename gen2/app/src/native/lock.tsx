// Lock with Face ID, for the app to draw. What's pressed is the app's to do: it asks for their face, and nothing here moves until it's said what came of it.
import { useState } from 'preact/hooks';
import { me } from '../data.ts';
import { setAgain, setLock } from '../native.ts';
import { useMailAccess } from '../parts/mail-access.ts';
import { astray, deep14, locksHere } from './here.ts';
import { AREAS, locks } from './locks.ts';
import { againOf, lockPaper } from './lock-paper.ts';
import type { Maker, MakerProps } from './made.ts';
import { Absent } from './settled.tsx';
import { Not, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => me.value && deep14() && !locksHere() ? <Absent {...p} /> : !me.value || !locksHere() || !locks.value || astray(p.query) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, say }: MakerProps) {
  // (whether Mail's theirs, and not whether it's open: locked, it still has its switch)
  const now = locks.value!, mail = useMailAccess().may === true, shell = useShellSaid(at), [busy, set] = useState(false), does = async (what: () => Promise<unknown>) => { if (busy) return; set(true); await tried(what); set(false); };
  usePaper(say, lockPaper({ on: now.on, again: now.again, how: now.how, mail, busy, notes: shell }),
    { ...Object.fromEntries(AREAS.map((a) => [`lock:${a}`, (to?: string) => does(() => setLock(a, to ? to === 'on' : !now.on.includes(a)))])), 'lock:again': (to) => { const next = againOf(to); if (next && next !== now.again) void does(() => setAgain(next)); } });
  return null;
}
