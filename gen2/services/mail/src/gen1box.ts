// The owner's first-generation mailbox, beside their mail here. It stays where it is: this asks Gen 1's own Mail, as
// them, through a service binding, and says the answers the way Gen 2 does. An id from there starts g1_.
import { Refused, type Actor, type AnswerOf, type BodyOf } from '@inflite/contract';
import { b64u, iso, isoOr } from '@inflite/server';
import { clean } from './clean.ts';
import { MB, MIN, broke, lower, type Chip, type Env, type FileRow, type Who } from './env.ts';
import { flat } from './mime.ts';
import { subjectOf, type Box, type MailMessage, type MailRow } from './store.ts';
import { inWords } from './plainer.ts';
import { forOlder } from './search.ts';

const SITE = 'https://email.inflite.ai', PRE = 'g1_', NAME = 'the older InFlite';
export const isGen1 = (id: string) => id.startsWith(PRE);
const there = (id: string) => { const x = id.slice(PRE.length); if (!/^[\w-]{1,64}$/.test(x)) throw new Refused('not_found'); return x; }, here = (id: string) => PRE + id;
/** Only the owner has one: Gen 1's Mail was one mailbox, for one person. */
export const hasGen1 = (env: Env, a: Actor) => !!env.GEN1MAIL && a.role === 'owner' && !!a.gen1;

interface P { name?: string; email?: string }
interface Brief { id: string; folder: string; threadId?: string; mailbox?: string | null; from?: P | null; to?: P[]; cc?: P[]; subject?: string; snippet?: string; date: number; unread?: boolean; hasAttachments?: boolean; category?: string }
interface Thread { id: string; subject?: string; latest?: Brief | null; from?: P | null; count?: number; unread?: number; starred?: boolean; hasAttachments?: boolean; category?: string; done?: boolean; trashed?: boolean; people?: { me?: boolean }[]; snoozeUntil?: number | null; mailbox?: string | null; date: number; sort: number; messages?: Brief[]; nextAfter?: string | null; timeChange?: { time?: string; messageId?: string } | null; spots?: Spot[] }
interface Spot { kind?: string; title?: string; shop?: string; sender?: string; amount?: number | null; due?: number | null; start?: number | null; stage?: number; status?: string; hidden?: boolean }
interface Full extends Brief { bcc?: P[]; replyTo?: string | null; messageId?: string | null; inReplyTo?: string | null; references?: string | null; text?: string; html?: string; compose?: Compose | null; attachments?: { id: string; filename?: string; type?: string; size?: number }[] }
interface Compose { from?: string; to?: P[]; cc?: P[]; bcc?: P[]; subject?: string; text?: string; html?: string; quote?: { of?: string; forward?: boolean } | null; attachments?: unknown[] }

const who = (p: P | null | undefined): Who => ({ name: flat(p?.name ?? '', 200), address: lower(p?.email) }), whos = (l: P[] | undefined) => (l ?? []).map(who).filter((p) => p.address);
const refusal = (status: number, say: string | undefined) => status === 401 ? new Refused('source_signed_out', `Sign in to ${NAME} again to see what’s there.`) : status === 404 ? new Refused('not_found') : status === 409 ? new Refused('changed_elsewhere', say) : status === 429 ? new Refused('slow_down', undefined, { retry: 60 })
  : status >= 400 && status < 500 && say ? new Refused('cannot', say) : new Refused('source_down', `${NAME[0]!.toUpperCase()}${NAME.slice(1)} isn’t answering.`);
async function call(env: Env, cookie: string, path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}, wait = 12_000): Promise<Response> {
  if (!env.GEN1MAIL) throw refusal(502, undefined); const method = init.method ?? 'GET';
  const headers = { cookie: `__Secure-account=${cookie}`, accept: 'application/json', ...(method === 'GET' ? {} : { 'x-inflite': '1', origin: SITE, 'content-type': 'application/json' }), ...init.headers };
  try { return await env.GEN1MAIL.fetch(new Request(SITE + path, { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), redirect: 'manual', signal: AbortSignal.timeout(wait) })); } catch { throw refusal(502, undefined); }
}
async function json<T>(env: Env, a: Actor, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await call(env, a.gen1!.cookie, path, init), text = await r.text().catch(() => ''); let b: (T & { error?: string }) | null = null; try { b = JSON.parse(text); } catch { /* an outage page */ }
  if (r.ok && b) return b; throw refusal(r.status, typeof b?.error === 'string' ? b.error.slice(0, 300) : undefined);
}
const act = (env: Env, a: Actor, id: string, body: { action: string; until?: number }) => json(env, a, `/api/threads/${there(id)}`, { method: 'POST', body });

/* ---- lists ---- */
const VIEW: Partial<Record<Box, string>> = { inbox: 'all', later: 'later', sent: 'sent', drafts: 'drafts', archive: 'done', bin: 'trash' };
const to = (l: P[] | undefined) => { const all = whos(l), one = all[0]; return one ? `To ${one.name || one.address}${all.length > 1 ? ` and ${all.length - 1} more` : ''}` : 'To nobody yet'; };
function rowOf(t: Thread, sent: boolean, found: Chip[] = []): MailRow {
  const mine = sent || t.latest?.folder === 'sent' && !t.from?.email, from = who(t.from), first = whos(t.latest?.to)[0];
  return { id: here(t.id), subject: subjectOf(t.subject ?? ''), from: mine ? to(t.latest?.to) : from.name || from.address || 'Unknown sender', address: mine ? first?.address ?? '' : from.address, preview: flat(t.latest?.snippet ?? '', 240), at: iso(t.date), unread: (t.unread ?? 0) > 0, count: t.count ?? 1, labels: [...(t.category === 'updates' ? ['Updates'] : []), ...(t.mailbox ? [t.mailbox] : [])], ...(t.snoozeUntil ? { later: iso(t.snoozeUntil) } : {}), ...(t.starred ? { flag: true } : {}), ...(t.category === 'updates' ? { news: true } : {}), files: t.hasAttachments ? 1 : 0, found };
}
const draftRow = (d: Brief): MailRow => ({ id: here(d.id), subject: subjectOf(d.subject ?? ''), from: to(d.to), address: whos(d.to)[0]?.address ?? '', preview: flat(d.snippet ?? '', 240), at: iso(d.date), unread: false, count: 1, labels: ['Draft'], files: d.hasAttachments ? 1 : 0, found: [] });
export interface Theirs { rows: { sort: number; row: MailRow }[]; more: boolean; unread: number; /** how much of it is in each part of the inbox */ split: { people: number; updates: number }; /** how many conversations are in its Trash */ bin: number }
const SHOW = { unread: 'unread', flagged: 'flagged', files: 'attachments' };
export async function list(env: Env, a: Actor, o: { box: Box; q?: string; person?: string; limit: number; after: string | null; sort?: 'people' | 'updates'; show?: keyof typeof SHOW }): Promise<Theirs> {
  const view = VIEW[o.box], counts = json<{ people?: { unread?: number }; updates?: { unread?: number }; trash?: number }>(env, a, '/api/counts').then((c) => { const split = { people: c.people?.unread ?? 0, updates: c.updates?.unread ?? 0 }; return { unread: split.people + split.updates, split, bin: c.trash ?? 0 }; });
  if (!view) return { rows: [], more: false, ...await counts };
  const typed = o.q?.trim() ? forOlder(o.q, a.zone, Date.now()) : ''; if (typed === null) return { rows: [], more: false, ...await counts };
  const q = [o.person ? lower(o.person) : '', typed].filter(Boolean).join(' ').slice(0, 300);
  // (it keeps the inbox apart, and shows only some of it, as this does; nothing else)
  const inbox = o.box === 'inbox' ? { ...(o.sort ? { category: o.sort } : {}), ...(o.show ? { view: 'inbox', filter: SHOW[o.show] } : {}) } : {};
  const [r, n] = await Promise.all([json<{ threads?: Thread[]; drafts?: Brief[]; hasMore?: boolean }>(env, a, '/api/threads/search', { method: 'POST', body: { view, limit: o.limit, ...(q ? { q: o.box === 'bin' && !/(^|\s)in:trash(?=\s|$)/.test(q) ? `${q} in:trash` : q } : {}), ...(o.after ? { before: o.after } : {}), ...inbox } }), counts]);
  const rows = o.box === 'drafts' ? (r.drafts ?? []).map((d) => ({ sort: d.date, row: draftRow(d) })) : (r.threads ?? []).map((t) => ({ sort: o.box === 'later' ? t.snoozeUntil ?? t.sort : o.box === 'sent' ? t.date : t.sort, row: rowOf(t, o.box === 'sent') }));
  return { rows, more: !!r.hasMore, ...n };
}

/* ---- one conversation ---- */
const STAGE = ['ordered', 'on its way', 'out for delivery', 'delivered'];
function chips(t: Thread, zone: string): Chip[] {
  const day = (n: number) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long' }).format(n), out: Chip[] = t.timeChange?.time ? [{ kind: 'time', say: `Suggests ${flat(t.timeChange.time, 10)}` }] : [];
  for (const s of t.spots ?? []) if (!s.hidden) out.push(s.kind === 'parcel' ? { kind: 'parcel', say: `${flat(s.shop || s.sender || '', 60) || 'Parcel'}: ${s.due && (s.stage ?? 0) < 3 ? `due ${day(s.due)}` : STAGE[s.stage ?? 1] ?? 'on its way'}` } : typeof s.amount === 'number' ? { kind: 'bill', say: `£${(s.amount / 100).toFixed(2)}${s.due ? `, due ${day(s.due)}` : ''}` } : { kind: 'booking', say: `${flat(s.title ?? 'Booking', 120)}${s.start ? `, ${day(s.start)}` : ''}${s.status === 'cancelled' ? ' (cancelled)' : ''}` });
  return out.slice(0, 3);
}
const PICTURE = 1.5 * MB, RASTER = /^image\/(png|jpeg|gif|webp|avif|bmp)$/;
/** Pictures set in a message's words are at Gen 1's own address, which this page can't open: they come with it instead. */
async function pictures(env: Env, a: Actor, html: string, room: { left: number }): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const id of new Set([...html.matchAll(/\bcid:gen1\.([\w-]{1,128})/g)].map((m) => m[1]!))) {
    if (room.left <= 0 || out.size >= 20) break;
    try {
      const r = await call(env, a.gen1!.cookie, `/api/attachments/${id}`), mime = lower(r.headers.get('content-type')?.split(';')[0]), size = Number(r.headers.get('content-length') ?? 0); if (!r.ok || !RASTER.test(mime) || size > PICTURE) { await r.body?.cancel(); continue; }
      const b = new Uint8Array(await r.arrayBuffer()); if (b.length > PICTURE || b.length > room.left) continue; room.left -= b.length;
      const s = b64u(b).replaceAll('-', '+').replaceAll('_', '/'); out.set(`gen1.${id}`, `data:${mime};base64,${s}${'='.repeat((4 - s.length % 4) % 4)}`);
    } catch { /* the message is still worth showing without it */ }
  }
  return out;
}
async function shown(env: Env, a: Actor, m: Full, images: boolean, room: { left: number }): Promise<MailMessage> {
  const state = m.folder === 'sent' ? 'sent' : m.folder === 'drafts' ? 'draft' : 'received', c = state === 'draft' ? m.compose : null, raw = (c ? c.html ?? '' : m.html ?? '').replace(/(["'(=\s])(?:https:\/\/email\.inflite\.ai)?\/api\/attachments\/([\w-]{1,128})/g, '$1cid:gen1.$2');
  const own = await pictures(env, a, raw, room), safe = raw.trim() ? clean(raw, { images, picture: (cid) => own.get(cid) ?? null }) : null, text = c ? c.text ?? '' : m.text ?? '', bcc = whos(c?.bcc ?? m.bcc);
  return {
    id: here(m.id), from: who(c?.from ? { email: c.from } : m.from), to: whos(c?.to ?? m.to), cc: whos(c?.cc ?? m.cc), ...(bcc.length ? { bcc } : {}), ...(m.replyTo && lower(m.replyTo) !== lower(m.from?.email) ? { replyTo: lower(m.replyTo) } : {}), subject: flat(c?.subject ?? m.subject ?? ''), at: iso(m.date),
    html: safe?.html || null, text: text.trim() ? text : raw ? inWords(raw) : '', images: safe?.images ?? 'none', files: (m.attachments ?? []).map((f) => ({ id: here(f.id), name: flat(f.filename ?? '', 255) || 'attachment', mime: f.type || 'application/octet-stream', size: f.size ?? 0 })), state,
    ...(c?.quote?.of && !c.quote.forward ? { reply: here(c.quote.of) } : {}),
  };
}
export const full = (env: Env, a: Actor, id: string) => json<Full>(env, a, `/api/messages/${there(id)}`);
async function some<T, U>(all: T[], n: number, f: (x: T) => Promise<U>): Promise<U[]> { const out: U[] = []; for (let i = 0; i < all.length; i += n) out.push(...await Promise.all(all.slice(i, i + n).map(f))); return out; }
export const asked = (env: Env, a: Actor, id: string, older?: string) => json<Thread>(env, a, `/api/threads/${there(id)}?${older ? `after=${encodeURIComponent(older)}` : 'paged=1'}`);
/** `ids` are the messages' own, for finding what's on its way out in answer to them. */
export async function thread(env: Env, a: Actor, id: string, o: { images: boolean; older?: string }): Promise<AnswerOf<'mail.thread'> & { ids: string[]; trashed: boolean }> {
  const room = { left: 4 * MB }; let t: Thread, page: Thread | null = null;
  if (o.older && !/^[01]:\d{1,16}:[\w-]{1,128}$/.test(o.older)) throw new Refused('bad_request');
  try { [t, page] = await Promise.all([asked(env, a, id), o.older ? asked(env, a, id, o.older) : null]); } catch (e) {
    if (!(e instanceof Refused) || e.code !== 'not_found' || o.older) throw e;
    const d = await full(env, a, id); if (d.folder !== 'drafts') throw e; return { thread: draftRow(d), messages: [await shown(env, a, d, o.images, room)], older: null, ids: [], trashed: false };
  }
  const p = page ?? t, got = await some(p.messages ?? [], 6, async (m) => { try { const x = await full(env, a, here(m.id)); return { own: x.messageId, m: await shown(env, a, x, o.images, room) }; } catch (e) { return { brief: m, e }; } }), failed = got.flatMap((x) => x.brief ? [x.e] : []);
  // (one that can't be read is shown as far as the list knows it, so that it keeps nobody from the others. If none can, or they're signed out, it's not about the one)
  const out = failed.find((e) => failed.length === got.length || e instanceof Refused && e.code === 'source_signed_out'); if (out) throw out;
  const all = await some(got, 6, async (x) => x.brief ? { own: null, m: await shown(env, a, { ...x.brief, text: `${flat(x.brief.snippet ?? '', 240)}\n\nThe rest of this message can’t be read just now.`.trim() }, o.images, room) } : x);
  return { thread: rowOf(t, false, chips(t, a.zone)), messages: all.map((x) => x.m).reverse(), older: p.nextAfter ?? null, ids: all.flatMap((x) => x.own ? [x.own] : []), trashed: !!t.trashed };
}
/** Which of the boxes here it would be in. (One that's all yours is `done` there, with no box of its own.) */
const placeOf = (t: Thread) => t.trashed ? 'bin' as const : t.people?.length && t.people.every((p) => p.me) ? 'sent' as const : t.done ? 'archive' as const : t.snoozeUntil ? 'later' as const : 'inbox' as const;
export type Place = ReturnType<typeof placeOf>;
export async function change(env: Env, a: Actor, id: string, b: BodyOf<'mail.change'>): Promise<Omit<AnswerOf<'mail.change'>, 'box'> & { was: Place; box: Place }> {
  if (b.box === 'spam') throw new Refused('cannot', 'There’s no Spam in the older InFlite. Put it in the bin instead.');
  const was = await asked(env, a, id), from = placeOf(was), before = { unread: (was.unread ?? 0) > 0, box: was.trashed ? 'bin' : was.done ? 'archive' : 'inbox', later: isoOr(was.snoozeUntil) ?? null };
  // (it knows where each message was. One that's been answered since is only partly in the Trash)
  if (b.box === 'back') await act(env, a, id, { action: 'restore' });
  else if (b.box === 'bin') { if (!was.trashed) await act(env, a, id, { action: 'trash' }); }
  else if (b.box) { if (was.trashed) await act(env, a, id, { action: 'restore' }); await act(env, a, id, { action: b.box === 'archive' ? 'done' : 'inbox' }); }
  if (b.later) await act(env, a, id, { action: 'snooze', until: Date.parse(b.later) }); else if (b.later === null) await act(env, a, id, { action: 'unsnooze' });
  if (b.unread !== undefined) await act(env, a, id, { action: b.unread ? 'unread' : 'read' });
  const t = await asked(env, a, id); return { thread: rowOf(t, false), before, was: from, box: placeOf(t) };
}
/** Every message in its Trash. `whole` is false when there were too many to look at. */
export async function trash(env: Env, a: Actor): Promise<{ all: { id: string; thread: string }[]; whole: boolean }> {
  const all = new Map<string, { id: string; thread: string }>(); let before = 0, whole = true;
  for (let i = 0; i < 30; i++) {
    const r = await json<{ messages?: Brief[]; hasMore?: boolean }>(env, a, `/api/messages?folder=trash&limit=100${before ? `&before=${before}` : ''}`), page = (r.messages ?? []).filter((m) => m.folder === 'trash'), had = all.size;
    for (const m of page) all.set(m.id, { id: m.id, thread: here(m.threadId ?? m.id) }); if (!r.hasMore) return { all: [...all.values()], whole };
    // (it goes on from before a time, so others from that very time are asked for again. More of them than a page holds can't be)
    const last = page.at(-1)?.date; if (last === undefined) break; if (all.size === had) whole = false; before = all.size === had ? last : last + 1;
  }
  return { all: [...all.values()], whole: false };
}
/** These messages, for good: by name, since its own "empty" takes whatever is there by then. */
export async function erase(env: Env, a: Actor, ids: string[]): Promise<void> { for (let i = 0; i < ids.length; i += 100) await json(env, a, '/api/messages/batch', { method: 'POST', body: { ids: ids.slice(i, i + 100), delete: true } }); }

/* ---- files and addresses ---- */
export async function file(env: Env, a: Actor, id: string, headers: Record<string, string> = {}): Promise<Response> {
  const r = await call(env, a.gen1!.cookie, `/api/attachments/${there(id)}`, { headers }, 30_000); if (!r.ok) { await r.body?.cancel(); throw refusal(r.status, undefined); } return r;
}
/** The file's own name, out of how it's offered. */
export function nameOf(r: Response): string {
  const h = r.headers.get('content-disposition') ?? '', wide = /filename\*=UTF-8''([^;]+)/i.exec(h)?.[1]; if (wide) try { return decodeURIComponent(wide); } catch { /* the plain one, then */ }
  return /filename="((?:[^"\\]|\\.)*)"/i.exec(h)?.[1]?.replace(/\\(.)/g, '$1') || 'attachment';
}
const had = new Map<string, { until: number; all: string[]; main: string }>();
export async function addresses(env: Env, a: Actor): Promise<{ all: string[]; main: string }> {
  const c = had.get(a.account); if (c && c.until > Date.now()) return c;
  const me = await json<{ defaultFrom?: string; identities?: string[] }>(env, a, '/api/me'), main = lower(me.defaultFrom), all = [...new Set([main, ...(me.identities ?? []).map(lower)])].filter((x) => /^[^\s@]+@[^\s@]+$/.test(x)); if (had.size > 100) had.clear(); had.set(a.account, { until: Date.now() + 5 * MIN, all, main });
  return { all, main };
}

/* ---- writing ---- */
export const removeDraft = async (env: Env, a: Actor, id: string) => { const d = await full(env, a, id); if (d.folder !== 'drafts') throw new Refused('not_found'); await json(env, a, `/api/messages/${there(id)}`, { method: 'DELETE' }); };
/** A draft begun there, about to be kept here instead: refused when something of it couldn't come too. */
export async function movable(env: Env, a: Actor, id: string) {
  const d = await full(env, a, id); if (d.folder !== 'drafts') throw new Refused('already_done', 'That’s already been sent.');
  if (d.compose?.quote?.forward || d.compose?.attachments?.length) throw new Refused('cannot', 'This draft has files or a forwarded message with it. Finish it in the older InFlite.');
}
/** Why one that waited there hasn't gone from here, when it can't be asked. Whoever pressed Send reads this, and it's the only thing that tells them. */
const UNSURE: Partial<Record<string, [how: string, then: string]>> = { source_down: ['which isn’t answering and may have sent it already', 'Try again in a few minutes.'], source_signed_out: ['which may have sent it already and needs you to sign in', 'Sign in there, then send it.'] };
const unsure = (e: unknown) => { const w = e instanceof Refused && UNSURE[e.code]; return w ? new Refused(e.code, `This waited in the older InFlite, ${w[0]}. So that it can’t go twice, it’s still a draft here. ${w[1]}`) : e; };
/** Which messages its pages had waiting on a device have gone since, by the pages' own names for them. */
export const went = async (env: Env, a: Actor, keys: string[]): Promise<string[]> => { const { sent = [] } = await json<{ sent?: string[] }>(env, a, `/api/sends?keys=${keys.join(',')}`).catch((e: unknown) => { throw unsure(e); }); return keys.filter((k) => sent.includes(k)); };
export interface Quote { header: string; html: string; text: string; forward: boolean }
export interface Out { key: string; from: string; to: Who[]; cc: Who[]; bcc: Who[]; subject: string; text: string; html?: string; reply: string | null; refs: string[]; quote: Quote | { of: string; mode: 'reply' } | null; /** when to say nobody has answered, which it keeps itself */ chase: number | null; files: { row: FileRow; bytes: Uint8Array }[] }
export type Sent = { ok: true } | { ok: false; say: string };
/** Sends through Gen 1, which keeps its own copy. The key makes it once, however often it's asked. */
export async function send(env: Env, who1: { id: string; cookie: string }, o: Out): Promise<Sent> {
  const p = (w: Who) => ({ name: w.name, email: w.address }), NOT = 'InFlite couldn’t confirm it was sent. Look in Sent before you send it again.'; let r: Response;
  try {
    r = await call(env, who1.cookie, '/api/send', { method: 'POST', body: { key: o.key, draftId: o.key, accountOwner: who1.id, from: o.from, to: o.to.map(p), cc: o.cc.map(p), bcc: o.bcc.map(p), subject: o.subject, text: o.text, ...(o.html ? { html: o.html } : {}), ...(o.reply ? { inReplyTo: o.reply, references: o.refs.join(' ') } : {}), ...(o.quote ? { quote: o.quote } : {}), ...(o.chase ? { followUpAt: o.chase } : {}),
      attachments: o.files.map(({ row, bytes }) => { const s = b64u(bytes).replaceAll('-', '+').replaceAll('_', '/'); return { filename: row.name, type: row.mime, size: row.size, content: s + '='.repeat((4 - s.length % 4) % 4) }; }) } }, 45_000);
  } catch { return { ok: false, say: NOT }; }
  const b = await r.json<{ ok?: boolean; error?: string }>().catch(() => null); if (r.ok && b?.ok) return { ok: true };
  if (r.status === 401) return { ok: false, say: 'Sign in to the older InFlite again, then send it.' };
  if (r.status >= 500 && !(r.status === 502 && b?.error)) { broke('gen1:send', { name: `status ${r.status}` }); return { ok: false, say: NOT }; }
  return { ok: false, say: (b?.error ?? 'The older InFlite wouldn’t send it.').slice(0, 300) };
}
