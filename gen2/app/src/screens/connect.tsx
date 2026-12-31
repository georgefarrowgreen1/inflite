// InFlite hasn't said for 30 days who's here (packages/client/src/away.ts), so nothing that's kept on this device is shown until it has: this is, in place of
// every page. It says nothing of whose it is, nor how much is waiting. It opens by itself once there's a connection and it's still them.
import type { ComponentType } from 'preact'; import { useEffect, useRef, useState } from 'preact/hooks';
import { AskedPage, Button, Text, Waiting } from '@inflite/ui';
import { load, lookAgain, online, shut } from '../data.ts';
import { useTitle } from '../router.ts';

/** How long InFlite's waited for before anything's said, where there's a connection; and how often it's asked while this is looked at, in ms. */
const SOON = 1500, OFTEN = 20e3;
/** What this device was told, and still shows outside the page, goes as well: it has names and words in it. That a message didn't go has neither, and is still so (services/chat/src/tell.ts). */
const hush = async () => { for (const n of await (await navigator.serviceWorker?.getRegistration())?.getNotifications() ?? []) if (!(n.tag ?? '').startsWith('later')) n.close(); };
const riding = () => { try { return !!localStorage.getItem('inflite:ride'); } catch { return false; } };
export default function Connect() {
  const [says, say] = useState(!online.peek()), [busy, asking] = useState(false), [tried, set] = useState(false), on = useRef(true), [{ Ride }, draw] = useState<{ Ride: ComponentType | null }>({ Ride: null }); useTitle('Connect once');
  const ask = async (pressed = false) => { if (pressed) { asking(true); set(false); } await lookAgain().catch(() => {}); if (!on.current) return; asking(false); say(true); if (pressed) set(!!shut()); };
  useEffect(() => {
    const go = () => { if (document.visibilityState === 'visible') void ask(); }, slow = setTimeout(() => say(true), SOON), often = setInterval(go, OFTEN); void ask(); addEventListener('online', go); document.addEventListener('visibilitychange', go); hush().catch(() => {});
    // (a ride that's on goes on being recorded: it isn't something that's kept yet)
    if (riding()) void load.quietly(() => import('../parts/ride/shut.tsx')).then((m) => { if (on.current) draw({ Ride: m.default }); }).catch(() => {});
    return () => { on.current = false; clearTimeout(slow); clearInterval(often); removeEventListener('online', go); document.removeEventListener('visibilitychange', go); };
  }, []);
  if (!says) return <AskedPage title="Opening InFlite"><Waiting lines={3} label="Opening InFlite" /></AskedPage>;
  return <AskedPage title="Connect once to open InFlite" actions={<Button kind="go" wide disabled={busy} onClick={() => { void ask(true); }}>{busy ? 'Connecting' : 'Try again'}</Button>}><p>What you haven’t sent is safe.</p>{Ride && <Ride />}<Text live>{tried ? 'InFlite can’t be reached yet. It’ll open by itself once it can.' : ''}</Text></AskedPage>;
}
