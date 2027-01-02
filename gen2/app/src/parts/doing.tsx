// One thing being done at a time, and what went wrong with it, said beside it. For sheets, forms and joining, where a
// passing receipt would be missed.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button } from '@inflite/ui';
import { failed, load, online, refresh, type CallFailed } from '../data.ts';

export interface Doing { /** what's being done, by the name it was given */ busy: string; error: CallFailed | null; run<T>(go: () => Promise<T>, name?: string): Promise<{ ok: true; got: T } | { ok: false }>; clear(): void }
/** `run` does nothing while something else is being done, and never throws. */
export function useDoing(): Doing {
  const [busy, set] = useState(''), [error, fail] = useState<CallFailed | null>(null), on = useRef(false), here = useRef(true), from = useRef<HTMLElement | null>(null), round = useRef<(HTMLElement | null | undefined)[]>([]);
  const back = () => { const was = from.current; from.current = null; if (!was || document.activeElement && document.activeElement !== document.body) return; (was.isConnected && !was.matches(':disabled') ? was : round.current.find((e) => e?.isConnected))?.focus(); };
  // (a sheet that does it itself goes as soon as it's done, and what it was over may lose the row it was opened from only after that)
  useEffect(() => { here.current = true; return () => { here.current = false; if (from.current) setTimeout(back, 50); }; }, []);
  // (a button that can't be pressed while it works loses the cursor, so it's given back; and if it's gone, the cursor goes to what it was in: the sheet, or once that's shut too the column it was over)
  useEffect(() => { if (busy || !from.current) return; const t = setTimeout(back, 50); return () => clearTimeout(t); }, [busy]);
  return { busy, error, clear: () => fail(null), async run(go, name = 'yes') {
    if (on.current) return { ok: false }; on.current = true; from.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null; round.current = [from.current?.closest('dialog')?.querySelector<HTMLElement>(':scope > div'), from.current?.closest<HTMLElement>('#pane, #main')]; set(name); fail(null);
    try { return { ok: true, got: await go() }; } catch (e) { if (here.current) fail(failed(e)); return { ok: false }; } finally { on.current = false; if (here.current) set(''); }
  } };
}
/** For a switch or a choice: what's chosen shows at once, the latest is what's kept however quickly it's changed, and it goes back if it couldn't be. */
export function useLatest<T>(save: (v: T) => Promise<unknown>): { shown: T | null; error: CallFailed | null; put(v: T): void; /** what went wrong has been seen */ clear(): void } {
  const [shown, show] = useState<{ v: T } | null>(null), [error, fail] = useState<CallFailed | null>(null), next = useRef<{ v: T } | null>(null), going = useRef(false);
  const run = async () => { if (going.current) return; going.current = true; try { while (next.current) { const { v } = next.current; next.current = null; await save(v); } } catch (e) { next.current = null; fail(failed(e)); } finally { going.current = false; show(null); } };
  return { shown: shown && shown.v, error, clear: () => fail(null), put(v) { next.current = { v }; show({ v }); fail(null); void run(); } };
}
/** Whether this device has no connection. One call that's lost says there's none, and signed out nothing else asks and finds there is: so if the device thinks it has one, they can try. */
export const cut = (): boolean => !online.value && !navigator.onLine;
/** What went wrong, unless it's about a field that says so itself. */
export const Trouble = ({ of, but = [] }: { of: CallFailed | null; but?: string[] }) => !of || (of.field && but.includes(of.field)) ? null : of.field === 'first' ? <AddFirst said={of.message} /> : <Banner tone="bad">{of.message}</Banner>;
/** They've nothing to confirm with, now that the older account they came from has gone. Their first passkey can be added here, and then what they asked for can be done. */
function AddFirst({ said }: { said: string }) {
  const [added, set] = useState(false), doing = useDoing(), box = useRef<HTMLDivElement>(null), add = () => void doing.run(async () => { await (await load(() => import('../session.ts'))).addPasskey(); set(true); void refresh((n) => n === 'access.list' || n === 'me.get'); });
  // (it may be under a long form, and there's something to press)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, [added]);
  return <div ref={box}>{added ? <Banner>Your passkey is added. Now try that again.</Banner> : <Banner tone="bad" action={<Button disabled={!!doing.busy} onClick={add}>{doing.busy ? 'Adding it' : 'Add a passkey'}</Button>}>{doing.error?.message ?? said}</Banner>}</div>;
}
