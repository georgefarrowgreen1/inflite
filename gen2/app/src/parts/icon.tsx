// The number on InFlite's icon, on a phone's Home Screen or a computer's dock, while InFlite's open; and its switch in Settings. It's how many chats and letters are waiting (./icon-count.ts),
// and never who from. What the service worker needs to go on counting once this has shut is left where it can read it (../sw-icon.ts). Android has nothing of the kind: it puts a dot there itself
// while there's a notice, and those go as things are read.
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Row, Switch } from '@inflite/ui';
import { ALONE } from '../alone.ts';
import { rows, standing } from '../chat.ts';
import { kept, me, seen, useRoute } from '../data.ts';
import type { Notifying } from '../notices.ts';
import { deviceName } from './browser.ts';
import { ICON, ICONS, chatWaits, hushed, shownOn, type IconNote } from './icon-count.ts';
import { inApp } from './in-app.ts';
import { lettersLeft } from './letters-left.ts';
import { useMayMail } from './may-mail.tsx';
import { useNow } from './now.ts';

/* ---- where there's an icon to put it on ---- */
interface Badging { setAppBadge?(n?: number): Promise<void>; clearAppBadge?(): Promise<void> }
const badging = navigator as Badging, HERE = 'inflite:installed';
/** Whether InFlite's been put on this device as an app. A tab may be open beside it, and what's read there is read. */
function installed(): boolean { const is = matchMedia('(display-mode: standalone)').matches; try { if (is) localStorage.setItem(HERE, '1'); return is || localStorage.getItem(HERE) === '1'; } catch { return is; } }
export const canCount = () => !ALONE && !inApp() && 'caches' in globalThis && typeof badging.setAppBadge === 'function' && installed();

/* ---- the switch ---- */
const KEEP = 'icon.number', /** undefined until it's known what they chose here */ wanted = signal<boolean | undefined>(undefined);
const chosen = () => kept.get<boolean>(KEEP).then((v) => { wanted.value = v !== false; }, () => { wanted.value = true; });
/** An iPhone only lets an app that may notify have one, and with no notices nothing wakes InFlite to count while it's shut. */
const saidOf = (state: Notifying | null, mails: boolean) => {
  const what = `Unread ${mails ? 'chats, and mail from people' : 'chats'}, as a number and never who from.`; if (state === null || state === 'on') return what;
  return /iPhone|iPad/.test(deviceName()) ? `${what} It needs notifications on this device.` : `${what} With notifications off, it goes when InFlite’s put away.`;
};
export function IconRow({ state }: { state: Notifying | null }) {
  const mails = useMayMail(), title = 'Number on the icon'; useEffect(() => { if (wanted.peek() === undefined) void chosen(); }, []);
  return <Row wrap title={title} detail={saidOf(state, mails)} end={<Switch label={title} on={wanted.value ?? true} onChange={(on) => { wanted.value = on; void kept.set(KEEP, on).catch(() => {}); }} />} />;
}

/* ---- keeping it right ---- */
/** One after another, or an older number could be written over a newer one. */
let turn: Promise<unknown> = Promise.resolve(); const inTurn = (go: () => Promise<unknown>) => { turn = turn.then(go).catch(() => { /* storage is off, or the browser won't */ }); };
const note = async (): Promise<IconNote | null> => { const r = await caches.match(ICON, { cacheName: ICONS }); return r ? await r.json() as IconNote : null; };
const none = async () => { await (await caches.open(ICONS)).delete(ICON); await badging.clearAppBadge?.(); };
/** `n`: undefined when it can't be told here, as while chats are locked. What's on the icon is left alone then, and the worker goes on counting. */
const put = async (now: Omit<IconNote, 'n'>, n: number | undefined, quiet: boolean) => {
  const had = await note(), was = had?.who === now.who ? had.n : null, on = n === undefined ? was ?? 0 : shownOn(n, was, quiet); await (await caches.open(ICONS)).put(ICON, new Response(JSON.stringify({ ...now, n: on })));
  if (n !== undefined) await (on ? badging.setAppBadge!(on) : badging.clearAppBadge?.());
};
/** Whether anything would wake the worker here once this has shut. */
let woken = false; const look = async () => { woken = 'Notification' in globalThis && Notification.permission === 'granted' && !!await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription(); };

/** Nothing on the screen: it only follows. */
function Follow() {
  const who = me.value, account = who?.account, off = who?.off ?? [], on = wanted.value, mails = useMayMail() && !off.includes('mail'), { now } = useNow(), mail = useRoute('mail.list', on && mails ? { query: { limit: 50 } } : null), here = seen.value;
  useEffect(() => { wanted.value = undefined; if (account) void chosen(); }, [account]);
  // (nobody has chats here until there's an account key, or when they've none at all. Otherwise they're to be counted, once they're known)
  const talks = !off.includes('chat') && standing.value !== 'none' && standing.value !== 'unset', chats = talks ? rows.value?.filter(chatWaits).length : 0, letters = mails ? lettersLeft(mail.data, now) : 0;
  const n = chats === undefined || letters === undefined ? undefined : chats + letters, zone = who?.zone ?? 'UTC', quiet = who?.quiet ?? '', still = hushed(quiet, zone, now);
  useEffect(() => {
    if (!account || on === false) return inTurn(none);
    // (a page that's put away hears nothing after a moment, and the worker may know more by then)
    if (on && here) inTurn(() => put({ who: account, chats: talks, mail: mails, quiet, zone }, n, still));
  }, [account, on, here, n, talks, mails, quiet, zone, still]);
  useEffect(() => {
    // (put away with nothing to wake it, it would go on saying what was waiting then)
    const away = () => { if (!woken) void badging.clearAppBadge?.().catch(() => {}); }; if (here) void look().catch(() => {}); else away(); addEventListener('pagehide', away); return () => removeEventListener('pagehide', away);
  }, [here]);
  // (some computers let an app look now and then while it's shut, so what's been read elsewhere comes off sooner)
  useEffect(() => { if (on) void navigator.serviceWorker?.getRegistration().then((r) => (r as { periodicSync?: { register(tag: string, o: object): Promise<void> } } | undefined)?.periodicSync?.register('icon', { minInterval: 6 * 3600e3 })).catch(() => { /* it isn't allowed here */ }); }, [on]);
  return null;
}
let following = false;
/** For as long as the page is open, whoever's in. */
export function follow(): void { if (following || !canCount()) return; following = true; render(<Follow />, document.createElement('div')); }
