// What's come back needing them to decide, on whatever screen they're at. Few ever have any, so it's only fetched when there is some (../shell.tsx).
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, say } from '@inflite/ui';
import { failed, load, problems } from '../data.ts';

let Settle: ComponentType<{ onClose: () => void }> | null = null;
const loadSettle = async () => { try { Settle = (await load(() => import('../settle.tsx'))).default; return true; } catch (e) { say(failed(e).message); return false; } };
export default function Problems() {
  const [open, set] = useState(false), all = problems.value;
  // (InFlite can't put two versions of a sealed note together, because it can't read either: this device can)
  useEffect(() => { const sealed = all.filter((p) => p.kind === 'both-edited' && p.clashes.some((c) => c.field === 'sealed')); if (sealed.length) void load.later(() => import('./sealed.ts')).then(async (s) => { for (const p of sealed) await s.settleSealed(p); }, () => {}); }, [all]);
  return <>{all.length > 0 && <Banner action={<Button onClick={() => { void loadSettle().then(set); }}>{all.length === 1 ? 'Look' : 'Look at them'}</Button>}>{all.length === 1 ? all[0]!.message : `${all.length} changes need you to decide.`}</Banner>}
    {open && Settle && <Settle onClose={() => set(false)} />}</>;
}
