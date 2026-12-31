// The model that runs on this device: whether it could, which size, fetching it with a way to stop, and taking it off. And
// the one thing it's asked to do: put what was found into a sentence, or say nothing. Its words are only shown once Hive's
// own checks have passed them.
import { signal } from '@preact/signals';
import { inApp } from '../../parts/in-app.ts';
import { load } from '../../load.ts';
import { hive, type Pack, type Tier } from './hive.ts';
import type { Used } from './records.ts';
import type { Model } from './think.ts';

export interface Size { tier: Tier; bytes: number; size: string; here: boolean }
/** `cannot`: this browser hasn't what it takes, and `why` says so. */
export type Engine = { state: 'cannot' | 'missing'; why: string } | { state: 'off' | 'getting' | 'on'; sizes: Size[]; tier: Tier; size: string; percent: number; why?: string; keeps?: string };
export const engine = signal<Engine | null>(null);
let going: AbortController | null = null;
const able = () => isSecureContext && 'Worker' in globalThis && 'caches' in globalThis && 'WebAssembly' in globalThis && !!navigator.locks;
/** Apple's own model, where this is the iPhone app and the phone can have it; null anywhere else. Used unless it's been turned off, which is this phone's own setting, and in place of any that's downloaded. */
export const apple = signal<{ state: 'ready' | 'getting' | 'off'; chosen: boolean } | null>(null);
const CHOSEN = 'ask:apple', chosen = () => { try { return localStorage.getItem(CHOSEN) !== 'no'; } catch { return true; } };
export function chooseApple(on: boolean): void { try { if (on) localStorage.removeItem(CHOSEN); else localStorage.setItem(CHOSEN, 'no'); } catch { /* storage is off: it lasts as long as this page */ } const a = apple.peek(); if (a) apple.value = { ...a, chosen: on }; }
async function lookApple(): Promise<void> {
  if (!inApp()) return; const h = await load.quietly(() => import('../../native.ts')).then((n) => n.latest()).catch(() => null), state = h?.can.model ?? 'cannot', had = apple.peek(); apple.value = state === 'cannot' ? null : { state, chosen: had?.chosen ?? chosen() };
}
/** Whether anything here could put what's found into a sentence. */
export const canWrite = () => apple.peek() ? appleOn() : engine.peek()?.state === 'on';
const appleOn = () => !!apple.peek()?.chosen && apple.peek()?.state === 'ready';
/** Which of Apple's models can look things up here, and how much it has room for (./mind/brain.ts). Null where none can, or it's been turned off. */
export async function mindHere(): Promise<{ size: 'large' | 'small'; room: number; name: string } | null> { if (!inApp()) return null; if (!apple.peek()) await lookApple(); return appleOn() ? (await load.quietly(() => import('../../native.ts')).catch(() => null))?.hello.peek()?.can.mind ?? null : null; }
/** `waited`: someone's opened the page that's about it. */
export async function look(waited = false): Promise<Engine> { return (await Promise.all([lookEngine(waited), lookApple()]))[0]; }
async function lookEngine(waited: boolean): Promise<Engine> {
  if (going && engine.peek()) return engine.peek()!; if (!able()) return engine.value = { state: 'cannot', why: 'This browser can’t run a model of its own. Safari 16.4 or newer on an iPhone, iPad or Mac can, and so can an up-to-date Chrome, Edge or Firefox.' };
  const [model, storage, device] = await Promise.all([hive('model', waited), hive('storage', waited), hive('device', waited)]); if (!model || !storage || !device) return engine.value = { state: 'missing', why: 'Ask couldn’t check this device just now. Check your connection, then try again.' };
  const gpu = await device.useGpu().catch(() => false), all = (['compact', 'standard', 'plus'] as const).map((t) => model.tiers[t]), usable = all.filter((p) => !p.gpuOnly || gpu), { pack, wanted } = await storage.writingPack(gpu), use: Pack = pack ?? wanted;
  const sizes = await Promise.all(usable.map(async (p): Promise<Size> => ({ tier: p.tier, bytes: p.bytes, size: model.sizeOf(p.bytes), here: (await storage.stateOf(p)).ready })));
  return engine.value = { state: pack ? 'on' : 'off', sizes, tier: use.tier, size: model.sizeOf(use.bytes), percent: 0, ...(pack ? { keeps: device.storageAdvice(await device.filesKept()).replace(/^Safari keeps/, 'This browser keeps').replace('Hive downloads them again when needed.', 'You can download them again.') } : {}) };
}
const told = async (e: unknown) => { const errors = (await hive('tool'))?.errors ?? {}, m = (e as Error).message; return (errors[m] ?? errors.download ?? 'The download stopped. Try again.').replace(/Open Downloads to resume or reinstall this tool\./, 'Download it again.').replace(/\bHive\b/g, 'Ask'); };
/** Fetches one size. It carries on while someone's elsewhere in InFlite, and keeps the parts it has if it's stopped. */
export async function fetchModel(tier: Tier): Promise<void> {
  const [model, storage] = await Promise.all([hive('model'), hive('storage')]), was = engine.peek(); if (!model || !storage || going || !was || !('sizes' in was)) return; const pack = model.tiers[tier], mine = going = new AbortController(), base = { ...was, state: 'getting' as const, tier, size: model.sizeOf(pack.bytes), why: undefined }; engine.value = { ...base, percent: 0 };
  let why: string | undefined; try { await storage.install(pack, mine.signal, (percent) => { if (going === mine) engine.value = { ...base, percent }; }); storage.savePreferences({ ...storage.preferences(), tier, ...(pack.gpuOnly ? { gpu: true } : {}) }); } catch (e) { if (!mine.signal.aborted) why = await told(e); }
  going = null; const now = await look(); if (why && 'sizes' in now) engine.value = { ...now, why };
}
export const stop = () => { going?.abort(); };
/** Takes every size of it off this device. */
export async function removeModel(): Promise<void> { stop(); const [model, storage, tool] = await Promise.all([hive('model'), hive('storage'), hive('tool')]); tool?.sharedLocalChat().release(); let why: string | undefined; if (model && storage) for (const p of Object.values(model.tiers)) await storage.removed(p).catch(() => { why = tool?.errors.remove; }); const now = await look(); if (why && 'sizes' in now) engine.value = { ...now, why }; }
/** One line of evidence for each thing found: what it's called and what it says. */
export const evidence = (found: Used[]): string[] => found.slice(0, 5).map((u) => `${u.title}: ${u.detail ?? ''}`.replace(/\s+/g, ' ').trim().slice(0, 300));
/** The question answered from what was found; '' when it isn't there, or what was said didn't pass Hive's checks; null when nothing
 *  here could try. Anything found that reads like an instruction is left out of what's read. Apple's model, where there is one. */
export async function grounded(question: string, found: Used[], signal: AbortSignal): Promise<string | null> {
  if (!canWrite()) return null; const data = await hive('data'), rows = data ? evidence(found).filter((f) => data.insightPrompt({ topic: 'library', facts: f, combined: [f] }, question)) : []; if (!data || !rows.length) return ''; const text = data.insightPrompt({ topic: 'library', facts: rows.join('\n'), combined: rows }, question); if (!text) return '';
  if (apple.peek()) return byApple(text, signal);
  if (engine.peek()?.state !== 'on') return null; const tool = await hive('tool'); if (!tool) return null;
  try { return (await tool.sharedLocalChat().run({ task: 'insight', text }, signal)).text.trim(); } catch (e) { if (signal.aborted) return ''; throw new Error(await told(e)); }
}
/** The same words Hive gives its own model, and the same check of what comes back. Null when it couldn't answer, for whatever reason. */
async function byApple(text: string, signal: AbortSignal): Promise<string | null> {
  const model = await hive('model'), instructions = model?.localTasks.insight[0]; if (!model || !instructions) return null;
  const said = await runApple(instructions, text, signal); return said && model.checkedInsight(text, said);
}
/** Asks Apple's model one thing. '' once it's been stopped, and null when it couldn't answer. */
async function runApple(instructions: string, text: string, signal: AbortSignal): Promise<string | null> {
  const native = await load.quietly(() => import('../../native.ts')).catch(() => null); if (signal.aborted) return ''; if (!native || instructions.length > 2000 || text.length > 6000) return null;
  const id = crypto.randomUUID(); let stopped = () => {}; const stop = new Promise<string>((ok) => { stopped = () => { native.ask('model.stop', { id }).catch(() => {}); ok(''); }; }); signal.addEventListener('abort', stopped);
  try { return await Promise.race([stop, native.ask('model.run', { id, instructions, text }).then((r) => signal.aborted ? '' : r.text)]); } catch { return signal.aborted ? '' : null; } finally { signal.removeEventListener('abort', stopped); }
}
/** Apple's model, for whatever Ask would have it do; null where there's none, or it's been turned off. */
export async function thinker(): Promise<Model | null> { if (inApp() && !apple.peek()) await lookApple(); return appleOn() ? runApple : null; }
