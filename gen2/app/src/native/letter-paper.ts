// An email and its answers, in the app's own page for one (letter.tsx): whoever wrote each, its words as they were typed, what's asked of their day as a card with a
// yes, and the ways to answer at the foot. Only letters that are words, from people they know, get this far: the web's own page has anything there's more to say of. Pure.
import { linked } from '@inflite/ui/more/linked.ts';
import { monthName } from '../parts/words.ts';
import { list, quietly, upTo } from './bits.ts';
import type { Act, Face, Paper, Part, Row, Run } from './paper.ts';

export interface OneLetter { id: string; open: boolean; mine: boolean; name: string; face: Face; address: string; to: string; time: string; /** what it answers, which is folded away */ words: string; quoted?: string; unfolded: boolean; /** where an answer would go, when that isn't to them */ elsewhere: string; details: string; tools: Act[] }
export interface LetterIn {
  subject: string; from: string; all: OneLetter[]; notes: Part[]; /** what can be done with it: the first few in the corner, and the rest behind a menu */ first: Act[]; more: Act[];
  free: { says: string; title?: string; day?: string; acts: Act[] } | null; /** suggested in it */ times: string[]; answers: Act[];
}
/** Its words, with the addresses in them to be pressed: an email address is written to from here, and one that leads out of InFlite goes in `out` by what's pressed. */
export function saying(id: string, text: string, out: Record<string, string>, quiet = false): Part {
  const runs = linked(text, (a) => `/mail/new?to=${encodeURIComponent(a)}`).map((b, i): Run => { if (!b.href) return { t: b.text }; if (b.href.startsWith('/')) return { t: b.text, href: b.href }; const press = `link:${id}:${i}`; out[press] = b.href; return { t: b.text, press }; });
  return { id, k: 'say', text, ...(quiet ? { quiet } : {}), ...(runs.some((r) => r.href || r.press) ? { runs } : {}) };
}
export const shutRow = (m: OneLetter): Row => ({ id: `one:${m.id}`, title: m.name, detail: upTo(m.words, 120).replace(/\s+/g, ' ') || 'There are no words in this message.', end: m.time, face: m.face, press: `open:${m.id}` });
export function letterPaper(o: LetterIn): { paper: Omit<Paper, 'at'>; out: Record<string, string> } {
  const out: Record<string, string> = {}, parts: Part[] = [], yes = o.free?.acts[0], shut: Row[] = [], put = () => { if (shut.length) parts.push(...list(`shut:${shut[0]!.id.slice(4)}`, shut.splice(0))); };
  for (const m of o.all) {
    if (!m.open) { shut.push(shutRow(m)); continue; } put();
    // (its address is always there: it's how anyone can tell who it's really from)
    parts.push({ id: `from:${m.id}`, k: 'list', rows: [{ id: `from:${m.id}`, title: m.name, ...(m.address || m.to ? { detail: [m.address, m.to].filter(Boolean).join('\n') } : {}), end: m.time, face: m.face, ...(o.all.length > 1 ? { press: `open:${m.id}` } : m.mine ? {} : { press: `who:${m.id}` }), ...(m.tools.length ? { acts: [{ id: `tools:${m.id}`, label: `More for the message from ${m.name}`, glyph: 'more', small: true, acts: m.tools }] } : {}) }] },
      ...quietly(`details:${m.id}`, m.details), ...quietly(`elsewhere:${m.id}`, m.elsewhere), saying(`words:${m.id}`, m.words || 'There are no words in this message.', out),
      ...(m.quoted ? [{ id: `quoted:${m.id}`, k: 'fold', label: m.unfolded ? 'Hide what it answers' : 'Show what it answers', open: m.unfolded, press: `quoted:${m.id}`, parts: m.unfolded ? [saying(`answers:${m.id}`, m.quoted, out, true)] : [] } satisfies Part] : []));
  }
  put();
  const plans: Row[] = [...(o.free ? [{ id: 'free', title: o.free.title ?? o.free.says, ...(o.free.title ? { detail: o.free.says } : {}), glyph: 'calendar', ...(o.free.day ? { end: `${Number(o.free.day.slice(8))} ${monthName(o.free.day).slice(0, 3)}` } : {}), acts: [{ ...yes!, kind: 'go' as const }] }] : []), ...o.times.map((t, i) => ({ id: `time:${i}`, title: t, detail: 'A time suggested in this message', glyph: 'clock', acts: [{ id: `add:${i}`, label: 'Add to your calendar' }] }))];
  // (the one thing that stands out is the yes, where there's one)
  const answers = [...(o.free?.acts.slice(1) ?? []), ...o.answers.map((a, i) => i || o.free ? a : { ...a, kind: 'go' as const })];
  return { out, paper: { title: o.subject, look: 'plain', parts: [...o.notes, ...parts, ...list('plan', plans), ...quietly('where', o.from), ...(answers.length ? [{ id: 'answers', k: 'acts', acts: answers } satisfies Part] : [])],
    acts: [...o.first, ...(o.more.length ? [{ id: 'more', label: 'More', glyph: 'more', acts: o.more }] : [])] } };
}
