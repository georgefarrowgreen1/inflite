// Ask's mind: what somebody asks goes to the model on their phone, with InFlite's own look-ups, and what comes back is shown here as it's
// found and as it's written. Whatever it would change waits for them. Keeping it goes the way every plan of Ask's does, so that it's
// checked, written down and can be put back; dropping it changes nothing. Where there's no model, or it fails, Ask's own rules answer.
import { load } from '../../../load.ts';
import type { Records } from '../records.ts';
import { cutTo, theBrain } from './brain.ts';
import { isOurs, retold } from './change.ts';
import { MEMORY, remembering } from './looks-own.ts';
import { readerOver } from './reading.ts';
import { cutShort, replyOfTurn } from './reply.ts';
import { careBlock, careFor } from './coach-care.ts';
import { at, mine as its, minded, patch, put, trim, waitingIn, whenOut } from './store.ts';
import { helped, same, think } from './thinking.ts';
import type { Brain, Change, Ctx, Minded, Read, Reply, Run, Turned } from './types.ts';
import { waitingSaid } from './words.ts';

export { minded }; export { mine } from './store.ts';
/** What the trial puts in place of everything that's really theirs: with it nothing's read from InFlite, put on the page, or kept. */
export interface Tried { r: Records; brain: Brain; read: Read; known: string[]; before?: Minded[]; change?: Change; seen?: Ctx['seen']; signal?: AbortSignal; live?: Run['live']; looking?: Run['looking'] }
export interface Asking { on: string; pic?: string; /** the words read off that picture */ words?: string; trial?: Tried }

/** What's put forward so far goes with it, so that stopping it doesn't leave a change on the page with no way to keep it. */
interface Going { id: string; stop: AbortController; change?: Change }
let going: Going | null = null;
const data = () => load.quietly(() => import('../../../data.ts')), talking = () => load.quietly(() => import('../talk.ts')), why = async (e: unknown): Promise<string> => { try { return (await data()).failed(e).message; } catch { return 'That couldn’t be done just now. Try again.'; } };
/** Signed out, there's nothing left of it, and nothing that's still being thought about. */
whenOut(() => { going?.stop.abort(); going = null; });
/** What's been said so far, as the model has it. */
export const turnsOf = (all: readonly Minded[]): Turned[] => all.filter((m) => m.reply && m.state !== 'wrong').slice(-5).map((m, i, us) => ({ asked: m.asked || '(a picture)', said: cutTo([m.reply!.title, m.reply!.figure, m.reply!.says, ...m.reply!.blocks.flatMap((b) => b.b === 'words' ? [b.text] : b.b === 'list' ? [b.items.join(', ')] : b.b === 'finds' ? b.items.map((f) => [f.title, f.detail].filter(Boolean).join(': ')) : [])].filter(Boolean).map((x) => String(x).replace(/[.\s]+$/, '')).join('. '), 640), ...(m.change ? { change: waitingSaid(m.change).join('; ') } : {}), ...(m.facts?.length && i >= us.length - 2 ? { facts: m.facts } : {}) }));
const blank = (id: string, asked: string, o: Asking): Minded => ({ id, asked, on: o.on, at: Date.now(), state: 'look', busy: o.pic ? 'Looking at your picture' : 'Thinking', finds: [], ...(o.pic ? { pic: o.pic } : {}) });

/** Asks it. What's given back is what's on the page once it's finished. It never throws. */
export async function mind(text: string, o: Asking): Promise<Minded> {
  const asked = text.trim().slice(0, 2000), id = crypto.randomUUID(), first = blank(id, asked, o); if (o.trial) return tried(first, o.trial);
  stopMind(); const stop = new AbortController(), mine: Going = going = { id, stop }, { signal } = stop, on = () => !signal.aborted && !!at(id), was = minded.peek().filter(its); put(first); trim();
  try {
    // (whatever else they've asked for, and whether or not there's a model here)
    const care = careFor(asked, was.slice(-5).map((m) => m.asked)); if (care && !care.other) { patch(id, { state: 'made', busy: undefined, reply: helped(careBlock(care.say)) }); return at(id)!; }
    if (await atOnce(asked, id, was)) return at(id) ?? first; const seen = o.pic ? { words: o.words ?? '', pic: o.pic } : undefined, [brain, { reads }, { facts }, from] = await Promise.all([theBrain(), load.quietly(() => import('../reads.ts')), load.quietly(() => import('../memory.ts')), data()]);
    if (!on()) return ended(id); if (!brain) { if (o.pic && !asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'That picture can’t be read just now. Say what it’s about, and it can be put in by hand.' }); return at(id) ?? first; } return await plainly(id, asked, signal); }
    const r = reads(), known = await facts(), read = readerOver(from, signal), wait = waitingIn(was.filter((m) => !m.first || m.reply).slice(-2));
    const got = await think({ asked, on: o.on, r, brain, read, known, before: turnsOf(was), ...(wait ? { change: wait.change } : {}), ...(seen ? { seen } : {}), signal, live: (reply, change) => { if (!on()) return; if (change) mine.change = change; patch(id, { reply, busy: undefined }); }, found: (finds, busy, picture) => { if (on()) patch(id, { finds, busy: busy ?? at(id)?.busy, ...(picture ? { picture } : {}) }); } }).catch(() => null);
    if (!on()) return ended(id, mine.change); if (!got?.reply) return await plainly(id, asked, signal); (await talking()).noted(id, asked);
    // (what was waiting is in the new one now, and is only kept from there)
    if (got.change && wait) letGo(wait.id); const { reply, finds, picture, change, day, facts: from_ } = got, short = [...r.short].join(' '); patch(id, { state: 'made', busy: undefined, finds, reply: short ? { ...reply, blocks: [...reply.blocks, { id: 'short', b: 'words', text: short, quiet: true }] } : reply, picture, ...(change ? { change } : {}), ...(day ? { day } : {}), ...(from_ ? { facts: from_ } : {}) }); return at(id)!;
  } catch (e) { if (on()) patch(id, { state: 'wrong', busy: undefined, reply: undefined, wrong: await why(e) }); return at(id) ?? { ...first, state: 'wrong' }; } finally { if (going === mine) going = null; }
}
/** The same road, for the trial: everything it reads, and the model, are what it was given. */
async function tried(m: Minded, t: Tried): Promise<Minded> {
  const got = await think({ asked: m.asked, on: m.on, r: t.r, brain: t.brain, read: t.read, known: t.known, before: turnsOf(t.before ?? []), ...(t.change ? { change: t.change } : {}), ...(t.seen ? { seen: t.seen, blind: true as const } : {}), signal: t.signal ?? new AbortController().signal, ...(t.live ? { raw: t.live } : {}), ...(t.looking ? { looking: t.looking } : {}) }).catch((e: Error) => { void e; return null; }); const { busy: _, ...rest } = m;
  return got?.reply ? { ...rest, state: 'made', finds: got.finds, reply: got.reply, ...(got.picture ? { picture: got.picture } : {}), ...(got.change ? { change: got.change } : {}), ...(got.day ? { day: got.day } : {}), ...(got.facts ? { facts: got.facts } : {}) } : { ...rest, state: 'wrong', finds: got?.finds ?? [], wrong: got?.stopped ? 'Stopped.' : 'Nothing good came of that.' };
}
/** Stopped part of the way: as much as was written stays, if there's an answer in it, and otherwise there's nothing to show. What it had put forward is there to be kept or put away, as it was shown. */
function ended(id: string, change?: Change): Minded {
  const m = at(id); if (!m) return { id, asked: '', on: '', at: Date.now(), state: 'wrong', finds: [], wrong: 'Stopped.' }; if (m.state !== 'look') return m; const said = m.reply && !m.reply.begun && (m.reply.title || m.reply.figure) ? m.reply : undefined, own = change && m.reply ? change : undefined, title = said?.title || said?.figure || own?.steps[0]?.say.replace(/\.$/, '') || own?.acts?.[0]?.say;
  const now: Minded = { ...m, busy: undefined, finds: m.finds.filter((f) => !f.going), ...(m.reply && title ? { state: 'made', reply: cutShort({ ...m.reply, title }, own), ...(own ? { change: own, ...(own.picture ? { picture: own.picture } : {}), ...(own.day ? { day: own.day } : {}) } : {}) } : { state: 'wrong', wrong: 'Stopped.' }) };
  // (what was waiting before is in this one now, as it is when it's finished)
  if (now.state !== 'made') { minded.value = minded.peek().filter((x) => x.id !== id); return now; } if (own) for (const x of minded.peek()) if (x.id !== id && x.change && x.state === 'made' && same(x.change, own)) letGo(x.id); put(now); return now;
}

/* ---- without the model ---- */
const says = (title: string, more: Partial<Reply> = {}): Reply => ({ title, blocks: [], next: [], ...more });
const NEVER = /^(?:please )?(?:don[’']?t|do not|stop|no more) (?:(?:ever )?offer(?:ing)?|suggest(?:ing)?)(?: me)?(?: things?| anything| stuff| ideas?)?(?: (?:by yourself|yourself|any ?more|again|to me|on today))*$/i, AGAIN = /^(?:please )?(?:you can |start )?offer(?:ing)?(?: me)? things(?: (?:again|by yourself|yourself|to me))*$/i;
/** What needs no thinking about: opening a page, undoing, forgetting it, or saying no. True: it's been done, and said. */
async function atOnce(asked: string, id: string, was: readonly Minded[]): Promise<boolean> {
  const t = asked.replace(/[.!?]+$/, '').trim(); if (!t) return false; const made = (reply: Reply) => { patch(id, { state: 'made', busy: undefined, reply }); return true; };
  if (NEVER.test(t) || AGAIN.test(t)) { const { setFirst } = await load.quietly(() => import('./first.ts')), off = NEVER.test(t); setFirst(!off); return made(off ? says('I won’t offer things any more', { says: 'I’ll wait to be asked. You can turn it back on in Settings.', next: ['Offer things again'] }) : says('I’ll offer things again', { says: 'Once a day at most, on Today, and only when there’s something worth saying.' })); }
  const [{ understand }, { nowHere }] = await Promise.all([load.quietly(() => import('../read.ts')), load.quietly(() => import('../../../parts/now.ts'))]), i = understand(asked, nowHere(), {}), last = was.at(-1), waits = waitingIn(was);
  switch (i.kind) {
    case 'no': if (!waits) return false; await drop(waits.id); return made(says('Everything’s as it was', { says: 'Nothing was changed or sent.' })); case 'yes': if (!waits || last !== waits) return false; return made(says('Press the gold button for that', { says: 'Nothing’s changed or sent by saying so. Everything it’d do is here first.', blocks: waits.reply?.blocks ?? waits.change.blocks })) && take(id, waits);
    case 'undo': { const done = was.findLast((m) => m.state === 'done' && m.undo); if (!done) return false; await undo(done.id); const now = at(done.id); return made(now?.undo ? says('That couldn’t be put back', { says: now.wrong }) : says('It’s all back as it was')); }
    // (these are the older way's own, and open a page or say something that was written for it)
    case 'go': case 'open': case 'memory': await plainly(id, asked, going?.stop.signal ?? new AbortController().signal); return true; default: return false;
  }
}
/** What's waiting under one is kept from another instead. */
function take(id: string, from: Minded & { change: Change }): true { const { change, picture, day } = from; letGo(from.id); patch(id, { change, ...(picture ? { picture } : {}), ...(day ? { day } : {}) }); return true; }
/** By Ask's own rules, and its older way of asking a model (../talk.ts). Its words are set ones. */
async function plainly(id: string, asked: string, signal: AbortSignal): Promise<Minded> {
  const t = await talking(); if (!asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'Nothing good came of that. Try saying what you’d like done with it.' }); return at(id)!; } patch(id, { reply: undefined, picture: undefined, busy: 'Looking' }); const halt = () => t.stop(); signal.addEventListener('abort', halt); try { await t.ask(asked, id); } finally { signal.removeEventListener('abort', halt); }
  if (signal.aborted || !at(id)) return ended(id); const turn = t.talk.peek().turns.find((x) => x.id === id); if (!turn || turn.wrong && !turn.answer && !turn.offer) { patch(id, { state: 'wrong', busy: undefined, finds: [], wrong: turn?.wrong ?? 'That couldn’t be answered just now. Try again.' }); return at(id)!; }
  const { reply, change } = replyOfTurn(turn); patch(id, { state: 'made', busy: undefined, finds: [], reply, ...(change ? { change, ...(change.day ? { day: change.day } : {}), ...(turn.offer && !turn.offer.here ? { plan: turn.offer.id } : {}) } : {}) }); return at(id)!;
}

/* ---- keeping it, or not ---- */
/** Its answer, without what it would have changed. */
const bare = (m: Minded): Partial<Minded> => ({ change: undefined, plan: undefined, ...(m.reply && m.change ? { reply: (({ keep: _, ...r }) => ({ ...r, blocks: r.blocks.filter((b) => b.id !== 'notes' && !m.change!.blocks.some((x) => x.id === b.id)) }))(m.reply) } : {}), ...(m.picture === m.change?.picture ? { picture: undefined } : {}) });
const letGo = (id: string): void => { const m = at(id); if (m) patch(id, bare(m)); };
/** Does it: what's in InFlite first, as one plan, and then what goes to somebody or has a way of its own. If any of it can't be done, what was is put back. */
export async function keep(id: string): Promise<void> {
  const m = at(id), c = m?.change; if (!m || !c || m.state !== 'made') return; patch(id, { state: 'busy', wrong: undefined }); const undos: (() => Promise<unknown>)[] = []; let plan: string | undefined;
  const back = async (): Promise<boolean> => { let ok = true; for (const u of [...undos].reverse()) try { if (await u() === false) ok = false; } catch { ok = false; } return ok; };
  try {
    if (c.steps.length) { const got = await (await talking()).doNow(id, { steps: c.steps, notes: c.notes ?? [], ...(c.day ? { on: c.day } : {}), asked: m.asked || 'From Ask', made: m.at, ...(c.from ? { from: c.from } : {}) }); if ('wrong' in got) { patch(id, { state: 'made', wrong: got.wrong }); return; } plan = got.plan; undos.push(got.undo); }
    for (const a of c.acts ?? []) { const got = await a.go(); if (got.undo) undos.push(got.undo); }
    patch(id, { state: 'done', ...(plan ? { plan } : {}), ...(undos.length ? { undo: async () => { if (!await back()) throw new Error('Some of that couldn’t be put back. What has changed is in Settings, under Changes.'); } } : {}) });
  } catch (e) { const said = e instanceof Error && !(e as { code?: string }).code && e.message ? e.message : await why(e), all = await back(); patch(id, { state: 'made', wrong: undos.length ? all ? `${said} Nothing else was changed.` : `${said} Some of the rest was done, and is in Changes.` : said }); }
}
/** Puts away what was waiting. Nothing it would have done has been, so there's nothing to put back. */
export async function drop(id: string): Promise<void> {
  const m = at(id); if (!m || m.state === 'busy' || m.state === 'done') return; if (m.first) { minded.value = minded.peek().filter((x) => x.id !== id); (await load.quietly(() => import('./first.ts'))).notToday(id); return; } const { plan } = m; letGo(id); if (plan) await (await talking()).drop(id);
}
/** Puts back what was kept. */
export async function undo(id: string): Promise<void> {
  const m = at(id); if (!m?.undo || m.state !== 'done') return; patch(id, { state: 'busy' });
  try { await m.undo(); patch(id, { state: 'made', change: undefined, plan: undefined, picture: undefined, undo: undefined, wrong: undefined, finds: [], reply: says('It’s all back as it was', m.asked ? { next: [m.asked] } : {}) }); } catch (e) { patch(id, { state: 'done', wrong: e instanceof Error && !(e as { code?: string }).code ? e.message : await why(e) }); }
}
/** Something it wrote, put right by hand: what's sent or kept is what's there now. Their own words aren't checked. */
export function edit(id: string, block: string, text: string): void {
  const m = at(id), said = text.replace(/\r\n?/g, '\n').trim(); if (!m || !said || m.state !== 'made') return; const { change: c, reply: r } = m, b = c?.blocks.find((x) => x.id === block); let now = c;
  if (c && b) { now = block.startsWith(MEMORY) ? remade(c, block, said) : isOurs(b) ? retold(c, block, said) : c; if (now === c) return; }
  const is = now?.blocks.find((x) => x.id === block); patch(id, { ...(now ? { change: now } : {}), ...(r ? { reply: { ...r, blocks: r.blocks.map((x) => x.id !== block ? x : is ?? (x.b === 'wrote' ? { ...x, text: said } : x)) } } : {}) });
}
/** What they'd have remembered, in the words they've put it in. */
function remade(c: Change, block: string, text: string): Change { const x = remembering(text, block.slice(MEMORY.length)), i = c.blocks.filter((b) => b.id.startsWith(MEMORY)).findIndex((b) => b.id === block), keeps = (c.parts ?? []).filter((p) => (p as { is?: string } | null)?.is === 'memory'), old = keeps[i], acts = (c.acts ?? []).filter((a) => a.say === `Remember “${(old as { text?: string } | undefined)?.text}”`); return { ...c, blocks: c.blocks.map((b) => b.id === block ? x.blocks[0]! : b), acts: (c.acts ?? []).map((a) => a === acts[0] ? x.acts![0]! : a), parts: (c.parts ?? []).map((p) => p === old ? x.parts![0] : p) }; }
/** Stops what it's thinking about. What's been written stays, if it's an answer. */
export function stopMind(): void { const g = going; if (!g) return; going = null; g.stop.abort(); ended(g.id, g.change); }
/** Begins again, with nothing said before. Whatever InFlite has offered itself is still there. */
export function afresh(): void { stopMind(); minded.value = minded.peek().filter((m) => m.state === 'busy' || m.first && m.state === 'made' && !!m.change); void talking().then((t) => t.startAfresh()).catch(() => {}); }
