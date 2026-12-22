// Mail's own changes: archiving, putting off, drafts and sending. Each shows at once and is kept on this device until
// InFlite has it, so that it can be done with no connection and isn't lost when the page goes. A change to an item has
// its own queue (packages/client); mail isn't an item, so what it does waits here.
import { signal } from '@preact/signals';
import type { AnswerOf } from '@inflite/contract';
import { caller } from '@inflite/client';
import { say } from '@inflite/ui';
import { call, failed, kept, me, newId, online, refresh } from '../data.ts';
import { go } from '../router.ts';
import { backTo, bodyOf, doneSaid, plain, type Changes, type Draft, type Piece, type Row } from './mail.ts';

export type Job = { key: string; at: number } & ({ do: 'change'; thread: string; body: Changes } | { do: 'draft'; draft: Draft } | { do: 'send'; draft: Draft; told?: boolean } | { do: 'bin'; id: string });
type Before = AnswerOf<'mail.change'>['before'];
const NAME = 'mail.post';
/** What's still to go, oldest first. */
export const post = signal<Job[]>([]);
const settling = new Map<string, (b: Before | null) => void>(), again = () => refresh((_, service) => service === 'mail');
const locked = <T>(name: string, go: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request(name, go) as Promise<T> : go();
/** (another tab may have some of its own to send) */
const edit = (change: (all: Job[]) => Job[]) => locked('inflite:post', async () => { const all = change(await kept.get<Job[]>(NAME).catch(() => undefined) ?? post.peek()); post.value = all; await Promise.resolve(kept.set(NAME, all)).catch(() => {}); });
const drop = (key: string) => edit((all) => all.filter((j) => j.key !== key));

let more = false, going = false, flying = '';
/** Sends what's waiting, one after another in the order it was done. */
export async function flush(): Promise<void> {
  more = true; if (going) return; going = true;
  try { await locked('inflite:posting', async () => { while (more && online.peek()) { more = false; for (const j of post.peek()) if (post.peek().some((x) => x.key === j.key) && !await run(j)) return; } }); } finally { going = false; }
}
/** False: there's no connection, and the rest wait too. */
async function run(j: Job): Promise<boolean> {
  flying = j.key; let before: Before | null = null;
  try {
    if (j.do === 'change') before = (await call('mail.change', { params: { id: j.thread }, body: j.body, key: j.key })).before; else if (j.do === 'draft') { const { id: _, ...body } = bodyOf(j.draft); await call('mail.draft', { params: { id: j.draft.id }, body, key: j.key }); } else if (j.do === 'bin') await call('mail.draft.remove', { params: { id: j.id }, key: j.key });
    else { await call('mail.send', { body: bodyOf(j.draft), key: j.key }); if (j.told) say(`${titled(j.draft)} has gone`); }
  } catch (e) {
    const f = failed(e); if (f.code === 'offline') { flying = ''; return false; }
    // (sent, or gone, by another try or another device: that's what was wanted)
    if (!(f.code === 'already_done' && j.do !== 'change') && !(f.code === 'not_found' && j.do === 'bin')) { if (j.do === 'send') { await keepDraft(j.draft); say(`${titled(j.draft)} wasn’t sent. ${f.message}`, () => go(`/mail/${j.draft.id}`), 'Open it'); } else say(f.message); }
  }
  await again(); await drop(j.key); settling.get(j.key)?.(before); settling.delete(j.key); flying = ''; return true;
}
const titled = (d: Draft) => d.subject.trim() ? `“${plain(d.subject).slice(0, 60)}”` : 'Your message';
async function add(jobs: Job[]): Promise<void> { await edit((all) => [...all, ...jobs]); void flush(); }

/** Does this to some conversations, says so, and gives the way back. `when` is how a time is said. */
export function change(threads: string[], body: Changes, o: { quiet?: boolean; when?: string } = {}): void {
  const jobs = threads.map((thread): Job => ({ key: newId('key'), at: Date.now(), do: 'change', thread, body })), was = jobs.map((j) => new Promise<Before | null>((f) => settling.set(j.key, f)));
  void add(jobs); if (o.quiet) return;
  say(doneSaid(body, threads.length, o.when), () => { void undo(jobs, was, body); });
}
async function undo(jobs: Job[], was: Promise<Before | null>[], body: Changes): Promise<void> {
  // (one that hasn't gone yet needn't)
  const mine = new Set(jobs.map((j) => j.key)), never = new Set<string>(); await edit((all) => all.filter((j) => { const early = mine.has(j.key) && j.key !== flying; if (early) never.add(j.key); return !early; }));
  const left = jobs.flatMap((j, i) => never.has(j.key) || j.do !== 'change' ? [] : [{ thread: j.thread, was: was[i]! }]), back = await Promise.all(left.map((x) => x.was)); for (const k of never) settling.delete(k);
  await add(left.flatMap((x, i): Job[] => back[i] ? [{ key: newId('key'), at: Date.now(), do: 'change', thread: x.thread, body: backTo(back[i]!, body, Date.now()) }] : []));
}

/* ---- drafts ---- */
/** Keeps what's been written so far. Only the latest is worth keeping. */
export const keepDraft = (draft: Draft): Promise<void> => edit((all) => [...all.filter((j) => !(j.do === 'draft' && j.draft.id === draft.id)), { key: newId('key'), at: Date.now(), do: 'draft', draft }]);
/** This device's own copy of one that InFlite hasn't got yet. */
export const draftHere = (id: string): Draft | null => { for (const j of post.value) if ((j.do === 'draft' || j.do === 'send') && j.draft.id === id) return j.draft; return null; };
export async function binDraft(id: string): Promise<void> { await edit((all) => [...all.filter((j) => !((j.do === 'draft' || j.do === 'send') && j.draft.id === id)), { key: newId('key'), at: Date.now(), do: 'bin', id }]); void flush(); }
/** The lines of Drafts that only this device has. */
export const draftRows = (jobs: Job[]): Row[] => jobs.flatMap((j) => j.do === 'draft' ? [{ id: j.draft.id, subject: j.draft.subject || 'No subject', from: j.draft.to.length ? `To ${plain(j.draft.to[0]!.name) || j.draft.to[0]!.address}` : 'To nobody yet', address: j.draft.to[0]?.address ?? '', preview: j.draft.text.slice(0, 200), at: new Date(j.at).toISOString(), unread: false, count: 1, labels: ['Draft'], files: j.draft.files.length, found: [] }] : []);

/* ---- sending ---- */
/** Sends it. It can be taken back until it leaves; with no connection it's kept, and goes by itself. Throws when it can't go as it is. */
export async function send(draft: Draft): Promise<void> {
  const key = newId('key'), d = { ...draft }; await edit((all) => all.filter((j) => !(j.do === 'draft' && j.draft.id === d.id)));
  try {
    if (!online.peek()) throw Object.assign(new Error(), { away: true }); const { id } = await call('mail.send', { body: bodyOf(d), key }); void again();
    say('Sent', () => { void takeBack(id); });
  } catch (e) {
    // (it may have arrived all the same. It's asked again with the same key and id, so it's only ever sent once)
    if ((e as { away?: boolean }).away || failed(e).code === 'offline') { await add([{ key, at: Date.now(), do: 'send', draft: d, told: true }]); say('It’ll go when you’re back online', () => { void hold(d); }, 'Take it back'); return; }
    if (failed(e).code === 'already_done') { void again(); say('It’s already been sent'); return; } await keepDraft(d); throw e;
  }
}
/** Takes back one that's only waiting for a connection. */
export async function hold(d: Draft): Promise<void> { if (!post.peek().some((j) => j.do === 'send' && j.draft.id === d.id)) return takeBack(d.id); await edit((all) => all.filter((j) => !(j.do === 'send' && j.draft.id === d.id))); await keepDraft(d); go(`/mail/${d.id}`); void flush(); }
/** Takes back one that hasn't left yet, or that couldn't be sent, and opens it. */
export async function takeBack(id: string): Promise<void> { try { await call('mail.unsend', { params: { id } }); await again(); go(`/mail/${id}`); } catch (e) { say(failed(e).message); } }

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
async function begin() { post.value = await kept.get<Job[]>(NAME).catch(() => undefined) ?? []; void flush(); }
let who = me.peek()?.account; me.subscribe((m) => { if (m?.account !== who) { who = m?.account; post.value = []; if (m) void begin(); } }); if (who) void begin();
online.subscribe((yes) => { if (yes) void flush(); });
