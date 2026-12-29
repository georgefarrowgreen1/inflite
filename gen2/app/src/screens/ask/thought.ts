// What Ask does with Apple's own model, where this is the iPhone app and the phone has it: what the rules weren't sure of is
// heard again in plainer words, or talked about; a note or an email is read; a message is worded. What's asked of the model,
// and what's made sure of in what it says, is in ./think.ts. When nothing good comes of it the rules' own answer stands.
import type { Item, ItemOf } from '@inflite/contract';
import { call } from '../../data.ts';
import { plainOf } from '../../parts/note.ts';
import { mayMail } from '../../parts/mail-access.ts';
import { firstName, best, fits, flat, usedOf, type Used } from './records.ts';
import type { Reads } from './reads.ts';
import { understand, type Intent, type Part } from './read.ts';
import { factsFor, hear, named, sumUp, talk, toRead, world, type Before, type Model } from './think.ts';
import type { Turn } from './talk.ts';

export type Out = Partial<Turn>;
export interface With { m: Model; asked: string; before: Turn[]; r: Reads; known: string[]; found: Used[]; signal: AbortSignal; /** answers other words, as if they'd been typed; null when nothing came of them */ again(words: string, i: Intent): Promise<Out | null>; /** puts changes forward to be approved; null when they can't be made */ put(parts: Part[], words: string): Promise<Out | null> }
const HEARS = new Set<Intent['kind']>(['ask', 'plan', 'open', 'find', 'go']), join = (...x: (string | undefined)[]) => x.filter(Boolean).join(' ') || undefined;
/** What was said, for a model to follow on from: what was put forward counts as said. */
export const saidBefore = (all: Turn[]): Before[] => all.filter((t) => t.answer || t.offer).slice(-4).map((t) => ({ asked: t.asked, said: [t.answer?.say, t.offer && `Suggested: ${t.offer.steps.map((s) => s.say).join(' ')}`].filter(Boolean).join(' ') }));

export async function thought(w: With): Promise<Out | null> {
  const { m, r, asked, signal } = w, before = saidBefore(w.before), [all, people] = await Promise.all([r.things(), r.people().catch(() => [])]), names = named(asked, [...people.map((p) => firstName(p.name)), ...all.filter((i) => !i.sealed && i.type !== 'message').map((i) => i.title)]);
  const h = await hear(m, asked, before, signal, names); if (signal.aborted || h === null) return null;
  if (typeof h === 'object') { const i = understand(h.as, r.clock); if (HEARS.has(i.kind)) { const got = await w.again(h.as, i); if (got) return flat(h.as) === flat(asked) ? got : { ...got, foot: join(`Heard as “${h.as.replace(/\.$/, '')}”${/[?!]$/.test(h.as) ? '' : '.'}`, got.foot) }; } }
  if (signal.aborted) return null;
  if (h === 'world' && !names.length) { const say = await world(m, asked, before, signal); if (say) return { answer: { say, used: [] }, model: true, foot: 'From what Apple’s model knows, not from your records. It can be wrong.' }; }
  const facts = await factsFor(r, asked, w.known, w.found), said = await talk(m, asked, before, facts, r.clock, signal); if (!said || signal.aborted) return null;
  const about = ` ${flat(said.say)} `, used = [...new Map(all.filter((i) => !i.sealed && flat(i.title).length > 2 && about.includes(` ${flat(i.title)} `) && (i.type !== 'message')).map((i) => [flat(i.title), i])).values()].slice(0, 4).map((i) => usedOf(i, r.clock));
  if (said.parts.length && said.wanted) { const plan = await w.put(said.parts, asked); if (plan?.offer) return { ...plan, answer: { say: said.say, used: [] }, model: true }; }
  return { answer: { say: said.say, used, ...(said.lines.length ? { choices: said.lines.map((l) => ({ label: l, as: l })) } : {}) }, model: true, ...(said.lines.length ? { suggests: said.lines } : {}) };
}

/** "Sum up my kitchen note": the thing itself is found by the rules, and only then read. Null: it wasn't that, or there's no such thing. */
export async function readFor(m: Model, asked: string, r: Reads, signal: AbortSignal): Promise<Out | null> {
  const want = toRead(asked); if (!want) return null; const c = r.clock, none = (what: string, u: Used): Out => ({ answer: { say: `${what} couldn’t be summed up without getting something wrong. Here it is to read.`, used: [u] } });
  if (want.is !== 'mail') {
    const docs = (await r.things()).filter((i): i is ItemOf<'document'> => i.type === 'document' && !i.sealed && !!i.title && ['note', 'list'].includes(i.data.kind)), hits = best(want.q, docs, (i) => i.title), top = hits[0];
    if (top) {
      if (hits[1] && fits(want.q, top.title) - fits(want.q, hits[1].title) < .02) return { answer: { say: 'Which one?', used: [], choices: hits.slice(0, 4).map((i) => ({ label: i.title, as: `Sum up my ${i.title} note` })) } };
      const item = r.offline ? top : (await call('items.get', { params: { id: top.id } }).catch(() => ({ item: top as Item }))).item as ItemOf<'document'>, body = [plainOf(item.data.body ?? ''), ...(item.data.checks ?? []).map((k) => `${k.done ? 'Done' : 'To do'}: ${k.text}`)].join('\n').trim(), u = usedOf(item, c); if (!body) return { answer: { say: `There’s nothing in “${item.title}” yet.`, used: [u] } };
      const say = await sumUp(m, item.title, body, signal); return signal.aborted ? null : say ? { answer: { say, used: [u] }, model: true } : none(`“${item.title}”`, u);
    }
    if (want.is) return { answer: { say: `There’s no note called “${want.q}”.`, used: [], detail: 'Sealed notes aren’t looked through.' } };
  }
  if (!await mayMail() || r.offline) return null; const who = (await r.things()).find((i): i is ItemOf<'person'> => i.type === 'person' && fits(want.q, i.title) > 0 && !!i.data.emails[0]), rows = await r.mail(who ? { person: who.data.emails[0]! } : { q: want.q }), row = rows[0]; if (!row) return want.is ? { answer: { say: `There’s no email from or about “${want.q}” in your inbox.`, used: [] } } : null;
  const { thread, messages } = (await call('mail.thread', { params: { id: row.id }, query: {} })), text = messages.slice(-6).map((x) => `${x.from.name || x.from.address} wrote:\n${x.text}`).join('\n\n'), title = thread.subject || 'No subject', u: Used = { id: row.id, title, detail: `From ${row.from}`, href: `/mail/${encodeURIComponent(row.id)}` }, say = await sumUp(m, title, text, signal); return signal.aborted ? null : say ? { answer: { say, used: [u] }, model: true } : none('That email', u);
}
