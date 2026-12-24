// Sends what the first generation hadn't, one thing after another, and notes each before the next: stopping anywhere and starting again is the same as going
// straight through. The diary's go to the first generation itself, by the names it gave them, and come here with the rest of it; everything else is put
// straight into InFlite, by names made from what it is. It's told how to do each (go.ts), so that this is tested without a browser.
import type { AnswerOf, LeftThing, NewItem, SendQuery } from '@inflite/contract';
import { MOST as ROOM } from '../parts/mail.ts';
import type { Left } from './names.ts';
import { countOf, idFor, inWords, markOf, noteOf, workOf, type Stands, type Work } from './read.ts';
import { needing, numbers, type How, type Notes, type Numbers, type Outcome, type Thing } from './state.ts';

export type Part = SendQuery<'left.find'>['part'];
export interface Letter { to: string[]; cc: string[]; bcc: string[]; subject: string; text: string; files: string[]; /** what the older Mail calls it, when it was waiting to be sent there */ older?: string }
/** Whatever goes by a module of its own, which does its own "once". True when all of it's across. */
export type Way = () => Promise<boolean>;
/** What `left.look` says: which account it was there, and whether the first generation can still be sent things. */
export interface Look { account: string | null; on: boolean }
export interface Ways {
  look(): Promise<Look>; send(things: LeftThing[]): Promise<AnswerOf<'left.send'>['done']>; seen(n: Numbers): Promise<unknown>; /** its address here */ find(part: Part, ref: string): Promise<string | null>;
  /** settles once it's on this device: InFlite sends it from there */ make(item: NewItem): Promise<unknown>;
  /** gives where it is */ file(f: File, o: { from?: string; folder?: string; replaces?: string }): Promise<string>; attach(f: File): Promise<string>; draft(id: string, m: Letter): Promise<unknown>;
  chat: Way | null; fitness: Way | null; goal: Way | null;
}
/** An answer that trying again won't change. Anything else is for later: nothing's given up on because InFlite was busy, or couldn't yet. */
const FINAL = new Set(['bad_request', 'too_big', 'not_found', 'not_allowed', 'already_done', 'changed_elsewhere']);
/** Of the diary's, which the first generation answers for one by one: InFlite itself only says no to what isn't right. */
const WRONG = new Set(['bad_request', 'too_big']);
/** What it was to go in, or take the place of, isn't somewhere it can. */
const NO_PLACE = new Set(['bad_request', 'not_found', 'not_allowed', 'cannot']);
const codeOf = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? 'broken'), sayOf = (e: unknown) => (e as Error).message.slice(0, 300);
const diary = (w: Work): w is Extract<Work, { first: LeftThing }> => 'first' in w;
export const MOST = 25, BYTES = 900_000;
/** As the contract has it: one it wouldn't have would stop the whole message. */
export const EMAIL = /^(?:[\w'+-]+\.)*[\w'+-]*[\w+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
const DAY = 864e5;
/** The older Mail's own name for a message that waits there, as it can be asked about. */
export const KEY = /^[\w-]{8,64}$/;
/** `left.find` gives an address: what's there is the last part of it. */
const idIn = (to: string | null) => to && decodeURIComponent(to.split('/').at(-1)!);
/** What was done, once there was nothing more to do. `at` is when: what it was kept in goes 30 days after. */
export interface Done extends Numbers { at: number; mark: string; looked: number; open: number; unread: number; needs: string[] }
export const names = (account: string) => ({ done: `done ${account}`, stands: `stands ${account}`, letters: `${account} letters`, of: (id: string) => `${account} ${id}` });
/** How each account's stood the last time, for counting what's still to go. */
export const standsIn = (notes: Notes) => (account: string) => notes.get<Stands>(names(account).stands);
/** The same ways, for as long as it's still them: something long may be on its way when somebody else signs in, and nothing's to be done as them. */
export const only = (ways: Ways, still: () => boolean): Ways => Object.fromEntries(Object.entries(ways).map(([k, go]: [string, ((...a: never[]) => Promise<unknown>) | null]) => [k, go && (async (...a: never[]) => { if (!still()) throw Object.assign(new Error(), { code: 'signed_out' }); return go(...a); })])) as unknown as Ways;
const thingOf = (w: Work, o: Outcome): Thing => ({ ...o, id: w.id, sort: w.sort, title: w.title, ...('ref' in w && w.ref ? { ref: w.ref } : {}), ...('gone' in w && w.gone ? { gone: true } : {}), ...(w.sort === 'message' && w.at ? { at: w.at } : {}) });

export interface Run { ways: Ways; notes: Notes; left: Left; /** whose it is in InFlite */ who: string; now(): number; tell(h: How): void; /** open it all again, to be looked at */ all?: boolean }
/** Goes as far as it can. 'later': something is waiting for InFlite, the first generation or a connection. */
export async function run({ ways, notes, left, who, now, tell, all }: Run): Promise<'done' | 'later'> {
  let look: Look, out = false; const was = await notes.get<Look>(`look ${who}`);
  // (with no connection it's the account it was the last time, so that what's waiting can be said)
  try { look = await ways.look(); await notes.set(`look ${who}`, look); } catch { if (!was) return 'later'; look = was; out = true; }
  const account = look.account, others = await countOf(left, standsIn(notes), account), k = names(account ?? ''), done = account ? await notes.get<Done>(k.done) : undefined, mark = account ? await markOf(account, left) : '', until = (d?: Done) => d && d.at + 30 * DAY;
  const say = (things: Thing[] | null, open: number, unread: number, n: Numbers, busy: boolean, d = done) => tell({ found: n.found, sent: n.sent, kept: n.kept, waiting: n.waiting, account, busy, on: look.on, things, needs: things ? needing(things) : done?.needs ?? [], open, unread, others, ...(d ? { until: until(d) } : {}) });
  // (nothing's opened again once it's done, unless there's something new. Once a day it's looked at whole all the same: someone may have been back there)
  // (while something waits, once a day whatever's happened: a device nobody hears from is one day taken to be gone for good, and this one isn't)
  const told = async (n: Numbers) => { const as = [n.found, n.sent, n.kept, n.waiting, ...n.waiting ? [Math.floor(now() / DAY)] : []].join(' '); if (await notes.get(`told ${who}`) !== as) await ways.seen(n).then(() => notes.set(`told ${who}`, as), () => {}); };
  if (!account || done && !all && done.mark === mark && now() - done.looked < DAY) { if (done && !out) await told(done); say(null, done?.open ?? 0, done?.unread ?? 0, done ?? { found: 0, sent: 0, kept: 0, waiting: 0 }, false); return 'done'; }
  const { work, unread } = await workOf(account, who, left), at = new Map<string, Outcome>(); for (const w of work) at.set(w.id, await notes.get<Outcome>(k.of(w.id)) ?? { is: 'waiting' });
  const sum = () => numbers([...at.values()], unread.length), open = () => [...at.values()].filter((o) => o.is === 'refused').length, show = (busy: boolean, d = done) => say(work.map((w) => thingOf(w, at.get(w.id)!)), open(), unread.length, sum(), busy, d), waits = (w: Work) => at.get(w.id)!.is === 'waiting';
  const stand = () => notes.set(k.stands, { mark, waiting: sum().waiting } satisfies Stands), note = async (w: Work, o: Outcome) => { at.set(w.id, o); await notes.set(k.of(w.id), o); await stand(); show(!out); };
  let later = out; const wait = (w: Work, e: unknown) => { later = true; if (['offline', 'signed_out'].includes(codeOf(e))) out = true; else if (codeOf(e) === 'cannot') at.set(w.id, { ...at.get(w.id)!, say: sayOf(e) }); };
  await stand(); show(!out && work.some(waits));

  if (look.on && !out) await tellThem();
  for (const w of work) if (!out && waits(w) && !diary(w)) try { const o = await bring(w); if (o) await note(w, o); } catch (e) { if (FINAL.has(codeOf(e))) await note(w, { is: 'refused', say: sayOf(e) }); else wait(w, e); }

  const n = sum(), next: Done | undefined = n.waiting ? undefined : { ...n, mark, looked: now(), open: open(), unread: unread.length, needs: needing(work.map((w) => thingOf(w, at.get(w.id)!))), at: done?.mark === mark ? done.at : now() };
  // (it isn't over while something's waiting, however long ago the rest went)
  if (next || done) await notes.set(k.done, next);
  show(false, next ?? done); if (!out) await told(n); return later || (look.on && work.some((w) => diary(w) && waits(w))) ? 'later' : 'done';

  /** The diary, by as many as may go together. Someone's second change to a thing goes once the first is answered. */
  async function tellThem(): Promise<void> {
    let todo = work.filter(diary).filter(waits); const alone = new Set<string>(), again = new Set<string>();
    const thing = (w: (typeof todo)[number]): LeftThing => { const f = at.get(w.id)!.first; if (!f || !w.then) return w.first; return { ...w.then, version: f === 'sent' ? (w.first.version ?? 0) + 1 : w.first.version }; };
    while (todo.length) {
      const batch: typeof todo = []; let size = 0; for (const w of todo) { const s = new TextEncoder().encode(JSON.stringify(thing(w))).length; if (batch.length && (batch.length === MOST || size + s > BYTES || alone.has(w.id) || alone.has(batch[0]!.id))) break; batch.push(w); size += s; }
      todo = todo.slice(batch.length); let got: AnswerOf<'left.send'>['done'];
      try { got = await ways.send(batch.map(thing)); }
      catch (e) {
        if (!WRONG.has(codeOf(e))) { wait(batch[0]!, e); return; }
        // (one that isn't right refuses all that went with it, so then each goes by itself)
        if (batch.length > 1) { for (const w of batch) alone.add(w.id); todo = [...batch, ...todo]; continue; } got = [{ key: thing(batch[0]!).key, state: 'refused', say: sayOf(e) }];
      }
      const said = batch.map((w) => got.find((x) => x.key === thing(w).key) ?? { state: 'later' as const, say: undefined }), front: typeof todo = [], back: typeof todo = []; if (said.some((x) => x.state === 'later')) later = true;
      for (const [i, w] of batch.entries()) {
        const { state, say } = said[i]!, o = at.get(w.id)!; if (state === 'later') continue;
        if (w.then && !o.first && state !== 'clash') { await note(w, { is: 'waiting', first: state === 'refused' ? 'refused' : 'sent' }); front.push(w); continue; }
        // (it may be linked to something that's still to go, or that has to wait)
        if (state === 'refused' && w.links && later) continue; if (state === 'refused' && w.links && !again.has(w.id) && (todo.length || batch.length > 1)) { again.add(w.id); back.push(w); continue; }
        await note(w, state === 'refused' ? { is: 'refused', say: say || 'It couldn’t be saved.' } : state === 'clash' ? await both(w, say) : { is: 'sent' });
      }
      // (one that only breaks for itself doesn't hold up the rest, but if nothing was answered nothing is being)
      if (said.every((x) => x.state === 'later')) return; todo = [...front, ...todo, ...back];
    }
  }
  /** It had changed in InFlite too: what's there stays, and this device's is a note beside it. Taking something away that's changed since isn't done. */
  async function both(w: Work, say?: string): Promise<Outcome> { if (('gone' in w && w.gone) || !inWords(w.said)) return { is: 'clash', ...(say ? { say } : {}) }; const id = await idFor('itm', who, w.id, 'both'); await ways.make(noteOf(id, w.said, 'From the older InFlite on this device, where it had changed as well')); return { is: 'clash', to: `/note/${id}` }; }
  async function bring(w: Exclude<Work, { first: LeftThing }>): Promise<Outcome | null> {
    if (w.sort === 'file') {
      const folder = w.folder && idIn(await ways.find('folders', w.folder)), replaces = w.replaces && idIn(await ways.find('files', w.replaces));
      const f = await w.file(), put = (o: { folder?: string; replaces?: string } = {}) => ways.file(f, { from: w.from, ...o }), to = replaces ? { replaces } : folder ? { folder } : null;
      return { is: 'sent', to: `/file/${await (to ? put(to).catch((e: unknown) => { if (!NO_PLACE.has(codeOf(e))) throw e; return put(); }) : put())}` };
    }
    if (w.sort === 'half') { await ways.make(w.item); return { is: 'sent', to: w.item.type === 'task' ? `/item/${w.item.id}` : `/note/${w.item.id}` }; }
    if (w.sort === 'message') return w.went ? { is: 'sent' } : letter(w);
    // (not all of it is across yet: it goes on by itself, and is asked again the next time)
    const way = ways[w.sort]; if (!way) return null; if (await way()) { if (w.sort === 'chat') await notes.set('chats', [...new Set([...await notes.get<string[]>('chats') ?? [], ...w.ids])]); return { is: 'sent' }; } later = true; return null;
  }
  /** A draft, with its files. It may have been written months ago, so it's never sent from here. */
  async function letter(w: Extract<Work, { sort: 'message' }>): Promise<Outcome> {
    const had = at.get(w.id)!.files ?? [], put = had.some((f) => f && 'id' in f);
    // (Mail lets go of a file that's been a day without its message: they're still here, so they go again)
    try { return await draft(w, [...had]); } catch (e) { if (!put || codeOf(e) !== 'not_found') throw e; return draft(w, had.map((f) => f && 'id' in f ? undefined : f)); }
  }
  async function draft(w: Extract<Work, { sort: 'message' }>, files: NonNullable<Outcome['files']>): Promise<Outcome> {
    const { mail } = w, good = (l: string[]) => [...new Set(l.filter((a) => EMAIL.test(a)))].slice(0, 50), none: string[] = [], odd = [...mail.to, ...mail.cc, ...mail.bcc].filter((a) => !EMAIL.test(a)); let library = 0, size = 0;
    for (const [i, p] of mail.files.entries()) {
      const over = i >= 20 || size + p.size > ROOM; if (files[i] === undefined) {
        let got: NonNullable<Outcome['files']>[number] = null;
        if (p.bytes) { const f = new File([p.bytes], p.name, { type: p.type }); try { if (over) throw Object.assign(new Error(), { code: 'too_big' }); got = { id: await ways.attach(f) }; } catch (e) { /* (someone who hasn't been given Mail: it stays here whole, files and all, to be tried again once they have) */ if (codeOf(e) === 'not_allowed' || !FINAL.has(codeOf(e))) throw e; if (f.size) try { got = { to: await ways.file(f, { from: await idFor('att', who, w.id, String(i)) }) }; } catch (e2) { if (!FINAL.has(codeOf(e2))) throw e2; } } }
        files[i] = got; await note(w, { is: 'waiting', files: [...files] });
      }
      const f = files[i]; if (f && 'id' in f) size += p.size;
    }
    files.forEach((f, i) => { if (!f) none.push(mail.files[i]!.name); else if ('to' in f) library++; });
    // (only one that was to be sent there can go twice, not one that was still being written. That Mail saves its own draft of it by the queue's name for it, so there may be one though nothing here was told)
    const id = await idFor('msg', who, w.id), key = w.id.startsWith('message unsent ') ? null : w.id.slice('message '.length);
    if (key) { const l = await notes.get<Record<string, string>>(k.letters) ?? {}; if (!l[id]) await notes.set(k.letters, { ...l, [id]: w.id, [`g1_${w.twin ?? key}`]: w.id }); }
    try { await ways.draft(id, { to: good(mail.to), cc: good(mail.cc), bcc: good(mail.bcc), subject: mail.subject, text: mail.text, files: files.flatMap((f) => f && 'id' in f ? [f.id] : []), ...(key && KEY.test(key) ? { older: key } : {}) }); } catch (e) { if (codeOf(e) !== 'already_done') throw e; }
    const say = [library ? library === 1 ? 'One of its files was too big for Mail, so it’s in Files.' : `${library} of its files were too big for Mail, so they’re in Files.` : '', none.length ? `${none.slice(0, 5).join(', ')} couldn’t come with it, as ${none.length === 1 ? 'it wasn’t' : 'they weren’t'} on this device.` : '', odd.length ? `This wasn’t an email address, so it was left out: ${odd.slice(0, 3).join(', ')}.` : ''].filter(Boolean).join(' ');
    return { is: 'draft', to: `/mail/${id}`, ...(files.some(Boolean) ? { files } : {}), ...(say ? { say } : {}) };
  }
}
/** Someone settles some: they're let go, or tried again, or what the first generation won't take any more is kept as notes. */
export async function settle(ids: string[], as: 'left' | 'noted' | 'waiting', o: Pick<Run, 'ways' | 'notes' | 'left' | 'who'>): Promise<void> {
  const account = (await o.notes.get<Look>(`look ${o.who}`))?.account; if (!account) return; const k = names(account), { work } = await workOf(account, o.who, o.left);
  for (const w of work) if (ids.includes(w.id)) { const was = await o.notes.get<Outcome>(k.of(w.id)) ?? { is: 'waiting' }; let to = was.to;
    if (as === 'noted') { if (was.is !== 'waiting') continue; if (inWords(w.said) && !('gone' in w && w.gone)) { const id = await idFor('itm', o.who, w.id, 'noted'); await o.ways.make(noteOf(id, w.said, 'From the older InFlite, which had closed before this was sent')); to = `/note/${id}`; } }
    await o.notes.set(k.of(w.id), { is: as, ...(to ? { to } : {}), ...(was.say && as !== 'waiting' ? { say: was.say } : {}) } satisfies Outcome); }
  if (as === 'waiting') await o.notes.set(k.done, undefined);
}
