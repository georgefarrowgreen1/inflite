// How they are, kept on this phone until they say otherwise: locked with Ask's own key, as what it remembers and the talk are (../mind/talk-keep.ts is the pattern), and only in this page's memory where that key isn't open. It goes when they sign out,
// when somebody else signs in, and when they have Ask forget what it remembers. None of it is ever sent anywhere. ENGINE's.
import { signal } from '@preact/signals';
import { load } from '../../../load.ts';
import { account, whenOut } from '../mind/store.ts';
import { readAfresh, sameOne } from './how-read.ts';
import { DAYS_ON } from './how-words.ts';
import type { HeldHow, HowYouAre } from './how-types.ts';
import { HOW, HOW_ROW } from './on.ts';

/** What's kept, or null: nothing's known. Only this file sets it. */
export const held = signal<HeldHow | null>(null);
/** What Fitness itself has been told (`fit.today.off`), as it was last read here. It's never kept by this. */
export const inFitness = signal<HowYouAre | null>(null);
/** All of it: the worst first. */
export const allOf = (h: HeldHow | null): readonly HowYouAre[] => h?.is ? [h.is, ...(h.also ?? [])] : [];
/** What else there is to let go of with it, by whoever has it. */
export const onDrop = new Set<() => void>();
/** What they've said while this page has been open that's been weighed by itself already: what came of it is what's kept. Only in memory. */
export const weighedAlready = new Set<string>();
/** Read again, and only said to be other than it was where it is. */
export const toldFitness = (is: HowYouAre | null): void => { if (JSON.stringify(is) !== JSON.stringify(inFitness.peek())) inFitness.value = is; };

type Rows = { edit(change?: { clear?: boolean; mutate?: (rows: Row[]) => Row[] }): Promise<Row[]> }; interface Row { id: string; text: string; until: number }
/** Which time round this is: what was being written for one that's over isn't. */
let life = 0, bringing: Promise<void> | null = null, writing: Promise<unknown> = Promise.resolve(), whose: { account: string; epoch: number } | null = null, no = 0, off: (() => void)[] = [], /** it's in this page and not in its row: the key wasn't open when it was said */ unwritten = false;
/** Not looked for again for this long where the key isn't open, and kept for as long as this where they never say otherwise. */
const AGAIN = 60_000, SOON_AGAIN = 3000, DAYS = 400 * 864e5, MOST_NO = 8, ROW = 'how';
const page = () => load.quietly(() => import('../../../data.ts'));
async function vault(of: string, mine: number): Promise<Rows | null> { const [box, { keyFor }] = await Promise.all([load.quietly(() => import('../hive.ts')).then((h) => h.hive('private')), load.quietly(() => import('../memory.ts'))]); return box?.encryptedRows ? box.encryptedRows(HOW_ROW, of, () => mine === life && (!account() || account() === of), keyFor, localStorage) : null; }
const isOpen = async (wait = AGAIN): Promise<boolean> => { if (no && Date.now() - no < wait) return false; const ok = await load.quietly(() => import('../../../session.ts')).then((s) => s.lookForKey(), () => 'locked').catch(() => 'locked') === 'open'; no = ok ? 0 : Date.now(); return ok; };
/** Takes away whatever's here by this name: it needs no key, and no page of InFlite's to have come. */
function swept(): void { try { for (const k of Object.keys(localStorage)) if (k.startsWith(HOW_ROW)) localStorage.removeItem(k); } catch { /* storage is off, so there was none */ } }
const any = (): boolean => { try { return Object.keys(localStorage).some((k) => k.startsWith(HOW_ROW)); } catch { return false; } };
async function known(): Promise<void> {
  if (whose) return; const { me } = await page(), who = me.peek(); if (!who?.account || whose) return; whose = { account: who.account, epoch: who.epoch ?? 0 };
  // (a new account key may be because somebody else had the last one: what that opened goes)
  off.push(me.subscribe((m) => { if (!whose || !m || m.account === whose.account && (m.epoch ?? 0) === whose.epoch) return; whose = m.account === whose.account ? { account: m.account, epoch: m.epoch ?? 0 } : null; dropHow(); }));
}
/** Writes it as it is by the time that it's its turn. Where it can't be locked away it's only in this page. */
function write(): Promise<void> {
  const mine = life, turn = writing.then(async () => {
    if (mine !== life) return; await known(); const h = held.peek(); if (mine !== life || !whose || !h) return; unwritten = true; if (!await isOpen() || mine !== life) return; const box = await vault(whose.account, mine); if (!box || mine !== life) return;
    await box.edit({ mutate: () => [{ id: ROW, text: JSON.stringify({ ...held.peek() ?? h, ...whose }), until: Date.now() + DAYS }] }); if (mine !== life) swept(); else unwritten = false;
  }).catch(() => { if (mine === life) swept(); }); writing = turn; return turn;
}
/** `all`: in place of what was. */
const put = (p: Partial<HeldHow>, o: { all?: true; afresh?: boolean } = {}): Promise<void> => { if (!HOW.on) return Promise.resolve(); const { asked, also, ...was } = held.peek() ?? { is: null, asked: undefined, also: undefined }; held.value = { ...was, ...(also && !o.all ? { also } : {}), ...(asked && !o.afresh ? { asked } : {}), v: 1, account: whose?.account ?? account() ?? '', epoch: whose?.epoch ?? 0, at: Date.now(), ...p }; return write(); };
const IS = ['ill', 'hurt', 'worn out', 'expecting'], isOne = (x: HowYouAre | null | undefined): boolean => !!x && IS.includes(x.is) && isDay(x.since) && typeof x.quote === 'string', isDay = (d: unknown): boolean => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
/** Whether a row is one of these, whoever wrote it. */
const isIt = (h: HeldHow, who: { account: string; epoch: number }): boolean => h?.v === 1 && h.account === who.account && h.epoch === who.epoch && typeof h.at === 'number' && (h.is === null || isOne(h.is)) && (h.also === undefined || Array.isArray(h.also) && h.also.every(isOne)) && (h.no === undefined || Array.isArray(h.no) && h.no.every((x) => typeof x?.words === 'string' && typeof x.at === 'number'));
/** What was kept and what's been said since, as one: the newer of the same thing, and nothing from before they said that they're well. */
function joined(row: HeldHow, now: HeldHow): HeldHow { const all = allOf(now), more = allOf(row).filter((x) => !all.some((y) => sameOne(x, y)) && (!now.well || x.is === 'expecting')), [is, ...also] = [...all, ...more], no_ = [...row.no ?? [], ...now.no ?? []].slice(-MOST_NO), well = now.well ?? row.well; const { also: _, ...x } = { ...row, ...now }; return { ...x, is: is ?? null, ...(also.length ? { also } : {}), ...(no_.length ? { no: no_ } : {}), ...(well ? { well } : {}) }; }
/** Brings back what's kept, once for each time InFlite's opened, and looks again for as long as the key that opens it is shut. It never throws, and never holds a question up for longer than SOON (../mind/mind.ts). */
export function bringHow(): Promise<void> {
  if (!HOW.on) { if (any()) swept(); return Promise.resolve(); }
  return bringing ??= (async () => {
    const mine = life; let found = false; readAfresh(); try {
      await known(); if (!whose) return; if (!any() && !unwritten) { found = true; return; } if (!await isOpen(SOON_AGAIN) || mine !== life) return; if (!any()) { void write(); return; } const box = await vault(whose.account, mine); if (!box) return; const row = (await box.edit()).find((r) => r.id === ROW); if (mine !== life) return; found = true; if (!row) return;
      const h = JSON.parse(row.text) as HeldHow, now = held.peek(); if (!isIt(h, whose)) { swept(); return; } /* (what's been said since is what's so) */ if (!now) held.value = h; else { held.value = joined(h, now); void write(); }
    } catch { found = true; if (mine === life) swept(); } finally { if (mine === life && !found) bringing = null; }
  })();
}
/** What they've said wasn't so, beside what they had already. */
const notSo = (not: readonly string[] | undefined, at: number): Partial<HeldHow> => { const now = (not ?? []).map((x) => x.trim()).filter(Boolean); return now.length ? { no: [...(held.peek()?.no ?? []).filter((x) => at - x.at < DAYS_ON * 864e5 && !now.includes(x.words)), ...now.map((words) => ({ words, at }))].slice(-MOST_NO) } : {}; };
/** Keeps all of this in place of what was. `well`: they've said that they are, and when. `not`: words of theirs that something had been made of, and isn't to be. What's been asked about as InFlite was opened isn't again for as long as it's the same thing that leads. */
export function setHow(all: readonly HowYouAre[], o: { well?: number; not?: readonly string[] } = {}): Promise<void> { const was = held.peek()?.is, [is, ...also] = all; return put({ is: is ?? null, ...(also.length ? { also } : {}), ...(o.well ? { well: o.well } : {}), ...notSo(o.not, o.well ?? Date.now()) }, { all: true, afresh: !(is && was && sameOne(is, was)) }); }
export const keepHow = (is: HowYouAre, also: readonly HowYouAre[] = []): Promise<void> => setHow([is, ...also]);
/** They've said that they're well, or that it isn't so. */
export const clearHow = (o: { at: number; not?: readonly string[] }): Promise<void> => setHow([], { well: o.at, ...(o.not ? { not: o.not } : {}) });
/** It's been asked about as InFlite was opened, and isn't again. */
export const askedHow = (day: string): Promise<void> => held.peek() ? put({ asked: day }) : Promise.resolve();
/** Takes it all away. It needs no key. */
export function dropHow(): void { life++; unwritten = false; weighedAlready.clear(); for (const f of onDrop) f(); if (held.peek()) held.value = null; if (inFitness.peek()) inFitness.value = null; swept(); }
/** They've gone, or somebody else is here: the next to come is looked for afresh. */
whenOut(() => { dropHow(); bringing = null; whose = null; no = 0; for (const f of off) f(); off = []; });
