// One conversation with Ask, and what each thing said to it comes to: somewhere to go, an answer, a plan that waits for a
// yes, or what was found. It lasts while InFlite is open, and is kept on this device by Hive's own history, sealed there.
// What an answer read from someone's records isn't kept, so an old answer can't pass for a current one.
import { effect, signal } from '@preact/signals';
import type { Item } from '@inflite/contract';
import { parted, unmade } from '@inflite/contract/parted.ts';
import { CallFailed } from '@inflite/client';
import { call, failed, items, me, newId, online, refresh, state, type Change, type Patch } from '../../data.ts';
import { approve, binDrafts, keepDrafts, undoPlan } from '../../parts/acts.tsx';
import { hrefOf } from '../../parts/kinds.ts';
import { isShut, shutting } from '../../native/locks.ts';
import { mayMail } from '../../parts/mail-access.ts';
import { NO_MAIL } from '../../parts/no-mail.ts';
import { nowHere } from '../../parts/now.ts';
import { go } from '../../router.ts';
import { answer, find } from './answers.ts';
import { apple, canWrite, engine, grounded, look, thinker } from './engine.ts';
import { helpers, hive, type Kept, type Threads } from './hive.ts';
import { settle } from './invest.ts';
import { facts, forget, memory, recall, remember } from './memory.ts';
import { binAgain, putBack } from './back.ts';
import { caughtUp, followed, gone, leaveOut } from './leave-out.ts';
import { near } from './near.ts';
import { ownLines } from './own.ts';
import { smallSaid } from './small.ts';
import { nameFor, propose, revised } from './planner.ts';
import { best, fits, flat, owes, usedOf, type Answer, type Plan, type Step } from './records.ts';
import { reads, type Reads } from './reads.ts';
import { careFor } from './mind/coach-care.ts';
import { versioned } from './mind/step-from.ts';
import { keywords, orInvested, understand, type Intent, type Part } from './read.ts';
import { FEELS, toRead, unsure, worded } from './think.ts';
import { readFor, thought } from './thought.ts';

export interface Offer { /** its plan in InFlite, or a name of its own when it was made with no connection */ id: string; /** what InFlite marked that plan with */ mark?: string; here: boolean; title: string; steps: Step[]; notes: string[]; /** when it was asked for */ made: number; on?: string; off: string[]; state: 'open' | 'busy' | 'done' | 'undone' | 'gone'; asked: string; plan?: Plan; changes?: Change[]; /** the things it changes, as it was written from them */ from?: Item[] }
export interface Turn { id: string; asked: string; at: number; busy?: 'looking' | 'reading' | 'thinking'; answer?: Answer; /** what it rests on */ foot?: string; go?: { label: string; href: string }; offer?: Offer; unlock?: string; model?: boolean; /** changes a model offered, in words that would ask for them */ suggests?: string[]; wrong?: string; /** kept without its answer: it's from an earlier day */ before?: boolean }
export interface Talk { id: string; title?: string; created: number; turns: Turn[] }
const fresh = (): Talk => ({ id: crypto.randomUUID(), created: Date.now(), turns: [] });
export const talk = signal<Talk>(fresh());
let last: Intent | undefined, stopping: AbortController | null = null;
effect(() => { if (state.value === 'out') { stopping?.abort(); talk.value = fresh(); last = undefined; past.value = null; } });
/** What's been answered from records goes as anything's locked on this iPhone: their own words stay, as they would from an earlier day. What the mind has put forward is its own to keep (mind/store.ts). */
shutting.add(() => { stopping?.abort(); last = undefined; const t = talk.peek(); if (t.turns.some((x) => x.answer || x.offer || x.busy)) talk.value = { ...t, turns: t.turns.map(({ id, asked, at, before, offer }): Turn => ({ id, asked, at, before: true, ...(before && offer ? { offer } : {}) })) }; });
export const startAfresh = () => { stopping?.abort(); talk.value = fresh(); last = undefined; };
export const patch = (id: string, p: Partial<Turn>) => { const t = talk.peek(); if (t.turns.some((x) => x.id === id)) talk.value = { ...t, turns: t.turns.map((x) => x.id === id ? { ...x, ...p } : x) }; };
export const patchOffer = (id: string, p: Partial<Offer>) => { const o = talk.peek().turns.find((x) => x.id === id)?.offer; if (o) patch(id, { offer: { ...o, ...p } }); };

/* ---- kept on this device ---- */
export const threads = async (): Promise<Threads | null> => { const who = me.peek()?.account, h = who && await hive('history'); return h ? h.localHistory(who, () => me.peek()?.account === who) : null; };
/** An answer that came from someone's records is kept as its question, and so is one that asks which of them is meant. What was said without them is kept whole. */
export const keptOf = (t: Turn): Kept | null => t.before ? { prompt: t.asked, app: 'records', at: t.at } : t.busy ? null : t.offer || t.model || t.answer?.used.length || t.answer?.choices || !t.answer ? { prompt: t.asked, app: t.offer ? 'plan' : 'records', at: t.at } : { prompt: t.asked, answer: t.answer.say, at: t.at };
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
/** The one thing said to Ask that's kept anywhere else, said wherever it says that the rest isn't. */
export const PLANS_KEPT = 'A plan is kept by InFlite as well. What you asked for goes from it once it’s done.';
export const HELP: Answer = { say: 'Ask finds things, answers from your own records, and turns a request into a plan you approve. Try “what should I do today”, “plan my week”, or “remind me to call Nan at four”.', detail: `It works on this device. What you type stays here, except the words it searches for. ${PLANS_KEPT}`, used: [] };
/** `its`: Ask's mind asks it, by that name, when no model could (./mind/mind.ts). It shows what comes of it on its own page, and only the question's kept. */
export async function ask(text: string, its?: string): Promise<void> {
  const asked = text.trim().slice(0, 2000); if (!asked) return; const id = its ?? newId('key'), at = Date.now(), before = talk.peek().turns.filter((t) => t.id !== id); talk.value = { ...talk.peek(), turns: [...before, { id, asked, at, busy: 'looking', ...(its ? { before: true } : {}) }] };
  try { patch(id, { busy: undefined, ...await reply(id, asked, before) }); } catch (e) { patch(id, { busy: undefined, wrong: failed(e).message }); } void save();
}
export async function again(id: string): Promise<void> { const t = talk.peek().turns.find((x) => x.id === id); if (!t) return; patch(id, { busy: 'looking', wrong: undefined, answer: undefined, before: undefined, offer: undefined, unlock: undefined, suggests: undefined, model: undefined, foot: undefined }); try { patch(id, { busy: undefined, ...await reply(id, t.asked, talk.peek().turns.filter((x) => x.id !== id)) }); } catch (e) { patch(id, { busy: undefined, wrong: failed(e).message }); } void save(); }
export const stop = () => stopping?.abort();
const footOf = (r: Reads) => [r.offline ? 'From what this device has kept. You’re offline.' : '', ...r.short].filter(Boolean).join(' ') || undefined;

/** Rules first, as they're quick and sure. What they aren't sure of goes to Apple's model, where there is one, and if nothing good comes of that their own answer stands. */
async function reply(id: string, asked: string, before: Turn[]): Promise<Partial<Turn>> {
  // (somebody who should get help now is told so before anything else is thought of, with a model here or without one)
  const care = careFor(asked, before.map((t) => t.asked)); if (care && !care.other) return say(care.say); const got = await thinkOf(id, asked, before); return care ? { ...got, foot: [care.say, got.foot].filter(Boolean).join(' ') } : got;
}
async function thinkOf(id: string, asked: string, before: Turn[]): Promise<Partial<Turn>> {
  const m = await thinker(), was = last; if (!m) return byRules(id, asked, before); const r = reads(), i = understand(asked, r.clock, { was, hive: await helpers() }), mine = stopping = new AbortController(), { signal } = mine, on = (busy: Turn['busy']) => { if (!signal.aborted) patch(id, { busy }); }, stopped = (): Partial<Turn> => say('Stopped.');
  const offered = before.at(-1)?.suggests; if (i.kind === 'yes' && offered?.length && !before.some((t) => t.offer?.state === 'open')) { const parts = offered.flatMap((l) => { const p = understand(l, r.clock); return p.kind === 'plan' ? p.parts : []; }); return byRules(id, offered.join(', then '), before, { kind: 'plan', parts }); }
  if (toRead(asked)) { on('reading'); const read = await readFor(m, asked, r, signal); if (signal.aborted) return stopped(); if (read) return read; on('looking'); }
  const sure = !unsure(i, asked), first = sure ? await byRules(id, asked, before, sure && i.kind === 'plan' ? await better(i, m, signal, on) : undefined) : null; if (first && !first.answer?.none) return first; if (signal.aborted) return stopped();
  on('thinking'); const words = i.kind === 'find' ? i.q : asked, found = i.kind === 'find' ? (await find(words, r).catch(() => null))?.used.slice(0, 4) ?? [] : [], got = await thought({ m, asked, before, r, known: await facts(), found, signal,
    again: async (w, next) => { const out = await byRules(id, w, before, next.kind === 'plan' ? await better(next, m, signal, on) : next, true); return out.offer || out.go || out.answer && !out.answer.none && (next.kind !== 'find' || out.answer.used.length) ? out : null; },
    put: (parts, w) => byRules(id, w, before, { kind: 'plan', parts: parts as [Part, ...Part[]] }, true).catch(() => null) });
  if (signal.aborted) return stopped(); if (got) return got; last = was; if (first) return first;
  // (what was found word for word in something they said isn't an answer to it)
  if (i.kind === 'find' && !i.question || i.kind === 'plan' && FEELS.test(asked)) { const choices = await near(asked, r, { hive: await helpers(), anyway: true }); return say('Ask couldn’t find a good answer to that. Try putting it another way.', choices ? { choices } : {}); }
  return byRules(id, asked, before);
}
/** A message is put as they'd write it, unless they gave the very words. */
async function better(i: Extract<Intent, { kind: 'plan' }>, m: NonNullable<Awaited<ReturnType<typeof thinker>>>, signal: AbortSignal, on: (busy: Turn['busy']) => void): Promise<Intent> { const parts: Part[] = []; for (const p of i.parts) { if (p.do === 'message' && p.text && !/["“”]/.test(p.text)) { on('thinking'); parts.push({ ...p, text: await worded(m, p.text, signal) }); } else parts.push(p); } on('looking'); return { ...i, parts }; }
/** `as` is what it's already been taken to mean; `heard`, that it isn't quite what was typed, so nothing's offered in place of an answer. */
async function byRules(id: string, asked: string, before: Turn[], as?: Intent, heard = false): Promise<Partial<Turn>> {
  const r = reads(), hived = await helpers(), i = await settle(as ?? understand(asked, r.clock, { was: last, hive: hived }), orInvested(asked, r.clock, last), r), open = before.findLast((t) => t.offer?.state === 'open'); if (i.kind !== 'yes' && i.kind !== 'no') last = i;
  const answered = (a: Answer): Partial<Turn> => ({ answer: a, foot: footOf(r) });
  /** Nothing answers it, so what's nearest is offered beside saying so. */
  const nearest = async (a: Answer, anyway = true): Promise<Partial<Turn>> => { if (heard || a.used.length || a.choices) return answered(a); const choices = await near(asked, r, { hive: hived, anyway }); return answered(choices ? { ...a, choices, detail: a.detail ?? 'These are the nearest things Ask can do.' } : a); };
  // (Mail isn't there to open, or to be asked about, for whoever hasn't got it)
  if ((i.kind === 'go' && /^\/mail(?:\/|$)/.test(i.href) || i.kind === 'ask' && (i.about === 'mail' || i.about === 'write')) && !await mayMail()) { if (me.peek()?.role !== 'guest' && isShut('mail')) throw new CallFailed('cannot', 'Mail is locked.'); return say(me.peek()?.role === 'guest' ? 'Mail is for members, so there’s none here to open.' : NO_MAIL); }
  switch (i.kind) {
    case 'go': go(i.href); return { ...say(i.say ?? `${i.label} is open.`), go: { label: `Open ${i.label}`, href: i.href } };
    case 'open': { const all = (await r.things()).filter((x) => x.title), hits = best(i.q, all, (x) => x.title), top = hits[0], sure = top && (hits.length === 1 || fits(i.q, top.title) - fits(i.q, hits[1]!.title) > .1); if (top && sure) { go(hrefOf(top)); return { answer: { say: `${top.title} is open.`, used: [usedOf(top, r.clock)] } }; } return hits.length ? answered({ say: `Which “${i.q}”?`, used: hits.slice(0, 6).map((x) => usedOf(x, r.clock)) }) : answered(await find(i.q, r)); }
    case 'undo': { const t = before.findLast((x) => x.offer?.state === 'done'); if (!t) return say('There’s nothing here to undo. Settings has everything that’s changed.', { next: { label: 'Open Changes', href: '/settings/changes' } }); const back = t.offer!.steps.some((s) => s.do === 'restore'); return say(await undoOffer(t.id) ? back ? 'It’s been undone.' : 'It’s been put back.' : back ? 'That couldn’t all be undone.' : 'That couldn’t be put back.'); }
    case 'fresh': startAfresh(); return {};
    case 'yes': return say(open ? 'Approve it above when it’s right. A plan is only done from its own button.' : 'There’s nothing waiting for a yes.'); case 'no': if (open) { await drop(open.id); return say('It’s been thrown away. Nothing changed.'); } return say('Nothing changed.');
    case 'help': return { answer: HELP }; case 'small': { const said = smallSaid(i.of, r.clock, me.peek()?.name); if (i.of === 'bye' || i.of === 'sorry' || i.of === 'well') return say(said); const own = await ownLines(r, hived).catch(() => []); return say(said, { choices: [...own.slice(0, 2).map((o) => ({ label: o.line, as: o.as })), { label: 'What should I do today?', as: 'What should I do today?' }, ...(i.of === 'who' ? [{ label: 'What can you do?', as: 'What can you do?' }] : [])] }); } case 'thanks': return say('You’re welcome.'); case 'sum': return say(i.say); case 'wrong': return say(i.say);
    case 'memory': go('/ask/memory'); return say('What Ask remembers is open.', { next: { label: 'What Ask remembers', href: '/ask/memory' } });
    case 'remember': return keepFact(i.fact);
    case 'forget': { const m = await recall(); if (!i.q) return say('That can’t be undone, so it’s done where you can see what would go.', { next: { label: 'What Ask remembers', href: '/ask/memory' } }); if (m.state !== 'open') return m.state === 'off' ? say(m.why ?? 'That couldn’t be forgotten.') : { ...say('What Ask remembers is locked on this device. Open it with your passkey first.'), unlock: 'open' }; const hit = m.rows.filter((x) => fits(i.q, x.text) > 0); if (!hit.length) return say(`Nothing about “${i.q}” is remembered.`, { next: { label: 'What Ask remembers', href: '/ask/memory' } }); await forget(hit.map((x) => x.id)); return say(`Forgotten: ${hit.map((x) => `“${x.text}”`).join(', ')}.`); }
    case 'pay': { const hit = best(i.q, (await r.things()).filter((x) => x.type === 'money' && owes(x) && !x.data.paid), (x) => x.title); return answered({ say: `InFlite can’t pay anyone. ${hit[0] ? `Once you’ve paid it, say “I’ve paid ${hit[0].title}” and it’s marked off.` : 'It keeps track of what’s due and what’s been paid.'}`, used: hit.slice(0, 3).map((x) => usedOf(x, r.clock)), next: { label: 'Open Money', href: '/money' } }); }
    case 'ask': { const a = await answer(i, r, { typed: asked, facts: await facts() }); return a.none ? nearest(a) : answered(a); }
    case 'plan': {
      if (open?.offer && i.parts.length === 1) { const now = revised(open.offer, i.parts[0]!, r.clock); if (now) { if (now.steps.length === now.off.length) { await drop(open.id); return say('That was all of it, so the plan’s been thrown away.'); } const next = await offer({ ...open.offer, ...await without(open.offer, now.steps), off: now.off }); patchOffer(open.id, { state: 'gone' }); if (!open.offer.here) void call('plans.dismiss', { params: { id: open.offer.id } }).catch(() => {}); return { offer: next }; } }
      const p = await propose(i, r, { typed: asked, facts: await facts(), id: newId, ...(await mayMail() ? {} : { noMail: me.peek()?.role === 'guest' ? 'guest' as const : isShut('mail') ? 'locked' as const : 'off' as const }) }); if ('no' in p) return p.no.none ? nearest(p.no) : answered(p.no); const about = new Set(p.plan.steps.map((s) => s.target)); return { offer: await offer({ title: p.plan.title, steps: p.plan.steps, notes: p.plan.notes, on: p.plan.day, asked, from: (await r.things()).filter((x) => about.has(x.id)) }), foot: footOf(r) };
    }
    case 'find': {
      const all = await find(i.q, r); if (!i.question) return nearest(all, false); const about = keywords(i.q), a = { ...all, used: all.used.filter((u) => { const has = flat(`${u.title} ${u.detail ?? ''}`); return about.some((w) => w.length > 3 && has.includes(flat(w))); }).slice(0, 4), next: undefined }; const e = engine.peek() ?? await look();
      if (canWrite() && a.used.length) { stopping = new AbortController(); patch(id, { busy: 'reading' }); const said = await grounded(asked, a.used, stopping.signal).catch((e: unknown) => { if (r.offline) return ''; throw e; }); if (stopping.signal.aborted) return answered({ ...a, say: 'Stopped. This is what was found.' }); if (said !== null) return said ? { answer: { say: said, used: a.used }, foot: apple.peek() ? footOf(r) : 'Put into words on this device, from what’s below. Check anything that matters.', model: true } : answered({ ...a, say: 'What’s here doesn’t answer that, and Ask won’t guess. This is the nearest.' }); }
      if (!a.used.length) return nearest({ say: 'Nothing here answers that. Ask only knows what’s in your InFlite.', used: [], lost: true });
      return answered({ ...a, say: `Ask can’t answer that from your records, but ${a.used.length === 1 ? 'this looks' : 'these look'} close.`, ...(e?.state === 'off' && !canWrite() ? { next: { label: 'What a model would add', href: '/ask/device' } } : {}) });
    }
  }
}
/** Keeps a fact, or says what has to be opened first. */
export async function keepFact(fact: string): Promise<Partial<Turn>> { const why = await remember(fact), m = memory.peek(); if (!why) return say(`Remembered: “${fact}”`, { detail: 'Only this device has it, locked with your account key.', next: { label: 'What Ask remembers', href: '/ask/memory' } }); return m?.state === 'locked' || m?.state === 'none' ? { ...say(m.state === 'none' ? 'To keep that private, Ask needs your account key, and there isn’t one yet.' : 'What Ask remembers is locked on this device.'), unlock: fact } : say(why); }

/* ---- plans ---- */
const LATE = 'The time for part of this has gone. Change that part, or leave it out.';
const CHANGED = 'Something in it has changed since this was suggested. Ask again.', ALREADY = 'That’s how it is already, so there’s nothing to do.', UNSURE = 'InFlite couldn’t be reached, so it may or may not have been done. Look at your day before you try again.';
/** Puts a plan forward. InFlite keeps it, so it can be approved from any device; with no connection it waits here. */
export async function offer(o: { title: string; steps: Step[]; notes: string[]; on?: string; asked: string; off?: string[]; from?: Item[]; made?: number }): Promise<Offer> {
  const base = { title: o.title, steps: o.steps, notes: o.notes, made: o.made ?? Date.now(), off: (o.off ?? []).filter((id) => o.steps.some((s) => s.id === id)), state: 'open' as const, asked: o.asked, ...(o.on ? { on: o.on } : {}), ...(o.from ? { from: o.from } : {}) }; if (online.peek() && !o.steps.some((s) => s.do === 'restore')) try { const { plan } = await call('plans.make', { body: { title: o.title, asked: o.asked, steps: o.steps as Plan['steps'] } }); return { ...base, id: plan.id, ...(plan.mark ? { mark: plan.mark } : {}), here: false }; } catch (e) { if (failed(e).code !== 'offline') throw e; } return { ...base, id: newId('key'), here: true };
}
export async function drop(turn: string): Promise<void> { const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o) return; if (!o.here) try { await call('plans.dismiss', { params: { id: o.id } }); void refresh((_, s) => s === 'core'); } catch (e) { patch(turn, { wrong: failed(e).message }); return; } patchOffer(turn, { state: 'gone' }); }
/** What's left of a plan once parts are left out of it. `keep` are those still in, with whatever's been put right in them. */
export async function without(o: Pick<Offer, 'steps' | 'here' | 'from'>, keep: Step[]): Promise<{ steps: Step[]; notes: string[] }> {
  const off = o.steps.filter((s) => !keep.some((k) => k.id === s.id)).map((s) => s.id), r = await leaveOut(o.steps, off, async (id) => o.here ? o.from?.find((x) => x.id === id) : (await call('items.get', { params: { id } })).item, keep);
  if (!r) throw new CallFailed('cannot', CHANGED); if (!r.steps.length) throw new CallFailed('cannot', 'What’s left only follows on from what you left out, so there’d be nothing to do.');
  const lost = unmade(o.steps, off); return { steps: r.steps.map((s) => parted(s, lost)), notes: r.gone.map((s) => `“${s.say.replace(/\.$/, '')}” has gone too, as it follows on from what you left out.`) };
}
/** Does a plan made with no connection, already put together with things as they are now, a step at a time, through the changes this device keeps until it can send them. */
function doHere(steps: Step[]): Change[] {
  return steps.flatMap((s): Change[] => { const { version: _, ...p } = s.patch ?? { version: 0 }; switch (s.do) { case 'create': return s.item ? [items.make(s.item)] : []; case 'change': return [items.change(s.target!, p as Patch)]; case 'remove': return [items.remove(s.target!)]; case 'move-session': return [items.change(s.target!, { starts: String(s.args!.starts) })]; default: return []; } });
}
export async function doOffer(turn: string): Promise<void> {
  let o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o || o.state !== 'open') return; let steps = o.steps.filter((s) => !o!.off.includes(s.id)).map((s) => parted(s, unmade(o!.steps, o!.off))); if (steps.some((s) => gone(s, o!.made, nowHere()))) { patch(turn, { wrong: LATE }); return; } patchOffer(turn, { state: 'busy' }); patch(turn, { wrong: undefined });
  // (what follows on from a part that's switched off is written again without it. If that part says nothing by itself, they see the plan first)
  if (followed(o.steps, o.off).length) try {
    const left = await without(o, steps), was = o; o = o.here ? { ...o, ...left, off: [] } : await offer({ ...o, ...left }); if (!was.here) await call('plans.dismiss', { params: { id: was.id } }).catch(() => {});
    steps = o.steps; patch(turn, { offer: { ...o, state: left.notes.length ? 'open' : 'busy' } }); if (left.notes.length) return;
  } catch (e) { patchOffer(turn, { state: 'open' }); patch(turn, { wrong: failed(e).message }); return; }
  if (o.here) try { const now = new Map((await items.all()).map((x) => [x.id, x])), left = caughtUp(steps, o.from ?? [], (id) => now.get(id)); if (!left) throw new CallFailed('cannot', CHANGED); if (!left.length) throw new CallFailed('cannot', ALREADY); steps = left;
    // (from the Bin first, as that needs InFlite itself: with none of it back, nothing else is done either. If somebody else has put all of it back, that part is done)
    const backs = steps.filter((s) => s.do === 'restore'), back = backs.length ? await putBack(backs) : null; if (back) { if (!back.done.length && back.left.length) throw new CallFailed('cannot', [...back.left, ...back.was].join(' ')); steps = steps.flatMap((s) => s.do === 'restore' ? back.done.filter((x) => x.id === s.id) : [s]); if (back.left.length) patch(turn, { wrong: back.left.join(' ') }); if (back.was.length) patch(turn, { foot: back.was.join(' ') }); if (!steps.length) { patchOffer(turn, { state: 'gone' }); return; } }
    const changes = doHere(steps); await keepDrafts(o.id, steps.filter((s) => s.do === 'draft').map((s) => ({ id: s.id, draft: s.draft }))); patchOffer(turn, { state: 'done', changes, steps }); return; } catch (e) { patchOffer(turn, { state: 'open' }); patch(turn, { wrong: failed(e).message }); return; }
  const plan = await approve(o.id, { steps: o.off.length ? steps.map((s) => s.id) : undefined, mark: o.mark, quiet: true }); if (plan && plan.results.some((x) => x.ok)) patchOffer(turn, { state: 'done', plan, steps: o.steps.filter((s) => plan.results.some((x) => x.step === s.id && x.ok)) }); else patchOffer(turn, { state: 'open' });
}
/** Being put back now: a second press while it is, is the same one. */
const puttingBack = new Map<string, Promise<boolean>>();
export function undoOffer(turn: string): Promise<boolean> { const now = puttingBack.get(turn) ?? putBackOffer(turn).finally(() => puttingBack.delete(turn)); puttingBack.set(turn, now); return now; }
async function putBackOffer(turn: string): Promise<boolean> {
  const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o || o.state !== 'done') return false; let ok = true;
  if (o.here) { const back = o.steps.filter((s) => s.do === 'restore'); if (back.length) { const left = await binAgain(back); patch(turn, { wrong: left.join(' ') || undefined }); if (left.length) return false; } for (const c of [...o.changes ?? []].reverse()) ok = await items.undo(c) && ok; await binDrafts(o.id, o.steps.filter((s) => s.do === 'draft')); } else ok = !!await undoPlan(o.id, { quiet: true }); if (ok) patchOffer(turn, { state: 'undone' }); return ok;
}
/* ---- Ask's mind (./mind/mind.ts) ---- */
/** Puts back a plan that was kept before InFlite was shut, when there's no more of it here than its name (./mind/talk-keep.ts). */
export const undonePlan = async (plan: string): Promise<boolean> => !!await undoPlan(plan, { quiet: true });
/** What it was asked, for what's kept on this device. What it answered comes from their records, so that never is. */
export function noted(id: string, asked: string): void { if (!asked || talk.peek().turns.some((t) => t.id === id)) return; const t = talk.peek(); talk.value = { ...t, turns: [...t.turns, { id, asked, at: Date.now(), model: true, before: true }] }; void save(); }
/** Whether InFlite did a plan that no answer came back about: it may have, and only the answer been lost. Null: that can't be asked just now either. */
async function cameOf(o: Offer): Promise<Plan | 'no' | null> { if (o.here) return 'no'; try { const plan = (await call('plans.list', {})).plans.find((p) => p.id === o.id); return plan && plan.state !== 'undone' && plan.results.some((x) => x.ok) ? plan : 'no'; } catch { return null; } }
/** `undone`: it was done and put back, so what it made is in the Bin by its own name. `rest`: some of it was done, and couldn't be put back. */
export type Done = { plan?: string; undo: () => Promise<boolean> } | { wrong: string; undone?: true; rest?: { plan?: string; undo: () => Promise<boolean> } };
/** Does what it put forward, once that's been kept: a plan like any other, so InFlite checks it, writes it down and can put it back. All of it, or none.
 *  `made`: when it was put forward, and `from`: what it was written from. It's called by what it does, as every plan is, and never by a model's words for it. */
export async function doNow(id: string, o: { steps: Step[]; notes: string[]; on?: string; asked: string; made?: number; from?: Item[] }): Promise<Done> {
  const its = () => talk.peek().turns.find((t) => t.id === id), back = (t: Turn) => { if (!its()) talk.value = { ...talk.peek(), turns: [...talk.peek().turns, t] }; }; back({ id, asked: o.asked, at: Date.now(), model: true, before: true });
  /** InFlite's own word for what became of it. True: it was done. */
  const known = async (x: Offer): Promise<boolean | null> => { const plan = await cameOf(x); if (!plan) return null; if (plan === 'no') return false; patchOffer(id, { state: 'done', plan, steps: x.steps.filter((s) => plan.results.some((r) => r.step === s.id && r.ok)) }); return true; };
  try {
    const was = its()?.offer, from = o.from ?? was?.from; let sure: boolean | null = false; if (was?.state === 'open' && lost.has(was.id)) { sure = await known(was); if (sure === null) return { wrong: UNSURE }; lost.delete(was.id); }
    if (!sure && !(was?.state === 'open' && was.steps === o.steps)) {
      // (looked at before there's any plan of it: one that's too late, or is of something that isn't as it was, was never asked for)
      const made = o.made ?? Date.now(), clock = nowHere(); if (o.steps.some((s) => gone(s, made, clock))) return { wrong: LATE }; const all = new Map((await items.all()).map((x) => [x.id, x])), get = (x: string) => all.get(x), now = from ? caughtUp(o.steps, from, get) : o.steps; if (!now) return { wrong: CHANGED }; if (!now.length && o.steps.length) return { wrong: ALREADY };
      // (what was looked at just now is what's changed or goes, and nothing newer: InFlite refuses one that says another version)
      if (was?.state === 'open') await drop(id); const about = new Set(o.steps.map((s) => s.target)), steps = from ? versioned(now, get, true) : now, next = await offer({ ...o, steps, title: nameFor(steps, o.on, clock), made, from: from ?? [...all.values()].filter((x) => about.has(x.id)) }); patch(id, { offer: next, wrong: undefined });
    }
    const asked = its()!.offer!.steps; if (!sure) await doOffer(id); if (its()?.offer?.state === 'open' && !its()!.wrong) { const open = its()!.offer!; if (await known(open) === null) { lost.add(open.id); return { wrong: UNSURE }; } }
    const done = its(), now = done?.offer; if (!done || now?.state !== 'done') { const wrong = done?.wrong; if (now?.state === 'open') await drop(id); return { wrong: wrong ?? 'That couldn’t be done just now, so nothing’s changed. Try again.' }; }
    // (asked for long after, when what was said has been cleared away, it can still be put back)
    const undo = () => { back(done); return undoOffer(id); }, plan = now.here ? {} : { plan: now.id }, left = now.here ? [] : asked.filter((s) => !now.steps.some((x) => x.id === s.id)), what = left.length ? `“${left[0]!.say.replace(/\.$/, '')}” couldn’t be done` : ''; if (what) return await undo() ? { wrong: `${what}, so none of it was.`, undone: true } : { wrong: `${what}. The rest was, and it’s in Changes.`, rest: { ...plan, undo } };
    return { ...plan, undo };
  } catch (e) { return { wrong: failed(e).message }; }
}
/** Plans nobody could say came to anything, by their ids: they're looked up before they're done again. */
const lost = new Set<string>();
/** A plan that's been put right by hand: a new one takes its place. */
export async function replace(turn: string, steps: Step[]): Promise<void> { const o = talk.peek().turns.find((t) => t.id === turn)?.offer; if (!o) return; try { const next = await offer({ ...o, ...await without(o, steps), off: [] }); if (!o.here) await call('plans.dismiss', { params: { id: o.id } }).catch(() => {}); patch(turn, { offer: next, wrong: undefined }); } catch (e) { patch(turn, { wrong: failed(e).message }); } }
