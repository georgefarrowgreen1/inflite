// Hive's own modules, as they are (packages/hive), served from this address and fetched only when Ask is used. Without
// them (no connection yet, or a build that left them out) Ask still finds, answers and plans; it only does without sums,
// dictation, kept conversations and the model.
import { load } from '../../load.ts';
import type { Helpers } from './read.ts';

export type Tier = 'compact' | 'standard' | 'plus';
export interface Pack { id: string; tier: Tier; bytes: number; gpuOnly?: boolean }
export interface Row { id: string; text: string; until: number }
export interface Kept { prompt: string; answer?: string; app?: string; status?: string; at: number }
export interface Threads { list(): Promise<{ id: string; title: string; updated: number; count: number }[]>; get(id: string): Promise<{ id: string; title: string; created: number; updated: number; turns: Kept[] } | null>; save(t: { id: string; title?: string; created?: number; turns: Kept[] }): Promise<unknown>; remove(id: string): Promise<void>; clear(): Promise<void> }
interface Modules {
  router: { routeLocal(mode: string, text: string): { task?: string; text?: string }; builtIn(r: { task: string; text: string }): { result: string } };
  capabilities: { memoryProposal(raw: string): { fact: string } | null };
  private: { memoryVault(owner: string, current: () => boolean, keyFor: () => Promise<CryptoKey>, storage: Storage): { edit(change?: { clear?: boolean; mutate?: (rows: Row[], now: number) => Row[] }): Promise<Row[]> }; encryptedRows(prefix: string, owner: string, current: () => boolean, keyFor: () => Promise<CryptoKey>, storage: Storage): { edit(change?: { clear?: boolean; mutate?: (rows: Row[], now: number) => Row[] }): Promise<Row[]> }; dictate(scope: AbortSignal, show: (why: string) => void, accept: (text: string) => void, done: () => void): Promise<void> };
  history: { localHistory(owner: string, current: () => boolean): Threads };
  data: { insightPrompt(source: { topic: string; facts: string; combined?: string[]; dialogue?: string[] }, question: string): string | undefined };
  tool: { sharedLocalChat(): { run(input: { task: 'insight'; text: string }, signal: AbortSignal, report?: (s: string) => void): Promise<{ text: string }>; release(): void }; errors: Record<string, string> };
  model: { tiers: Record<Tier, Pack>; sizeOf(bytes: number): string; /** what each task is told: the words, then how much it may say */ localTasks: { insight: readonly [string, number] }; /** the answer, or '' when it says anything the evidence doesn't */ checkedInsight(source: string, answer: string): string };
  storage: { stateOf(p: Pack): Promise<{ ready: boolean; bytes: number }>; install(p: Pack, abort: AbortSignal, progress: (percent: number) => void): Promise<void>; removed(p: Pack): Promise<boolean>; writingPack(gpu: boolean | null): Promise<{ pack: Pack | null; wanted: Pack }>; preferences(): Record<string, unknown> & { tier: string }; savePreferences(p: object): void };
  device: { useGpu(): Promise<boolean>; filesKept(): Promise<string>; storageAdvice(state: string): string };
}
const got = new Map<string, Promise<unknown>>();
/** One of its modules, or null when it can't be had. One that failed is tried again the next time. `waited`: someone's waiting for just this, so they're offered a way on. */
export async function hive<K extends keyof Modules>(name: K, waited = false): Promise<Modules[K] | null> {
  // (its conversations, and what it's told to remember, are kept by the names the first generation's had, which have to be out of the way first)
  if ((name === 'history' || name === 'private') && !await load.quietly(() => import('../../left/aside.ts')).then((m) => m.aside(), () => false) && name === 'history') return null;
  const url = `/hive/roof/local-${name}.js`; let m = got.get(name) as Promise<Modules[K]> | undefined; if (!m) got.set(name, m = waited ? load(() => import(url) as Promise<Modules[K]>) : load.quietly(() => import(url) as Promise<Modules[K]>)); try { return await m; } catch { got.delete(name); return null; }
}
/** Its sums, and its ear for what someone would like remembered, for understanding what's typed. */
export function helpersOf(router: Modules['router'] | null, capabilities: Modules['capabilities'] | null): Helpers {
  return {
    sum(text) { try { const r = router?.routeLocal('auto', text); return r?.task === 'calculate' && r.text ? `${router!.builtIn({ task: 'calculate', text: r.text }).result.replace(/\bx\b/g, '×')}.` : null; } catch { return null; } },
    remembers(text) { try { return capabilities?.memoryProposal(text)?.fact ?? null; } catch { return null; } },
  };
}
export const helpers = async (): Promise<Helpers> => helpersOf(...await Promise.all([hive('router'), hive('capabilities')]));
interface Ear { available?(o: { langs: string[]; processLocally: boolean }): Promise<string> }
/** Whether this browser can turn speech into words on the device. One that would send the sound away doesn't count. Only Chrome and Edge
 *  are asked: others made from the same parts can have the question and nothing to answer it, and then asking ends the whole page. */
export async function canHear(): Promise<boolean> {
  const by = (navigator as { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands ?? []; if (!by.some((b) => b.brand === 'Google Chrome' || b.brand === 'Microsoft Edge')) return false;
  const g = globalThis as { SpeechRecognition?: Ear; webkitSpeechRecognition?: Ear }, ear = g.SpeechRecognition ?? g.webkitSpeechRecognition; try { return await ear?.available?.({ langs: ['en-GB'], processLocally: true }) === 'available' && !!await hive('private'); } catch { return false; } }
