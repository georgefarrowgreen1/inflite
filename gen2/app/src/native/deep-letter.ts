// An email and its answers as the iPhone app's own page for one, whatever it is (./letter-deep.tsx): from somebody new or not who they say, laid out as it was sent, with files, a plan that's been put to people, on its way or not sent, from Mail or from People.
// What somebody else wrote is only ever words, a row that can't be pressed, or a frame that can do nothing (`framed`). Older ones are folded to a line each, what's suggested scrolls with the letter, and the ways to answer are one bar at the foot. Pure.
import { list, quietly } from './bits.ts';
import { saying, shutRow, type OneLetter } from './letter-paper.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

export interface DeepOne extends OneLetter {
  /** it may not be from who it says, or they're new: in so many words */ mark?: { says: string; bad?: true }; /** what's asked before it's read */ asks?: { says: string; bad?: true; acts?: Act[] }; /** it wasn't sent, or is on its way */ sent?: { says: string; bad?: true; acts?: Act[] };
  /** its pictures are off: how to have them */ pictures?: Act[]; /** its own look, by its key; without one it's its words */ frame?: { key: string; own?: true; night?: true; pictures?: true }; /** why it's only its words */ under?: string; /** where its links went, which can't be followed */ dead?: { says: string; to: string }[];
  /** a plan that's in it */ plan?: { day?: string; title: string; place?: string; times?: string[] }; /** who was asked, and what they've said */ guests?: Row[]; files?: Row[];
}
export interface DeepLetterIn {
  subject: string; from: string; all: DeepOne[]; notes: Part[]; /** the line over it all: they'll be told if nobody answers */ waits?: { says: string; acts: Act[] }; /** there are older ones InFlite hasn't read */ back?: { busy: boolean }; /** those that are only counted until they're asked for */ hide: ReadonlySet<string>;
  /** they've begun an answer */ half?: { says: string; acts: Act[] }; /** what's been found in it, and what became of it */ found: Row[]; /** what could be done about it: a yes, a time to keep */ ideas: { says?: string; acts: Act[] }[]; /** the bar at the foot, all alike: for one that may not be from who it says, putting it in Spam is before “It’s fine” */ bar: Act[]; more: Act[]; up: { href: string; label: string };
}
export const NO_WORDS = 'There are no words in this message.';
const note = (id: string, n: { says: string; bad?: true; acts?: Act[] } | undefined): Part[] => n ? [{ id, k: 'note', text: n.says, ...(n.bad ? { bad: true } : {}), ...(n.acts?.length ? { acts: n.acts } : {}) }] : [];
export function deepLetterPaper(o: DeepLetterIn): { paper: Omit<Paper, 'at'>; out: Record<string, string> } {
  const out: Record<string, string> = {}, parts: Part[] = [], shut: Row[] = []; let told = false; const put = () => { if (shut.length) parts.push(...list(`shut:${shut[0]!.id.replace(/^one:/, '')}`, shut.splice(0))); };
  for (const m of o.all) {
    if (o.hide.has(m.id)) { if (!told) { told = true; shut.push({ id: 'every', title: o.hide.size === 1 ? 'Show 1 more message' : `Show ${o.hide.size} more messages`, glyph: 'down', press: 'every' }); } continue; }
    if (!m.open) { const r = shutRow(m); shut.push(m.mark?.bad ? { ...r, tone: 'late', detail: `${m.mark.says}. ${r.detail}` } : r); continue; } put();
    parts.push({ id: `from:${m.id}`, k: 'list', rows: [{ id: `from:${m.id}`, title: m.name, ...(m.address || m.to ? { detail: [m.address, m.to].filter(Boolean).join('\n') } : {}), end: m.time, face: m.face, ...(o.all.length > 1 ? { press: `open:${m.id}` } : m.mine ? {} : { press: `who:${m.id}` }), ...(m.tools.length ? { acts: [{ id: `tools:${m.id}`, label: `More for the message from ${m.name}`, glyph: 'more', small: true, acts: m.tools }] } : {}) }] },
      ...(m.mark ? note(`mark:${m.id}`, m.mark) : []), ...note(`asks:${m.id}`, m.asks), ...quietly(`details:${m.id}`, m.details), ...quietly(`elsewhere:${m.id}`, m.elsewhere), ...note(`sent:${m.id}`, m.sent),
      ...note(`pictures:${m.id}`, m.pictures && { says: 'Pictures are off. Loading them can tell the sender you’ve opened it.', acts: m.pictures }), ...quietly(`under:${m.id}`, m.under),
      m.frame ? { id: `framed:${m.id}`, k: 'framed', label: `Message from ${m.name}`, ...m.frame } : m.dead ? { id: `words:${m.id}`, k: 'say', text: m.words || NO_WORDS } : saying(`words:${m.id}`, m.words || NO_WORDS, out),
      // (an address that may be a trick is there to be read, and never to be pressed)
      ...list(`dead:${m.id}`, (m.dead ?? []).map((l, i) => ({ id: `dead:${m.id}:${i}`, title: l.says || 'A link', detail: l.to, glyph: 'alert' })), { title: 'Where its links go' }),
      ...(m.quoted && !m.frame ? [{ id: `quoted:${m.id}`, k: 'fold', label: m.unfolded ? 'Hide what it answers' : 'Show what it answers', open: m.unfolded, press: `quoted:${m.id}`, parts: m.unfolded ? [saying(`answers:${m.id}`, m.quoted, out, true)] : [] } satisfies Part] : []),
      ...(m.plan ? list(`planned:${m.id}`, [{ id: `planned:${m.id}`, title: m.plan.title, detail: [m.plan.day, ...(m.plan.times ?? []), m.plan.place].filter(Boolean).join('\n'), glyph: 'calendar' }]) : []), ...list(`guests:${m.id}`, m.guests ?? []), ...list(`files:${m.id}`, m.files ?? [], { title: m.files?.length === 1 ? '1 file' : `${m.files?.length} files` }));
  }
  put();
  const ideas = o.ideas.flatMap((x, i): Part[] => [...quietly(`says:${i}`, x.says), { id: `ideas:${i}`, k: 'acts', acts: x.acts }]);
  return { out, paper: { title: o.subject, look: 'plain', up: o.up, parts: [...o.notes, ...note('waits', o.waits), ...(o.back ? list('back', [{ id: 'back', title: o.back.busy ? 'Loading older messages' : 'Show older messages', glyph: 'clock', ...(o.back.busy ? {} : { press: 'back' }) }]) : []), ...parts, ...ideas, ...list('found', o.found, { title: 'Found in this message' }), ...note('half', o.half), ...quietly('where', o.from), ...(o.bar.length ? [{ id: 'bar', k: 'acts', acts: o.bar } satisfies Part] : [])],
    ...(o.more.length ? { acts: [{ id: 'more', label: 'More', glyph: 'more', acts: o.more }] } : {}) } };
}
