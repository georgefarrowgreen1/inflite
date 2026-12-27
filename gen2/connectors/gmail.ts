// Gmail, by its own API: the last three months, then what its history says has arrived. If they want it kept in step,
// what's read and archived here is read and archived there, and the other way about. What it asks for can't delete
// anything for good, and nothing here moves anything to its bin.
import { connector, oauth, Refused, TryLater, type Api, type Mark, type Pull } from '@inflite/contract';
import { json, slow } from './lib/json.ts';
import { MB, notice } from './lib/letter.ts';
import { cursorOf, each } from './lib/text.ts';
import { DAY } from './lib/time.ts';

interface Message { id: string; labelIds?: string[]; sizeEstimate?: number; raw?: string; payload?: { headers?: { name: string; value: string }[] } }
interface Ids { messages?: { id: string }[]; nextPageToken?: string }
interface Labelled { message: { id: string }; labelIds?: string[] }
interface History { history?: { messagesAdded?: { message: { id: string } }[]; labelsAdded?: Labelled[]; labelsRemoved?: Labelled[] }[]; nextPageToken?: string; historyId?: string }
/** a first reading goes forward a few days at a time (`day`: where it's got to; `last`: the last one read of those days), so that an answer never arrives before what it answers */
interface Cursor { history?: string; page?: string; todo?: string[]; day?: number; last?: string }
const API = 'https://gmail.googleapis.com/gmail/v1/users/me', MANY = 25, SPAN = 3 * DAY, MUCH = 10 * MB, /** it comes as text, a third longer, which an answer has to hold */ BIG = 23 * MB, NOT = ['DRAFT', 'SPAM', 'TRASH', 'CHAT'];
/** A piece at a time: a large message is held once, not four times over. */
export function unbase64(s: string): Uint8Array {
  const out = new Uint8Array(Math.floor(s.replace(/=+$/, '').length * 3 / 4)); let n = 0;
  for (let i = 0; i < s.length; i += 65536) { const b = atob(s.slice(i, i + 65536).replaceAll('-', '+').replaceAll('_', '/')); for (let k = 0; k < b.length; k++) out[n++] = b.charCodeAt(k); } return out;
}

/** What two of its labels say. The last word on each is what counts. */
function changed(all: NonNullable<History['history']>): Mark[] {
  const out = new Map<string, Mark>(), hear = (list: Labelled[] | undefined, on: boolean) => { for (const { message: { id: uid }, labelIds: l = [] } of list ?? []) if (l.includes('UNREAD') || l.includes('INBOX')) out.set(uid, { ...out.get(uid), uid, ...(l.includes('UNREAD') ? { seen: !on } : {}), ...(l.includes('INBOX') ? { box: on ? 'inbox' as const : 'archive' as const } : {}) }); };
  for (const h of all) { hear(h.labelsAdded, true); hear(h.labelsRemoved, false); } return [...out.values()];
}
/** Copies them in order, and answers with how many were dealt with before that was enough for one go. */
async function copy(api: Api, ids: string[]): Promise<number> {
  const about = await each(ids, 5, async (id) => { const r = await json<Message>(api, `${API}/messages/${id}?format=minimal`, { take: [404] }); return r.status === 404 ? null : r.body; }), there: Mark[] = []; let size = 0, did = ids.length;
  for (const [i, m] of about.entries()) {
    if (!m || m.labelIds?.some((l) => NOT.includes(l))) continue; const big = (m.sizeEstimate ?? 0) * 0.98 > BIG; if (size && size + (m.sizeEstimate ?? 0) > MUCH) { did = i; break; } size += big ? 0 : m.sizeEstimate ?? 0;
    const { status, body } = await json<Message>(api, `${API}/messages/${m.id}?format=${big ? 'metadata' : 'raw'}`, { take: [404] }); if (status === 404) continue;
    const raw = big ? notice(new TextEncoder().encode((body.payload?.headers ?? []).map((h) => `${h.name}: ${h.value.replace(/[\r\n]+[ \t]*/g, ' ')}`).join('\r\n')), m.sizeEstimate!) : body.raw ? unbase64(body.raw) : null;
    if (raw) await api.mail(raw, { uid: m.id, seen: !m.labelIds?.includes('UNREAD') || !!m.labelIds.includes('SENT'), sent: !!m.labelIds?.includes('SENT') });
    // (put away or read there already: said for one that's here from before as well as for one that's new)
    if (!m.labelIds?.includes('SENT')) { const seen = !m.labelIds?.includes('UNREAD'), away = !m.labelIds?.includes('INBOX'); if (seen || away) there.push({ uid: m.id, ...(seen ? { seen } : {}), ...(away ? { box: 'archive' as const } : {}) }); }
  }
  if (api.mirror && there.length) await api.seen(there); return did;
}
/** The first reading: a few days at a time, oldest first. */
async function first(api: Api, c: Cursor): Promise<Pull> {
  // (where its history had got to before the first was read: what arrives meanwhile is in there)
  const history = c.history ?? (await json<{ historyId: string }>(api, `${API}/profile`)).body.historyId, day = c.day ?? +api.now - 90 * DAY, end = day + SPAN, last = end >= +api.now, all: string[] = []; let pageToken = '';
  do { const { body } = await json<Ids>(api, `${API}/messages?maxResults=500&q=${encodeURIComponent(`after:${Math.floor(day / 1000)}${last ? '' : ` before:${Math.floor(end / 1000)}`}`)}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`); all.push(...(body.messages ?? []).map((m) => m.id)); pageToken = body.nextPageToken ?? ''; } while (pageToken);
  // (it lists the newest first)
  all.reverse(); const left = all.slice(all.indexOf(c.last ?? '') + 1), now = left.slice(0, MANY), did = await copy(api, now), more = did < left.length;
  const next: Cursor = more ? { history, day, last: now[did - 1] ?? c.last } : last ? { history } : { history, day: end }; return { items: [], cursor: JSON.stringify(next), ...(more || !last ? { more: true } : {}) };
}

export default connector({
  id: 'gmail', name: 'Gmail', kind: 'mail', gives: 'Your Gmail, to read and to send from, kept in step with what you read and archive here', soon: 'Coming once Google has reviewed how InFlite handles mail.', label: 'Gmail',
  // (Google looks into any app that asks for this much, which takes weeks: GOOGLE_WIDE is set once it has)
  needs: 'GOOGLE_WIDE',
  signIn: oauth({ authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', scopes: ['https://www.googleapis.com/auth/gmail.modify'], id: 'GOOGLE_ID', secret: 'GOOGLE_SECRET', extra: { access_type: 'offline', prompt: 'consent' } }),
  reads: ['message'], hosts: ['gmail.googleapis.com'], every: 5,
  who: async ({ api }) => (await json<{ emailAddress: string }>(api, `${API}/profile`)).body.emailAddress,
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since); if (!c.history || c.day !== undefined) return first(api, c);
    let { history, page, todo = [] } = c, there: Mark[] = [];
    if (!todo.length) {
      const { status, body: h } = await json<History>(api, `${API}/history?startHistoryId=${encodeURIComponent(history)}&historyTypes=messageAdded&historyTypes=labelRemoved${api.mirror ? '&historyTypes=labelAdded' : ''}&maxResults=500${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, { take: [404] });
      // (it keeps about a week of history. Past that, it's all looked at again, and mail knows what it already has)
      if (status === 404) return first(api, {});
      // (one taken out of its spam or its bin was passed over when it came. Mail knows one that it has already)
      todo = [...new Set((h.history ?? []).flatMap((x) => [...x.messagesAdded ?? [], ...(x.labelsRemoved ?? []).filter((l) => l.labelIds?.some((k) => k === 'SPAM' || k === 'TRASH'))]).map((x) => x.message.id))]; there = changed(h.history ?? []); page = h.nextPageToken; if (!page) history = h.historyId ?? history;
    }
    const now = todo.slice(0, MANY), rest = todo.slice(await copy(api, now)), more = !!rest.length || !!page;
    // (after they're copied, or one that's come and been read since the last look would be told of before it's here. One still to be copied says for itself)
    if (api.mirror && there.length) await api.seen(there);
    return { items: [], cursor: JSON.stringify({ history, ...(page ? { page } : {}), ...(rest.length ? { todo: rest } : {}) }), ...(more ? { more } : {}) };
  },
  async mark({ changes, api }) {
    const set = (some: Mark[], take?: number[]) => { const { seen, box } = some[0]!, add = [...(seen === false ? ['UNREAD'] : []), ...(box === 'inbox' ? ['INBOX'] : [])], off = [...(seen ? ['UNREAD'] : []), ...(box === 'archive' ? ['INBOX'] : [])]; return json(api, `${API}/messages/batchModify`, { method: 'POST', body: { ids: some.map((x) => x.uid), addLabelIds: add, removeLabelIds: off }, take }); };
    const alike = new Map<string, Mark[]>(); for (const c of changes) if (c.seen !== undefined || c.box) { const k = `${c.seen} ${c.box}`; alike.set(k, [...alike.get(k) ?? [], c]); }
    // (one that's gone there may spoil it for the rest: then it's one at a time, and there's nothing to do to the one that's gone)
    for (const some of alike.values()) if ((await set(some, [400, 404])).status >= 400) for (const one of some) await set([one], [400, 404]);
    return { done: changes.map(({ uid }) => ({ uid })) };
  },
  async send({ raw, api }) {
    // (an answer can be lost after it was sent. Its own id says whether this is a second go)
    const head = new TextDecoder('latin1').decode(raw.subarray(0, 65536)).split(/\r?\n\r?\n/)[0]!, id = /^message-id[ \t]*:\s*<([^<>\s]+)>/im.exec(head)?.[1];
    if (id && (await json<Ids>(api, `${API}/messages?q=${encodeURIComponent(`in:sent rfc822msgid:${id}`)}`)).body.messages?.length) return;
    // (it's sent to everyone in To, Cc and Bcc, and Gmail takes Bcc out of what they get)
    const r = await api.fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', { method: 'POST', headers: { 'content-type': 'message/rfc822' }, body: raw as Uint8Array<ArrayBuffer> }), said = r.status === 403 ? await r.text() : void await r.body?.cancel();
    if (said && slow.test(said)) throw new TryLater(120, 'it has sent as much as it will for now');
    if (r.status === 413) throw new Refused('cannot', 'It’s too big for Gmail. Send fewer files, or share them from Files.');
    if (r.status >= 400 && r.status < 500) throw new Refused('cannot', 'Gmail wouldn’t send it. Check the addresses.'); if (!r.ok) throw new Refused('cannot', 'InFlite couldn’t confirm it was sent. Look in your Sent folder before you send it again.');
  },
});
