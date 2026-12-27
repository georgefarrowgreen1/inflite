// Words and small workings for joining, signing in, connecting and what can get in. Pure.
import type { AnswerOf } from '@inflite/contract';
import { callThere } from '@inflite/contract/whence.ts';
import { halfSaid, unfinished, type Lost } from './half.ts';
import { ago, count, dateName, dayAt, dayShort, listOf, sameName, timeAt } from './words.ts';

export type Invite = AnswerOf<'invite.look'>;
export type Way = AnswerOf<'access.list'>['access'][number];
export type Connection = AnswerOf<'connections.list'>['connections'][number];
export type Rule = AnswerOf<'rules.list'>['rules'][number];

/* ---- invitations ---- */
/** The code in an invitation, from the whole link or on its own; null when there isn't one in it. */
export function inviteCode(s: string): string | null { const t = s.trim(), code = t.includes('#') ? t.slice(t.lastIndexOf('#') + 1) : /[/:.]/.test(t) ? '' : t; return /^[\w-]{8,80}$/.test(code) ? code : null; }
/** What someone joining will share, and that they can leave. */
export function inviteSaid({ space, role }: Pick<Invite, 'space' | 'role'>): string {
  const to = !space ? 'You’ll have a day of your own here. Nothing’s shared until you share it.' : `You’ll join ${space.name}, ${space.kind === 'household' ? 'a household space' : 'a group'}. You can leave at any time.`;
  return role === 'guest' ? `${to} You’ll be a guest, so you’ll see what’s shared with you.` : to;
}
/** "a day", "3 days", "2 hours": how long is left. */
export function left(until: string, now: number): string { const m = Math.max(1, Math.round((Date.parse(until) - now) / 60e3)); return m < 60 ? count(m, 'minute') : m < 2880 ? count(Math.round(m / 60), 'hour') : count(Math.round(m / 1440), 'day'); }

/* ---- who has an account ---- */
/** Someone who could be chosen by name. `alike`: someone else here goes by the same one, and `detail` then says which this is. */
export interface Known { id: string; name: string; detail: string; alike: boolean }
/** Everyone who shares a space with `mine` or is in their people, and has an account here, once each. Two may go by one name, and
 *  anyone can choose what they're called, so `detail` says how each is known. */
export function knownAccounts(spaces: AnswerOf<'spaces.list'>['spaces'], people: AnswerOf<'people.list'>['people'], mine: string, zone: string, today: string): Known[] {
  const all = new Map<string, { name: string; detail: string; which: string }>();
  for (const s of spaces) for (const m of s.members) if (!all.has(m.account)) {
    const at = spaces.flatMap((x) => { const y = x.members.find((z) => z.account === m.account); return y ? [{ name: x.name, joined: y.joined }] : []; }), first = at.reduce((a, b) => b.joined < a.joined ? b : a);
    all.set(m.account, { name: m.name, detail: `In ${listOf(at.map((x) => x.name))}`, which: `Joined ${at.length > 1 ? `${first.name} ` : ''}on ${dateName(dayAt(zone, first.joined), today)} at ${timeAt(zone, first.joined)}` });
  }
  for (const p of people) if (p.account) { const had = all.get(p.account); all.set(p.account, had ? { ...had, detail: p.name === had.name ? had.detail : `${p.name}, in your people. ${had.detail}` } : { name: p.name, detail: 'In your people', which: p.detail ?? '' }); }
  all.delete(mine); const names = [...all.values()].map((x) => sameName(x.name));
  return [...all].map(([id, { which, ...x }]) => { const alike = names.filter((n) => n === sameName(x.name)).length > 1; return { id, ...x, alike, detail: alike && which ? `${x.detail}. ${which}` : x.detail }; }).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
}

/** Whose account someone's been let into, so that they can tell it from another of the same name. */
export function whoseSaid(w: { name: string; email: string | null; joined: string; spaces?: string[] }, zone: string, now: number): string {
  const today = dayAt(zone, now); return `This is ${w.name}’s account${w.email ? `, ${w.email}` : ''}. ${w.spaces ? w.spaces.length ? `It’s in ${listOf(w.spaces)}, and joined` : 'It isn’t in any shared space, and joined' : 'It joined'} InFlite on ${dateName(dayAt(zone, w.joined), today)} at ${timeAt(zone, w.joined)}.`;
}

/* ---- what can get in ---- */
export type Kind = 'device' | 'app' | 'token' | 'connection' | 'hook' | 'send-key' | 'passkey' | 'old-passkey' | 'recovery' | 'trusted' | 'older';
export function kindOfWay(w: Pick<Way, 'id' | 'kind' | 'name' | 'detail'>): Kind {
  if (w.id === 'gen1') return 'older'; if (w.id.startsWith('hook:')) return 'hook'; if (w.kind !== 'key') return w.kind; if (w.id.startsWith('connection:')) return 'send-key';
  return w.detail?.startsWith('Passkey from') ? 'old-passkey' : w.detail === 'Passkey' ? 'passkey' : w.name === 'Recovery key' ? 'recovery' : 'trusted';
}
const GROUPS: { label: string; kinds: Kind[] }[] = [{ label: 'Assistants', kinds: ['app'] }, { label: 'Devices', kinds: ['device'] }, { label: 'Tokens', kinds: ['token'] }, { label: 'Connections', kinds: ['connection', 'send-key', 'hook'] }, { label: 'Keys', kinds: ['passkey', 'old-passkey', 'recovery', 'trusted', 'older'] }];
export const groupsOf = (all: Way[]) => GROUPS.flatMap(({ label, kinds }) => { const ways = all.filter((w) => kinds.includes(kindOfWay(w))); return ways.length ? [{ label, ways }] : []; });
/** What ending each one is called, and what it means, before it's done. There's no way back from any of them. */
export const ENDS: Record<Kind, { act: string; means: (name: string, /** they have the older InFlite too */ older?: boolean) => string }> = {
  device: { act: 'Sign it out', means: (_, older) => `It’s signed out at once, and what it keeps of yours is wiped the next time it’s opened.${older ? ' If it’s signed in to the older InFlite too, sign it out there as well.' : ''}` },
  app: { act: 'End its access', means: (n) => `${n} can’t read or change anything from now on. It can ask again.` },
  token: { act: 'End it', means: () => 'Anything using this token stops working at once.' },
  connection: { act: 'Disconnect', means: (n) => `InFlite stops reading ${n}, and what it brought here is deleted for good, with anything you’ve added to it. Nothing’s deleted there.` },
  'send-key': { act: 'Disconnect', means: (n) => `The key for ${n} stops working, and what it brought here is deleted for good, with anything you’ve added to it.` },
  hook: { act: 'Stop it', means: (n) => `${n} won’t be told when something changes. Its secret goes for good: if you add it again, it gets a new one.` },
  passkey: { act: 'Remove it', means: () => 'It can’t sign you in any more. Remove it from the device or password manager that has it, too.' },
  'old-passkey': { act: 'Remove it', means: () => 'It stops working here. It carries on working at the old address.' },
  recovery: { act: 'Cancel it', means: () => 'The key you wrote down stops working. You can make another at any time.' },
  trusted: { act: 'Remove them', means: (n) => `${n} can’t help you back in any more. They aren’t told.` },
  older: { act: 'Shut it', means: () => 'Signing in to the older InFlite won’t let anyone in here any more, whoever has its password. You’ll use your passkey. What you have there still shows here, and you can open it again.' },
};
/** "Used 5 min ago", "Since 3 December" */
export function usedSaid(w: Pick<Way, 'used' | 'created' | 'here'>, now: number, zone: string): string { return w.here ? 'This device' : w.used ? `Used ${lower(ago(w.used, now, zone))}` : `Added ${lower(ago(w.created, now, zone))}`; }
const lower = (s: string) => /^(Just|Yesterday|Today)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : /^\d\d:\d\d$/.test(s) ? `at ${s}` : /^\d+ [A-Z]/.test(s) ? `on ${s}` : s;

/* ---- connections ---- */
const NAMES: Record<string, string> = { event: 'events', task: 'to-dos', person: 'people', message: 'mail', activity: 'rides and training', document: 'files and notes', money: 'money', place: 'places', trip: 'trips' };
const named = (all: string[]) => listOf(all.map((t) => NAMES[t] ?? t));
/** What a connection may do, in a sentence each. */
export function mayDo(c: Pick<Connection, 'reads' | 'writes' | 'name' | 'signIn' | 'kind' | 'takes'>): string[] {
  // (a mailbox is never changed by an item, but by what's read and archived: ../../../connectors/imap.ts, `mark`)
  if (c.kind === 'mail') return ['Reads mail, and sends what you write from it.', 'While it’s kept in step, what you read and archive here is read and archived there, and the other way round.', 'Never deletes anything there. Later, Spam and the Bin stay in InFlite.'];
  return [c.reads.length ? `${c.signIn === 'key' ? 'Sends' : 'Reads'} ${named(c.reads)}.` : '', c.writes.length ? `Changes ${named(c.writes)} there when you change them here.` : c.takes?.length ? `Puts a ${c.takes.join(' or a ')} there when you send one. Changes nothing else.` : 'Never changes anything there.'].filter(Boolean);
}
/** What's read from the older InFlite is only a connection to somebody who had things there. Somebody new has nothing in it, and never heard of it. */
export const linksOf = <C extends Pick<Connection, 'kind'>>(all: C[], older: unknown): C[] => older ? all : all.filter((c) => c.kind !== 'inflite');
/** The same, of what can get in. */
export const waysOf = <W extends Pick<Way, 'id'>>(all: W[], older: unknown): W[] => older ? all : all.filter((w) => !w.id.startsWith('connection:gen1-'));
export const connected = (c: Pick<Connection, 'state'>) => c.state !== 'off' && c.state !== 'soon';
/** What there is to connect, for whoever it is: a guest can't, so nothing's offered to them. */
export const offeredTo = <C extends Pick<Connection, 'state'>>(all: C[], role: string | undefined): C[] => role === 'guest' ? all.filter(connected) : all;
/** What's wrong with one of them, for Settings' own list: one that needs its owner first, and one that's only not answering isn't said to. */
export const hurtSaid = (all: Pick<Connection, 'state' | 'name' | 'account'>[]): string => { const by = (s: Connection['state']) => { const c = all.find((x) => x.state === s); return c && callThere(c); }, out = by('signed-out'), down = by('failing'); return out ? `${out} needs you` : down ? `${down} isn’t answering` : ''; };
/** What each is, where there can be several and every one goes by its own name. */
const BY: Record<string, string> = { 'calendar-link': 'Calendar by link' };
const baseOf = (id: string) => id.split('~')[0]!;
/** 'Calendar by link', for one that goes by its own name. */
export const byLink = (c: Connection) => c.many && connected(c) ? BY[baseOf(c.id)] : undefined;
/** The one to connect another like it with. (One from before there could be several is that one itself.) */
export const kindOf = <C extends Pick<Connection, 'id'>>(c: Pick<Connection, 'id'>, all: C[]): C | undefined => all.find((x) => x.id === baseOf(c.id));
/** Under a connection's name in the list. */
export function connectionSaid(c: Connection, now: number, zone: string): string {
  switch (c.state) {
    case 'off': return c.gives; case 'soon': return c.note ?? 'Not ready yet.'; case 'paused': return 'Paused'; case 'signed-out': return 'Needs you to sign in again'; case 'failing': return c.note ?? 'Isn’t answering. InFlite keeps trying.';
    default: return c.kind === 'files' ? `Keeps your files${c.account ? `, in ${c.account}’s Drive` : ''}` : c.lastSync ? `${c.signIn === 'key' ? 'Last sent' : 'Read'} ${lower(ago(c.lastSync, now, zone))}` : c.signIn === 'key' ? 'Waiting for the first one to be sent' : 'Reading for the first time';
  }
}
/** Whether it's doing just what it should: nothing about that is worth a line of its own. */
const well = (c: Connection, now: number) => c.state === 'on' && c.signIn !== 'key' && c.kind !== 'files' && !!c.lastSync && now - Date.parse(c.lastSync) < 36e5;
/** A group of them, with what several would each say said once, over them all. A row then says only what's different about it: whose it is, what it
 *  gives, or how it stands. What's wrong with one is always on its own row, however many it's wrong with. */
export function saidOnce(all: Connection[], now: number, zone: string): { over?: string; rows: { of: Connection; detail: string }[] } {
  const fine = all.filter((c) => well(c, now)).length > 1, notes = all.flatMap((c) => c.state === 'soon' ? [connectionSaid(c, now, zone)] : []), note = notes.find((n, i) => notes.indexOf(n) !== i);
  return { over: fine ? 'Read in the last hour.' : note?.replace(/\bthis service\b/, 'each service'), rows: all.map((c) => { const is = byLink(c), said = connectionSaid(c, now, zone), each = is && (c.state === 'on' || c.state === 'paused') ? `${is}, ${said.charAt(0).toLowerCase()}${said.slice(1)}` : said; return { of: c, detail: fine && well(c, now) ? is ?? (c.account && c.account !== c.name ? c.account : c.gives) : c.state === 'soon' && said === note ? c.gives : each }; }) };
}
/** What came of signing in to a service, from the address it sent them back to. */
export function returned(q: Record<string, string>, all: Pick<Connection, 'id' | 'name'>[]): { ok: boolean; say: string; id: string } | null {
  const id = q.on ?? q.not; if (!id) return null; const c = all.find((c) => c.id === id), name = c?.name ?? 'That service';
  if (q.on) return { ok: true, id, say: `${c ? callThere(c) : name} is connected. What it has will be here in a minute or two.` };
  return { ok: false, id, say: q.why === 'no' ? `${name} wasn’t connected, because access wasn’t given. Connect it again if you meant to.` : q.why === 'late' ? `That took too long, so ${name} wasn’t connected. Start again.` : q.why === 'down' ? `${name} isn’t answering just now, so it wasn’t connected. Try again in a few minutes.` : `${name} didn’t agree to that, so it wasn’t connected. Try again.` };
}

/* ---- somebody on their way in ---- */
export type Held = NonNullable<AnswerOf<'access.list'>['held']>[number];
/** What's been begun, what it lets them do, and what to do if it's nobody they know. `by` is a person only for someone they trust, and whoever runs InFlite. */
export const heldSaid = ({ how, by }: Pick<Held, 'how' | 'by'>): { title: string; can: string; wrong: string } => ({
  trusted: { title: `${by} is letting someone in as you`, can: 'They can get into your account', wrong: `If you didn’t ask ${by} for help, stop them now, and take ${by} off the people you trust.` },
  code: { title: 'Someone has asked for a code to get into your account', can: 'Whoever has it can get into your account', wrong: 'It went to your email address. If you didn’t ask for it, stop them now, and see who else can read your email.' },
  owner: { title: `${by} made a way into your account`, can: 'Whoever has it can get into your account', wrong: `If you didn’t ask ${by} for help, stop them now.` },
  key: { title: 'Someone wants to start your account with a new key', can: 'They can start it again', wrong: `${by} asked for it. If that wasn’t you, stop them now.` },
})[how];

/* ---- rules ---- */
export const MODES: { value: Rule['mode']; label: string }[] = [{ value: 'do', label: 'Do it' }, { value: 'suggest', label: 'Suggest' }, { value: 'quiet', label: 'Quiet' }];
/** What each means, for every rule at once: said over them, by the name on its button. */
export const modesSaid: [name: string, does: string][] = [['Do it', 'it’s done for you, and you’re told, with a way back.'], ['Suggest', 'you’re asked first.'], ['Quiet', 'it never happens.']];
const OWN: Record<string, Partial<Record<Rule['mode'], string>>> = {
  birthdays: { do: 'They’re shown on the day.', suggest: 'They’re shown on the day, and you’re offered a reminder two days before.', quiet: 'They aren’t shown in your day.' },
  leave: { do: 'You’re shown when to leave.', suggest: 'You’re asked before it’s added.', quiet: 'You aren’t told when to leave.' },
};
/** What a rule does as it's set now, when that isn't just what they all do. */
export const modeSaid = (r: Pick<Rule, 'id' | 'mode'>): string | undefined => OWN[r.id]?.[r.mode];
/** The first generation has rules that do the same as these, and both would do it to the same ride. */
const TWINS: Record<string, string> = { 'ride-weather': 'moved', 'usual-ride': 'added' };
export const twinSaid = (r: Pick<Rule, 'id' | 'mode'>, gen1: boolean) => !gen1 || !Object.hasOwn(TWINS, r.id) ? null : `${r.mode === 'quiet' ? 'The older InFlite has a rule for this too. If you turn this one on, that one’s turned off' : 'The same rule in the older InFlite has been turned off'}, so that a ride’s only ${TWINS[r.id]} once.`;

/** What signing out here would lose, when there's something: a change, a file on its way up, a whole ride, or something only they can finish. */
export const lostBy = ({ n, half }: Lost) => { const waits = `${count(n, 'thing')} from this device ${n === 1 ? 'is' : 'are'} still waiting to be sent`, one = n + half.length === 1; return `${!n ? unfinished(half) : half.length ? `${waits}, and ${halfSaid(half)} ${half.length === 1 ? 'isn’t' : 'aren’t'} finished` : waits}. If you sign out now, ${one ? 'it’s' : 'they’re'} lost.`; };
export const lostTitle = ({ n, half }: Lost) => n ? 'Some things haven’t been sent' : half.length === 1 ? 'Something isn’t finished' : 'Some things aren’t finished';

/* ---- how long something lasts ---- */
/** "Until tomorrow", "Until 3 December" */
export const until = (at: string, now: number, zone: string) => `Until ${dayShort(dayAt(zone, at), dayAt(zone, now))}`;
