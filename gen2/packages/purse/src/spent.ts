// What went out in a stretch, a sort at a time: less what only moved between their own accounts, and less what came back.
import type { Facts, P } from './facts.ts';
import { inksOf, inkOf } from './sorts.ts';
import { slice, type Span, type Spans } from './spans.ts';
import type { Pay, Sort } from './types.ts';

export const middle = (all: number[]) => { const s = [...all].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : Math.round((s[n / 2 - 1]! + s[n / 2]!) / 2); };
const OTHER = { id: 'other', label: 'Other' };
export interface Part { id: string; label: string; out: number; /** by the end of each day */ days: number[]; its: P[] }
export interface Spent { parts: Map<string, Part>; /** all of it */ all: number; /** what nobody's sorted */ loose: number }
/** Money that came back: in from somebody at least as much went out to in the 90 days before. Each to the payment it's for (or the newest, where it's for several at once), which is counted less by it and no other. */
export function backOf(f: Facts, currency: string, pay: ReadonlySet<string>): Map<P, P> {
  const out = new Map<string, { p: P; left: number }[]>(), back = new Map<P, P>();
  for (const p of f.all) { if (p.currency !== currency) continue; if (p.amount < 0) { const o = { p, left: -p.amount }, had = out.get(p.key); if (had) had.push(o); else out.set(p.key, [o]); continue; }
    if (pay.has(p.key) || p.pays || f.pair.has(p)) continue; const its = out.get(p.key); if (!its) continue; for (let i = its.length; i--;) { const o = its[i]!; if (o.p.day < p.day - 90) break; if (o.left < p.amount) continue; o.left -= p.amount; back.set(p, o.p); break; }
    // (or for several of them in one, the newest first)
    if (!back.has(p)) { const near = its.filter((o) => o.left && o.p.day >= p.day - 90).reverse(); if (near.reduce((n, o) => n + o.left, 0) >= p.amount) { back.set(p, near[0]!.p); let n = p.amount; for (const o of near) { const by = Math.min(n, o.left); o.left -= by; n -= by; } } } } return back;
}
export function spender(f: Facts, currency: string, back: Map<P, P>) {
  const had = new Map<Span, Spent>();
  /** What was spent from its first day to this one. */
  const spent = (s: Span, last = s.to): Spent => {
    const known = last === s.to ? had.get(s) : undefined; if (known) return known; const parts = new Map<string, Part>(), long = Math.max(0, last - s.from + 1);
    for (const p of slice(f.all, s.from, last)) {
      if (p.currency !== currency) continue; const of = p.amount < 0 ? p : back.get(p); if (!of || f.isMoved(of) || f.isMoved(p)) continue; const sort = f.sortOf(of) ?? OTHER; let part = parts.get(sort.id); if (!part) parts.set(sort.id, part = { id: sort.id, label: 'label' in sort ? sort.label : 'Other', out: 0, days: Array<number>(long).fill(0), its: [] });
      // (never below nothing: what came back of something bought before this is none of this one's)
      part.out = Math.max(0, part.out - p.amount); part.days[p.day - s.from] = part.out; part.its.push(p);
    }
    for (const part of parts.values()) { let on = 0, n = 0; const ends = new Set(part.its.map((p) => p.day - s.from)); part.days = part.days.map((x) => { if (ends.has(n++)) on = x; return on; }); }
    const all = [...parts.values()].reduce((n, p) => n + p.out, 0), it = { parts, all, loose: parts.get('other')?.out ?? 0 }; if (last === s.to) had.set(s, it); return it;
  };
  return spent;
}
export const payOf = (f: Facts) => (p: P): Pay => { const by = p.amount < 0 ? f.sortOf(p)?.by : undefined; return { id: p.id, on: p.on, title: p.title, amount: p.amount, ...(by ? { by } : {}), ...(p.twice ? { twice: p.twice } : {}) }; };
const newest = (a: P, b: P) => b.day - a.day || (a.id < b.id ? 1 : -1), within = (loose: number, all: number) => loose * 4 <= all;
/** Every sort this span has, the largest first and what nobody's sorted last; or null, where too little is sorted to say anything of it. */
export function sortsOf(f: Facts, spans: Spans, spent: ReturnType<typeof spender>, whole: (s: Span) => boolean): { sorts: Sort[] | null; loose: Pay[] } {
  const now = spent(spans.now, spans.last), parts = [...now.parts.values()].sort((a, b) => Number(a.id === 'other') - Number(b.id === 'other') || b.out - a.out || (a.id < b.id ? -1 : 1)), asPay = payOf(f), loose = (now.parts.get('other')?.its ?? []).toSorted(newest).map(asPay), n = parts.reduce((k, p) => k + p.its.length, 0);
  if (!now.all || now.loose * 2 > now.all || parts.filter((p) => p.out).length < 2 || n < 5) return { sorts: null, loose };
  const upTo = Math.max(1, Math.min(f.seen, spans.last) - spans.now.from + 1), top = parts.filter((p) => p.id !== 'other'), inks = inksOf(top.slice(0, 3).map((p) => p.id)), last = spans.before[0], was = last && whole(last) ? { span: last, spent: spent(last) } : null, six = within(now.loose, now.all) ? spans.before.filter(whole).map((s) => ({ s, spent: spent(s) })).filter((x) => within(x.spent.loose, x.spent.all)).slice(0, 6) : [];
  /** What a sort had come to by this same day of another span, or by its end where it was shorter. */
  const by = (x: Spent, id: string) => { const d = x.parts.get(id)?.days; return d ? d[Math.min(upTo, d.length) - 1] ?? 0 : 0; };
  const sorts = parts.map((p): Sort => {
    const days = p.days.slice(0, upTo), at = days.at(-1) ?? 0, beside: Sort['beside'] = p.id === 'other' ? undefined : six.length > 2 ? { by: at - middle(six.map((x) => by(x.spent, p.id))), than: 'usual' } : was && six.some((x) => x.s === was.span) ? { by: at - by(was.spent, p.id), than: 'last' } : undefined;
    return { id: p.id, label: p.label, ink: p.id === 'other' ? null : inks.get(p.id) ?? inkOf(p.id), out: p.out, count: p.its.length, days, ...(was ? { was: { name: was.span.name, days: was.spent.parts.get(p.id)?.days ?? Array<number>(was.span.to - was.span.from + 1).fill(0) } } : {}), ...(beside ? { beside } : {}), pays: p.its.toSorted(newest).map(asPay) };
  }); return { sorts, loose };
}
/** The strip's own: the three largest as they are, and everything after them as Other, which is grey. They come to the same as all of them. */
export function stripOf(sorts: Sort[]): Sort[] {
  const top = sorts.filter((s) => s.id !== 'other').slice(0, 3), rest = sorts.filter((s) => !top.includes(s)); if (!rest.length) return top; if (rest.length === 1 && rest[0]!.id === 'other') return [...top, rest[0]!];
  const add = (all: number[][]) => Array.from({ length: Math.max(...all.map((d) => d.length)) }, (_, i) => all.reduce((n, d) => n + (d[i] ?? d.at(-1) ?? 0), 0)), was = rest.flatMap((s) => s.was ?? []);
  return [...top, { ...OTHER, ink: null, out: rest.reduce((n, s) => n + s.out, 0), count: rest.reduce((n, s) => n + s.count, 0), days: add(rest.map((s) => s.days)), ...(was.length === rest.length ? { was: { name: was[0]!.name, days: add(was.map((w) => w.days)) } } : {}), pays: rest.flatMap((s) => s.pays).sort((a, b) => a.on < b.on ? 1 : a.on > b.on ? -1 : a.id < b.id ? 1 : -1) }];
}
