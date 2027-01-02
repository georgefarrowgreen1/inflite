// "InFlite lives at inflite.ai now", for someone who's still at the address it had first. It asks whether it's time (`health` says where InFlite `lives`: null until
// then; its `at` is only the time it was asked), sees that nothing's left waiting here, and takes them to the same page there. What's decided is in moved-on.ts.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Progress, Sheet, Stack, Text, say, typedHere } from '@inflite/ui';
import { isHalf, openDb } from '@inflite/client';
import { call, failed, filed, load, me, online, problems, state, written } from '../data.ts';
import { at, go } from '../router.ts';
import { deviceName } from './browser.ts';
import { halfSaid, placeOf, unfinished } from './half.ts';
import { whenFree } from './hold.ts';
import { inApp } from './in-app.ts';
import { homeFor, howTo, mover, type Mover, type Note } from './moved-on.ts';
import { count } from './words.ts';

const HOST = homeFor(location.hostname)?.slice('https://'.length) ?? '', NOTE = 'moved', pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), TITLE = (host: string) => `InFlite lives at ${host} now`;
/** False while something here would be lost if the page went, or is being written. (Being asked is what makes some of it write itself down, which takes a moment.) */
async function free(): Promise<boolean> {
  // (just in, and still in the pages that go with it: one of them shows a recovery key once)
  if (me.peek() && at.peek().list.screen === 'welcome') return false;
  const on = document.activeElement as HTMLInputElement | null; if (at.peek().whole || typedHere() || on?.matches('input, textarea, [contenteditable]') && (on.value ?? on.textContent)?.trim()) return false;
  // (a sheet that's open is something they're doing, unless it's this one)
  if ([...document.querySelectorAll('dialog[open]')].some((d) => d.querySelector('h2')?.textContent !== TITLE(HOST))) return false;
  for (let i = 0; i < 5; i++) { if (dispatchEvent(new Event('beforeunload', { cancelable: true }))) return true; await pause(150); await Promise.race([written(), pause(1000)]); } return false;
}
/** What someone whose sign-in ran out hadn't sent: it's kept under their name until they're back, and nothing else of theirs is. */
async function behind(): Promise<{ n: number; half: string[] }> {
  const db = await openDb(), who = await db.get<string>('meta', 'account'); if (!who) return { n: 0, half: [] }; const [queue, keys] = await Promise.all([db.all<{ by?: string }>('queue'), db.all('keys')]), { hasDb, ridesHere, unsaved } = await load.quietly(() => import('./ride/db.ts')), astra = await hasDb('inflite2-astra') ? await load.quietly(() => import('../screens/astra/left.ts')) : null;
  // (one that can't be read may have something in it)
  const rides = await Promise.all([load.quietly(() => import('../chat/store.ts')).then((c) => c.chatsHere.unsent(who)), ...(await ridesHere()).map((r) => unsaved(r, who)), ...astra ? [astra.left(who)] : []].map((n) => n.catch(() => 1)));
  const files = filed.has('going') || filed.has('locked') ? await load.quietly(() => import('./files-db.ts')).then(async ({ files, lockedAway, lockedFor }) => { files.open(); lockedAway.open(); return (await files.keys('going', who)).length + await lockedFor(lockedAway, who); }).catch(() => 1) : 0;
  const mine = keys.flatMap(([k, v]): [string, unknown][] => k.startsWith(`${who} `) ? [[k.slice(who.length + 1), v]] : []);
  return { n: files + queue.filter(([, o]) => o.by === who).length + mine.reduce((n, [k, v]) => n + (isHalf(k) ? 0 : Array.isArray(v) ? v.length : 1), 0) + rides.reduce((a, n) => a + n, 0), half: mine.flatMap(([k]) => isHalf(k) ? [k] : []) };
}
/** Whether Ask has any conversations of theirs, or anything it was told to remember. They're kept on this device alone, by address, so they can't go along. */
async function onlyHere(): Promise<boolean> {
  try { if (Object.keys(localStorage).some((k) => k.startsWith('ifl:hive:memory:'))) return true; } catch { /* storage is off, so nothing's remembered */ }
  if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === 'ifl:hive:history:v1')) return false;
  const who = me.peek()!.account, h = await (await load.quietly(() => import('../screens/ask/hive.ts'))).hive('history'); return !h || (await h.localHistory(who, () => me.peek()?.account === who).list()).length > 0;
}
const session = () => load.quietly(() => import('../session.ts'));
/** Null at every other address, and in the iPhone app, which has the address it's made with. */
const moving: Mover | null = ((to) => to === null || inApp() ? null : mover({
  // (when InFlite can't say, whatever it said last stands)
  to, lives: () => call('health').then((h) => h.lives ?? null, () => undefined), /* (as a sign-in ends, there's a moment with nobody here before that's said) */ who: () => state.peek() === 'shut' || state.peek() === 'in' && !me.peek() ? 'opening' : state.peek() as 'in' | 'out' | 'opening', online: online.peek.bind(online), icon: () => matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || !!(navigator as { standalone?: boolean }).standalone, free,
  leaving: async () => (await session()).leaving(), problems: () => problems.peek().length, behind, finishing: (half) => placeOf(half).split('?')[0] === location.pathname, onlyHere, path: () => location.pathname + location.search, hash: () => location.hash, now: Date.now, pause,
  // (even if they couldn't be stopped: told twice for a while is better than not at all)
  async handOver() { const n = await load.quietly(() => import('../notices.ts')); if (await n.notifying() !== 'on') return false; await n.stopNotifying().catch(() => {}); return true; },
  clear: async () => { await (await session()).signOut(); }, go: (there, icon) => { if (icon) location.assign(there); else location.replace(there); },
  notes: { get() { try { return JSON.parse(localStorage.getItem(NOTE) ?? '{}') as Note; } catch { return {}; } }, set(n) { try { if (n.due) localStorage.setItem(NOTE, JSON.stringify(n)); else localStorage.removeItem(NOTE); } catch { /* storage is off */ } } },
}))(homeFor(location.hostname));
const press = (anyway = false) => { void moving!.press(anyway).then((ok) => { if (!ok) say('Something here isn’t finished yet. Finish it, then go from Settings.'); }); };

/** The shell draws it over whatever's open, signed in or not, and only at one of those first addresses. */
const MovedOn: ComponentType = () => {
  const s = moving?.step.value, [slow, set] = useState(false), sending = s?.is === 'sending', most = useMost(sending ? s.n : 0), [Settle, settle] = useState<ComponentType<{ onClose: () => void }> | null>(null);
  useEffect(() => {
    if (!moving) return; let last = 0; const look = () => { last = Date.now(); void moving.look(); }, seen = () => { if (document.visibilityState === 'visible' && Date.now() - last > 10 * 60e3) look(); };
    // (whoever's here may only be known in a moment, or come in; and someone may be back online)
    const stops = [state.subscribe((x) => { if (x !== 'opening') look(); }), online.subscribe((yes) => { if (yes && moving.step.peek()?.is === 'waits') look(); }), whenFree(look),
      // (opening something else is a good moment, when they were in the middle of something at the last)
      at.subscribe(() => { const s = moving.step.peek(); if (s?.is === 'waits' && s.for === 'them') look(); })]; document.addEventListener('visibilitychange', seen); return () => { document.removeEventListener('visibilitychange', seen); for (const stop of stops) stop(); };
  }, []);
  // (what goes in a moment isn't worth a sheet that comes and goes, nor is it to come over someone who's begun something)
  useEffect(() => { set(false); if (!sending) return; let on = true; const t = setTimeout(() => { void free().then((yes) => { if (on) set(yes); }); }, 600); return () => { on = false; clearTimeout(t); }; }, [sending]);
  if (Settle) return <Settle onClose={() => { settle(null); press(); }} />;
  if (!moving || !s || s.is === 'waits' || sending && !slow) return null;
  const look = () => { void load(() => import('../settle.tsx')).then((m) => settle(() => m.default), (e) => say(failed(e).message)); };
  if (s.is === 'icon') return <Sheet of="" title={TITLE(HOST)} onClose={moving.later} footer={<><Button onClick={moving.later}>Not now</Button><Button kind="go" onClick={() => press()}>{`Open ${HOST}`}</Button></>}><Stack><Text>This icon opens the address it had before.</Text><Text>{`${howTo(deviceName(), HOST)} Then remove this icon.`}</Text></Stack></Sheet>;
  if (s.is === 'sending') return <Sheet of="" title={TITLE(HOST)} onClose={moving.stay}><Stack><Progress label={`Sending ${count(most, 'thing')} first.`} value={(most - s.n) / most} said={most > 1 ? `${most - s.n + 1} of ${most}` : undefined} /><Text tone="mut">Then you’ll be taken there.</Text></Stack></Sheet>;
  if (s.is === 'ask') return <Sheet of="" title={TITLE(HOST)} onClose={moving.stay} footer={<><Button onClick={moving.stay}>Stay here</Button><Button kind="go" onClick={() => press()}>Go there</Button></>}><Stack><Text>Your conversations with Ask, and what it remembers about you, stay on this device, at this address. Everything else goes with you.</Text><Text tone="mut">Copy anything you want to keep from them before you go.</Text></Stack></Sheet>;
  const anyway = <Button onClick={() => press(true)}>Go anyway</Button>, staying = (of: number) => <Text tone="mut">{`If you go now, ${of === 1 ? 'it stays' : `${n > 0 && rest > 0 ? `all ${of}` : 'they'} stay`} on this device, at this address.`}</Text>;
  const half = s.half ?? [], one = half.length === 1, n = problems.value.length, rest = s.is === 'stuck' && n > 0 ? s.n - n : 0;
  if (s.is === 'half') return <Sheet of="" title={TITLE(HOST)} onClose={moving.stay} footer={<>{anyway}<Button kind="go" onClick={() => { moving.finish(); go(placeOf(half[0]!)); }}>{one ? 'Finish it' : 'Finish the first'}</Button></>}><Stack><Text>{`${unfinished(half)}, and only you can finish ${one ? 'it' : 'them'}.`}</Text>{staying(half.length)}</Stack></Sheet>;
  if (s.is === 'sign-in') return <Sheet of="" title={TITLE(HOST)} onClose={moving.stay} footer={<>{anyway}<Button kind="go" onClick={() => { moving.signIn(); if (at.peek().list.screen !== 'welcome') go('/signin'); }}>Sign in here</Button></>}><Stack><Text>{`Someone was signed in here with ${[s.n > 0 && `${count(s.n, 'thing')} that ${s.n === 1 ? 'hasn’t' : 'haven’t'} been sent`, half.length > 0 && `${halfSaid(half, 'they')}, not finished yet`].filter(Boolean).join(', and ')}. If that’s you, sign in here once more${s.n > 0 ? ` and ${s.n === 1 ? 'it goes' : 'they go'} first` : ''}${half.length ? `${s.n > 0 ? '. Then you can finish' : ' to finish'} ${s.n > 0 ? 'the rest' : one ? 'it' : 'them'}` : ''}.`}</Text>{staying(s.n + half.length)}</Stack></Sheet>;
  return <Sheet of="" title={TITLE(HOST)} onClose={moving.stay} footer={<>{anyway}{n > 0 ? <Button kind="go" onClick={look}>{n === 1 ? 'Look at it' : 'Look at them'}</Button> : <Button kind="go" onClick={() => press()}>Try again</Button>}</>}><Stack><Text live>{n > 0 ? rest > 0 ? `${count(n, 'change')} here ${n === 1 ? 'needs' : 'need'} you to decide, and ${count(rest, 'other thing')} ${rest === 1 ? 'hasn’t' : 'haven’t'} been sent.` : `${count(n, 'change')} here ${n === 1 ? 'needs' : 'need'} you to decide, so InFlite can’t take you there yet.` : `${count(s.n, 'thing')} here couldn’t be sent, so InFlite hasn’t taken you there.`}{half.length > 0 && ` ${unfinished(half)} either.`}</Text>{staying(s.n + half.length)}</Stack></Sheet>;
};
export default MovedOn;
/** The most there have been, for how far along it is. */
function useMost(n: number): number { const [most, set] = useState(n); useEffect(() => { set((m) => n ? Math.max(m, n) : 0); }, [n]); return Math.max(most, n); }

/** One line at the top of Settings, for someone who can't be taken there yet. Nothing at any other address. */
export function MovedLine() {
  const s = moving?.step.value; if (s?.is !== 'waits') return null; return s.for === 'connection' ? <Banner>{`${TITLE(HOST)}. You’ll be taken there once it can be reached.`}</Banner> : <Banner action={<Button onClick={() => press()}>Go there</Button>}>{`${TITLE(HOST)}.`}</Banner>;
}
