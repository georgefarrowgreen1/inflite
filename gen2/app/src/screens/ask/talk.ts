// One conversation with Ask, and what each thing said to it comes to: somewhere to go, an answer, a plan that waits for a
// yes, or what was found. It lasts while InFlite is open, and is kept on this device by Hive's own history, sealed there.
// What an answer read from someone's records isn't kept, so an old answer can't pass for a current one.
import { effect, signal } from '@preact/signals';
import { call, failed, items, me, newId, online, refresh, state, type Change, type Patch } from '../../data.ts';
import { approve, binDrafts, keepDrafts, undoPlan } from '../../parts/acts.tsx';
import { hrefOf } from '../../parts/kinds.ts';
import { go } from '../../router.ts';
import { answer, find } from './answers.ts';
import { engine, grounded, look } from './engine.ts';
import { helpers, hive, type Kept, type Threads } from './hive.ts';
import { facts, forget, memory, recall, remember } from './memory.ts';
import { propose, revise } from './planner.ts';
import { best, fits, flat, usedOf, type Answer, type Plan, type Step } from './records.ts';
import { reads, type Reads } from './reads.ts';
import { keywords, understand, type Intent } from './read.ts';

export interface Offer { /** its plan in InFlite, or a name of its own when it was made with no connection */ id: string; here: boolean; title: string; steps: Step[]; notes: string[]; on?: string; off: string[]; state: 'open' | 'busy' | 'done' | 'undone' | 'gone'; asked: string; plan?: Plan; changes?: Change[] }
export interface Turn { id: string; asked: string; at: number; busy?: 'looking' | 'reading'; answer?: Answer; /** what it rests on */ foot?: string; go?: { label: string; href: string }; offer?: Offer; unlock?: string; model?: boolean; wrong?: string; /** kept without its answer: it's from an earlier day */ before?: boolean }
export interface Talk { id: string; title?: string; created: number; turns: Turn[] }
const fresh = (): Talk => ({ id: crypto.randomUUID(), created: Date.now(), turns: [] });
export const talk = signal<Talk>(fresh());
let last: Intent | undefined, stopping: AbortController | null = null;
effect(() => { if (state.value === 'out') { stopping?.abort(); talk.value = fresh(); last = undefined; past.value = null; } });
export const startAfresh = () => { stopping?.abort(); talk.value = fresh(); last = undefined; };
export const patch = (id: string, p: Partial<Turn>) => { const t = talk.peek(); if (t.turns.some((x) => x.id === id)) talk.value = { ...t, turns: t.turns.map((x) => x.id === id ? { ...x, ...p } : x) }; };
export const patchOffer = (id: string, p: Partial<Offer>) => { const o = talk.peek().turns.find((x) => x.id === id)?.offer; if (o) patch(id, { offer: { ...o, ...p } }); };

/* ---- kept on this device ---- */
export const threads = async (): Promise<Threads | null> => { const who = me.peek()?.account, h = who && await hive('history'); return h ? h.localHistory(who, () => me.peek()?.account === who) : null; };
/** An answer that came from someone's records is kept as its question. What was said without them is kept whole. */
export const keptOf = (t: Turn): Kept | null => t.before ? { prompt: t.asked, app: 'records', at: t.at } : t.busy ? null : t.offer || t.answer?.used.length || !t.answer ? { prompt: t.asked, app: t.offer ? 'plan' : 'records', at: t.at } : { prompt: t.asked, answer: t.answer.say, at: t.at };
async function save() { const t = talk.peek(), turns = t.turns.map(keptOf).filter((x): x is Kept => !!x); if (turns.length) { await (await threads())?.save({ id: t.id, created: t.created, turns }).catch(() => { /* a private window keeps none */ }); void lookBack(); } }
/** What was asked before, newest first. null until it's been looked for; 'off' where this browser won't keep any. */
export interface Past { id: string; title: string; updated: number; count: number }
export const past = signal<Past[] | null | 'off'>(null);
export async function lookBack(): Promise<void> { try { const t = await threads(); past.value = t ? await t.list() : 'off'; } catch { past.value = 'off'; } }
/** Opens one from before. False: it isn't on this device. */
export async function reopen(id: string): Promise<boolean> {
  if (talk.peek().id === id) return true; const got = await (await threads())?.get(id).catch(() => null); if (!got) return false; stopping?.abort(); last = undefined;
  talk.value = { id, title: got.title, created: got.created, turns: got.turns.map((k): Turn => ({ id: newId('key'), asked: k.prompt, at: k.at, ...(k.answer ? { answer: { say: k.answer, used: [] } } : { before: true }) })) }; return true;
}

/* ---- understanding, then doing ---- */
const say = (text: string, more: Partial<Answer> = {}): Pick<Turn, 'answer'> => ({ answer: { say: text, used: [], ...more } });
export const HELP: Answer = { say: 'Ask finds things, answers from your own records, and turns a request into a plan you approve. Try “what’s on tomorrow”, “when does the boiler warranty run out”, or “remind me to call Nan at four”.', detail: 'It works on this device. What you type stays here, except the words it searches for and a plan’s own steps.', used: [] };
export async function ask(text: string): Promise<void> {
  const asked = text.trim().slice(0, 2000); if (!asked) return; const id = newId('key'), at = Date.now(), before = talk.peek().turns; talk.value = { ...talk.peek(), turns: [...before, { id, asked, at, busy: 'looking' }] };
  try { patch(id, { busy: undefined, ...await reply(id, asked, before) }); } catch (e) { patch(id, { busy: undefined, wrong: failed(e).message }); } void save();
}
export async function again(id: string): Promise<void> { const t = talk.peek().turns.find((x) => x.id === id); if (!t) return; patch(id, { busy: 'looking', wrong: undefined, answer: undefined, before: undefined, offer: undefined, unlock: undefined }); try { patch(id, { busy: undefined, ...await reply(id, t.asked, talk.peek().turns.filter((x) => x.id !== id)) }); } catch (e) { patch(id, { busy: undefined, wrong: failed(e).message }); } void save(); }
export const stop = () => stopping?.abort();
const footOf = (r: Reads) => [r.offline ? 'From what this device has kept. You’re offline.' : '', ...r.short].filter(Boolean).join(' ') || undefined;

async function reply(id: string, asked: string, before: Turn[]): Promise<Partial<Turn>> {
  const r = reads(), hived = await helpers(), i = understand(asked, r.clock, { was: last, hive: hived }), open = before.findLast((t) => t.offer?.state === 'open'); if (i.kind !== 'yes' && i.kind !== 'no') last = i;
  const answered = (a: Answer): Partial<Turn> => ({ answer: a, foot: footOf(r) });
  switch (i.kind) {
    case 'go': go(i.href); return { ...say(`${i.label} is open.`), go: { label: `Open ${i.label}`, href: i.href } };
    case 'open': { const all = (await r.things()).filter((x) => x.title), hits = best(i.q, all, (x) => x.title), top = hits[0], sure = top && (hits.length === 1 || fits(i.q, top.title) - fits(i.q, hits[1]!.title) > .1); if (top && sure) { go(hrefOf(top)); return { answer: { say: `${top.title} is open.`, used: [usedOf(top, r.clock)] } }; } return hits.length ? answered({ say: `Which “${i.q}”?`, used: hits.slice(0, 6).map((x) => usedOf(x, r.clock)) }) : answered(await find(i.q, r)); }
    case 'undo': { const t = before.findLast((x) => x.offer?.state === 'done'); if (!t) return say('There’s nothing here to undo. Settings has everything that’s changed.', { next: { label: 'Open Changes', href: '/settings/changes' } }); return say(await undoOffer(t.id) ? 'It’s been put back.' : 'That couldn’t be put back.'); }
    case 'fresh': startAfresh(); return {};
    case 'yes': return say(open ? 'Approve it above when it’s right. A plan is only done from its own button.' : 'There’s nothing waiting for a yes.'); case 'no': if (open) { await drop(open.id); return say('It’s been thrown away. Nothing changed.'); } return say('Nothing changed.');
    case 'help': return { answer: HELP }; case 'thanks': return say('You’re welcome.'); case 'sum': return say(i.say); case 'wrong': return say(i.say);
    case 'memory': go('/ask/memory'); return say('What Ask remembers is open.', { next: { label: 'What Ask remembers', href: '/ask/memory' } });
    case 'remember': return keepFact(i.fact);
    case 'forget': { const m = await recall(); if (!i.q) return say('That can’t be undone, so it’s done where you can see what would go.', { next: { label: 'What Ask remembers', href: '/ask/memory' } }); if (m.state !== 'open') return m.state === 'off' ? say(m.why ?? 'That couldn’t be forgotten.') : { ...say('What Ask remembers is locked on this device. Open it with your passkey first.'), unlock: 'open' }; const hit = m.rows.filter((x) => fits(i.q, x.text) > 0); if (!hit.length) return say(`Nothing about “${i.q}” is remembered.`, { next: { label: 'What Ask remembers', href: '/ask/memory' } }); await forget(hit.map((x) => x.id)); return say(`Forgotten: ${hit.map((x) => `“${x.text}”`).join(', ')}.`); }
    case 'pay': { const hit = best(i.q, (await r.things()).filter((x) => x.type === 'money' && !x.data.paid), (x) => x.title); return answered({ say: `InFlite can’t pay anyone. ${hit[0] ? `Once you’ve paid it, say “I’ve paid ${hit[0].title}” and it’s marked off.` : 'It keeps track of what’s due and what’s been paid.'}`, used: hit.slice(0, 3).map((x) => usedOf(x, r.clock)), next: { label: 'Open Money', href: '/money' } }); }
    case 'ask': return answered(await answer(i, r, { typed: asked, facts: await facts() }));
    case 'plan': {
      if (open?.offer && i.parts.length === 1) { const steps = revise(open.offer.steps, i.parts[0]!, r.clock, open.offer.on); if (steps) { if (!steps.length) { await drop(open.id); return say('That was all of it, so the plan’s been thrown away.'); } const next = await offer({ ...open.offer, steps, notes: [] }); patchOffer(open.id, { state: 'gone' }); if (!open.offer.here) void call('plans.dismiss', { params: { id: open.offer.id } }).catch(() => {}); return { offer: next }; } }
      const p = await propose(i, r, { typed: asked, facts: await facts(), id: newId, noMail: me.peek()?.role === 'guest' }); if ('no' in p) return answered(p.no); return { offer: await offer({ title: p.plan.title, steps: p.plan.steps, notes: p.plan.notes, on: p.plan.day, asked }), foot: footOf(r) };
    }
    case 'find': {
      const all = await find(i.q, r); if (!i.question) return answered(all); const about = keywords(i.q), a = { ...all, used: all.used.filter((u) => { const has = flat(`${u.title} ${u.detail ?? ''}`); return about.some((w) => w.length > 3 && has.includes(flat(w))); }).slice(0, 4), next: undefined }; const e = engine.peek() ?? await look();
      if (e?.state === 'on' && a.used.length) { stopping = new AbortController(); patch(id, { busy: 'reading' }); const said = await grounded(asked, a.used, stopping.signal).catch((e: unknown) => { if (r.offline) return ''; throw e; }); if (stopping.signal.aborted) return answered({ ...a, say: 'Stopped. This is what was found.' }); return said ? { answer: { say: said, used: a.used }, foot: 'Put into words on this device, from what’s below. Check anything that matters.', model: true } : answered({ ...a, say: 'What’s here doesn’t answer that, and Ask won’t guess. This is the nearest.' }); }
      return answered(a.used.length ? { ...a, say: `Ask can’t answer that from your records, but ${a.used.length === 1 ? 'this looks' : 'these look'} close.`, ...(e?.state === 'off' ? { next: { label: 'What a model would add', href: '/ask/device' } } : {}) } : { say: 'Nothing here answers that. Ask only knows what’s in your InFlite.', used: [] });
    }
  }
}
/** Keeps a fact, or says what has to be opened first. */
export async function keepFact(fact: string): Promise<Partial<Turn>> { const why = await remember(fact), m = memory.peek(); if (!why) return say(`Remembered: “${fact}”`, { detail: 'Only this device has it, locked with your account key.', next: { label: 'What Ask remembers', href: '/ask/memory' } }); return m?.state === 'locked' || m?.state === 'none' ? { ...say(m.state === 'none' ? 'To keep that private, Ask needs your account key, and there isn’t one yet.' : 'What Ask remembers is locked on this device.'), unlock: fact } : say(why); }

/* ---- plans ---- */
/** Puts a plan forward. InFlite keeps it, so it can be approved from any device; with no connection it waits here. */
export async function offer(o: { title: string; steps: Step[]; notes: string[]; on?: string; asked: string }): Promise<Offer> {
  const base = { title: o.title, steps: o.steps, notes: o.notes, off: [], state: 'open' as const, asked: o.asked, ...(o.on ? { on: o.on } : {}) }; if (online.peek()) try { const { plan } = await call('plans.make', { body: { title: o.title, asked: o.asked, steps: o.steps } }); return { ...base, id: plan.id, here: false }; } catch (e) { if (failed(e).code !== 'offline') throw e; } return { ...base, id: newId('key'), here: true };
}
export async function drop(turn: string): Promise<void> { const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o) return; if (!o.here) try { await call('plans.dismiss', { params: { id: o.id } }); void refresh((_, s) => s === 'core'); } catch (e) { patch(turn, { wrong: failed(e).message }); return; } patchOffer(turn, { state: 'gone' }); }
/** Does a plan made with no connection, a step at a time, through the changes this device keeps until it can send them. */
function doHere(steps: Step[]): Change[] {
  return steps.flatMap((s): Change[] => { const { version: _, ...p } = s.patch ?? { version: 0 }; switch (s.do) { case 'create': return s.item ? [items.make(s.item)] : []; case 'change': return [items.change(s.target!, p as Patch)]; case 'remove': return [items.remove(s.target!)]; case 'move-session': return [items.change(s.target!, { starts: String(s.args!.starts) })]; default: return []; } });
}
export async function doOffer(turn: string): Promise<void> {
  const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o || o.state !== 'open') return; const steps = o.steps.filter((s) => !o.off.includes(s.id)); patchOffer(turn, { state: 'busy' }); patch(turn, { wrong: undefined });
  if (o.here) try { const changes = doHere(steps); await keepDrafts(o.id, steps.filter((s) => s.do === 'draft').map((s) => ({ id: s.id, draft: s.draft }))); patchOffer(turn, { state: 'done', changes, steps }); return; } catch (e) { patchOffer(turn, { state: 'open' }); patch(turn, { wrong: failed(e).message }); return; }
  const plan = await approve(o.id, { steps: o.off.length ? steps.map((s) => s.id) : undefined, quiet: true }); if (plan && plan.results.some((x) => x.ok)) patchOffer(turn, { state: 'done', plan, steps: o.steps.filter((s) => plan.results.some((x) => x.step === s.id && x.ok)) }); else patchOffer(turn, { state: 'open' });
}
export async function undoOffer(turn: string): Promise<boolean> {
  const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o || o.state !== 'done') return false; let ok = true;
  if (o.here) { for (const c of [...o.changes ?? []].reverse()) ok = await items.undo(c) && ok; await binDrafts(o.id, o.steps.filter((s) => s.do === 'draft')); } else ok = !!await undoPlan(o.id, { quiet: true }); if (ok) patchOffer(turn, { state: 'undone' }); return ok;
}
/** A plan that's been put right by hand: a new one takes its place. */
export async function replace(turn: string, steps: Step[]): Promise<void> { const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o) return; try { const next = await offer({ ...o, steps }); if (!o.here) await call('plans.dismiss', { params: { id: o.id } }).catch(() => {}); patch(turn, { offer: next, wrong: undefined }); } catch (e) { patch(turn, { wrong: failed(e).message }); } }
