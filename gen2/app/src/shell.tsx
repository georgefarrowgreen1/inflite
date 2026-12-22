// What's round every screen: the frame, the open item beside its list, and the few things worth saying wherever you are.
import { Component, type ComponentChildren, type ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { effect, signal } from '@preact/signals';
import { Banner, Button, Empty, Frame, Stack, Title, Waiting, say, whenWide, type SideLink } from '@inflite/ui';
import { kept, me, online, problems, state, useRoute, waiting, written } from './data.ts';
import { OnlyShown, at, beside, closePane, go, holdBeside, look, openBeside, roomy, type ScreenName, type ScreenProps, type Shown, type Where } from './router.ts';

/* ---- screens, each fetched when it's first wanted ---- */
type Screen = ComponentType<ScreenProps>;
const screens: Record<ScreenName, () => Promise<{ default: Screen }>> = {
  welcome: () => import('./screens/welcome.tsx'), day: () => import('./screens/day.tsx'), item: () => import('./screens/item.tsx'), people: () => import('./screens/people.tsx'), person: () => import('./screens/person.tsx'), chat: () => import('./screens/chat.tsx'),
  library: () => import('./screens/library.tsx'), note: () => import('./screens/note.tsx'), trip: () => import('./screens/trip.tsx'), space: () => import('./screens/space.tsx'), ask: () => import('./screens/ask.tsx'), weather: () => import('./screens/weather.tsx'), fitness: () => import('./screens/fitness.tsx'), money: () => import('./screens/money.tsx'), mail: () => import('./screens/mail.tsx'),
  settings: () => import('./screens/settings.tsx'), connections: () => import('./screens/connections.tsx'), access: () => import('./screens/access.tsx'), allow: () => import('./screens/allow.tsx'), about: () => import('./screens/about.tsx'), 'not-found': () => import('./screens/not-found.tsx'),
};
const here = new Map<ScreenName, Screen>(), arrived = signal(0), missing = signal<ReadonlySet<ScreenName>>(new Set());
async function fetchScreen(name: ScreenName) {
  if (here.has(name)) return;
  try { here.set(name, (await screens[name]()).default); if (missing.peek().has(name)) missing.value = new Set([...missing.peek()].filter((x) => x !== name)); arrived.value++; } catch { missing.value = new Set([...missing.peek(), name]); }
}
/** The four places and an item, once the first screen is up, so that opening them is instant. */
export function getReady() { const go = () => { void (async () => { for (const n of ['day', 'people', 'library', 'ask', 'item', 'person', 'note', 'chat'] as ScreenName[]) await fetchScreen(n); })(); }; if ('requestIdleCallback' in globalThis) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500); }

class Safe extends Component<{ children?: ComponentChildren; of: string }, { broken: boolean }> {
  override state = { broken: false };
  static override getDerivedStateFromError() { return { broken: true }; }
  override componentDidUpdate(was: { of: string }) { if (was.of !== this.props.of && this.state.broken) this.setState({ broken: false }); }
  override render() { return this.state.broken ? <Empty title="This screen stopped working" action={<Button onClick={() => this.setState({ broken: false })}>Open it again</Button>}>Nothing you’ve saved is lost.</Empty> : this.props.children; }
}
function Show({ of, pane = false }: { of: Shown; pane?: boolean }) {
  arrived.value; const Inner = here.get(of.screen), lost = missing.value.has(of.screen); useEffect(() => { void fetchScreen(of.screen); }, [of.screen]);
  if (Inner) return <Safe of={`${of.screen} ${JSON.stringify(of.params)}`}><Inner params={of.params} query={of.query} pane={pane} /></Safe>;
  if (lost) return <Empty title={online.value ? 'This screen couldn’t be opened' : 'You’re offline'} action={<Button onClick={() => { void fetchScreen(of.screen); }}>Try again</Button>}>{online.value ? 'InFlite may have just been updated. Try again, or close it and open it again.' : 'This screen hasn’t been opened on this device before. Connect once and it’ll be here after that.'}</Empty>;
  return pane ? <Waiting /> : <Stack><Title title={of.title} /><Waiting lines={4} /></Stack>;
}

/* ---- what's worth saying anywhere ---- */
const many = (n: number) => n === 1 ? '1 change' : `${n} changes`;
function Notices() {
  const [open, set] = useState(false), [slow, setSlow] = useState(false), n = waiting.value, all = problems.value;
  // (a change that goes in a moment isn't news)
  useEffect(() => { setSlow(false); if (!n || !online.value) return; const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t); }, [n > 0, online.value]);
  // (InFlite can't put two versions of a sealed note together, because it can't read either: this device can)
  useEffect(() => { const sealed = all.filter((p) => p.kind === 'both-edited' && p.clashes.some((c) => c.field === 'sealed')); if (sealed.length) void import('./parts/sealed.ts').then(async (s) => { for (const p of sealed) await s.settleSealed(p); }, () => {}); }, [all]);
  return <>{!online.value ? <Banner>{n ? `You’re offline. ${many(n)} will be sent when you’re back.` : 'You’re offline. This is what InFlite knew last.'}</Banner> : slow && n > 0 && <Banner>{`${many(n)} still to send. InFlite keeps trying.`}</Banner>}
    {all.length > 0 && <Banner action={<Button onClick={() => { void loadSettle().then(set); }}>{all.length === 1 ? 'Look' : 'Look at them'}</Button>}>{all.length === 1 ? all[0]!.message : `${many(all.length)} need you to decide.`}</Banner>}
    {open && Settle && <Settle onClose={() => set(false)} />}</>;
}
let Settle: ComponentType<{ onClose: () => void }> | null = null;
const loadSettle = async () => { try { Settle = (await import('./settle.tsx')).default; return true; } catch { say('That couldn’t be opened. Check your connection.'); return false; } };

/* ---- beside a list with nothing open ---- */
whenWide((on) => { roomy.value = on; });
// (nobody's left what the last person here was shown)
effect(() => { if (state.value === 'out') beside.value = { of: '' }; });
/** Lists that say what's worth seeing beside them (useBeside). Until one has, its room is kept, so that nothing jumps. */
const LISTS = new Set<ScreenName>(['day', 'people', 'library', 'space', 'ask', 'mail', 'settings']);
/** What to show there: undefined while it isn't known, null for nothing, when the list has the middle to itself. */
function sideOf(w: Where): Shown | null | undefined {
  if (!roomy.value || w.pane || w.wide) return null; const b = beside.value, href = b.of === w.under ? b.href : undefined;
  if (href) { const to = look(href, w.under); return to.pane ?? to.list; } return href === null || !LISTS.has(w.list.screen) || w.list.params.search ? null : undefined;
}

const APPS: Record<string, string> = { weather: 'Weather', fitness: 'Fitness', money: 'Money', mail: 'Mail', astra: 'Astra' };
export function Shell() {
  const w = at.value, times = useRef({ shut: 0, open: false }).current, who = me.value, now = state.value, inside = now === 'in' && !!who, screen = w.pane ?? w.list;
  const { data } = useRoute('spaces.list', inside ? {} : null, { fresh: 60e3 });
  useEffect(() => { if (now === 'in') getReady(); }, [now]);
  // (what Mail was waiting to send goes wherever InFlite is opened, not only when Mail is)
  useEffect(() => { if (now === 'in') void kept.get<unknown[]>('mail.post').then((l) => l?.length ? import('./parts/post.ts') : null).catch(() => {}); }, [now]);
  if (now === 'opening' && !w.open) return <Frame place={w.place} wide={w.wide} pane={sideOf(w) !== null && <></>}><Title title={w.list.title} /><Waiting lines={4} /></Frame>;
  if (!inside && !w.open) return <Show of={{ screen: 'welcome', params: {}, query: {}, title: 'Welcome' }} />;
  if (w.bare) return <Show of={screen} />;
  const on = (path: string) => w.under === path || w.under.startsWith(`${path}/`) || w.under.startsWith(`${path}?`);
  const pinned = (who?.pinned.length ? who.pinned : ['weather', 'fitness', 'money', 'mail']).flatMap((id): SideLink[] => APPS[id] ? [{ label: APPS[id], href: `/${id}`, on: on(`/${id}`) }] : []);
  const spaces = (data?.spaces ?? []).flatMap((s): SideLink[] => s.kind === 'private' ? [] : [{ label: s.name, href: `/space/${s.id}`, on: on(`/space/${s.id}`) }]);
  // (what's shown beside a list goes on as it is when it's opened, but once it's been shut it begins again)
  if (times.open && !w.pane) times.shut++; times.open = !!w.pane;
  const side = inside ? sideOf(w) : null, pane = w.pane ?? side, name = (w.pane ? w.path : beside.value.href ?? '').split('?')[0];
  return <Frame place={w.place} wide={w.wide} pinned={inside ? pinned : []} spaces={spaces} settings={on('/settings')} pane={pane ? <OnlyShown.Provider value={!w.pane}><Show key={`${name} ${times.shut}`} of={pane} pane /></OnlyShown.Provider> : side !== null && <></>} paneOpen={!!w.pane} onClosePane={closePane} onUsePane={openBeside} onScrollPane={holdBeside} paneTitle={pane?.title}>
    <Notices /><Show key={w.list.screen} of={w.list} /></Frame>;
}

/* ---- working with no connection, and new versions ---- */
/** Keeps the app itself on this device. A new version is offered, and taken by itself after a while away. */
export async function offline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return; const sw = navigator.serviceWorker, had = !!sw.controller; let mine = false, hid = 0;
  sw.addEventListener('message', (e: MessageEvent<{ t?: string; url?: string }>) => { if (e.data?.t === 'go' && e.data.url) go(e.data.url); });
  sw.addEventListener('controllerchange', () => { if (had && mine) void written().then(() => location.reload()); });
  try {
    const r = await sw.register('/sw.js', { updateViaCache: 'none' }), take = () => { if (!r.waiting) return; mine = true; r.waiting.postMessage({ t: 'now' }); };
    const offer = () => { if (r.waiting && sw.controller) say('There’s a new version of InFlite.', take, 'Update'); };
    offer(); r.addEventListener('updatefound', () => { const next = r.installing; next?.addEventListener('statechange', () => { if (next.state === 'installed') offer(); }); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { hid = Date.now(); return; } const away = Date.now() - hid; if (away > 30 * 60e3 && !document.activeElement?.matches('input, textarea, [contenteditable]')) take(); if (away > 60e3) void r.update().catch(() => {});
    });
  } catch { /* it works without, just not offline */ }
}
