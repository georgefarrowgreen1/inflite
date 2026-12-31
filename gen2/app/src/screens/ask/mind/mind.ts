// Ask's mind: what somebody asks goes to the model on their phone, with InFlite's own look-ups, and what comes back is shown here as it's
// found and as it's written. Whatever it would change waits for them. Keeping it goes the way every plan of Ask's does, so that it's
// checked, written down and can be put back; dropping it changes nothing. Where there's no model, or it fails, Ask's own rules answer.
import { load } from '../../../load.ts';
import type { Records } from '../records.ts';
import { cutTo, theBrain } from './brain.ts';
import { isOurs, movedSince, renewed, retold, toldBy } from './change.ts';
import type { Block, Find } from '../../../native/parts-mind.ts';
import { dayAt } from '../../../parts/words.ts';
import type { Clock } from '../when.ts';
import { MEMORY, remembering } from './looks-own.ts';
import { readerOver } from './reading.ts';
import { cutShort, replyOfTurn } from './reply.ts';
import { careBlock, careFor } from './coach-care.ts';
import { at, mine as its, minded, patch, put, trim, waitingIn, whenOut } from './store.ts';
import { helped, readied, same, think } from './thinking.ts'; import { LASTS, type Talk } from './going-on.ts';
import type { Brain, Change, Ctx, Did, Minded, Partly, Read, Reply, Run, Turned } from './types.ts';
import { waitingSaid } from './words.ts';
import { fromBefore } from './well.ts';

export { minded }; export { mine } from './store.ts';
/** What the trial puts in place of everything that's really theirs: with it nothing's read from InFlite, put on the page, or kept. */
export interface Tried { r: Records; brain: Brain; read: Read; known: string[]; before?: Minded[]; today?: string[]; change?: Change; seen?: Ctx['seen']; signal?: AbortSignal; live?: Run['live']; looking?: Run['looking'] }
export interface Asking { on: string; /** the one on the page when they asked: an offer of InFlite's own is only gone on from once it's been opened */ of?: string; pic?: string; /** the words read off that picture */ words?: string; trial?: Tried }

/** What's put forward so far goes with it, so that stopping it doesn't leave a change on the page with no way to keep it. */
interface Going { id: string; stop: AbortController; change?: Change; /** what was waiting, which this may be taking in */ from?: string }
let going: Going | null = null;
/** What's been said that the next question may go on from (./going-on.ts): after which answer, and how InFlite stood when that was asked. Anything they keep, put back or put away is the end of it, and so is going. */
let talk: { after: string; at: number; stirred: number; of: Talk } | null = null, isReadied = false;
const data = () => load.quietly(() => import('../../../data.ts')), talking = () => load.quietly(() => import('../talk.ts')), why = async (e: unknown): Promise<string> => { try { return (await data()).failed(e).message; } catch { return 'That couldn’t be done just now. Try again.'; } };
/** Signed out, there's nothing left of it, and nothing that's still being thought about. */
whenOut(() => { going?.stop.abort(); going = null; talk = null; isReadied = false; });
/** What's said long after is hardly ever about what was. */
export const LONG_AGO = 2 * 3600e3;
/** What's been said so far, as the model has it. Of an earlier day, or from hours ago, only what they asked: what was true of "tomorrow" then isn't now. */
export const turnsOf = (all: readonly Minded[], c?: Clock): Turned[] => all.filter((m) => m.reply && m.state !== 'wrong').slice(-5).map((m, i, us) => c && (dayAt(c.zone, m.at) !== c.today || c.now - m.at > LONG_AGO) ? { asked: m.asked || '(a picture)', said: '', old: true } : { asked: m.asked || '(a picture)', said: cutTo([m.reply!.title, m.reply!.figure, m.reply!.says, ...m.reply!.blocks.flatMap((b) => b.b === 'words' ? [b.text] : b.b === 'list' ? [b.items.join(', ')] : b.b === 'finds' ? b.items.map((f) => [f.title, f.detail].filter(Boolean).join(': ')) : [])].filter(Boolean).map((x) => String(x).replace(/[.\s]+$/, '')).join('. '), 640), ...(m.change ? { change: waitingSaid(m.change).join('; ') } : {}), ...(m.facts?.length && i >= us.length - 2 ? { facts: m.facts } : {}) });
/** All they've asked lately, answered or not: somebody who said this morning that they've a fever still has one, whatever's been asked since. What they said before today is marked as that, as a broken ankle's still broken and a cold may have gone (./well.ts). */
export const sinceThen = (all: readonly Minded[], c: Clock): string[] => all.flatMap((m) => !m.asked ? [] : dayAt(c.zone, m.at) === c.today || c.now - m.at < 12 * 3600e3 ? [m.asked] : fromBefore(m.asked, (c.now - m.at) / 3600e3));
const blank = (id: string, asked: string, o: Asking): Minded => ({ id, asked, on: o.on, at: Date.now(), state: 'look', busy: o.pic ? 'Looking at your picture' : 'Thinking', finds: [], ...(o.pic ? { pic: o.pic } : {}) });

/** Asks it. What's given back is what's on the page once it's finished. It never throws. */
export async function mind(text: string, o: Asking): Promise<Minded> {
  const whole = text.trim(), asked = whole.slice(0, 2000), id = crypto.randomUUID(), first = blank(id, asked, o); if (o.trial) return tried(first, o.trial);
  const lately = talk; stopMind(); const stop = new AbortController(), { signal } = stop, on = () => !signal.aborted && !!at(id), theirs = minded.peek().filter(its), open = theirs.find((m) => m.first && m.id === o.of), was = [...theirs.filter((m) => !m.first), ...(open ? [open] : [])], wait = waitingIn(was), mine: Going = going = { id, stop, ...(wait ? { from: wait.id } : {}) }; put(first); trim();
  try {
    // (whatever else they've asked for, and whether or not there's a model here)
    const care = careFor(asked, was.slice(-5).map((m) => m.asked)); if (care && !care.other) { patch(id, { state: 'made', busy: undefined, reply: helped(careBlock(care.say)) }); return at(id)!; }
    if (await atOnce(asked, id, was)) return at(id) ?? first; const seen = o.pic ? { words: o.words ?? '', pic: o.pic } : undefined, [brain, { reads }, { facts }, from] = await Promise.all([theBrain(), load.quietly(() => import('../reads.ts')), load.quietly(() => import('../memory.ts')), data()]);
    if (!on()) return ended(id); if (!brain) { if (o.pic && !asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'That picture can’t be read just now. Say what it’s about, and it can be put in by hand.' }); return at(id) ?? first; } return await plainly(id, asked, signal); }
    const r = reads(), known = await facts(), read = readerOver(from, signal), stirred = from.stirred.peek(), last = was.at(-1), goes = lately && last?.id === lately.after && last.state === 'made' && !last.change && lately.stirred === stirred && Date.now() - lately.at < LASTS ? lately.of : undefined;
    const got = await think({ asked, on: o.on, r, brain, read, known, before: turnsOf(was, r.clock), today: sinceThen(was, r.clock), ...(whole.length > 2000 ? { part: true as const } : {}), ...(wait ? { change: wait.change } : {}), ...(seen ? { seen } : {}), ...(goes ? { talk: goes } : {}), signal, live: (reply, change) => { if (!on()) return; if (change) mine.change = change; patch(id, { reply, busy: undefined }); }, found: (finds, busy, picture) => { if (on()) patch(id, { finds, busy: busy ?? at(id)?.busy, ...(picture ? { picture } : {}) }); } }).catch(() => null);
    if (!on()) return ended(id, mine.change); if (!got?.reply) return await plainly(id, asked, signal, got ?? undefined); (await talking()).noted(id, asked);
    // (what was waiting is in the new one now, and is only kept from there)
    if ((got.change || got.away) && wait) void letGo(wait.id); const { reply, finds, picture, change, day, facts: from_ } = got, short = [...r.short].join(' '); /* (something that came while it was being thought about isn't in it, nor is what couldn't be read) */ if (got.talk && !short && from.stirred.peek() === stirred) talk = { after: id, at: Date.now(), stirred, of: got.talk }; patch(id, { state: 'made', busy: undefined, finds, reply: short ? { ...reply, blocks: [...reply.blocks, { id: 'short', b: 'words', text: short, quiet: true }] } : reply, picture, ...(change ? { change } : {}), ...(day ? { day } : {}), ...(from_ ? { facts: from_ } : {}) }); return at(id)!;
  } catch (e) { if (on()) patch(id, { state: 'wrong', busy: undefined, reply: undefined, wrong: await why(e) }); return at(id) ?? { ...first, state: 'wrong' }; } finally { if (going === mine) going = null; if (wait && at(wait.id)?.wrong === WITH) patch(wait.id, { wrong: undefined }); }
}
/** The same road, for the trial: everything it reads, and the model, are what it was given. */
async function tried(m: Minded, t: Tried): Promise<Minded> {
  const got = await think({ asked: m.asked, on: m.on, r: t.r, brain: t.brain, read: t.read, known: t.known, before: turnsOf(t.before ?? []), ...(t.today ? { today: t.today } : {}), ...(t.change ? { change: t.change } : {}), ...(t.seen ? { seen: t.seen, blind: true as const } : {}), signal: t.signal ?? new AbortController().signal, ...(t.live ? { raw: t.live } : {}), ...(t.looking ? { looking: t.looking } : {}) }).catch((e: Error) => { void e; return null; }); const { busy: _, ...rest } = m;
  return got?.reply ? { ...rest, state: 'made', finds: got.finds, reply: got.reply, ...(got.picture ? { picture: got.picture } : {}), ...(got.change ? { change: got.change } : {}), ...(got.day ? { day: got.day } : {}), ...(got.facts ? { facts: got.facts } : {}) } : { ...rest, state: 'wrong', finds: got?.finds ?? [], wrong: got?.stopped ? 'Stopped.' : 'Nothing good came of that.' };
}
/** Stopped part of the way: as much as was written stays, if there's an answer in it, and otherwise there's nothing to show. What it had put forward is there to be kept or put away, as it was shown. */
function ended(id: string, change?: Change): Minded {
  const m = at(id); if (!m) return { id, asked: '', on: '', at: Date.now(), state: 'wrong', finds: [], wrong: 'Stopped.' }; if (m.state !== 'look') return m; const said = m.reply && !m.reply.begun && (m.reply.title || m.reply.figure) ? m.reply : undefined, own = change && m.reply ? change : undefined, title = said?.title || said?.figure || own?.steps[0]?.say.replace(/\.$/, '') || own?.acts?.[0]?.say;
  const now: Minded = { ...m, busy: undefined, finds: m.finds.filter((f) => !f.going), ...(m.reply && title ? { state: 'made', reply: cutShort({ ...m.reply, title }, own), ...(own ? { change: own, ...(own.picture ? { picture: own.picture } : {}), ...(own.day ? { day: own.day } : {}) } : {}) } : { state: 'wrong', wrong: 'Stopped.' }) };
  // (what was waiting before is in this one now, as it is when it's finished)
  if (now.state !== 'made') { minded.value = minded.peek().filter((x) => x.id !== id); return now; } if (own) for (const x of minded.peek()) if (x.id !== id && x.change && x.state === 'made' && same(x.change, own)) void letGo(x.id); put(now); return now;
}

/* ---- without the model ---- */
/** What it's called once it is. */ const BACK = 'It’s all back as it was';
const says = (title: string, more: Partial<Reply> = {}): Reply => ({ title, blocks: [], next: [], ...more });
const NEVER = /^(?:please )?(?:don[’']?t|do not|stop|no more) (?:(?:ever )?offer(?:ing)?|suggest(?:ing)?)(?: me)?(?: things?| anything| stuff| ideas?)?(?: (?:by yourself|yourself|any ?more|again|to me|on today))*$/i, AGAIN = /^(?:please )?(?:you can |start )?offer(?:ing)?(?: me)? things(?: (?:again|by yourself|yourself|to me))*$/i;
/** What needs no thinking about: opening a page, undoing, forgetting it, or saying no. True: it's been done, and said. */
async function atOnce(asked: string, id: string, was: readonly Minded[]): Promise<boolean> {
  /** Puts away what waits, and says no more than that when something else of theirs has been done since. */ const away = async (w: Minded): Promise<Reply> => { const since = was.slice(was.indexOf(w) + 1).some((m) => m.state === 'done' || m.undo) || was.some((m) => m.state === 'done' && m.undo); await drop(w.id); return since ? says('That’s been put away', { says: 'It hadn’t been kept, so nothing came of it. What you’ve kept is still there.' }) : says(BACK.replace('It’s all back', 'Everything’s'), { says: 'Nothing was changed or sent.' }); };
  const t = asked.replace(/[.!?]+$/, '').trim(); if (!t) return false; const made = (reply: Reply) => { patch(id, { state: 'made', busy: undefined, reply }); return true; };
  if (NEVER.test(t) || AGAIN.test(t)) { const { setFirst } = await load.quietly(() => import('./first.ts')), off = NEVER.test(t); setFirst(!off); return made(off ? says('I won’t offer things any more', { says: 'I’ll wait to be asked. You can turn it back on in Settings.', next: ['Offer things again'] }) : says('I’ll offer things again', { says: 'Once a day at most, on Today, and only when there’s something worth saying.' })); }
  const [{ understand }, { nowHere }] = await Promise.all([load.quietly(() => import('../read.ts')), load.quietly(() => import('../../../parts/now.ts'))]), i = understand(asked, nowHere(), {}), last = was.at(-1), waits = waitingIn(was);
  switch (i.kind) {
    case 'no': if (!waits) return false; return made(await away(waits));
    // (what's shown is still what it was called: a button by itself doesn't say what it'd do)
    case 'yes': if (!waits || last !== waits) return false; return made(says(waits.reply?.title || 'Press the gold button for that', { says: 'Press the gold button for that. Nothing’s changed or sent by saying so.', waits: true, blocks: waits.reply?.blocks ?? waits.change.blocks, ...(waits.reply?.keep ? { keep: waits.reply.keep } : {}) })) && take(id, waits);
    // (the last thing they were shown is what they mean: where that was never kept, it's put away, and what was kept before it stays)
    case 'undo': { const done = was.findLast((m) => m.state === 'done' && m.undo); if (waits && (!done || was.indexOf(waits) > was.indexOf(done))) return made(await away(waits)); if (!done) return false; const that = done.asked || done.reply?.title; await undo(done.id); const now = at(done.id); if (now?.undo) return made(says('That couldn’t be put back', { says: now.wrong })); const { title, says: more, next } = now?.reply ?? says(BACK); return made(says(title, { says: [that && title === BACK ? `That was “${cutTo(that, 90)}”.` : '', more].filter(Boolean).join(' ') || undefined, next: title === BACK ? [] : next })); }
    // (these are the older way's own, and open a page or say something that was written for it)
    case 'go': case 'open': case 'memory': await plainly(id, asked, going?.stop.signal ?? new AbortController().signal); return true; default: return false;
  }
}
/** What's waiting under one is kept from another instead. */
function take(id: string, from: Minded & { change: Change }): true { const { change, picture, day } = from; void letGo(from.id); patch(id, { change, ...(picture ? { picture } : {}), ...(day ? { day } : {}) }); return true; }
/** By Ask's own rules, and its older way of asking a model (../talk.ts). Its words are set ones. */
async function plainly(id: string, asked: string, signal: AbortSignal, had?: { finds: Find[]; letters?: Block[]; picture?: Minded['picture'] }): Promise<Minded> {
  const t = await talking(); if (!asked) { patch(id, { state: 'wrong', busy: undefined, wrong: 'Nothing good came of that. Try saying what you’d like done with it.' }); return at(id)!; } patch(id, { reply: undefined, picture: undefined, busy: 'Looking' }); const halt = () => t.stop(); signal.addEventListener('abort', halt); try { await t.ask(asked, id); } finally { signal.removeEventListener('abort', halt); }
  if (signal.aborted || !at(id)) return ended(id); const turn = t.talk.peek().turns.find((x) => x.id === id); // (they've no answer either, but something was found: it's shown as that, and nothing's said of what it comes to)
  if (had?.finds.length && (!turn || !turn.offer && (turn.answer?.none || !turn.answer))) { const { finds } = had, letters = had.letters ?? [], blocks: Block[] = [{ id: 'found', b: 'finds', items: finds.slice(0, 6) }, ...letters]; patch(id, { state: 'made', busy: undefined, finds, ...(had.picture ? { picture: had.picture } : {}), reply: says('This is what I found', { says: 'I couldn’t put a sure answer together from it.', blocks }) }); return at(id)!; }
  if (!turn || turn.wrong && !turn.answer && !turn.offer) { patch(id, { state: 'wrong', busy: undefined, finds: [], wrong: turn?.wrong ?? 'That couldn’t be answered just now. Try again.' }); return at(id)!; }
  const { reply, change } = replyOfTurn(turn); if (change) for (const x of minded.peek()) if (x.id !== id && !x.first && x.change && x.state === 'made' && sameThing(x.change, change)) void letGo(x.id); patch(id, { state: 'made', busy: undefined, finds: [], reply, ...(change ? { change, ...(change.day ? { day: change.day } : {}), ...(turn.offer && !turn.offer.here ? { plan: turn.offer.id } : {}) } : {}) }); return at(id)!;
}

/** Whether both are about something that's there already, or add the same thing: the newer is what they want of it. */
const sameThing = (a: Change, b: Change): boolean => { const of = (c: Change) => new Set(c.steps.flatMap((s) => s.target ? [s.target] : s.item ? [`${s.item.type} ${s.item.title.toLowerCase()}`] : [])), had = of(a); return same(a, b) || [...of(b)].some((x) => had.has(x)); };

/* ---- keeping it, or not ---- */
/** Its answer, without what it would have changed. */
const bare = (m: Minded): Partial<Minded> => ({ change: undefined, plan: undefined, ...(m.reply && m.change ? { reply: (({ keep: _, ...r }) => ({ ...r, blocks: r.blocks.filter((b) => b.id !== 'notes' && !m.change!.blocks.some((x) => x.id === b.id)) }))(m.reply) } : {}), ...(m.picture === m.change?.picture ? { picture: undefined } : {}) });
/** Lets go of what one would change. Where that's a plan in InFlite already, that's put away as well, or it would wait there to be done a second time. */
async function letGo(id: string): Promise<void> { const m = at(id); if (!m) return; patch(id, bare(m)); if (m.plan && m.state !== 'done') await talking().then((t) => t.drop(id)).catch(() => { /* it goes by itself after a week */ }); }
/** Said over one that's being gone on from: kept now, it'd be done again by the next. */
const WITH = 'You’ve just asked for something else to go with this, so keep it from there.', LEFT = 'Some of that couldn’t be put back. What has changed is in Settings, under Changes.';
/** What's been done, the last of it first. What's left is what couldn't be. */
async function backOf(did: readonly Did[]): Promise<Did[]> { const left: Did[] = []; for (const d of [...did].reverse()) try { if (await d.undo() === false) left.unshift(d); } catch { left.unshift(d); } return left; }
/** Its way back. A message that's gone can't come back, and that's all that's left of some: the rest is back then, and it says who's been told. */
const undoing = (id: string, did: readonly Did[]) => async (): Promise<{ told: string[] }> => { const left = await backOf(did), told = left.flatMap((d) => d.to ? [d.to] : []); if (left.some((d) => !d.to)) { patch(id, { undo: undoing(id, left) }); throw new Error(LEFT); } return { told }; };
const has = (names: readonly string[]) => names.length > 1 || / and /.test(names[0] ?? '') ? 'have' : 'has', listed = (names: readonly string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** Does it: what's in InFlite first, as one plan, and then what goes to somebody or has a way of its own. If any of it can't be done, what was is put back, but for a message that's gone: that isn't sent twice. */
export async function keep(id: string): Promise<void> {
  talk = null;  const m = at(id); let c = m?.change; if (!m || !c || m.state !== 'made') return; if (going && going.id !== id && going.from === id) { patch(id, { wrong: WITH }); return; } patch(id, { state: 'busy', wrong: undefined });
  const part: Partly = m.part ?? { went: [], told: [], left: [] }, did: Did[] = [...part.left], had = new Set([...part.went, ...part.left.map((d) => d.what)]); let { plan } = part, doing: string | undefined;
  // (a message says when something is, and that may have moved while it waited: they're told so once, and it's theirs to send)
  if (!m.told && c.parts?.length && c.from?.length) { const all = await data().then((d) => d.items.all()).catch(() => null), by = all && new Map(all.map((i) => [i.id, i])), moved = by && movedSince(c, (x) => by.get(x)); if (moved) { patch(id, { state: 'made', change: moved.change, told: true, wrong: moved.says }); return; } }
  try {
    if (c.steps.length && !had.has('steps')) {
      const got = await (await talking()).doNow(id, { steps: c.steps, notes: c.notes ?? [], ...(c.day ? { on: c.day } : {}), asked: m.asked || 'From Ask', made: m.at, ...(c.from ? { from: c.from } : {}) });
      if ('wrong' in got) { const rest = got.rest && { what: 'steps', undo: got.rest.undo }; patch(id, { state: rest ? 'done' : 'made', wrong: got.wrong, ...(got.undone ? again(m, c) : {}), ...(rest ? { undo: undoing(id, [rest]), ...(got.rest!.plan ? { plan: got.rest!.plan } : {}) } : {}) }); return; }
      plan = got.plan; did.push({ what: 'steps', undo: got.undo });
    }
    for (const a of c.acts ?? []) { const name = (a as { id?: string }).id ?? a.say, to = toldBy(c, a as { id?: string }); if (had.has(name)) continue; doing = to; const got = await a.go(); doing = undefined; if (got.undo || to) did.push({ what: name, undo: got.undo ?? (() => Promise.resolve(false)), ...(to ? { to } : {}) }); }
    const gone: Did[] = part.told.map((to) => ({ what: to, to, undo: () => Promise.resolve(false) })), all = [...did, ...gone], { reply: r } = m;
    patch(id, { state: 'done', part: undefined, ...(plan ? { plan } : {}), ...(r?.waits ? { reply: (({ waits: _, says: __, ...x }) => x)(r) } : {}), ...(all.length ? { undo: undoing(id, all) } : {}) });
  } catch (e) {
    const said = e instanceof Error && !(e as { code?: string }).code && e.message ? e.message : await why(e), left = await backOf(did), sent = left.filter((d) => d.to), stuck = left.filter((d) => !d.to), told = [...part.told, ...sent.map((d) => d.to!)], went = [...part.went, ...sent.map((d) => d.what)], diary = stuck.some((d) => d.what === 'steps');
    // (what it made went back in the Bin with the rest, so the next time it's made afresh)
    const next: Partly | undefined = left.length || went.length ? { went, told, left: stuck, ...(diary && plan ? { plan } : {}) } : undefined, fresh = !diary && did.some((d) => d.what === 'steps');
    patch(id, { state: 'made', part: next, ...(fresh ? again(m, c) : {}), wrong: [said.replace(/[^.?!…]$/, '$&.'), told.length ? `${listed(told)}${has(told) === 'have' ? ' have' : '’s'} been told${doing ? `, but ${doing} ${has([doing]) === 'have' ? 'haven’t' : 'hasn’t'}` : ''}.` : '', stuck.length ? 'Some of the rest was done, and is in Changes.' : did.length && !told.length ? 'Nothing else was changed.' : ''].filter(Boolean).join(' ') });
  }
}
/** The same thing to keep, with what it makes by new names. */
function again(m: Minded, c: Change): Partial<Minded> { const { change, more } = renewed(c, m.reply); return { change, reply: more as Reply | undefined }; }
/** Puts away what was waiting. Nothing it would have done has been, so there's nothing to put back. */
export async function drop(id: string): Promise<void> {
  talk = null;  const m = at(id); if (!m || m.state === 'busy' || m.state === 'done') return; if (m.first) { minded.value = minded.peek().filter((x) => x.id !== id); (await load.quietly(() => import('./first.ts'))).notToday(id); return; } await letGo(id);
}
/** Puts back what was kept. */
export async function undo(id: string): Promise<void> {
  talk = null;  const m = at(id); if (!m?.undo || m.state !== 'done') return; patch(id, { state: 'busy' });
  try {
    const { told = [] } = (await m.undo() ?? {}) as { told?: string[] }, only = told.length > 0 && !m.change?.steps.length && (m.change?.acts ?? []).every((a) => toldBy(m.change!, a as { id?: string })), who = listed(told);
    patch(id, { state: 'made', change: undefined, plan: undefined, picture: undefined, undo: undefined, wrong: undefined, finds: [], reply: told.length ? says(only ? 'That message has gone' : 'The rest is back as it was', { says: `${who} ${has(told)} already had the message, and it can’t be taken back.`, next: [only ? `Tell ${who} to ignore that` : `Tell ${who} it’s back as it was`] }) : says(BACK, m.asked ? { next: [m.asked] } : {}) });
  } catch (e) { patch(id, { state: 'done', wrong: e instanceof Error && !(e as { code?: string }).code ? e.message : await why(e) }); }
}
/** Something it wrote, put right by hand: what's sent or kept is what's there now. Their own words aren't checked. */
export function edit(id: string, block: string, text: string): void {
  const m = at(id), said = text.replace(/\r\n?/g, '\n').trim(); if (!m || !said || m.state !== 'made') return; const { change: c, reply: r } = m, b = c?.blocks.find((x) => x.id === block); let now = c;
  if (c && b) { now = block.startsWith(MEMORY) ? remade(c, block, said) : isOurs(b) || b.b === 'draft' ? retold(c, block, said) : c; if (now === c) return; }
  const is = now?.blocks.find((x) => x.id === block); patch(id, { ...(b?.b === 'draft' ? { told: true as const } : {}), ...(now ? { change: now } : {}), ...(r ? { reply: { ...r, blocks: r.blocks.map((x) => x.id !== block ? x : is ?? (x.b === 'wrote' ? { ...x, text: said } : x)) } } : {}) });
}
/** What they'd have remembered, in the words they've put it in. */
function remade(c: Change, block: string, text: string): Change { const x = remembering(text, block.slice(MEMORY.length)), i = c.blocks.filter((b) => b.id.startsWith(MEMORY)).findIndex((b) => b.id === block), keeps = (c.parts ?? []).filter((p) => (p as { is?: string } | null)?.is === 'memory'), old = keeps[i], acts = (c.acts ?? []).filter((a) => a.say === `Remember “${(old as { text?: string } | undefined)?.text}”`); return { ...c, blocks: c.blocks.map((b) => b.id === block ? x.blocks[0]! : b), acts: (c.acts ?? []).map((a) => a === acts[0] ? x.acts![0]! : a), parts: (c.parts ?? []).map((p) => p === old ? x.parts![0] : p) }; }
/** Stops what it's thinking about. What's been written stays, if it's an answer. */
export function stopMind(): void { talk = null; const g = going; if (!g) return; going = null; g.stop.abort(); ended(g.id, g.change); }
/** Begins again, with nothing said before. Whatever InFlite has offered itself is still there. */
export function afresh(): void { stopMind(); minded.value = minded.peek().filter((m) => m.state === 'busy' || m.first && m.state === 'made' && !!m.change); void talking().then((t) => t.startAfresh()).catch(() => {}); }
/** What most questions are told and given, for the phone to have read before there's one: only where it's the same for them all, and once. An app that doesn't know of it is as it was. */
export async function readyMind(): Promise<void> {
  if (isReadied) return; isReadied = true; try { const [brain, { ask }] = await Promise.all([theBrain(), load.quietly(() => import('../../../native.ts'))]), its = brain && await readied(brain); if (its) await ask('mind.ready', its); } catch { /* it's fetched as they ask */ }
}
