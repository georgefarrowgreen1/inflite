// Mail's own changes: archiving, putting off, drafts and sending. Each shows at once and is kept on this device until
// InFlite has it, so that it can be done with no connection and isn't lost when the page goes. A change to an item has
// its own queue (packages/client); mail isn't an item, so what it does waits here.
import { computed, signal } from '@preact/signals';
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { CallFailed, caller, sifted } from '@inflite/client';
import { say } from '@inflite/ui';
import { call, failed, kept, me, newId, online, refresh, same, writing } from '../data.ts';
import { begin as finding, early, found } from '../left/find.ts';
import { load } from '../load.ts';
import { at, go } from '../router.ts';
import { backTo, bodyOf, doneSaid, plain, type Changes, type Draft, type Piece, type Reading, type Row } from './mail.ts';

export type Job = { key: string; at: number; /** it's been asked for: InFlite may have done it, whether or not an answer came */ sent?: true; /** they've taken it back since: it's found out what was done, and that's put back */ back?: true } & ({ do: 'change'; thread: string; body: Changes } | { do: 'draft'; draft: Draft } | { do: 'send'; draft: Draft; /** someone's watching it go */ now?: boolean } | ({ do: 'bin'; id: string } & Version) | { do: 'read'; body: Reading; /** what's been marked so far, when one ask isn't enough, and in how many */ had?: string[]; asks?: number } | { do: 'sender'; body: Decision } | { do: 'wrong'; thread: string; body: BodyOf<'mail.wrong'> });
/** What was found in a conversation, but for what's just been said not to be right. */
export const foundNow = (r: Pick<Row, 'id' | 'found'>): Row['found'] => r.found.filter((f) => !under.value.some((j) => j.do === 'wrong' && j.thread === r.id && j.body.ref === f.ref && !j.body.undo));
/** What's been decided about a sender: where their mail goes, whether their pictures show, or that it's all spam. */
export type Decision = BodyOf<'mail.sender'>;
/** What each job says of how it was, for putting it back. */
type Before = AnswerOf<'mail.change'>['before'] | AnswerOf<'mail.sender'>['before'] | string[];
/** Which piece of writing a draft is, and what it was begun from. */
type Version = Pick<Draft, 'was' | 'line'>;
const NAME = 'mail.post', LINES = 'mail.lines';
/** What's still to go, oldest first. */
export const post = signal<Job[]>([]);
/** The same, as a screen shows it: what's been taken back isn't happening. */
export const under = computed(() => post.value.filter((j) => !j.back));
const settling = new Map<string, (b: Before | null) => void>(), again = () => refresh((_, service) => service === 'mail');
/** Those watching a message go, by its key: its id once it's gone, or null while it waits for a connection. */
const watching = new Map<string, { id: string; ok(id: string | null, /** what another device wrote is still in Drafts */ apart?: boolean): void; no(e: unknown): void }>();
const locked = <T>(name: string, go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request(name, go) as Promise<T> : go();
const unwatched = (j: Job): Job => { if (j.do !== 'send' || !j.now || watching.has(j.key)) return j; const { now: _, ...rest } = j; return rest; };
/** (another tab may have some of its own to send) */
const edit = (change: (all: Job[]) => Job[]) => writing(locked('inflite:post', async () => { const mine = who, had = await kept.get<Job[]>(NAME).catch(() => undefined) ?? post.peek(); if (mine !== who) return; const all = change(had).map(unwatched); post.value = all; await kept.set(NAME, all).catch(() => {}); }));
const isOf = (j: Job, id: string) => (j.do === 'draft' || j.do === 'send') && j.draft.id === id;
/** Without what's still to go of a draft, as something later says it all. One that's been asked for stays, to find out which version InFlite made of it: what comes after is written over that. */
const but = (all: Job[], id: string) => all.filter((j) => !isOf(j, id) || (j.do === 'draft' && j.sent));

/* ---- which version ---- */
/** Where a piece of writing here has got to: the draft InFlite keeps it in, and which version of that it is. It's read as each thing goes, so that every tab goes on from the last. */
interface Got { line: string; id: string; was: string }
const lines = async () => await kept.get<Got[]>(LINES).catch(() => undefined) ?? [], gotOf = async (line: string | undefined) => line ? (await lines()).find((g) => g.line === line) : undefined;
const now = async (d: Draft): Promise<Draft> => { const g = await gotOf(d.line); return g ? { ...d, id: g.id, was: g.was || undefined } : d; };
const follow = async (line: string | undefined, id: string, was: string) => { if (!line) return; const all = await lines(); await kept.set(LINES, [...all.filter((g) => g.line !== line), { line, id, was }].slice(-50)).catch(() => {}); };
/** Keeps a draft over the version it was written from. If another device has changed that one since, or sent it, InFlite puts this beside it, and it goes on from there. */
async function saves(d: Draft, key: string) {
  const mine = who, { id: at, ...body } = bodyOf(await now(d)), r = await call('mail.draft', { params: { id: at! }, body, key }); if (mine === who) await follow(d.line, r.id, r.saved); return r;
}

let more = false, going: Promise<void> | null = null, flying = '', begun = Promise.resolve();
/** Sends what's waiting, one after another in the order it was done, from one tab at a time. */
export function flush(): Promise<void> {
  more = true; return going ??= (async () => {
    await begun; while (more && online.peek()) { more = false; await locked('inflite:posting', async () => { const held = new Set<string>(); for (const j of post.peek()) if (post.peek().some((x) => x.key === j.key) && !held.has(about(j))) { const went = await run(j); if (went === 'later') held.add(about(j)); else if (!went) { more = false; return; } } }); }
  })().catch(() => { more = false; }).then(() => {
    going = null; if (more && online.peek()) return flush(); for (const [key, w] of watching) w.ok(post.peek().some((x) => x.key === key) ? null : w.id);
  });
}
/** What it's done to: when one has to wait, whatever's been done to the same thing since waits behind it. */
const about = (j: Job) => j.do === 'change' || j.do === 'wrong' ? j.thread : j.do === 'bin' ? j.id : j.do === 'read' ? 'read' : j.do === 'sender' ? j.body.address : j.draft.id;
let soon: ReturnType<typeof setTimeout> | undefined;
/** False: there's no connection, or nobody's signed in, or their account's on its way out, and the rest wait too. `later`: InFlite can't do this one just now (their mail may be moving), so it's kept, and asked again. */
async function run(j: Job): Promise<boolean | 'later'> {
  // (another tab may have signed in as somebody else, and this one not heard: nothing's sent as them)
  if (!await same()) return false; flying = j.key; let before: Before | null = null; const watcher = watching.get(j.key), mine = who;
  try {
    if ((backed(j) || (j.do === 'draft' && j.draft.line)) && !j.sent) await edit((all) => all.map((x) => x.key === j.key ? { ...x, sent: true } : x));
    if (j.do === 'change') before = (await call('mail.change', { params: { id: j.thread }, body: j.body, key: j.key })).before; else if (j.do === 'read') before = await readThem(j); else if (j.do === 'sender') before = (await call('mail.sender', { body: j.body, key: j.key })).before; else if (j.do === 'wrong') { await call('mail.wrong', { params: { id: j.thread }, body: j.body, key: j.key }); before = []; } else if (j.do === 'draft') { const { beside } = await saves(j.draft, j.key); if (beside && mine === who) say(beside === 'sent' ? `${titled(j.draft)} had already gone from another device. What you wrote here is in Drafts.` : `${titled(j.draft)} was changed on another device too. Both are in Drafts.`, () => go('/mail/box/drafts'), 'Open Drafts'); }
    else if (j.do === 'bin') { const { id, was } = await gotOf(j.line) ?? j; await call('mail.draft.remove', { params: { id }, query: was ? { was } : {}, key: j.key }); }
    else { const { id, beside } = await sendOne(j); if (watcher) watcher.ok(id, !!beside); else if (mine === who) say(beside ? `${titled(j.draft)} has gone. What you wrote on another device is in Drafts.` : `${titled(j.draft)} has gone`); }
  } catch (e) {
    const f = failed(e); if (mine !== who || f.code === 'offline' || f.code === 'signed_out' || f.field === 'leaving') { flying = ''; return false; }
    // (someone who's watching it go is told instead, and has it back as a draft)
    if (f.code === 'busy' && !watcher) { flying = ''; clearTimeout(soon); soon = setTimeout(() => void flush(), Math.min(Math.max(f.retry ?? 60, 1), 300) * 1000); return 'later'; }
    // (the owner has turned Mail off for them: what they wrote stays here in case it comes back, and what was to go doesn't, and they're told)
    if (f.code === 'not_allowed' && j.do !== 'send') { flying = ''; return 'later'; }
    before = partOf(post.peek().find((x) => x.key === j.key));
    // (sent, or gone, by another try or another device: that's what was wanted)
    if (f.code === 'already_done' && j.do === 'send') { if (watcher) watcher.ok(j.draft.id); }
    else if (!(f.code === 'already_done' && j.do !== 'change') && !(f.code === 'not_found' && j.do === 'bin')) {
      if (j.do !== 'send') { if (!isBack(j.key)) say(f.message); }
      // (it's a draft again in the same moment as it stops being sent, and whoever's writing it is told there, once)
      else { await edit((all) => [...all.filter((x) => !isOf(x, j.draft.id)), { key: newId('key'), at: Date.now(), do: 'draft', draft: j.draft }]); more = true; if (watcher) watcher.no(e); else { const { id } = await now(j.draft); say(`${titled(j.draft)} wasn’t sent. ${f.message}`, () => go(`/mail/${id}`), 'Open it'); } }
    }
  }
  if (mine !== who) { flying = ''; return false; } if (!isBack(j.key)) await again(); settling.get(j.key)?.(before); settling.delete(j.key);
  // (taken back meanwhile, what puts it back takes its place in the same moment, so that neither is ever lost by itself)
  await edit((all) => all.flatMap((x) => { if (x.key !== j.key) return [x]; const back = x.back && before ? backOf(x, before) : []; if (back.length) more = true; else if (x.back) void again(); return back; })); flying = ''; return true;
}
/** One that waited in the older Mail on this device goes from only one of the two (left/letters.ts). For nearly everyone there's nothing here to ask. */
const olders = async () => { if (early()) return null; await finding(); return found.peek() ? load.quietly(() => import('../left/go.ts')) : null; };
/** Whether the older Mail has sent one that waited there, by its name for it. A device that never had it asks this; one that did knows already. */
export const wentThere = async (key: string) => !!(await call('mail.left', { query: { keys: key } })).there?.includes(key);
async function sendOne(j: Job & { do: 'send' }): Promise<AnswerOf<'mail.send'>> {
  const back = await (await olders())?.sending(j.draft.id);
  // (with no answer it may have gone, so it stays marked)
  const mine = who, d = await now(j.draft); try { const r = await call('mail.send', { body: bodyOf(d), key: j.key }); if (mine === who) await follow(d.line, r.id, d.was ?? ''); return r; } catch (e) {
    const { code } = failed(e); if (!['offline', 'broken', 'already_done'].includes(code)) await back?.(); if (code !== 'already_done' || !d.was) throw e;
    // (by an earlier try of this one, which is what was wanted; or by another device, and then what's here may say something else. InFlite can tell, and keeps that)
    let r: AnswerOf<'mail.draft'>; try { r = await saves(j.draft, `${j.key}.kept`); } catch (x) { throw failed(x).code === 'already_done' ? e : x; } if (!r.beside) throw e; throw new CallFailed('cannot', 'It had already gone from another device. What you wrote here is in Drafts.');
  }
}
const unmark = (id: string) => olders().then((o) => o?.unsent(id)).catch(() => {});
const isBack = (key: string) => !!post.peek().find((x) => x.key === key)?.back;
/** Kinds that can be taken back once InFlite has done them. */
const backed = (j: Job) => j.do === 'change' || j.do === 'read' || j.do === 'sender' || j.do === 'wrong';
/** What puts one back, from what it says of how things were. */
function backOf(j: Job, was: Before): Job[] {
  const now = () => ({ key: newId('key'), at: Date.now() });
  if (j.do === 'change') return [{ ...now(), do: 'change', thread: j.thread, body: backTo(was as AnswerOf<'mail.change'>['before'], j.body, Date.now()) }];
  if (j.do === 'read') { const ids = was as string[]; return Array.from({ length: Math.ceil(ids.length / 1000) }, (_, i): Job => ({ ...now(), do: 'read', body: { until: j.body.until, unread: true, threads: ids.slice(i * 1000, i * 1000 + 1000) } })); }
  if (j.do === 'sender') { const b = was as AnswerOf<'mail.sender'>['before'], { address, sort, pictures, unwanted, known } = j.body; return [{ ...now(), do: 'sender', body: { address, ...(sort === undefined ? {} : { sort: b.sort }), ...(pictures === undefined ? {} : { pictures: b.pictures }), ...(unwanted === undefined && !known ? {} : { unwanted: b.unwanted }), ...(known === undefined ? {} : { known: !!b.known }) } }]; }
  if (j.do === 'wrong') return [{ ...now(), do: 'wrong', thread: j.thread, body: { ref: j.body.ref, undo: true } }]; return [];
}
/** All of it, however many asks that takes. Each has a key of its own, so a try that's cut short does nothing twice, and how far it's got is kept, to go on from or to put back. */
async function readThem({ key, body, had = [], asks = 0 }: Job & { do: 'read' }): Promise<string[]> {
  const mine = who; for (;;) { const r = await call('mail.read', { body, key: asks ? `${key}.${asks}` : key }); if (mine !== who) return had; had = [...new Set([...had, ...r.threads])]; asks++; if (!r.more || asks === 100) return had; await edit((all) => all.map((j) => j.key === key ? { ...j, had, asks } : j)); if (isBack(key)) return had; }
}
/** What a job had done by the time it stopped. */
const partOf = (j: Job | undefined): string[] | null => j?.do === 'read' && j.had?.length ? j.had : null;
/** (said on whatever page they're on by then, and Mail may be locked on this iPhone) */
const titled = (d: Draft) => sifted('mail', true) && d.subject.trim() ? `“${plain(d.subject).slice(0, 60)}”` : 'Your message';
async function add(jobs: Job[]): Promise<void> { await edit((all) => [...all, ...jobs]); void flush(); }

/** Does this to some conversations, says so, and gives the way back. `when` is how a time is said. */
export function change(threads: string[], body: Changes, o: { quiet?: boolean; when?: string } = {}): void {
  doing(threads.map((thread): Job => ({ key: newId('key'), at: Date.now(), do: 'change', thread, body })), o.quiet ? null : doneSaid(body, threads.length, o.when));
}
/** Marks a whole list as read. `n`: how many of those shown aren't, to say so. What's come since `until` stays unread. */
export function readAll(body: Omit<Reading, 'unread'>, n: number): void { doing([{ key: newId('key'), at: Date.now(), do: 'read', body: { ...body, unread: false } }], n ? `Marked ${n} as read` : 'All marked as read'); }
/** Decides something about a sender, for all their mail. `said`: "Mail from Zara goes to Updates". */
export function decide(body: Decision, said: string): void { doing([{ key: newId('key'), at: Date.now(), do: 'sender', body }], said); }
/** Something found in a message isn't right: it goes, and isn't looked for again from them. `said`: "InFlite won’t look for bookings from Zara again". */
export function notRight(thread: string, ref: string, said: string): void { doing([{ key: newId('key'), at: Date.now(), do: 'wrong', thread, body: { ref } }], said); }
function doing(jobs: Job[], said: string | null): void {
  const was = new Map<string, Before | null>(); if (said) for (const j of jobs) settling.set(j.key, (b) => was.set(j.key, b)); void add(jobs); const mine = who; if (said) say(said, () => { if (mine === who) void undo(jobs, was); });
}
async function undo(jobs: Job[], was: Map<string, Before | null>): Promise<void> {
  // (one that was never asked for needn't be. One that was may have been done, though no answer came: it's asked again with the key it had, and then put back)
  await edit((all) => { const left = new Map(all.map((j) => [j.key, j])), mine = new Set(jobs.map((j) => j.key)); return [...all.flatMap((j) => !mine.has(j.key) ? [j] : j.sent || partOf(j) || j.key === flying ? [{ ...j, back: true as const }] : []), ...jobs.flatMap((j) => { const b = was.get(j.key); return b && !left.has(j.key) ? backOf(j, b) : []; })]; });
  for (const j of jobs) if (!post.peek().some((x) => x.key === j.key)) settling.delete(j.key); void flush();
}

/* ---- drafts ---- */
/** Keeps what's been written so far. Only the latest is worth keeping. */
export const keepDraft = (draft: Draft): Promise<void> => edit((all) => [...all.filter((j) => !(j.do === 'draft' && j.draft.id === draft.id && !j.sent)), { key: newId('key'), at: Date.now(), do: 'draft', draft }]);
/** This device's own copy of one that InFlite hasn't got yet. */
export const draftHere = (id: string): Draft | null => { const j = post.value.findLast((j) => isOf(j, id) || (j.do === 'bin' && j.id === id)); return j && (j.do === 'draft' || j.do === 'send') ? j.draft : null; };
/** Deletes it. `of`: which version they mean, so that one another device has changed since isn't lost with it. */
export async function binDraft(id: string, { was, line }: Version = {}): Promise<void> { await edit((all) => [...but(all, id), { key: newId('key'), at: Date.now(), do: 'bin', id, ...(was && { was }), ...(line && { line }) }]); void flush(); }
/** Drafts that are still to go, each once, as it was last written. */
export const drafting = (jobs: Job[]): (Job & { do: 'draft' })[] => jobs.flatMap((j, i) => j.do === 'draft' && !jobs.some((k, n) => n > i && about(k) === j.draft.id) ? [j] : []);
/** The lines of Drafts that only this device has. */
export const draftRows = (jobs: Job[]): Row[] => drafting(jobs).map((j) => ({ id: j.draft.id, subject: j.draft.subject || 'No subject', from: j.draft.to.length ? `To ${plain(j.draft.to[0]!.name) || j.draft.to[0]!.address}` : 'To nobody yet', address: j.draft.to[0]?.address ?? '', preview: j.draft.text.slice(0, 200), at: new Date(j.at).toISOString(), unread: false, count: 1, labels: ['Draft'], files: j.draft.files.length, found: [] }));

/* ---- sending ---- */
/** Sends it. It can be taken back until it leaves; with no connection it's kept, and goes by itself. Throws when it can't go as it is.
 *  Until InFlite says it has it, it's in what's waiting: if the page goes first it's sent next time, with the same key and id, so only once. */
export async function send(draft: Draft): Promise<void> {
  const key = newId('key'), d = { ...draft }; let watch = () => {}, apart = false; const gone = new Promise<string | null>((ok, no) => { watch = () => { watching.set(key, { id: d.id, ok: (id, beside) => { apart ||= !!beside; ok(id); }, no }); }; }); gone.catch(() => {});
  try {
    await edit((all) => { watch(); return [...but(all, d.id), { key, at: Date.now(), do: 'send', draft: d, now: true }]; }); void flush(); const id = await gone;
    if (id) say(apart ? 'Sent. What you wrote on another device is in Drafts.' : 'Sent', () => { void takeBack(id); }); else { watching.delete(key); void edit((all) => all); say('It’ll go when you’re back online', () => { void hold(d); }, 'Take it back'); }
  } finally { watching.delete(key); }
}
/** Takes back one that's only waiting for a connection. */
export async function hold(d: Draft): Promise<void> {
  // (never while it's on its way: then it's either here to be kept, or there to be taken back)
  const here = await locked('inflite:posting', async () => { if (!post.peek().some((j) => j.do === 'send' && j.draft.id === d.id)) return false; await edit((all) => all.filter((j) => !(j.do === 'send' && j.draft.id === d.id))); await keepDraft(d); return true; });
  if (!here) return takeBack(d.id); void unmark(d.id); go(`/mail/${d.id}`); void flush();
}
/** Takes back one that hasn't left yet, or that couldn't be sent, and opens it, unless they've gone somewhere else meanwhile. */
export async function takeBack(id: string): Promise<void> { const from = at.peek().path; try { const { draft } = await call('mail.unsend', { params: { id } }); /* (as it was sent is the version it goes on from) */ for (const g of await lines()) if (g.id === id) await follow(g.line, id, draft.at); void unmark(id); await again(); if (at.peek().path === from) go(`/mail/${id}`); } catch (e) { say(failed(e).message); } }

/* ---- files ---- */
/** A `fetch` that says how much has gone up, which the browser's own can't. */
const counted = (told: (done: number) => void) => (url: string, o: RequestInit) => new Promise<Response>((ok, no) => {
  const x = new XMLHttpRequest(); x.open(o.method ?? 'POST', url); for (const [k, v] of Object.entries(o.headers as Record<string, string>)) x.setRequestHeader(k, v); x.withCredentials = true; x.upload.onprogress = (e) => { if (e.lengthComputable) told(e.loaded / e.total); };
  x.onload = () => ok(new Response(x.status === 204 ? null : x.responseText, { status: x.status, headers: { 'content-type': x.getResponseHeader('content-type') ?? '' } })); x.onerror = () => no(new TypeError('no connection')); x.onabort = () => no(o.signal?.reason ?? new DOMException('stopped', 'AbortError'));
  if (o.signal?.aborted) return x.abort(); o.signal?.addEventListener('abort', () => x.abort()); x.send(o.body as Blob);
});
export async function attach(file: File, told: (done: number) => void, signal: AbortSignal): Promise<Piece> {
  const put = caller({ fetch: counted(told) as typeof fetch, who: () => me.peek()?.account }), name = file.name.slice(0, 255) || 'File', mime = file.type || 'application/octet-stream'; const { id, size } = await put('mail.attach', { query: { name, mime }, body: file, signal }); return { id, name, mime, size };
}

/* ---- keeping at it ---- */
/** What was waiting when the page was last open goes as soon as it can. */
export function begin() { const mine = who; begun = kept.get<Job[]>(NAME).then((all) => { if (mine === who) post.value = (all ?? []).map(unwatched); }, () => {}); void flush(); }
let who = me.peek()?.account, leaves = me.peek()?.leaves;
me.subscribe((m) => { const stays = !!leaves && !m?.leaves; leaves = m?.leaves; if (m?.account !== who) { who = m?.account; post.value = []; if (m) begin(); } else if (stays) void flush(); }); if (who) begin();
online.subscribe((yes) => { if (yes) void flush(); });
