// What's in the inbox, in the app's own page for it (mail.tsx): the letters the web's list has (../screens/mail/list.tsx), in the same order and words. What the
// mail guard found is always said first, in words, whatever else a line has room for: who it isn't, what couldn't be proved, who's new, and what was kept out. Pure.
import { BOXES, LISTINGS, SHOWS, boxHref, doings, laterSaid, plain, settled, siteIn, type Box, type Moving, type Reading, type Row as Letter, type Show } from '../parts/mail.ts';
import { ago, count } from '../parts/words.ts';
import { list, more, quietly, upTo, wholeOf } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

export type Jobs = (Moving | { body: Reading })[];
export interface Letters { known: Letter[]; /** from people they've never written to or kept: apart, and never first */ strange: Letter[]; rest: Letter[] }
/** As the web's list lays them out. `isIn`: they're somebody they know after all, so theirs is among the rest and nothing's said of its being new. */
export function laidOut(rows: Letter[], strangers: Letter[], o: { moving: Jobs; now: number; next: boolean; gone: ReadonlySet<string>; isIn: (r: Letter) => boolean; apart: (r: Letter) => boolean }): Letters {
  const seen = new Set<string>(), all = rows.filter((r) => !o.gone.has(r.id) && !seen.has(r.id) && seen.add(r.id)), here = settled(all, 'inbox', o.moving, o.now).filter((r) => !o.apart(r)), theirs = settled(strangers.filter((r) => !o.gone.has(r.id) && !seen.has(r.id)), 'inbox', o.moving, o.now);
  if (!theirs.length) return { known: here, strange: [], rest: [] }; const some = theirs.some(o.isIn), known = [...here, ...theirs.filter(o.isIn).map((r) => ({ ...r, stranger: undefined, wary: undefined }))].sort((a, b) => some ? b.at.localeCompare(a.at) : 0), day = known.filter((r) => Date.parse(r.at) > o.now - 864e5).length;
  const cut = known.length <= 8 && !o.next ? known.length : Math.min(known.length, Math.max(3, day)); return { known: known.slice(0, cut), strange: theirs.filter((r) => !o.isIn(r)), rest: known.slice(cut) };
}
export interface LineIn { now: number; zone: string; /** the address nobody needs telling it came to */ usual?: string; who: (r: Letter) => { id: string } | undefined; face: (r: Letter) => string | undefined; added: (r: Letter) => boolean; /** it's the app that was built from the ground up: a letter's one calm line of what it's about, and only what's wrong or worth knowing under it */ flow?: boolean }
/** One letter. What's wrong with it comes before what it says it's about. */
export function letterRow(r: Letter, o: LineIn): Row {
  const box: Box = 'inbox', wary = !!r.wary, proved = !wary && !r.labels.includes('Unverified'), from = wary ? siteIn(r.address) : plain(r.from) || plain(r.address) || 'Unknown sender', subject = plain(r.subject) || 'No subject', said = plain(r.preview), preview = said.startsWith(subject) ? said.slice(subject.length).replace(/^[\s.:,–-]+/, '') : said;
  const waits = r.later && Date.parse(r.later) > o.now ? laterSaid(r.later, o.now, o.zone) : '', other = r.labels.find((l) => l.includes('@') && l.toLowerCase() !== o.usual?.toLowerCase());
  const marks = [!proved && r.unread && 'Unread', r.stranger && !wary && 'New to you', r.labels.includes('No answer yet') && 'No answer yet', r.flag && 'Flagged', waits && `Later, ${waits}`, ...r.found.slice(0, 2).map((f) => plain(f.say)), o.added(r) && 'Added to your calendar', r.files > 0 && count(r.files, 'file'), other && plain(other)].filter((x) => !!x).join(' · ');
  const pic = proved && !r.stranger ? o.face(r) : undefined, may = doings(r, box), first = may[0], id = o.who(r)?.id ?? (r.address || r.id);
  return { id: `letter:${r.id}`, title: `${from}${r.count > 1 ? ` (${r.count})` : ''}`, detail: [`${wary ? 'Not who it says: ' : proved ? '' : 'Unverified: '}${subject}`, marks, o.flow && plain(r.subject) ? '' : preview.length > 140 ? `${upTo(preview, 139).trimEnd()}…` : preview].filter(Boolean).join('\n'), end: ago(r.at, o.now, o.zone), ...(!proved ? { tone: 'late' as const } : r.unread ? { tone: 'unread' as const } : {}),
    ...(wary ? { glyph: 'alert' } : { face: { id, name: plain(r.from).replace(/[\u2066-\u2069]/g, '') || from, ...(pic ? { pic } : {}) } }), href: `/mail/${encodeURIComponent(r.id)}`,
    ...(first === 'archive' ? { right: { id: `archive:${r.id}`, label: 'Archive', glyph: 'archive' } } : {}), ...(may.includes('bin') ? { left: { id: `bin:${r.id}`, label: 'Bin', glyph: 'bin', kind: 'danger' as const } } : {}) };
}
export interface MailIn extends LineIn {
  at: string; letters: Letters; every: boolean; next: boolean; busy: boolean; stuck: string; /** unread in each half, where the inbox has two */ left: { people: number; updates: number } | null; /** unread, where it's all one */ unread: number; addresses: string[]; /** how many were kept out today, in Spam */ out: number;
  mayRead: boolean; crossing: boolean; /** other mailboxes it hasn't been said whether to keep in step */ step: string[]; waits: { id: string; subject: string }[]; notes: Part[]; /** the app has the glass look: what to show is a row of its own, and what's unread is over what's been read */ glassy?: boolean; show?: Show | null;
}
const FEW = 5, NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export function mailPaper(o: MailIn): Omit<Paper, 'at'> {
  const { known, strange, rest } = o.letters, n = o.left ? o.left.people : o.unread, says = [n ? `${n.toLocaleString('en-GB')} unread` : '', o.addresses.length === 1 ? o.addresses[0]! : ''].filter(Boolean).join(' · '), none = !known.length && !strange.length && !rest.length, rows = (all: Letter[]) => all.map((r) => letterRow(r, o));
  // (over what's been read, but no letter's moved out from among those it's apart from: who's new, and what's earlier, are where they were)
  const fresh = o.glassy && !o.show ? known.filter((r) => r.unread) : [], halved = fresh.length > 0 && fresh.length < known.length, seen = halved ? known.filter((r) => !r.unread) : [], shows = o.glassy && (o.show || !none) ? [{ id: 'show', k: 'choose', label: 'What to show', on: o.show ?? 'all', items: [{ id: 'all', label: 'All' }, ...Object.entries(SHOWS).map(([id, x]) => ({ id, label: x.name }))] } satisfies Part] : [];
  const end = more('more', o.next && !o.busy), write: Act = { id: 'write', label: 'New message', glyph: 'edit', href: '/mail/new' };
  const flow = !!o.flow && n > 0, about = flow ? o.addresses.length === 1 ? o.addresses[0]! : '' : says;
  return { title: flow ? `${NUMBERS[n] ?? n.toLocaleString('en-GB')} for you` : BOXES.inbox.name, ...(about ? { says: about } : {}), look: 'strip', parts: [...o.notes, ...quietly('crossing', o.crossing && 'Bringing your mail across. The rest will be here in a moment.'),
    ...list('step', o.step.length ? [{ id: 'step', title: `Keep ${o.step.length === 1 ? o.step[0] : `your ${o.step.length} other mailboxes`} in step with what you read and archive here?`, glyph: 'mail', acts: [{ id: 'step:answer', label: 'Choose', href: wholeOf(o.at) }] }] : []),
    ...list('waits', o.waits.map((d) => ({ id: `waits:${d.id}`, title: `${d.subject.trim() ? `“${plain(d.subject)}”` : 'A message'} is waiting to go`, detail: 'It leaves when this device is online with InFlite open.', glyph: 'send', acts: [{ id: `hold:${d.id}`, label: 'Take it back' }] }))),
    ...shows, ...list('known', rows(halved ? fresh : known), rest.length || halved ? {} : end), ...list('seen', rows(seen), { title: o.flow ? 'Seen' : 'Read', ...(rest.length ? {} : end) }), ...list('new', rows(strange.slice(0, o.every ? strange.length : FEW)), { title: 'New to you', ...(!o.every && strange.length > FEW ? { end: { id: 'every', label: `Show ${strange.length - FEW} more` } } : {}) }), ...list('rest', rows(rest), { title: 'Earlier', ...end }), ...quietly('more:busy', o.busy ? 'Loading' : o.stuck),
    ...(none ? list('none', [{ id: 'none', title: o.show ? SHOWS[o.show].none : LISTINGS.inbox.none, detail: o.show ? SHOWS[o.show].next ?? 'Show all of it to see the rest.' : o.left?.updates ? `Updates has ${o.left.updates.toLocaleString('en-GB')} unread.` : LISTINGS.inbox.next }]) : []),
    ...list('halves', [...(o.left ? [{ id: 'updates', title: 'Updates', ...(o.left.updates ? { detail: `${o.left.updates.toLocaleString('en-GB')} unread` } : {}), glyph: 'list', href: boxHref('updates') }] : []), ...(o.out ? [{ id: 'out', title: `${o.out.toLocaleString('en-GB')} kept out today`, detail: 'Look through them in Spam', glyph: 'spam', href: boxHref('spam') }] : [])]),
    ...(o.mayRead ? [{ id: 'all', k: 'acts', acts: [{ id: 'readall', label: 'Mark all as read', glyph: 'check' }] } satisfies Part] : []),
    ...list('boxes', [...(Object.keys(BOXES) as Box[]).filter((b) => b !== 'inbox').map((b) => ({ id: `box:${b}`, title: BOXES[b].name, href: boxHref(b) })), ...(o.addresses.length > 1 ? o.addresses.map((a) => ({ id: `at:${a}`, title: a, glyph: 'mail', href: boxHref('inbox', a) })) : [])], { fold: 'Everything else in Mail' })],
    acts: [{ id: 'search', label: 'Search mail', glyph: 'search', href: wholeOf(o.at) }, write] };
}
