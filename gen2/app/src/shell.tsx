// What's round every screen: the frame, the open item beside its list, and the few things worth saying wherever you are.
import { Component, type ComponentChildren, type ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { computed, effect, signal } from '@preact/signals';
import { Banner, Button, Empty, Frame, Line, Stack, Text, Title, Toasts, Waiting, say, useNarrow, whenWide, type SideLink } from '@inflite/ui';
import { NAME } from './alone.ts';
import { follow, held, home } from './chat/home.ts';
import { afresh, call, doubt, failed, kept, load, me, onLive, online, pause, problems, refresh, state, useRoute, waiting, written } from './data.ts';
import { older } from './older.ts';
import type { Met } from './parts/must.tsx';
import type { OlderSheet } from './parts/older.tsx';
import type { ReportSheet } from './parts/report.tsx';
import { useFaces } from './parts/faces.ts';
import { holding, whenFree } from './parts/hold.ts';
import { useMayMail } from './parts/mail-access.ts';
import { loadWaits } from './parts/waits.ts';
import { OnlyShown, asks, at, beside, closePane, go, holdBeside, look, openBeside, roomy, upPane, type ScreenName, type ScreenProps, type Shown, type Where } from './router.ts';

/* ---- screens, each fetched when it's first wanted ---- */
/** One whose file gives null hasn't been made yet: its address is here for what will use it, and says there's nothing at it. */
type Screen = ComponentType<ScreenProps>;
const screens: Record<ScreenName, () => Promise<{ default: Screen | null }>> = INFLITE_ALONE ? { welcome: () => import('./screens/welcome.tsx'), weather: () => import('./screens/weather.tsx'), connect: () => import('./screens/connect.tsx'), 'not-found': () => import('./screens/not-found.tsx') } as unknown as typeof screens : {
  welcome: () => import('./screens/welcome.tsx'), day: () => import('./screens/day.tsx'), week: () => import('./screens/week.tsx'), month: () => import('./screens/month.tsx'), item: () => import('./screens/item.tsx'), people: () => import('./screens/people.tsx'), person: () => import('./screens/person.tsx'), chat: () => import('./screens/chat.tsx'),
  'chat-gen1': () => import('./screens/chat-gen1.tsx'), 'ask-link': () => import('./screens/ask-link.tsx'),
  library: () => import('./screens/library.tsx'), bin: () => import('./screens/library/bin.tsx'), note: () => import('./screens/note.tsx'), trip: () => import('./screens/trip.tsx'), space: () => import('./screens/space.tsx'), ask: () => import('./screens/ask.tsx'), weather: () => import('./screens/weather.tsx'), fitness: () => import('./screens/fitness.tsx'), record: () => import('./screens/record.tsx'), astra: () => import('./screens/astra.tsx'), money: () => import('./screens/money.tsx'), mail: () => import('./screens/mail.tsx'),
  settings: () => import('./screens/settings.tsx'), connections: () => import('./screens/connections.tsx'), access: () => import('./screens/access.tsx'), assistant: () => import('./screens/assistant.tsx'), sees: () => import('./screens/sees.tsx'), likes: () => import('./screens/likes.tsx'), more: () => import('./screens/more.tsx'), jobs: () => import('./screens/jobs.tsx'), checked: () => import('./screens/checked.tsx'), allow: () => import('./screens/allow.tsx'), about: () => import('./screens/about.tsx'), coming: () => import('./screens/coming.tsx'), contact: () => import('./screens/contact.tsx'), stayed: () => import('./screens/stayed.tsx'), leaving: () => import('./screens/leaving.tsx'), connect: () => import('./screens/connect.tsx'), 'not-found': () => import('./screens/not-found.tsx'),
};
if (!INFLITE_ALONE) follow({ who: computed(() => me.value?.account ?? null), ask: () => call('chat.start').then((r) => r.home), heard: onLive, kept, pause, now: Date.now });
/** A chat is drawn by the older InFlite's screen until chats live here, and changes over where it is, once that has nothing in hand (`stays`). Null while it's being found out. */
const drawnBy = (name: ScreenName, stays = held.value): ScreenName | null => !INFLITE_ALONE && name === 'chat' ? home.value && (home.value === 'here' && !stays ? 'chat' : 'chat-gen1') : name;
const here = new Map<ScreenName, Screen | null>(), arrived = signal(0), missing = signal<ReadonlySet<ScreenName>>(new Set());
const isMissing = (name: ScreenName, is: boolean) => { const now = new Set(missing.peek()); if (now.has(name) !== is) { now[is ? 'add' : 'delete'](name); missing.value = now; } };
/** What's here or on its way, fetched once however many ask for it; and what someone's looking at the place of, as only for that may the page be opened again. */
const coming = new Map<ScreenName, Promise<void>>(), looking = new Set<ScreenName>();
function fetchScreen(name: ScreenName): Promise<void> {
  let is = coming.get(name); if (!is) coming.set(name, is = (async () => {
    try { here.set(name, (await load.quietly(screens[name])).default); isMissing(name, false); arrived.value++; } catch (e) { if (!(looking.has(name) && await afresh(e))) isMissing(name, true); coming.delete(name); }
  })()); return is;
}
/** When there's nothing better to do. */
export const idle = (go: () => void) => { if ('requestIdleCallback' in globalThis) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1500); };
// (a chat's comes after those, whenever it's known which it is, and the other if that changes)
const quiet = signal(false); if (!INFLITE_ALONE) effect(() => { const by = quiet.value ? drawnBy('chat', false) : null; if (by) void fetchScreen(by); });
/** The four places and an item, once the first screen is up, so that opening them is instant. Then what this device was told goes on being told to it. */
export const getReady = () => idle(() => { void load.later(() => import('./motion.ts')).then((m) => m.ahead(fetchScreen)).catch(() => {}); void (async () => { if (!INFLITE_ALONE) for (const n of ['day', 'people', 'library', 'ask', 'item', 'person', 'note'] as ScreenName[]) { await load.able(); await fetchScreen(n); if (missing.peek().has(n)) break; } quiet.value = true; await (await load.later(() => import('./notices.ts'))).stayOn(); })().catch(() => {}); });

/** What's there in place of a screen, under its name. An open item's column has none of its own. */
const Instead = ({ title, children }: { title?: string; children?: ComponentChildren }) => title ? <Stack><Title title={title} />{children}</Stack> : <>{children}</>;
/** The way out of a screen with nothing round it, when it isn't there to give one. */
const WayOut = () => at.value.whole ? <Button kind="plain" href="/">Go to your day</Button> : null;
/** What broke, for a report: the kind of fault and its first line. */
const saidBy = (e: unknown) => { const { name = 'Error', message = '' } = (e ?? {}) as Partial<Error>; return `${name}: ${message.split('\n')[0]!}`.slice(0, 300); };
class Safe extends Component<{ children?: ComponentChildren; of: string; title?: string; /** what's said instead, when it's the report itself that broke */ or?: ComponentChildren }, { broke: string | null }> {
  override state = { broke: null as string | null };
  static override getDerivedStateFromError(e: unknown) { return { broke: saidBy(e) }; }
  /** (once what it was showing has been put down) */
  override componentDidCatch() { setTimeout(doubt); }
  override componentDidUpdate(was: { of: string }) { if (was.of !== this.props.of && this.state.broke !== null) this.setState({ broke: null }); }
  override render() { return this.state.broke !== null ? this.props.or ?? <Broken title={this.props.title} what={this.state.broke} onAgain={() => this.setState({ broke: null })} /> : this.props.children; }
}
function Broken({ title, what, onAgain }: { title?: string; what: string; onAgain: () => void }) {
  const [Report, got] = useState<ReportSheet | null>(null), [open, set] = useState(false); useEffect(() => { void load.later(() => import('./parts/report.tsx')).then((m) => got(() => m.default), () => {}); }, []);
  return <Instead title={title}><Empty title="This screen stopped working" action={<Line><Button onClick={onAgain}>Open it again</Button>{Report && <Button kind="plain" onClick={() => set(true)}>Report it</Button>}<WayOut /></Line>}>Nothing you’ve saved is lost.</Empty>{Report && open && <Safe of="report" or={<Text live>The report couldn’t be opened.</Text>}><Report of={{ kind: 'problem', broke: what }} onClose={() => set(false)} /></Safe>}</Instead>;
}
export function Show({ of, pane = false }: { of: Shown; pane?: boolean }) {
  arrived.value; const by = drawnBy(of.screen), Inner = by ? here.get(by) : undefined, lost = !!by && missing.value.has(by);
  // (one that didn't come when it was fetched ahead is on its way again, until it's known that it won't)
  useEffect(() => { if (!by) return; looking.add(by); isMissing(by, false); void fetchScreen(by); return () => { looking.delete(by); }; }, [by]);
  // (a browser may not ask for it again, or an update may have taken it away: then the page is opened again, if nothing would be lost)
  const again = () => { if (by) void fetchScreen(by).then(() => { if (!here.has(by)) void afresh(); }); };
  if (Inner) return <Safe of={`${by} ${JSON.stringify(of.params)}`} title={pane ? undefined : of.title}><Inner params={of.params} query={of.query} pane={pane} /></Safe>;
  if (Inner === null) return <Show of={{ ...of, screen: 'not-found' }} pane={pane} />;
  if (lost) return <Instead title={pane ? undefined : of.title}><Empty title={online.value ? 'This screen couldn’t be opened' : 'You’re offline'} action={<Line><Button onClick={again}>Try again</Button><WayOut /></Line>}>{online.value ? 'InFlite may have just been updated. Try again, or close it and open it again.' : 'This screen hasn’t been opened on this device before. Connect once and it’ll be here after that.'}</Empty></Instead>;
  return pane ? <Waiting /> : <Instead title={of.title}><Waiting lines={4} /></Instead>;
}

/* ---- what's worth saying anywhere ---- */
/** Something few people ever need, from a file of its own: what's inside it until that's here, or when there's no such thing yet, or it breaks. */
function Later<P extends object>({ from, give, children }: { from: () => Promise<{ default: ComponentType<P> | null }>; give: P; children?: ComponentChildren }) {
  const [Of, got] = useState<ComponentType<P> | null>(null), or = <>{children}</>; useEffect(() => { void from().then((m) => got(() => m.default), () => {}); }, []); return Of ? <Safe of="" or={or}><Of {...give}>{children}</Of></Safe> : or;
}
const many = (n: number) => n === 1 ? '1 change' : `${n} changes`;
export function Notices() {
  const [slow, setSlow] = useState(false), n = waiting.value, all = problems.value;
  // (once there's been one it stays, so that what they're settling it in can say when all of it is)
  const been = useRef(false), had = been.current ||= all.length > 0;
  // (a change that goes in a moment isn't news)
  useEffect(() => { setSlow(false); if (!n || !online.value) return; const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t); }, [n > 0, online.value]);
  return <>{!online.value ? <Later from={() => load.quietly(() => import('./parts/known.tsx'))} give={{ unsent: n }}><Banner>{n ? `You’re offline. ${many(n)} will be sent when you’re back.` : 'You’re offline. This is what InFlite knew last.'}</Banner></Later> : slow && n > 0 && <Banner>{`${many(n)} still to send. InFlite keeps trying.`}</Banner>}
    {had && <Later from={() => load.quietly(() => import('./parts/problems.tsx'))} give={{}}>{all[0] && <Banner>{all[0].message}</Banner>}</Later>}</>;
}
/** A ride of theirs that's being recorded, here or in another tab. What draws it, and says whose it is, is only fetched when there is one. (What sets
 *  this does it with the whole screen, so this is drawn again by the time that's left.) */
const rideOpen = () => { try { return localStorage.getItem('inflite:ride'); } catch { return null; } };
function RideOn({ who }: { who: string }) {
  const [id, set] = useState(rideOpen), [{ Bar }, draw] = useState<{ Bar: ComponentType | null }>({ Bar: null });
  useEffect(() => { const hear = (e: StorageEvent) => { if (e.key === 'inflite:ride' || e.key === null) set(rideOpen()); }; addEventListener('storage', hear); return () => removeEventListener('storage', hear); }, []);
  useEffect(() => { let on = true; if (id) void Promise.all([load.later(() => import('./parts/ride/bar.tsx')), load.later(() => import('./parts/rides.ts')).then((r) => r.isRideOf(id, who))]).then(([m, theirs]) => { if (on) draw({ Bar: theirs ? m.default : null }); }, () => {}); return () => { on = false; draw({ Bar: null }); }; }, [id, who]);
  return Bar && <Bar />;
}

/* ---- signing in to the older InFlite, when that's where their passkey is from ---- */
let Older: OlderSheet | null = null;
/** Over whatever page it was asked from, and still there if that page changes underneath. */
export function AskOlder() {
  const ask = older.value, [, draw] = useState(0);
  useEffect(() => { if (ask && !Older) void load(() => import('./parts/older.tsx')).then((m) => { Older = m.default; if (Older) draw((n) => n + 1); else ask.no(); }, (e) => { say(failed(e).message); ask.no(); }); }, [ask]);
  return ask && Older ? <Older onDone={ask.done} onClose={ask.no} /> : null;
}

/* ---- beside a list with nothing open ---- */
whenWide((on) => { roomy.value = on; });
// (nobody's left what the last person here was shown)
effect(() => { if (state.value === 'out') beside.value = { of: '' }; });
/** Lists that say what's worth seeing beside them (useBeside). Until one has, its room is kept, so that nothing jumps. */
const LISTS = new Set<ScreenName>(['day', 'people', 'library', 'space', 'ask', 'mail', 'settings']);
/** What to show there: undefined while it isn't known, null for nothing, when the list has the middle to itself. */
function sideOf(w: Where): Shown | null | undefined {
  if (!roomy.value || w.pane || w.wide || w.whole) return null; const b = beside.value, href = b.of === w.under ? b.href : undefined;
  if (href) { const to = look(href, w.under); return to.pane ?? to.list; } return href === null || !LISTS.has(w.list.screen) || w.list.params.search ? null : undefined;
}

const APPS: Record<string, string> = { weather: 'Weather', fitness: 'Fitness', money: 'Money', mail: 'Mail', astra: 'Astra' };
/** An account that's on its way out has one page, in place of everything but the pages about InFlite, and what a letter gives anyone to put right: an email address, or someone getting in. */
const only = (screen: ScreenName, title: string): Shown => ({ screen, params: {}, query: {}, title }), LEAVING = only('leaving', 'Your account'), anyones = (w: Where) => /^(about|contact|coming|undo|stop)$/.test(w.list.params.step ?? w.list.screen);
/** At the address InFlite 2 had before it had inflite.ai's, or staging's, it goes there when it's time. Anywhere else is where the first generation was. */
export const early = /^2(-next)?\./.test(location.hostname);
/** Somebody whose things have to come from the older InFlite is told so once, before anything else (./parts/must.tsx). `who`: they may have some there, and it's the moment. What there is to show, null for nothing, and undefined until it's known, which is never for long. */
function useMet(who: string | null | false) {
  const [is, set] = useState<Record<string, Met | null>>({}), give = (it: Met | null) => who && set({ [who]: it });
  // (its own file may never come, nor fail to: nobody's kept waiting for that either)
  useEffect(() => { if (!INFLITE_ALONE && who && !(who in is)) void Promise.race([load.quietly(() => import('./parts/must.tsx')), pause(4000)]).then((m) => m!.meet(who, give)).catch(() => give(null)); }, [who]);
  return { Must: who && is[who], met: () => give(null) };
}
export const Shell = () => <><Page /><AskOlder /><Safe of="" or={<></>}>{state.value !== 'shut' && asks.value}</Safe>{early && <Later from={() => load.quietly(() => import('./parts/moved-on.tsx'))} give={{}} />}</>;
function Page() {
  const w = at.value, times = useRef({ shut: 0, open: false, gone: 0, who: '' }).current, who = me.value, now = state.value, inside = now === 'in' && !!who, mail = useMayMail(), screen = w.pane ?? w.list, narrow = useNarrow();
  const { data } = useRoute('spaces.list', inside ? {} : null, { fresh: 60e3 });
  useEffect(() => { if (now === 'in') { getReady(); void loadWaits(); } }, [now]);
  arrived.value; const leaving = inside && !!who.leaves; useEffect(() => { if (leaving) void fetchScreen('leaving'); }, [leaving]); useFaces(inside);
  // (so do rides. And maps that were kept here are only for whoever kept them)
  const mine = inside ? who.account : null; useEffect(() => { if (mine) void load.later(() => import('./parts/round.ts')).then((m) => m.lookRound(mine)).catch(() => {}); }, [mine]);
  const { Must, met } = useMet(!INFLITE_ALONE && inside && who.has.gen1 && !leaving && !w.bare && !w.whole && !rideOpen() && mine);
  if (now === 'shut' && !anyones(w)) return <Show of={only('connect', 'InFlite')} />;
  if ((now === 'opening' || Must === undefined) && !w.open) return <Frame place={w.place} wide={w.wide} whole={w.whole} pane={sideOf(w) !== null && <></>}><Instead title={w.list.title}><Waiting lines={4} /></Instead></Frame>;
  // (a ride in Astra outlasts a sign-in, and what's said when it's saved has to be seen)
  if (!inside && !w.open) return <><Show of={only('welcome', 'Welcome')} /><Toasts /></>;
  if (leaving && !anyones(w) && here.get('leaving') !== null) return <OnlyShown.Provider value={w.pane && false}><Show of={LEAVING} /></OnlyShown.Provider>;
  if (w.bare) return <Show of={screen} />; if (Must) return <Must onDone={met} />;
  const on = (path: string) => w.under === path || w.under.startsWith(`${path}/`) || w.under.startsWith(`${path}?`);
  const pinned = (who?.pinned.length ? who.pinned : ['weather', 'fitness', 'money', 'mail']).flatMap((id): SideLink[] => APPS[id] && (id !== 'mail' || mail) ? [{ label: APPS[id], href: `/${id}`, on: on(`/${id}`) }] : []);
  const spaces = (data?.spaces ?? []).flatMap((s): SideLink[] => s.kind === 'private' ? [] : [{ label: s.name, href: `/space/${s.id}`, on: on(`/space/${s.id}`) }]);
  // (a screen that's anyone's to see stays up as someone signs out. It begins again, so that nothing they had open there, or were shown, is left)
  if (times.who && times.who !== who?.account) times.gone++; times.who = who?.account ?? '';
  // (what's shown beside a list goes on as it is when it's opened, but once it's been shut it begins again)
  if (times.open && !w.pane) times.shut++; times.open = !!w.pane;
  const side = inside ? sideOf(w) : null, pane = w.pane ?? side, name = (w.pane ? w.path : beside.value.href ?? '').split('?')[0];
  // (on a phone what's open covers the rest, so the ride is said over that)
  const ride = mine && !w.whole ? <RideOn who={mine} /> : null, over = narrow && !!w.pane;
  return <Frame place={w.place} wide={w.wide} whole={w.whole} pinned={inside ? pinned : []} spaces={spaces} settings={on('/settings')} pane={pane ? <OnlyShown.Provider value={!w.pane}>{over && ride}<Show key={`${name} ${times.shut} ${times.gone}`} of={pane} pane /></OnlyShown.Provider> : side !== null && <></>} paneOpen={!!w.pane} onClosePane={narrow ? upPane : closePane} onUsePane={openBeside} onScrollPane={holdBeside} paneTitle={pane?.title}>
    {!over && ride}{!w.whole && <><Notices />{!INFLITE_ALONE && inside && <Later from={() => load.later(() => import('./parts/finding.tsx'))} give={{}} />}</>}<Show key={`${w.list.screen} ${times.gone}`} of={w.list} /></Frame>;
}

/* ---- working with no connection, and new versions ---- */
const reload = () => void written().then(() => location.reload());
/** In the middle of something that starting again would lose. */
const busy = () => holding.peek() || at.peek().whole || document.querySelector('dialog[open], :is(input, textarea, [contenteditable]):focus');
/** This address has been given back to the first generation, and the next page is the other one: as soon as nothing's being written, chosen or ridden. What's
 *  still to be sent doesn't hold it up. Nothing answers for InFlite 2 here now, so it stays on this device, for when the address is InFlite 2's again. */
const giveBack = () => { if (busy()) setTimeout(giveBack, 2000); else reload(); };
/** Keeps the app itself on this device. A new version is offered, and taken by itself after a while away. */
export async function offline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return; const sw = navigator.serviceWorker; let mine = false, given = false, hid = 0;
  // (a notification that's tapped is newer than what this page was last told, however lately that was)
  sw.addEventListener('message', (e: MessageEvent<{ t?: string; url?: string }>) => { if (e.data?.t === 'go' && e.data.url) { void refresh(() => true); go(e.data.url); } if (e.data?.t === 'elsewhere' && !given) { given = true; giveBack(); } });
  sw.addEventListener('controllerchange', () => { if (mine) reload(); });
  try {
    const r = await sw.register('/sw.js', { updateViaCache: 'none' }), take = () => { if (!r.waiting) return; if (holding.peek()) { say(INFLITE_ALONE ? `${holding.peek()} ${NAME} updates once that’s done.` : `${holding.peek()} InFlite updates once that’s done.`); return; } mine = true; r.waiting.postMessage({ t: 'now' }); };
    const offer = () => { if (r.waiting && sw.controller && !holding.peek()) say(INFLITE_ALONE ? `There’s a new version of ${NAME}.` : 'There’s a new version of InFlite.', take, 'Update'); };
    // (whatever's just been done is said first, and only one thing's said at a time)
    offer(); whenFree(() => { setTimeout(offer, 6000); }); r.addEventListener('updatefound', () => { const next = r.installing; next?.addEventListener('statechange', () => { if (next.state === 'installed') offer(); }); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { hid = Date.now(); return; } const away = Date.now() - hid; if (away > 30 * 60e3 && !busy()) take(); if (away > 60e3) void r.update().catch(() => {});
    });
  } catch { /* it works without, just not offline */ }
}
