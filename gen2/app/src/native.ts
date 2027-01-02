// The iPhone app round this page: what it's asked for, and what it says. The app only does what a web page can't (Health,
// widgets, sharing, notifications inside it, Apple's own model); every screen is this one's. What's said between them is set
// down in ios/README.md, and both ends are tested against ios/Fixtures/bridge.json. In a browser none of this is loaded.
//
//   inApp()                       whether there's an app at all, without loading this (parts/in-app.ts)
//   hello.value                   what the app last said of itself: null until it has
//   ask('health.now', {})         any one thing; it throws an AppFailed, whose code is one of the app's own words
//   plainly(ask(…))               the same, but throws what a screen can show
//   makePass(), takeShares(), healthOn(), healthOff(), signInTo()       the things that take several steps
//
// The pass and the Health key go to the app, which keeps them in its keychain. Nothing here writes them down.
import { computed, effect, signal, untracked, type Signal } from '@preact/signals';
import { say } from '@inflite/ui';
import { CallFailed, call, changes, confirmThen, failed, items, kept, load, me, online, refresh, shut, state } from './data.ts';
import { bodyOf } from './parts/draft.ts';
import { bridge, inApp } from './parts/in-app.ts';
import { escaped, linkTo } from './parts/note.ts';
import { veiled } from './parts/veiled.ts';
import type { NoticeAct } from './native/acts.ts';
import type { Field } from './screens/ask/mind/types.ts';
import type { Find } from './native/finds.ts';
import { forgetLocks, take as takeLocks, type Again, type Area, type LocksNow } from './native/locks.ts';
import type { Act, Paper } from './native/paper.ts';
import type { Glass } from './native/parts-astra.ts';
import type { TrainingGiven } from './native/training.ts';
import { wasGlass, wear } from './native/skin.ts';
import type { Mark } from './parts/ride/db.ts';
import { go, isPlace } from './router.ts';
export { inApp };

export type Theme = 'light' | 'dark' | 'auto'; export type HomeIcon = 'porcelain' | 'daybreak' | 'petal';
export type AppleModel = 'ready' | 'getting' | 'off' | 'cannot'; export type NoticeState = 'on' | 'off' | 'ask' | 'blocked';
export interface Hello { v: 1; app: { version: string; build: string }; ios: string; can: { health: boolean; model: AppleModel; /** it records with the screen off; an older app doesn't say */ ride?: boolean; /** it draws pages of its own (native/paper.ts), and which version of a paper it reads */ native?: number; /** what it's given can be found from the Home Screen */ finds?: boolean; /** it finds and steers an indoor trainer */ trainer?: boolean; /** it draws what's over a ride in Astra: `astra.glass` */ glass?: boolean; /** it can say how fast it is on this phone */ pace?: boolean; /** Apple's model there can look things up: which it is, and how many tokens it has room for */ mind?: { size: 'large' | 'small'; room: number; name: string }; /** they can talk to it, and it stays on the phone */ hears?: boolean; /** (each of these four is no, or isn't said, in an app that doesn't) it keeps pages to open on: `native.keep` */ keeps?: boolean; /** it takes away notices of chats read elsewhere: `notices.read` */ reads?: boolean; /** its notices heed what they're to show: `notices.show` */ shows?: boolean; /** it can put sessions on their Watch: `watch.keep` */ watch?: boolean; /** a file that's asked for is chosen in the app, from where they pressed */ picks?: boolean; /** its pages of Ask's have a line at the foot to say more in (native/parts-mind.ts, `Saying`). Left out by an app from before, and by one that's been put back to the foot it had */ talk?: boolean; /** a figure on them can be held to see where it's from (native/parts-mind.ts, `HeldFigure`). Left out as `talk` is */ held?: boolean; /** a message can be held to react to it, and answered in the app's own box (native/paper.ts, `SaidMark`). The same */ marks?: boolean; /** it records a ride indoors, and holds a trainer to the session: `ride.start` with `inside`. Left out where that's off, and by an app from before */ inside?: boolean; /** Money, Mail and Chats can be put behind Face ID here: `locks.set` */ locks?: boolean; /** it reads what Library's Money has more of: a colour, a cost to try, the year (native/parts-shelf.ts, `ShelfPurse`). Left out where that's off, and by an app from before */ purse?: boolean }; /** how those are now (native/locks.ts) */ locks?: LocksNow; /** there's a widget of their training on the phone */ training?: true; /** whether its own pages are used */ native?: 'on' | 'off'; pass: { account: string; id: string; expires: string } | null; health: 'on' | 'off'; notices: NoticeState; /** shared things not sent yet */ waiting: number; /** how many InFlite wouldn't take, which aren't among those: an app from before says nothing of them */ refused?: number; /** which it has on the Home Screen; an older app doesn't say */ icon?: HomeIcon }
/** Something shared as words or a link, for this page to seal and keep. */
export interface ToSeal { id: string; at: string; title: string; text?: string; link?: string }
/** A training file that was shared: the thing's `id`, and which of its files. */
export interface ToFitness { id: string; n: number; name: string; size: number }
export type NoticeShow = 'names' | 'none';
export interface NoticePlace { endpoint: string; keys: { p256dh: string; auth: string } }
/** What can be asked, what goes with it and what comes back. */
export interface Asks {
  /** `locks: 1`: this page knows what to do when something's locked here. An app from before doesn't look at it, and one that has locks shows nothing of a page that doesn't say so */ 'hello': [{ account: string | null; locks: 1 }, Hello]; 'token.set': [{ account: string; id: string; token: string; expires: string }, Hello]; 'out': [{}, null];
  'health.ask': [{}, null]; 'health.on': [{ key: string }, Hello]; 'health.off': [{}, Hello]; 'health.now': [{}, { sent: number }];
  'model.run': [{ id: string; instructions: string; text: string }, { text: string }]; 'model.stop': [{ id: string }, null];
  'notices.ask': [{}, NoticePlace]; 'notices.off': [{}, { endpoint: string | null }];
  'shares.take': [{}, { shares: ToSeal[] }]; 'shares.done': [{ ids: string[] }, null];
  'connect.open': [{ url: string; back: string }, { back: string }]; 'look': [{ theme: Theme }, null]; /** only an app whose hello has an `icon` */ 'icon': [{ name: HomeIcon }, Hello]; 'settings': [{}, null];
  /** (from here on, only an app whose `can.ride` says so) Training files that were shared: all the files of each thing, a piece of one as base64 from its `from`th byte, and those that are safe here */
  'files.take': [{}, { files: ToFitness[] }]; 'files.read': [{ id: string; n: number; from: number }, { bytes: string; next: number; whole: boolean }]; 'files.done': [{ ids: string[] }, null];
  /** `id`: rideId(). `line`: a route, encoded, so that it can say when they've left it. `lap`: one by itself each so many metres. `words`: what the lock screen and the voice say (ios/README.md has the keys), which only this page knows how to put */
  'ride.start': [{ id: string; account: string; sport: string; steps?: RideStep[]; line?: string; lap?: number; /** it's indoors: no place is asked for, and there's no `line` or `lap`. `easier`: never more than the session asks. Only for a ride, and only where `can.inside` */ inside?: { easier: boolean }; words: Record<string, string> }, RideNow]; 'ride.look': [{}, RideNow | null]; 'ride.mark': [{ id: string; is: 'pause' | 'resume' | 'lap' | 'end' }, RideNow]; /** one indoors: that much easier or harder from here on, or the trainer held again once something else has had it */ 'ride.turn': [{ id: string; to: 'easier' | 'harder' | 'take' }, RideNow];
  /** readings as base64, 88 bytes each (parts/ride/db.ts), at most 1 MB at a time. `next`: what to ask `from` then; `whole`: that's all of it, and then `marks` are there, with what all the bytes come to once it's finished */
  'ride.rows': [{ id: string; from: number }, { rows: string; next: number; whole: boolean; marks?: Mark[]; sha256?: string }]; /** this device's page has all of it, so the app may let it go */ 'ride.done': [{ id: string }, null];
  /** `find` answers when there's something new, or in a few seconds: ask again for as long as the list is open. `use` and `forget` take an `id` */ /** (from `can.native` 6) `near` answers at once, and never brings up iOS's question about Bluetooth: theirs are looked for and joined by themselves for as long as it's asked, and `bluetooth` says why not */ 'ride.sensors': [{ how: 'find' | 'near' | 'use' | 'forget'; id?: string }, { sensors: RideSensor[]; bluetooth?: 'on' | 'off' | 'ask' | 'blocked'; looking?: boolean }];
  /** (from here on, only an app whose `can.native` says so: ios/NATIVE.md) Where this page is; a page for it to draw; a place it has none for; a small picture; something said in passing; and whether its own pages are used. `clear`: this page is see-through (native/skin.ts), so the app puts the lake and its frost behind it */
  'native.at': [{ path: string; clear?: true; /** back from here is still this page */ stays?: true }, null]; 'native.paper': [{ paper: Paper }, null]; 'native.none': [{ path: string }, null]; 'native.pic': [{ key: string; jpeg: string }, null]; /** (from `can.native` 14) a piece of what's too big for a paper: a picture, a film or a letter, by its key (native/whole-send.ts). `at` is where it goes and `whole` how much there is; `whole: 0` is that there won't be any */ 'native.big': [{ key: string; sort: 'pic' | 'film' | 'letter'; at: number; whole: number; bytes: string }, null]; 'native.said': [{ text: string; act?: Act }, null]; 'native.use': [{ on: boolean }, Hello];
  /** (only an app whose `can.keeps` says so) a page for the app to open on before this one has said anything, as `native.paper` has it, and when it stops being true */ 'native.keep': [{ paper: Paper; till: string }, null];
  /** (only where `can.reads`) chats that have been read, on any of their devices, and when that was so: a notice from after then stays. 500 at most */ 'notices.read': [{ chats: string[]; at: string }, null]; /** (only where `can.shows`) whether this phone's notices name who a message is from */ 'notices.show': [{ show: NoticeShow }, null];
  /** (only where `can.watch`) the next week's sessions for their Watch, in place of what it had, 15 at most; and none any more, as they've turned it off */ 'watch.keep': [{ account: string; plans: WatchPlan[] }, null]; 'watch.off': [{}, null];
  /** (only an app whose `can.pace` says so) how fast it is here, in a line. `copy`: all of it is copied as well, for them to send. `more`: what only this page knows, copied after it, 2,000 characters at most. An app from before doesn't look at it */ 'pace': [{ copy?: true; more?: string }, { says: string }];
  /** (only an app whose `can.mind` is there) Runs Apple's model with look-ups that are this page's: each comes as `{t: 'look', id, call, name, args}` and is answered by `mind.found`. With a `shape` the answer's JSON in those fields. `live`: `{t: 'wrote', id, text}` as it's written, all of it so far. `pic`: a picture `eye.take` gave */
  'mind.run': [{ id: string; instructions: string; text: string; looks?: { name: string; about: string; takes: readonly Field[] }[]; shape?: readonly Field[]; pic?: string; loose?: true; most?: number; live?: true; /** the conversation it's of, which the app keeps for the next question. `more`: what's said where it has that one still, in place of `text`. An app from before knows of neither */ talk?: { id: string; more?: string } }, { text: string; json?: string; /** it has the conversation still, */ held?: true; /** went on with it this time, */ on?: true; /** and there are so many tokens in it, where the phone can say */ used?: number }]; /** What most questions will be told and given, for the phone to have read by the time there is one. An app from before doesn't know it */ 'mind.ready': [{ instructions: string; looks: { name: string; about: string; takes: readonly Field[] }[] }, null]; 'mind.found': [{ id: string; call: string; text: string }, null]; 'mind.stop': [{ id: string }, null];
  /** A picture they take or choose, which stays in the app under its key for as long as it's open, and the words on it. Null: they thought better of it */ 'eye.take': [{ from: 'camera' | 'photos' }, { pic: string; words: string; wide: number; high: number } | null];
  /** Apple's model chooses what a page answering a question is made of, by what each part is and never what's in it */ 'make.pick': [{ id: string; question: string; parts: Offer[]; views: Offer[] }, { parts: string[]; view: string }];
  /** the week for its widget of training, as they're to show it, or null for none; what was pressed on a notification that only this page can do; and those it's done */ 'widgets.keep': [{ account: string; training: TrainingGiven | null }, null]; /** (only an app whose `can.finds` says so) what the iPhone's own search can find, in place of what it had */ 'finds.keep': [{ account: string; finds: Find[] }, null]; 'acts.take': [{}, { acts: NoticeAct[] }]; 'acts.done': [{ ids: string[] }, null];
  /** (only where `can.locks`) Money, Mail and Chats, behind Face ID (native/locks.ts). `known`: everything this page says from here on is without what was shut at `n`. To open one, to turn one on or off, and when they shut again: the app asks for their face itself, and says `stopped` when they think better of it, `off` where the phone has no passcode */
  'locks.known': [{ n: number }, null]; 'locks.open': [{ area: Area }, Hello]; 'locks.set': [{ area: Area; on: boolean } | { again: Again }, Hello];
  /** what's over a ride, said again every second, and null once there's none. `shown`: it's on the screen now, and can be pressed; anything else, and the engine's own is there */ 'astra.glass': [{ glass: Glass | null }, { shown: boolean }];
  'trainer': [{ how: 'find' } | /** (only where `can.inside`) answers at once, never brings up iOS's question, and joins the last of theirs by itself */ { how: 'near' } | { how: 'use' | 'forget'; id: string } | { how: 'aim'; watts: number } | { how: 'aim'; grade: number } | { how: 'aim'; free: true }, TrainerNow]; 'tv': [{ on: boolean }, { here: boolean; on: boolean }];
}
/** A ride the app's recording, as it is now. `ms` of it, `moving` for so many of them. What a sensor hasn't said is left out. `rows`: how many readings it has. */
export interface RideNow { id: string; account: string; sport: string; state: 'on' | 'paused' | 'finished'; ms: number; moving: number; metres: number; climb: number; spd: number | null; acc: number | null; hr?: number; pwr?: number; cad?: number; /** 0 to 1 */ battery: number | null; /** which of `steps` */ step?: number; rows: number; /** ms: the phone stopped the app then, which is why it's paused */ cut?: number; /** readings the phone hasn't room for. It holds them and keeps trying */ unkept?: number; /** it's paused, and the app isn't listening for places or sensors until it's carried on */ rests?: true; /** ms: how long the phone had stopped the app for, once it's carried on by itself */ missed?: number; /** it's indoors. `percent` is of what the session asks; `aim` the watts to hold; `waits`: paused because they stopped pedalling */ inside?: { percent: number; trainer: 'none' | 'on' | 'away' | 'taken' | 'cannot'; aim?: number; waits?: true } }
/** One part of a workout. `watts`: from and to. */
export interface RideStep { name: string; seconds: number; watts?: [number, number]; cue?: string; /** indoors only: how hard it is, and how high it's drawn, 0 to 1 */ tone?: 'easy' | 'rest' | 'mid' | 'hard'; high?: number }
/** A session for Apple's Workout app on their Watch. `starts`, or only its `day` when they haven't said when. A part has `secs` or `metres`, or neither to go on until they say, and `watts` or `speed` (metres a second), lowest first; its name says them too. No repeat in a repeat */
export interface WatchPart { kind: 'warmup' | 'work' | 'steady' | 'rest' | 'cooldown' | 'free'; name: string; secs?: number; metres?: number; watts?: [number, number]; speed?: [number, number] }
export type WatchPlan = { id: string; title: string; sport: 'ride' | 'run'; steps: (WatchPart | { repeat: number; steps: WatchPart[] })[] } & ({ starts: string; day?: undefined } | { day: string; starts?: undefined });
export interface RideSensor { id: string; name: string; gives: ('hr' | 'pwr' | 'cad')[]; state: 'found' | 'on' | 'away'; /** (from `near`) it's one of theirs, and what it says now */ mine?: boolean; now?: Partial<Record<'hr' | 'pwr' | 'cad', number>> }
export type FromApp = { t: 'go'; url: string } | { t: 'shares' } | { t: 'state'; hello: Hello } | { t: 'ride'; now: RideNow }
  | /** the moment any of them changes */ { t: 'locks'; locks: LocksNow } | { t: 'press'; at: string; id: string; value?: string } | { t: 'back'; to?: string } | { t: 'trainer'; now: TrainerNow } | { t: 'tv'; here: boolean; on: boolean } | { t: 'acts' }
  | { t: 'look'; id: string; call: string; name: string; /** JSON */ args: string } | { t: 'wrote'; id: string; text: string } | /** they held the orb and said this, on the page at `on` */ { t: 'asked'; text: string; on: string }
  | /** how warm the phone is, 0 to 3, and whether it's saving power: only while Astra's open, which hears it for itself (screens/astra/host.ts) */ { t: 'heat'; level: 0 | 1 | 2 | 3; low: boolean };
export interface Offer { id: string; what: string }
/** An indoor trainer. `aim`: what it was last told, if it took it. */
export interface TrainerNow { found: { id: string; name: string; state: 'found' | 'on' | 'away'; steers: boolean }[]; watts?: number; cadence?: number; speed?: number; /** from a strap joined by `ride.sensors` */ heart?: number; /** the watts it can hold, from and to: left out if it can't hold a power */ range?: [number, number]; aim?: { watts: number } | { grade: number } | { free: true } }

/* ---- asking ---- */
const WHY = {
  refused: 'The app wouldn’t do that here. Close InFlite and open it again.', unknown: 'This needs a newer version of the app. Update InFlite in the App Store.', wrong: 'The app didn’t understand that. Update InFlite in the App Store, then try again.',
  off: 'This iPhone can’t do that just now.', blocked: 'Settings on this iPhone doesn’t allow that for InFlite. Change it there, then try again.', busy: 'It’s still doing the last one. Try again in a moment.', stopped: 'That was stopped. Try again when you’re ready.', failed: 'That didn’t work. Try again in a moment.',
};
export type BridgeCode = keyof typeof WHY;
export class AppFailed extends Error { code: BridgeCode; constructor(code: BridgeCode) { super(code); this.name = 'AppFailed'; this.code = code; } }
export async function ask<K extends keyof Asks>(what: K, body: Asks[K][0]): Promise<Asks[K][1]> {
  const to = bridge(); if (!to || !inApp()) throw new AppFailed('off');
  try { const got = await to.postMessage({ v: 1, do: what, ...body }) as Asks[K][1]; /* (before whoever asked has it, so that nothing's ever drawn by what's shut) */ locked(got); return got; } catch (e) { const said = (e as Error | null)?.message ?? ''; throw new AppFailed(Object.hasOwn(WHY, said) ? said as BridgeCode : 'failed'); }
}
export const plainly = async <T>(going: Promise<T>): Promise<T> => { try { return await going; } catch (e) { if (e instanceof AppFailed) throw new CallFailed('cannot', WHY[e.code]); throw e; } };
/** What's locked, in anything the app says of itself. */
const locked = (x: unknown): void => { const { locks } = (x && typeof x === 'object' ? x : {}) as { locks?: LocksNow }; if (locks) void takeLocks(locks, (n) => ask('locks.known', { n })); };
const quietly = (going: Promise<unknown>) => { going.catch(() => {}); };

/* ---- what it says of itself ---- */
export const hello: Signal<Hello | null> = signal(null);
let nth = 0;
/** Tells the app who's signed in here. `null` empties it, so it's only ever said once InFlite has said so. */
async function tell(account: string | null): Promise<Hello> { const mine = ++nth, h = await ask('hello', { account, locks: 1 }); if (mine === nth) hello.value = h; return h; }
/** Whose this page is: also while nothing of theirs is shown, until InFlite says it's still them (native/shut.ts), as what's theirs in the app stays theirs. */
const whose = () => state.value === 'in' ? me.value?.account : state.value === 'shut' ? shut() || undefined : undefined;
/** As it is now, for something that may have been changed outside the page. */
export async function latest(): Promise<Hello | null> { const account = untracked(whose); if (!account) return hello.peek(); return tell(account).catch(() => hello.peek()); }

/* ---- what's locked ---- */
/** What's asked of their face. False: they thought better of it, and nothing's said of that. */
async function byFace(going: Promise<Hello>): Promise<boolean> { const mine = ++nth; try { const h = await going; if (mine === nth) hello.value = h; return true; } catch (e) { const { code } = e as AppFailed; if (code === 'stopped') return false; throw new CallFailed('cannot', code === 'off' ? 'Set a passcode on this iPhone first, in iOS Settings.' : WHY[code] ?? WHY.failed); } }
export const openLock = (area: Area) => byFace(ask('locks.open', { area })), setLock = (area: Area, on: boolean) => byFace(ask('locks.set', { area, on })), setAgain = (again: Again) => byFace(ask('locks.set', { again }));

/* ---- its pass ---- */
/** What widgets and sharing get in with: a token with only what those need, which ends when this device is signed out. */
const PASS = { name: 'Widgets and sharing, iPhone', scopes: ['day:read' as const, 'weather:read' as const, 'items:write' as const], days: 365, here: true }, LEFT = 60 * 864e5;
export const passHere = (h: Hello | null, account: string | undefined) => h?.pass && h.pass.account === account ? h.pass : null;
const passNeeded = () => { const had = passHere(hello.peek(), me.peek()?.account); return !had || !(Date.parse(had.expires) - Date.now() > LEFT); };
let making: Promise<void> | null = null, tried = '';
async function newPass(may: <T>(go: () => Promise<T>) => Promise<T>): Promise<void> {
  const who = me.peek()!.account, had = passHere(hello.peek(), who), t = await may(() => call('token.make', { body: PASS }));
  // (one the app didn't take, or that's for someone who has gone, is no use to anyone)
  const end = (id: string) => quietly(call('access.end', { params: { id } })); if (me.peek()?.account !== who) { end(t.id); return; }
  nth++; try { hello.value = await ask('token.set', { account: who, id: t.id, token: t.token, expires: t.expires }); } catch (e) { end(t.id); throw e; }
  if (had && had.id !== t.id) end(had.id); void refresh((n) => n === 'access.list');
}
const once = (may: Parameters<typeof newPass>[0]) => making ??= newPass(may).finally(() => { making = null; });
/** From a button: asks for the passkey if it has to. */
export const makePass = (): Promise<void> => plainly(once(confirmThen));
/** By itself, while InFlite doesn't have to ask: just after signing in, or after a yes to something else. Once, so that it can't go round. */
function keepPass() {
  const who = me.peek(); if (state.peek() !== 'in' || !who?.fresh || who.role === 'guest' || !hello.peek() || making || tried === who.account || !passNeeded()) return;
  tried = who.account; quietly(once((go) => go()).catch((e) => { if (['confirm', 'offline'].includes(failed(e).code)) tried = ''; }));
}

/* ---- what was shared ---- */
/** The key here is shut, so what was shared waits: a sealed note can't be made without it, and it's never left unsealed for that. */
export const sharesLocked = signal(false);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const noteOf = (s: ToSeal) => { const link = linkTo(s.link ?? ''), text = (s.text ?? '').trim(), title = (s.title.trim() || text.split('\n')[0]!.trim() || link || 'Something shared').slice(0, 200), web = link && /^https?:/i.test(link) ? link : null; return { title, body: `${text && text !== web ? bodyOf(text) : ''}${web ? `<p><a href="${escaped(web)}">${escaped(web)}</a></p>` : ''}` }; };
let taking: Promise<void> | null = null, more = false;
/** Puts what was shared as words or a link in Library, as Add does a new note, and lets the app forget each once it's safe here. */
export function takeShares(): Promise<void> {
  if (taking) { more = true; return taking; }
  return taking = (async () => { do { more = false; await take().catch(() => {}); await takeFiles().catch(() => {}); } while (more); })().finally(() => { taking = null; });
}
async function take() {
  const who = me.peek()?.account, ours = () => state.peek() === 'in' && !!who && me.peek()?.account === who && !!passHere(hello.peek(), who); if (!ours()) return;
  const s = await load.quietly(() => import('./session.ts')), names: string[] = [];
  for (let turns = 0; turns < 50; turns++) {
    const { shares } = await ask('shares.take', {}), good = shares.filter((x) => UUID.test(x.id)); if (!good.length) break;
    const key = await s.lookForKey(); if (key === 'locked') { if (!sharesLocked.peek()) { sharesLocked.value = true; say('Something you shared is waiting. Open your notes with your passkey to keep it', () => go('/settings/iphone'), 'Open'); } break; }
    const ids: string[] = [], ofNow = good.map((x) => `itm_${x.id.replaceAll('-', '')}`), had = new Set((await items.all((i) => ofNow.includes(i.id))).map((i) => i.id));
    for (const x of good) {
      const id = `itm_${x.id.replaceAll('-', '')}`, words = noteOf(x), sealed = had.has(id) || key === 'none' ? undefined : await s.sealNote({ id, ...words }); if (!ours()) return;
      // (its id comes from the share, so one that's here already was kept before the app heard)
      if (!had.has(id)) { await items.make(sealed ? { id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed } } : { id, type: 'document', title: words.title, space: 'me', data: { kind: 'note', body: words.body || undefined } }).kept; names.push(words.title); } ids.push(x.id);
    }
    await ask('shares.done', { ids }); sharesLocked.value = false; const h = hello.peek(); if (h) hello.value = { ...h, waiting: Math.max(0, h.waiting - ids.length) }; if (shares.length < 20) break;
  }
  if (names.length) say(names.length === 1 ? `“${names[0]!}” is in Library` : `${names.length} things you shared are in Library`);
}
/** Who has been told, since InFlite was opened, that a file is waiting. */
let toldOf = '';
/** Training files that were shared go the way every ride does (parts/rides.ts), which says when they're in. Each is let go of once it's on this device.
 *  While their Fitness is still in the older InFlite there's nowhere for one to go, so the app keeps it, says so, and it goes in when it can. */
async function takeFiles() {
  const who = me.peek()?.account, ours = () => state.peek() === 'in' && !!who && me.peek()?.account === who && !!passHere(hello.peek(), who); if (!ridesHere() || !ours()) return;
  for (const tried = new Set<string>(); ;) {
    const { files } = await ask('files.take', {}), id = files.find((f) => UUID.test(f.id) && !tried.has(f.id))?.id; if (!id) return;
    if (!tried.size) { const home = await call('fitness.get').then((x) => x.home).catch(() => null); if (!ours()) return; if (home && home !== 'here') { if (toldOf !== who) { toldOf = who!; const n = new Set(files.map((f) => f.id)).size; say(`${n === 1 ? `“${files.find((f) => f.id === id)!.name}” is` : `${n} training files are`} kept in the app until your Fitness has moved here from the older InFlite`); } return; } toldOf = ''; }
    tried.add(id);
    // (one the phone can't read just now waits there, and doesn't hold up the rest)
    const got: { name: string; file: ArrayBuffer }[] = []; try { for (const f of files.filter((x) => x.id === id)) got.push({ name: f.name, file: await wholeFile(f) }); } catch { continue; }
    const { sendFile } = await load.quietly(() => import('./parts/rides.ts')); for (const f of got) { if (!ours()) return; await sendFile(f); }
    await ask('files.done', { ids: [id] }); const h = hello.peek(); if (h) hello.value = { ...h, waiting: Math.max(0, h.waiting - 1) };
  }
}
async function wholeFile({ id, n, size }: ToFitness): Promise<ArrayBuffer> {
  const out = new Uint8Array(size); let at = 0; for (;;) { const p = await ask('files.read', { id, n, from: at }), b = Uint8Array.from(atob(p.bytes), (c) => c.charCodeAt(0)); if (at + b.length > size) break; out.set(b, at); at += b.length; if (p.whole || !b.length) break; }
  if (at !== size) throw new AppFailed('failed'); return out.buffer;
}
/** How many shared things would go if this device were signed out now, and a ride the app has that isn't here yet: as the app last said, and once it's been asked. */
export const lastHere = () => (hello.peek()?.waiting ?? 0) + (ride.peek() ? 1 : 0);
export const stillHere = async () => { await takeShares(); await latest(); await lookForRide().catch(() => null); return lastHere(); };

/* ---- Health, and signing in to a service ---- */
const HEALTH = 'apple-health', living = (n: string, s: string) => s === 'live' || n === 'access.list';
/** The phone's own question, then InFlite's yes, then a key that goes straight to the app. `was`: something sends it already, and this takes its place. */
export async function healthOn(was: boolean): Promise<void> {
  await plainly(ask('health.ask', {})); if (passNeeded()) await makePass();
  const { key } = await confirmThen(() => call('connections.start', { params: { id: HEALTH }, body: {} })); void refresh(living);
  try { if (!key) throw new AppFailed('failed'); nth++; hello.value = await ask('health.on', { key }); } catch (e) {
    // (one that never sent anything isn't left looking connected; `keep`, so that what an earlier one brought stays)
    if (!was) { await call('connections.end', { params: { id: HEALTH }, query: { keep: '1' } as never }).catch(() => {}); void refresh(living); return plainly(Promise.reject(e)); }
    throw new CallFailed('cannot', 'This iPhone couldn’t take over. If a Shortcut was sending your Health data, it needs a new key now. Try again, or make a new key.');
  }
}
/** Stops the app sending, before that connection is ended or given to something else. The key's no use after that anyway. */
export async function healthOff(id: string): Promise<void> { if (id !== HEALTH || (await latest())?.health !== 'on') return; try { nth++; hello.value = await ask('health.off', {}); } catch { /* it finds out the next time it sends */ } }
/** A service's own page, shown by the app where the person's usual sign-ins are. The app brings them back by itself. */
export async function signInTo(url: string, id: string): Promise<void> { try { await ask('connect.open', { url, back: `/v2/connections/${encodeURIComponent(id)}/back` }); } catch (e) { if ((e as AppFailed).code !== 'stopped') await plainly(Promise.reject(e)); } }

/* ---- a ride ---- */
/** Whether the app records, rather than this page: false for one that's too old to, which records as a browser does. */
export const ridesHere = () => hello.value?.can.ride === true;
const riding = signal<RideNow | null>(null);
/** The ride the app has going, or finished from the lock screen and not collected yet. Null when there's none, or it's somebody else's: it's kept for them, and nobody here sees it. */
export const ride = computed(() => { const now = riding.value; return now && now.account === (me.value?.account ?? whose()) ? now : null; });
/** What it has now. The page asks when it opens; after that the app says, once a second and at every mark. */
export async function lookForRide(): Promise<RideNow | null> { if (!ridesHere()) return null; riding.value = await ask('ride.look', {}); return ride.peek(); }
/** This device's page has all of it, checked, so the app lets it go. */
export async function rideDone(id: string): Promise<void> { await ask('ride.done', { id }); if (riding.peek()?.id === id) riding.value = null; }
const isRide = (x: unknown): x is RideNow => { const r = x as RideNow | null; return !!r && typeof r === 'object' && typeof r.id === 'string' && typeof r.account === 'string' && ['on', 'paused', 'finished'].includes(r.state) && Number.isFinite(r.ms); };

/* ---- the widgets' training, and what's pressed on a notification ---- */
let gave = 0;
/** The week, for a widget of it on this phone: its own pass can't read training. When InFlite's opened or come back to, and no more than every ten minutes. */
async function giveTraining(): Promise<void> {
  const who = me.peek(), h = hello.peek(); if (!h?.training || shut() || state.peek() !== 'in' || !who || who.role === 'guest' || !passHere(h, who.account) || Date.now() - gave < 6e5) return; gave = Date.now();
  try {
    const { weeksOf } = await load.quietly(() => import('./native/training.ts')), { home } = await call('fitness.get', { query: { look: '1' } }), training = home === 'here' ? await weeksOf((from) => call('fitness.week', { query: { from } }), who.zone, Date.now()) : null;
    if (me.peek()?.account === who.account && !shut()) await ask('widgets.keep', { account: who.account, training });
  } catch { gave = 0; }
}
let found = 0, finding = 0; const going = new Set<string>();
/** What the iPhone's own search can find of theirs. As InFlite's opened or come back to, once the page is still, and no more than every ten minutes. (What's sealed is sealed from the start, so nothing here has to be taken back) */
async function giveFinds(): Promise<void> {
  const who = me.peek(), h = hello.peek(), ours = () => state.peek() === 'in' && !shut() && me.peek()?.account === who?.account; if (!h?.can.finds || shut() || state.peek() !== 'in' || !who || who.role === 'guest' || !passHere(h, who.account) || Date.now() - found < 6e5) return; found = Date.now(); const mine = ++finding;
  try {
    await new Promise((r) => setTimeout(r, FINDS_AFTER.ms)); if (!ours() || mine !== finding) return;
    const { findsOf } = await load.quietly(() => import('./native/finds.ts')), finds = await findsOf({ people: () => call('people.list'), events: (from, cursor) => call('items.list', { query: { type: 'event', from, limit: 100, cursor } }), library: (kind, cursor) => call('library.get', { query: { kind, limit: 100, cursor } }) }, who.zone, Date.now());
    if (ours() && mine === finding) await ask('finds.keep', { account: who.account, finds });
  } catch { if (mine === finding) found = 0; }
}
/** What's been removed here isn't to be found any more, whatever the ten minutes say: it's all given again once InFlite has let go of it, and once for several removed together. */
function lessToFind(): void {
  const now = changes.value; let gone = false; for (const id of going) if (now.get(id)?.item !== null) { going.delete(id); gone = true; } for (const [id, c] of now) if (c.item === null) going.add(id);
  if (gone || going.size) found = 0; if (gone) void giveFinds();
}
/** (after Today has been drawn, so that it never waits for this) */
export const FINDS_AFTER = { ms: 6000 };
let acting: Promise<void> | null = null;
/** What was pressed on a notification: done here, signed in and with the keys to chat, which the app has neither of. */
const takeActs = (): Promise<void> => acting ??= (async () => {
  if (state.peek() !== 'in' || !me.peek()) return; const { acts } = await ask('acts.take', {}); if (!acts.length) return;
  const [{ doActs }, chat] = await Promise.all([load.quietly(() => import('./native/acts.ts')), load.quietly(() => import('./chat/index.ts'))]), { done, open } = await doActs(acts, chat);
  if (done.length) await ask('acts.done', { ids: done }); if (open) go(`/people/chat/${encodeURIComponent(open)}`);
})().catch(() => {}).finally(() => { acting = null; });

/* ---- notices, which are Apple's ---- */
/** What it is, once it's said so. */
const said = (): Promise<Hello> => new Promise((ok) => { let off = () => {}; off = hello.subscribe((h) => { if (h) { ok(h); queueMicrotask(() => off()); } }); });
/** Chats that have been read, on any of their devices (chat/notice.ts finds it out), and when that was so: their notices go from this phone too. */
export async function chatsRead(chats: string[], at: string): Promise<void> { if (!(await said()).can.reads) return; for (let i = 0; i < chats.length; i += 500) await ask('notices.read', { chats: chats.slice(i, i + 500), at }); }
/** What a chat's notice shows on this phone, as it's kept (`chat.show`). The app's never have what was said, whatever a browser of theirs was told. */
export const showOf = (chosen: string | null | undefined): NoticeShow => chosen === 'none' ? 'none' : 'names';
export async function tellShow(show: NoticeShow): Promise<void> { if ((await said()).can.shows) await ask('notices.show', { show }); }

/* ---- what it says ---- */
function heard(e: Event) {
  const d = (e as CustomEvent<Partial<{ t: string; url: unknown; hello: Hello | null; now: unknown }> | null>).detail; if (!d || typeof d !== 'object') return;
  if (d.t === 'go' && typeof d.url === 'string' && /^\/(?![/\\])/.test(d.url)) { const u = new URL(d.url, location.origin); if (u.origin === location.origin && isPlace(u.pathname)) go(u.pathname + u.search + u.hash, /* (Reply, in the chat they have open already) */ { replace: u.searchParams.has('write') && u.pathname === location.pathname }); }
  else if (d.t === 'shares') void takeShares();
  else if (d.t === 'acts') void takeActs();
  else if (d.t === 'locks') locked(d);
  else if (d.t === 'state' && d.hello?.can) { locked(d.hello); nth++; hello.value = d.hello; if (d.hello.waiting > 0) void takeShares(); }
  else if (d.t === 'ride' && isRide(d.now)) riding.value = d.now;
  // (at once where it can be: a passkey is only asked for in the same moment as something's pressed)
  else if (d.t === 'press') { const p = d as Extract<FromApp, { t: 'press' }>; toDrawing((n) => n.pressed(p.at, p.id, p.value)); }
  else if (d.t === 'back') { const { to } = d as Extract<FromApp, { t: 'back' }>; toDrawing((n) => n.wentBack(typeof to === 'string' && /^\/(?![/\\])/.test(to) && isPlace(to) ? to : undefined)); }
  else if (d.t === 'look' || d.t === 'wrote') minding.on?.(d as Extract<FromApp, { t: 'look' | 'wrote' }>);
  else if (d.t === 'asked') { const a = d as Extract<FromApp, { t: 'asked' }>; if (typeof a.text === 'string' && a.text.trim() && state.peek() === 'in') { spoken.value = { text: a.text.trim().slice(0, 2000), on: typeof a.on === 'string' && /^\/(?![/\\])/.test(a.on) ? a.on : '/' }; go('/ask'); } }
  else if (d.t === 'trainer' && d.now) trainer.value = d.now as TrainerNow;
  else if (d.t === 'tv') { const t = d as Extract<FromApp, { t: 'tv' }>; tv.value = { here: t.here === true, on: t.on === true }; }
}
/** The app's own pages, once it's said it has some. */
type Drawing = typeof import('./native/run.tsx'); let drawing: Promise<Drawing> | undefined, drawn: Drawing | undefined;
const toDrawing = (tell: (n: Drawing) => void): void => { if (drawn) tell(drawn); else void drawing?.then(tell); };
/** Whoever's running Apple's model just now (screens/ask/mind/brain.ts) hears what it wants looked up, and what it's written. */
export const minding: { on?: (d: Extract<FromApp, { t: 'look' | 'wrote' }>) => void } = {};
/** What they've just said to the orb, for Ask to take up (native/mind.tsx), and the page they said it on. */
export const spoken = signal<{ text: string; on: string } | null>(null);
/** The trainer, and a screen to show the ride on, as the app last said. */
export const trainer = signal<TrainerNow | null>(null), tv = signal<{ here: boolean; on: boolean }>({ here: false, on: false });
/** Once, by main.tsx, and only in the app. */
let begun = false;
export function begin(): void {
  if (begun || !inApp()) return; begun = true; addEventListener('inflite:native', heard);
  const who = computed(() => state.value === 'in' && !veiled.value ? me.value?.account ?? null : null), theme = computed<Theme>(() => me.value?.theme ?? (document.documentElement.dataset.theme as Theme | undefined) ?? 'auto');
  effect(() => { quietly(ask('look', { theme: theme.value })); });
  effect(() => {
    const account = who.value; tried = ''; gave = found = 0; going.clear(); sharesLocked.value = false; if (!account) return;
    quietly(tell(account).then(async (h) => { if (h.notices === 'on') quietly(load.quietly(() => import('./session.ts')).then((s) => s.keepNotified())); await making; if (h.waiting > 0) await takeShares(); }));
  });
  effect(() => { if (state.value === 'shut' || veiled.value) quietly(load.quietly(() => import('./native/shut.ts')).then((m) => m.putAway())); });
  effect(() => { void me.value; void hello.value; if (who.value) keepPass(); });
  effect(() => { if (who.value && hello.value?.training) void giveTraining(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { void giveTraining(); void giveFinds(); } });
  effect(() => { if (who.value && hello.value?.can.finds) void giveFinds(); }); effect(lessToFind);
  // (it's said again as each person comes in: what's chosen is theirs, on this phone)
  const shows = computed(() => hello.value?.can.shows ? who.value : null); effect(() => { const account = shows.value; if (account) quietly(kept.get<string>('chat.show').then((x) => { if (who.peek() === account) return tellShow(showOf(x)); })); });
  // (the sessions on their Watch are all in a part of their own, for whoever has a pass here)
  const watches = computed(() => { const h = hello.value; return h?.can.watch && passHere(h, who.value ?? undefined) ? who.value : null; }); effect(() => { const account = watches.value; if (account) quietly(load.quietly(() => import('./native/watch-plan.ts')).then((w) => { w.beginWatch(); return w.lookWatch(account); })); });
  // (the part that draws may not come, on a poor connection: it's asked for again after a while, and as the connection comes back. Till then the app has nobody to tell it anything)
  const tries = signal(0); let missed = 0;
  // (Weather by itself is never in the app, so has none of these)
  if (typeof INFLITE_ALONE === 'undefined' || !INFLITE_ALONE) effect(() => { void tries.value; void online.value; if (hello.value?.can.native && hello.value.native === 'on') { drawing ??= load.quietly(() => import('./native/run.tsx')); const mine = drawing; void mine.then((n) => { n.begin(); drawn = n; }, () => { if (drawing === mine) { drawing = undefined; setTimeout(() => { tries.value++; }, Math.min(60e3, 5e3 * 2 ** missed++)); } }); } });
  // (an app built from the ground up always draws them. One where that was turned off, when it could be, is turned back on, and is asked only once in case it won't)
  let used = false; effect(() => { const h = hello.value; if (used || !h || h.native !== 'off' || (h.can.native ?? 0) < 4) return; used = true; quietly(ask('native.use', { on: true }).then((now) => { hello.value = now; })); });
  // (where they were used last time, the part that draws and the page that's open are fetched before the app has said, rather than one after another once it has. Nothing's drawn till then)
  if ((typeof INFLITE_ALONE === 'undefined' || !INFLITE_ALONE) && wasGlass()) void load.quietly(() => import('./native/run.tsx')).then((n) => { if (state.peek() !== 'out') n.fetchPage(); }, () => {});
  // (until the app's said which it is, it's as it was last time. It doesn't say on the way in, where nobody's signed in yet)
  effect(() => { const h = hello.value; wear(h ? (h.can.native ?? 0) >= 2 && h.native === 'on' : wasGlass(), online.value); });
  // ('out' may only mean that there's no connection and nothing kept here, so InFlite is asked before anything's erased)
  effect(() => {
    if (state.value !== 'out' || !online.value) return;
    void call('me.get').catch((e) => { if (failed(e).code === 'signed_out' && state.peek() === 'out') { forgetLocks(); quietly(tell(null)); } });
  });
}
