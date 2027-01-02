// What the makers in this folder share that isn't pure: saying a paper, what the shell says over every page, pictures, and doing something that may not work.
import type { ComponentChild } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { askFiles } from '@inflite/ui/more/ask-files.ts';
import type { MoveId } from '@inflite/contract';
import { asOf, failed, load, me, online, problems, useRoute, waiting, type CallFailed } from '../data.ts';
import { hello } from '../native.ts';
import { canSignIn } from '../parts/coming-in.ts';
import { useNow } from '../parts/now.ts';
import { asks } from '../router.ts';
import { LOOK, keyOf, offlineSaid, shellSaid } from './bits.ts';
import { DRIED, heldPages, readOn, type Looked } from './deep-list.ts';
import { turned } from './locks.ts';
import type { Does, MakerProps } from './made.ts';
import { deep14, useScene, whole as built } from './here.ts';
import type { Paper, Part, View } from './paper.ts';
import { isLate, sendPic } from './run.tsx';

/** How long a page may be on its way before the web's own shows, which can say why: in an app from before it was built from the ground up. In one since, that's said for as long as it goes on (run.tsx), and whatever comes is shown, however late. */
const LONG = 6000;
/** Says what's on the page each time it's drawn. Undefined: it isn't known yet. The app shows it's opening, or what was there last, and that it's late if that goes on. `kept`: as in made.ts. It's said once more as something locks here or opens (./locks.ts), the same or not: the app has let go of what it had. */
export function usePaper(say: MakerProps['say'], paper: Omit<Paper, 'at'> | null | undefined, does?: Does, kept?: Omit<Paper, 'at'>): void {
  does = lookable(does);
  void turned.value; const wait = paper === undefined; /* (as it's drawn, and not once it's been seen: Return can come between the two, and would go by the words from before) */ useLayoutEffect(() => { if (paper) say(paper, does, kept, true); }); useEffect(() => { if (paper !== undefined) say(paper, does, kept); }); useEffect(() => { if (!wait || built()) return; const t = setTimeout(() => say(null), LONG); return () => clearTimeout(t); }, [wait]);
}
/** The same, for a page with a strip of the valley behind it where there's a forecast to make one of. */
export function useStrip(say: MakerProps['say'], view: View, paper: Omit<Paper, 'at'> | null | undefined, does?: Does): void { const scene = useScene(view); usePaper(say, paper && scene ? { ...paper, scene } : paper, does); }
/** For a maker that has nothing to say of a place as it is, or not yet. */
export const Not = ({ say, wait }: { say: MakerProps['say']; wait: boolean }) => { usePaper(say, wait ? undefined : null); return null; };
/** What the shell says, as parts to go first. (A change that goes in a moment isn't news.) */
export function useShellSaid(_at?: string): Part[] {
  const [slow, set] = useState(false), n = waiting.value, clock = useNow(); useEffect(() => { set(false); if (!n || !online.value) return; const t = setTimeout(() => set(true), 8000); return () => clearTimeout(t); }, [n > 0, online.value]);
  return shellSaid({ online: online.value, waiting: n, slow, problems: problems.value, from: offlineSaid(asOf(), clock) });
}
/** The app's name for a picture, which it's given if it hasn't got it. */
export const picOf = (src: string | undefined): string | undefined => { if (!src) return; const key = keyOf(src); sendPic(key, src); return key; };
/** Done, or what went wrong is said in passing. */
export async function tried<T>(f: () => Promise<T> | T): Promise<{ ok: true; got: T } | { ok: false }> { try { return { ok: true, got: await f() }; } catch (e) { pass(failed(e).message); return { ok: false }; } }
/** A sheet of the web's, over whatever's here: the app shows this page for as long as it's open (cover.ts). */
export const sheet = (made: (shut: () => void) => ComponentChild): void => { const shut = () => { asks.value = null; }; asks.value = made(shut); };
/** What's come back needing them to decide, asked over whichever page it's said on, in any app: as a page is said, what it does goes through this. */
const decide = () => tried(async () => { const Settle = (await load(() => import('../settle.tsx'))).default; sheet((shut) => <Settle onClose={shut} />); });
export const lookable = (does?: Does): Does | undefined => problems.value.length ? { ...does, [LOOK]: decide } : does;
/** Files chosen straight away, from where something's pressed on the app's page, and no sheet of the web's before them. Only an app that asks for them itself has somewhere to stand that choice (`can.picks`).
 *  False: it can't be done here, so they're to be asked some other way. Thought better of, nothing's happened. */
export function chooseHere(then: (files: File[]) => void, want?: Parameters<typeof askFiles>[1]): boolean {
  if (!hello.peek()?.can.picks || isLate()) return false; askFiles(then, want); return true;
}

/** That some of it is still on its way from the older InFlite, as the web's page says it (parts/on-its-way.tsx). Null when it isn't. */
export function useOnItsWay(of: MoveId, on = true): { title: string; says: string } | null {
  const has = me.value?.has, { data } = useRoute('moves.list', on && has?.gen1 ? {} : null, { fresh: 60e3 }), some = !!data?.moves.some((m) => m.id === of && m.state !== 'offered' && m.state !== 'moved') || !!data?.must?.areas.includes(of), [words, got] = useState<typeof import('../parts/must.ts') | null>(null);
  useEffect(() => { if (some && !words) void load.quietly(() => import('../parts/must.ts')).then((m) => got(m), () => {}); }, [some]); return on && some && words ? words.onItsWay(data, of, has?.older === 'here', undefined, undefined, canSignIn()) : null;
}
/** A page after the first of a long list, asked for once it's wanted. `read` asks as the web's own does, so it's one answer for both. */
export interface Page<T> { next: string | null; of: T }
interface Reads<T> { data: T | undefined; error: CallFailed | null; waiting: boolean; refresh: () => Promise<void> }
function After<T>({ cursor, read, on }: { cursor: string; read: (cursor: string) => Reads<T>; on: (cursor: string, got: Reads<T>) => void }) { const got = read(cursor); useEffect(() => { on(cursor, got); }, [got.data, got.waiting, got.error]); return null; }
export function usePages<T>(first: string | null | undefined, nextOf: (x: T) => string | null, read: (cursor: string) => Reads<T>, key: string, /** what was shown stays while it's all read again, so a list that changes somewhere else doesn't shut up under whoever's far down it. Only for one that leaves out what's in it twice */ stays = false): { pages: T[]; more: boolean; busy: boolean; error: string; on: () => void; draws: ComponentChild } {
  const [open, set] = useState({ key, n: 0 }), [got, have] = useState<Record<string, Reads<T>>>({}), n = open.key === key ? open.n : 0, asked: string[] = [], pages: T[] = []; let next: string | null = first ?? null, last: Reads<T> | undefined;
  for (let i = 0; i < n && next; i++) { asked.push(next); last = got[next]; if (!last?.data) break; pages.push(last.data); next = nextOf(last.data); }
  const stuck = !!last && !last.data && !!last.error && !last.waiting, busy = asked.length > pages.length && !stuck, had = useRef<{ key: string; pages: T[] }>({ key, pages: [] }), held = stays ? heldPages(had.current, { key, pages, waits: asked.length > pages.length }) : pages; had.current = { key, pages: held };
  return { pages: held, more: !!next, busy, error: stuck ? last!.error!.message : '', on: () => { if (stuck) void last!.refresh(); else if (!busy) set({ key, n: pages.length + 1 }); }, draws: <>{asked.map((c) => <After key={`${key} ${c}`} cursor={c} read={read} on={(at, r) => have((was) => ({ ...was, [at]: r }))} />)}</> };
}
/** The app asks for more as the end of a list comes into sight, so a page with nothing in it to show (all of it read, or gone) would be the last it asked for. The next is asked for here until there's something to show, or it's looked far enough (./deep-list.ts). */
export function useReadOn(rest: { pages: unknown[]; more: boolean; busy: boolean; error: string; on: () => void }, shown: number, key: string): { stuck: string; on: () => void } {
  const was = useRef<Looked>({ key, pages: 0, shown: 0, dry: 0 }), [dry, told] = useState(false), pages = rest.pages.length, idle = rest.more && !rest.busy && !rest.error;
  useEffect(() => { const { now, does } = readOn(was.current, { key, pages, shown, idle }); was.current = now; if (does === 'on') rest.on(); told(does === 'stop'); }, [key, pages, idle, shown]);
  return { stuck: rest.error || (dry && idle ? DRIED : ''), on: () => { was.current = { ...was.current, dry: 0 }; told(false); rest.on(); } };
}
