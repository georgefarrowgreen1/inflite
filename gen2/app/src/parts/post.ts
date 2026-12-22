// Mail's own changes: archiving, putting off, drafts and sending. Each shows at once and is kept on this device until
// InFlite has it, so that it can be done with no connection and isn't lost when the page goes. A change to an item has
// its own queue (packages/client); mail isn't an item, so what it does waits here.
import { signal } from '@preact/signals';
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { caller } from '@inflite/client';
import { say } from '@inflite/ui';
import { call, failed, kept, me, newId, online, refresh, writing } from '../data.ts';
import { at, go } from '../router.ts';
import { backTo, bodyOf, doneSaid, plain, type Changes, type Draft, type Piece, type Reading, type Row } from './mail.ts';

export type Job = { key: string; at: number } & ({ do: 'change'; thread: string; body: Changes } | { do: 'draft'; draft: Draft } | { do: 'send'; draft: Draft; /** someone's watching it go */ now?: boolean } | { do: 'bin'; id: string } | { do: 'read'; body: Reading; /** what's been marked so far, when one ask isn't enough, and in how many */ had?: string[]; asks?: number } | { do: 'sender'; body: Decision });
/** What's been decided about a sender: where their mail goes, whether their pictures show, or that it's all spam. */
export type Decision = BodyOf<'mail.sender'>;
/** What each job says of how it was, for putting it back. */
type Before = AnswerOf<'mail.change'>['before'] | AnswerOf<'mail.sender'>['before'] | string[];
const NAME = 'mail.post';
/** What's still to go, oldest first. */
export const post = signal<Job[]>([]);
const settling = new Map<string, (b: Before | null) => void>(), again = () => refresh((_, service) => service === 'mail');
/** Those watching a message go, by its key: its id once it's gone, or null while it waits for a connection. */
const watching = new Map<string, { id: string; ok(id: string | null): void; no(e: unknown): void }>();
const locked = <T>(name: string, go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request(name, go) as Promise<T> : go();
const unwatched = (j: Job): Job => { if (j.do !== 'send' || !j.now || watching.has(j.key)) return j; const { now: _, ...rest } = j; return rest; };
/** (another tab may have some of its own to send) */
const edit = (change: (all: Job[]) => Job[]) => writing(locked('inflite:post', async () => { const mine = who, had = await kept.get<Job[]>(NAME).catch(() => undefined) ?? post.peek(); if (mine !== who) return; const all = change(had).map(unwatched); post.value = all; await kept.set(NAME, all).catch(() => {}); }));
const drop = (key: string) => edit((all) => all.filter((j) => j.key !== key));
const isOf = (j: Job, id: string) => (j.do === 'draft' || j.do === 'send') && j.draft.id === id;

let more = false, going: Promise<void> | null = null, flying = '', begun = Promise.resolve();
/** Sends what's waiting, one after another in the order it was done, from one tab at a time. */
export function flush(): Promise<void> {
  more = true; return going ??= (async () => {
    await begun; while (more && online.peek()) { more = false; await locked('inflite:posting', async () => { for (const j of post.peek()) if (post.peek().some((x) => x.key === j.key) && !await run(j)) { more = false; return; } }); }
  })().catch(() => { more = false; }).then(() => {
    going = null; if (more && online.peek()) return flush(); for (const [key, w] of watching) w.ok(post.peek().some((x) => x.key === key) ? null : w.id);
  });
}
/** False: there's no connection, or nobody's signed in, and the rest wait too. */
async function run(j: Job): Promise<boolean> {
  flying = j.key; let before: Before | null = null; const watcher = watching.get(j.key), mine = who;
  try {
    if (j.do === 'change') before = (await call('mail.change', { params: { id: j.thread }, body: j.body, key: j.key })).before; else if (j.do === 'read') before = await readThem(j); else if (j.do === 'sender') before = (await call('mail.sender', { body: j.body, key: j.key })).before; else if (j.do === 'draft') { const { id: _, ...body } = bodyOf(j.draft); await call('mail.draft', { params: { id: j.draft.id }, body, key: j.key }); } else if (j.do === 'bin') await call('mail.draft.remove', { params: { id: j.id }, key: j.key });
    else { const { id } = await call('mail.send', { body: bodyOf(j.draft), key: j.key }); if (watcher) watcher.ok(id); else say(`${titled(j.draft)} has gone`); }
  } catch (e) {
    const f = failed(e); if (mine !== who || f.code === 'offline' || f.code === 'signed_out') { flying = ''; return false; } before = partOf(post.peek().find((x) => x.key === j.key));
    // (sent, or gone, by another try or another device: that's what was wanted)
    if (f.code === 'already_done' && j.do === 'send') { if (watcher) watcher.ok(j.draft.id); }
    else if (!(f.code === 'already_done' && j.do !== 'change') && !(f.code === 'not_found' && j.do === 'bin')) {
      if (j.do !== 'send') say(f.message);
      // (it's a draft again in the same moment as it stops being sent, and whoever's writing it is told there, once)
      else { await edit((all) => [...all.filter((x) => !isOf(x, j.draft.id)), { key: newId('key'), at: Date.now(), do: 'draft', draft: j.draft }]); more = true; if (watcher) watcher.no(e); else say(`${titled(j.draft)} wasn’t sent. ${f.message}`, () => go(`/mail/${j.draft.id}`), 'Open it'); }
    }
  }
  if (mine !== who) { flying = ''; return false; } await again(); await drop(j.key); settling.get(j.key)?.(before); settling.delete(j.key); flying = ''; return true;
}
/** All of it, however many asks that takes. Each has a key of its own, so a try that's cut short does nothing twice, and how far it's got is kept, to go on from or to put back. */
async function readThem({ key, body, had = [], asks = 0 }: Job & { do: 'read' }): Promise<string[]> {
  for (;;) { const r = await call('mail.read', { body, key: asks ? `${key}.${asks}` : key }); had = [...new Set([...had, ...r.threads])]; asks++; if (!r.more || asks === 100) return had; await edit((all) => all.map((j) => j.key === key ? { ...j, had, asks } : j)); }
}
/** What a job had done by the time it stopped. */
const partOf = (j: Job | undefined): string[] | null => j?.do === 'read' && j.had?.length ? j.had : null;
const titled = (d: Draft) => d.subject.trim() ? `“${plain(d.subject).slice(0, 60)}”` : 'Your message';
async function add(jobs: Job[]): Promise<void> { await edit((all) => [...all, ...jobs]); void flush(); }

/** Does this to some conversations, says so, and gives the way back. `when` is how a time is said. */
export function change(threads: string[], body: Changes, o: { quiet?: boolean; when?: string } = {}): void {
  const now = threads.map((thread): Job => ({ key: newId('key'), at: Date.now(), do: 'change', thread, body }));
  doing(now, o.quiet ? null : doneSaid(body, threads.length, o.when), (j, was) => j.do === 'change' ? [{ key: newId('key'), at: Date.now(), do: 'change', thread: j.thread, body: backTo(was as AnswerOf<'mail.change'>['before'], body, Date.now()) }] : []);
}
/** Marks a whole list as read. `n`: how many of those shown aren't, to say so. What's come since `until` stays unread. */
export function readAll(body: Omit<Reading, 'unread'>, n: number): void {
  doing([{ key: newId('key'), at: Date.now(), do: 'read', body: { ...body, unread: false } }], n ? `Marked ${n} as read` : 'All marked as read', (_, was) => { const ids = was as string[]; return Array.from({ length: Math.ceil(ids.length / 1000) }, (_, i): Job => ({ key: newId('key'), at: Date.now(), do: 'read', body: { until: body.until, unread: true, threads: ids.slice(i * 1000, i * 1000 + 1000) } })); });
}
/** Decides something about a sender, for all their mail. `said`: "Mail from Zara goes to Updates". */
export function decide(body: Decision, said: string): void {
  doing([{ key: newId('key'), at: Date.now(), do: 'sender', body }], said, (_, was) => { const b = was as AnswerOf<'mail.sender'>['before']; return [{ key: newId('key'), at: Date.now(), do: 'sender', body: { address: body.address, ...(body.sort === undefined ? {} : { sort: b.sort }), ...(body.pictures === undefined ? {} : { pictures: b.pictures }), ...(body.unwanted === undefined ? {} : { unwanted: b.unwanted }) } }]; });
}
function doing(jobs: Job[], said: string | null, back: (j: Job, was: Before) => Job[]): void {
  const was = jobs.map((j) => new Promise<Before | null>((f) => settling.set(j.key, f))); void add(jobs); if (said) say(said, () => { void undo(jobs, was, back); });
}
async function undo(jobs: Job[], was: Promise<Before | null>[], how: (j: Job, was: Before) => Job[]): Promise<void> {
  // (one that hasn't gone yet needn't: only what it had done, if it was cut off part way, is put back)
  const mine = new Set(jobs.map((j) => j.key)), never = new Map<string, Job>(); await edit((all) => all.filter((j) => { const early = mine.has(j.key) && j.key !== flying; if (early) never.set(j.key, j); return !early; }));
  const left = jobs.flatMap((j, i) => never.has(j.key) ? [] : [{ j, was: was[i]! }]), back = await Promise.all(left.map((x) => x.was)); for (const k of never.keys()) settling.delete(k);
  await add([...[...never.values()].flatMap((j) => { const had = partOf(j); return had ? how(j, had) : []; }), ...left.flatMap((x, i) => back[i] ? how(x.j, back[i]!) : [])]);
}

/* ---- drafts ---- */
/** Keeps what's been written so far. Only the latest is worth keeping. */
export const keepDraft = (draft: Draft): Promise<void> => edit((all) => [...all.filter((j) => !(j.do === 'draft' && j.draft.id === draft.id)), { key: newId('key'), at: Date.now(), do: 'draft', draft }]);
/** This device's own copy of one that InFlite hasn't got yet. */
export const draftHere = (id: string): Draft | null => { for (const j of post.value) if ((j.do === 'draft' || j.do === 'send') && j.draft.id === id) return j.draft; return null; };
export async function binDraft(id: string): Promise<void> { await edit((all) => [...all.filter((j) => !isOf(j, id)), { key: newId('key'), at: Date.now(), do: 'bin', id }]); void flush(); }
/** The lines of Drafts that only this device has. */
export const draftRows = (jobs: Job[]): Row[] => jobs.flatMap((j) => j.do === 'draft' ? [{ id: j.draft.id, subject: j.draft.subject || 'No subject', from: j.draft.to.length ? `To ${plain(j.draft.to[0]!.name) || j.draft.to[0]!.address}` : 'To nobody yet', address: j.draft.to[0]?.address ?? '', preview: j.draft.text.slice(0, 200), at: new Date(j.at).toISOString(), unread: false, count: 1, labels: ['Draft'], files: j.draft.files.length, found: [] }] : []);

/* ---- sending ---- */
/** Sends it. It can be taken back until it leaves; with no connection it's kept, and goes by itself. Throws when it can't go as it is.
 *  Until InFlite says it has it, it's in what's waiting: if the page goes first it's sent next time, with the same key and id, so only once. */
export async function send(draft: Draft): Promise<void> {
  const key = newId('key'), d = { ...draft }; let watch = () => {}; const gone = new Promise<string | null>((ok, no) => { watch = () => { watching.set(key, { id: d.id, ok, no }); }; }); gone.catch(() => {});
  try {
    await edit((all) => { watch(); return [...all.filter((j) => !isOf(j, d.id)), { key, at: Date.now(), do: 'send', draft: d, now: true }]; }); void flush(); const id = await gone;
    if (id) say('Sent', () => { void takeBack(id); }); else { watching.delete(key); void edit((all) => all); say('It’ll go when you’re back online', () => { void hold(d); }, 'Take it back'); }
  } finally { watching.delete(key); }
}
/** Takes back one that's only waiting for a connection. */
export async function hold(d: Draft): Promise<void> {
  // (never while it's on its way: then it's either here to be kept, or there to be taken back)
  const here = await locked('inflite:posting', async () => { if (!post.peek().some((j) => j.do === 'send' && j.draft.id === d.id)) return false; await edit((all) => all.filter((j) => !(j.do === 'send' && j.draft.id === d.id))); await keepDraft(d); return true; });
  if (!here) return takeBack(d.id); go(`/mail/${d.id}`); void flush();
}
/** Takes back one that hasn't left yet, or that couldn't be sent, and opens it, unless they've gone somewhere else meanwhile. */
export async function takeBack(id: string): Promise<void> { const from = at.peek().path; try { await call('mail.unsend', { params: { id } }); await again(); if (at.peek().path === from) go(`/mail/${id}`); } catch (e) { say(failed(e).message); } }

/* ---- files ---- */
/** A `fetch` that says how much has gone up, which the browser's own can't. */
const counted = (told: (done: number) => void) => (url: string, o: RequestInit) => new Promise<Response>((ok, no) => {
  const x = new XMLHttpRequest(); x.open(o.method ?? 'POST', url); for (const [k, v] of Object.entries(o.headers as Record<string, string>)) x.setRequestHeader(k, v); x.withCredentials = true; x.upload.onprogress = (e) => { if (e.lengthComputable) told(e.loaded / e.total); };
  x.onload = () => ok(new Response(x.status === 204 ? null : x.responseText, { status: x.status, headers: { 'content-type': x.getResponseHeader('content-type') ?? '' } })); x.onerror = () => no(new TypeError('no connection')); x.onabort = () => no(o.signal?.reason ?? new DOMException('stopped', 'AbortError'));
  if (o.signal?.aborted) return x.abort(); o.signal?.addEventListener('abort', () => x.abort()); x.send(o.body as Blob);
});
export async function attach(file: File, told: (done: number) => void, signal: AbortSignal): Promise<Piece> {
  const put = caller({ fetch: counted(told) as typeof fetch }), name = file.name.slice(0, 255) || 'File', mime = file.type || 'application/octet-stream'; const { id, size } = await put('mail.attach', { query: { name, mime }, body: file, signal }); return { id, name, mime, size };
}

/* ---- keeping at it ---- */
/** What was waiting when the page was last open goes as soon as it can. */
function begin() { const mine = who; begun = kept.get<Job[]>(NAME).then((all) => { if (mine === who) post.value = (all ?? []).map(unwatched); }, () => {}); void flush(); }
let who = me.peek()?.account; me.subscribe((m) => { if (m?.account !== who) { who = m?.account; post.value = []; if (m) begin(); } }); if (who) begin();
online.subscribe((yes) => { if (yes) void flush(); });
