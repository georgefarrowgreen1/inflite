// Any mailbox with a password: the last three months of its inbox and Sent folder, then whatever arrives. It's a copy:
// nothing there is moved, marked read or deleted.
import { connector, fields, Refused, SignedOut, TryLater, type Api } from '@inflite/contract';
import { Imap, type Listed } from './lib/imap.ts';
import { BIG, MB, notice } from './lib/letter.ts';
import { sendBy } from './lib/outgoing.ts';
import { cursorOf } from './lib/text.ts';
import { DAY } from './lib/time.ts';

/** where it's got to in a folder. Its validity changes if the server numbers its messages again */
interface Place { validity: number; last: number }
interface Cursor { from?: number; inbox?: Place; sent?: Place }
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
  id: 'imap', name: 'Another mailbox', kind: 'mail', gives: 'Mail from any provider that allows an app password', label: 'Mail',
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
        for (const p of mine) { const raw = await m.message(p.uid, p.size > BIG); if (raw) got.set(p, p.size > BIG ? notice(raw, p.size) : raw); b.place.last = p.uid; }
      }
      for (const p of picked) { const raw = got.get(p); if (raw) await api.mail(raw, { uid: `${p.box.key === 'sent' ? 'sent:' : ''}${p.box.place.validity}:${p.uid}`, seen: p.seen || p.box.key === 'sent', sent: p.box.key === 'sent' }); }
      const next: Cursor = { from, ...Object.fromEntries(boxes.map((b) => [b.key, b.place])) }, more = boxes.some((b) => b.more || b.list.length > picked.filter((p) => p.box === b).length); return { items: [], cursor: JSON.stringify(next), ...(more ? { more } : {}) };
    } finally { await m.bye(); }
  },
  send: ({ raw, api }) => sendBy(api, servers(api.fields).sends, { user: (api.fields.email ?? '').trim(), password: api.fields.password ?? '' }, raw),
});
