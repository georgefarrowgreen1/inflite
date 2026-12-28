// Any mailbox with a password: the last three months of its inbox and Sent folder, then whatever arrives. It's a copy, and
// if they want it kept in step, what's read and archived here is read and archived there, and the other way about.
// Nothing there is ever deleted.
import { connector, fields, Refused, SignedOut, TryLater, type Api, type Mark } from '@inflite/contract';
import { Imap, No, type Listed } from './lib/imap.ts';
import { BIG, MB, notice } from './lib/letter.ts';
import { sendBy } from './lib/outgoing.ts';
import { cursorOf } from './lib/text.ts';
import { DAY } from './lib/time.ts';

/** where it's got to in a folder. Its validity changes if the server numbers its messages again */
interface Place { validity: number; last: number }
/** The inbox as it was last looked at to be kept in step: `last` is the newest there was, the others the ones that were there, by whether they'd been read */
interface Step extends Place { read: number[]; unread: number[] }
interface Cursor { from?: number; inbox?: Place; sent?: Place; step?: Step }
/** how much of the inbox is kept in step */
const STEP = 300, RECENT = 30 * DAY;
const MANY = 25, MUCH = 10 * MB, GOOGLE = ['imap.gmail.com', 'smtp.gmail.com'], APPLE = ['imap.mail.me.com', 'smtp.mail.me.com'], YAHOO = ['imap.mail.yahoo.com', 'smtp.mail.yahoo.com'];
const KNOWN: Record<string, string[]> = { 'gmail.com': GOOGLE, 'googlemail.com': GOOGLE, 'icloud.com': APPLE, 'me.com': APPLE, 'mac.com': APPLE, 'yahoo.com': YAHOO, 'yahoo.co.uk': YAHOO, 'ymail.com': YAHOO, 'aol.com': ['imap.aol.com', 'smtp.aol.com'], 'btinternet.com': ['mail.btinternet.com', 'mail.btinternet.com'], 'sky.com': ['imap.tools.sky.com', 'smtp.tools.sky.com'], 'gmx.com': ['imap.gmx.com', 'mail.gmx.com'], 'gmx.co.uk': ['imap.gmx.com', 'mail.gmx.com'], 'talktalk.net': ['mail.talktalk.net', 'mail.talktalk.net'] };
const hostOf = (s: string | undefined) => (s ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/:].*$/, '');
export function servers(f: Record<string, string>): { reads: string; sends: string } {
  const domain = (f.email ?? '').trim().toLowerCase().split('@').at(-1)!, known = KNOWN[domain], typed = hostOf(f.server), reads = typed || known?.[0] || `imap.${domain}`;
  return { reads, sends: hostOf(f.outgoing) || (typed ? typed.replace(/^imap\./, 'smtp.') : known?.[1] ?? `smtp.${domain}`) };
}
async function open(api: Api): Promise<Imap> {
  const m = new Imap(await api.connect(servers(api.fields).reads, 993)); try { await m.hello(); await m.login((api.fields.email ?? '').trim(), api.fields.password ?? ''); return m; } catch (e) { await m.wire.close().catch(() => {}); throw e; }
}

interface Box { key: 'inbox' | 'sent'; name: string; place: Place; list: Listed[]; more: boolean }
async function look(m: Imap, key: Box['key'], name: string, was: Place | undefined, from: number): Promise<Box> {
  const f = await m.open(name), place = was?.validity === f.validity ? { ...was } : { validity: f.validity, last: 0 }, uids = await m.after(place.last, from), next = uids.slice(0, MANY);
  // (nothing there: start from the next one to come, so that the whole folder isn't searched every time)
  if (!uids.length && f.next > 1) place.last = Math.max(place.last, f.next - 1);
  return { key, name, place, list: await m.about(next), more: uids.length > next.length };
}
/** What's been read, or has gone from the inbox, since the last look. The first look only says what's been read: what's different otherwise was so before they asked for this. */
async function step(m: Imap, api: Api, had: Step | undefined, place: Place): Promise<Step | undefined> {
  // (numbered again since: the next go begins afresh)
  if ((await m.open('INBOX')).validity !== place.validity) return had;
  const old = had?.validity === place.validity ? had : null, was = new Map([...old?.read.map((u) => [u, true] as const) ?? [], ...old?.unread.map((u) => [u, false] as const) ?? []]);
  const recent = (await m.after(0, +api.now - RECENT)).filter((u) => u <= place.last).slice(-STEP), all = [...new Set([...was.keys(), ...recent])].sort((a, b) => a - b), now = new Map([...await m.flags(all)].map(([u, f]) => [u, f.includes('\\seen')]));
  // (one it didn't speak of is asked for by name before it's believed to have gone)
  const quiet = all.filter((u) => !now.has(u)), still = await m.there(quiet), changes: Mark[] = [];
  for (const u of all) {
    const uid = `${place.validity}:${u}`, before = was.get(u), read = now.get(u); if (read === undefined) { if (before === undefined) continue; if (still.has(u)) now.set(u, before); else changes.push({ uid, box: 'archive' }); continue; }
    if (before === undefined ? read : read !== before) changes.push({ uid, seen: read });
    // (come since: here already, it's one that's been put back)
    if (old && u > old.last) changes.push({ uid, box: 'inbox' });
  }
  if (!old && !await m.archive(await m.can())) api.log('This mailbox has no Archive folder that InFlite can use, so only what’s read is kept in step.');
  await api.seen(changes); const kept = (read: boolean) => recent.filter((u) => now.get(u) === read); return { ...place, read: kept(true), unread: kept(false) };
}
/** Where one is, from its id: `7:12` in the inbox, `sent:9:3`, `archive:4:5`. `away:7:12` went from the inbox, and the server never said what to call it since: no more can be done to it there. */
function placed(uid: string) { const m = /^(?:(sent|archive|away):)?(\d+):(\d+)$/.exec(uid); return m && { in: m[1] ?? 'inbox', validity: Number(m[2]), n: Number(m[3]) }; }

type Picked = Listed & { box: Box };
/** The next few from both folders, oldest first, so that an answer never arrives before what it answers. */
function pick(boxes: Box[]): Picked[] {
  const left = boxes.map((box) => ({ box, list: [...box.list] })), out: Picked[] = []; let size = 0;
  while (out.length < MANY) {
    const one = left.filter((l) => l.list.length).sort((a, b) => a.list[0]!.at - b.list[0]!.at)[0]; if (!one) break; const heavy = one.list[0]!.size > BIG ? 0 : one.list[0]!.size;
    if (out.length && size + heavy > MUCH) break; size += heavy; out.push({ ...one.list.shift()!, box: one.box });
  }
  return out;
}

export default connector({
  id: 'imap', name: 'Another mailbox', kind: 'mail', gives: 'Mail from any provider that allows an app password, kept in step with what you read and archive here', label: 'Mail',
  signIn: fields({ id: 'email', label: 'Email address', type: 'email' }, { id: 'password', label: 'App password', type: 'password', hint: 'Gmail, iCloud and Yahoo need one made in your account’s security settings. Your usual password won’t work.' }, { id: 'server', label: 'Incoming server', type: 'text', hint: 'Only if InFlite can’t find it.', optional: true }, { id: 'outgoing', label: 'Outgoing server', type: 'text', hint: 'Only if InFlite can’t find it.', optional: true }),
  reads: ['message'], hosts: ['*'], every: 5,
  async who({ api }) {
    if (/@(outlook|hotmail|live|msn)\.[a-z.]+$/i.test((api.fields.email ?? '').trim()) && !api.fields.server) throw new Refused('cannot', 'Outlook doesn’t let other apps read mail with a password any more, so InFlite can’t connect this one.', { field: 'email' });
    try { const m = await open(api); await m.open('INBOX').finally(() => m.bye()); } catch (e) {
      if (e instanceof SignedOut) throw new Refused('cannot', 'That address and password didn’t work. Gmail, iCloud and Yahoo need an app password, made in your account’s security settings.', { field: 'password' });
      if (e instanceof TryLater && !/busy/.test(e.message)) throw new Refused('cannot', 'InFlite couldn’t reach that mailbox’s server. Check the address, or type the server’s name.', { field: 'server' }); throw e;
    }
    return (api.fields.email ?? '').trim();
  },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), from = c.from ?? +api.now - 90 * DAY, m = await open(api);
    try {
      const sent = await m.sent(), boxes = [await look(m, 'inbox', 'INBOX', c.inbox, from), ...(sent ? [await look(m, 'sent', sent, c.sent, from)] : [])], picked = pick(boxes), got = new Map<Picked, Uint8Array>();
      for (const b of boxes) {
        const mine = picked.filter((p) => p.box === b); if (!mine.length) continue; await m.open(b.name);
        for (const p of mine) { const raw = await m.message(p.uid, p.size > BIG, p.size); if (raw) got.set(p, p.size > BIG ? notice(raw, p.size) : raw); b.place.last = p.uid; }
      }
      for (const p of picked) { const raw = got.get(p); if (raw) await api.mail(raw, { uid: `${p.box.key === 'sent' ? 'sent:' : ''}${p.box.place.validity}:${p.uid}`, seen: p.seen || p.box.key === 'sent', sent: p.box.key === 'sent' }); }
      const more = boxes.some((b) => b.more || b.list.length > picked.filter((p) => p.box === b).length), kept = !api.mirror ? undefined : more ? c.step : await step(m, api, c.step, boxes[0]!.place);
      const next: Cursor = { from, ...Object.fromEntries(boxes.map((b) => [b.key, b.place])), ...(kept ? { step: kept } : {}) }; return { items: [], cursor: JSON.stringify(next), ...(more ? { more } : {}) };
    } finally { await m.bye(); }
  },
  async mark({ changes, api }) {
    const done: { uid: string; now?: string }[] = [], todo = changes.flatMap((c) => { const at = placed(c.uid); if (at?.in === 'inbox' || at?.in === 'archive') return [{ ...c, at }]; done.push({ uid: c.uid }); return []; }); if (!todo.length) return { done };
    const m = await open(api); let no = false;
    // (a server that's busy is asked again. One that won't isn't: it's had its say, and the rest go on)
    const unless = async <T>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { if (!(e instanceof No)) throw e; if (e.busy) throw new TryLater(600, 'the mail server is busy'); no = true; return null; } };
    try {
      const to = todo.some((x) => x.box || x.at.in === 'archive') ? await m.archive(await m.can()) : null;
      for (const box of ['inbox', 'archive'] as const) {
        const mine = todo.filter((x) => x.at.in === box), name = box === 'inbox' ? 'INBOX' : to?.name; if (!mine.length) continue; const f = name ? await unless(() => m.open(name, true)) : null;
        if (!f) { done.push(...mine.map(({ uid }) => ({ uid }))); continue; }
        // (the inbox numbered again is about to be read again, and then they're known by their new numbers)
        const here = mine.filter((x) => x.at.validity === f.validity), went = here.filter((x) => x.box && x.box !== box), uids = went.map((x) => x.at.n); if (box === 'archive') done.push(...mine.filter((x) => !here.includes(x)).map(({ uid }) => ({ uid })));
        for (const seen of [true, false]) { const some = here.filter((x) => x.seen === seen).map((x) => x.at.n); if (some.length) await unless(() => m.read(some, seen)); }
        const ids = went.length && to ? await unless(() => box === 'inbox' ? m.move(uids, to.name, to.move) : to.all ? m.copy(uids, 'INBOX') : m.move(uids, 'INBOX', to.move)) : null;
        for (const x of here) { const id = ids?.get(x.at.n), now = !ids || !went.includes(x) ? undefined : box === 'archive' ? id : id ? `archive:${id}` : `away:${x.uid}`; done.push({ uid: x.uid, ...(now ? { now } : {}) }); }
      }
      if (no) api.log('This mailbox wouldn’t take something that was read or archived in InFlite.'); return { done };
      // (cut off part way: what has been done is said, as what it's called now is only known here. The rest is asked again)
    } catch (e) { if (e instanceof TryLater && done.length) return { done }; throw e; } finally { await m.bye(); }
  },
  send: ({ raw, api }) => sendBy(api, servers(api.fields).sends, { user: (api.fields.email ?? '').trim(), password: api.fields.password ?? '' }, raw),
});
