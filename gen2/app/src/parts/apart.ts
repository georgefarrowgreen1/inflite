// Telling people apart when they've the same name. Pure, so that Ask and the tests can use it. names.ts is what a screen uses.
import { dateName, dayAt, monthName, sameName } from './words.ts';

/** Someone in a space, and since when. */
export interface Known { account: string; name: string; joined: string }
const first = (n: string) => n.split(' ')[0]!, ISMAIL = /\S@\S/;
/** A different name for each of them: the first name or the whole one, when nobody else here has it; what you call them in People; and then when they joined.
 *  Last of all they're numbered, by account, so that it's the same on every device. An address is never anyone's name: a housemate may not know it. */
export function tellApart(members: Known[], people: { account?: string; name: string }[] = [], zone = 'Europe/London'): Map<string, string> {
  const all = new Map<string, Known>(); for (const m of members) { const had = all.get(m.account), name = ISMAIL.test(m.name) || !m.name.trim() ? 'Someone' : m.name.trim(); if (!had) all.set(m.account, { ...m, name }); else if (m.joined < had.joined) had.joined = m.joined; }
  const out = new Map<string, string>(), used = new Set<string>(); let left = [...all.values()].sort((a, b) => a.account < b.account ? -1 : 1);
  /** Gives each the name `say` has for them, unless somebody else's would read the same. */
  const pass = (say: (m: Known) => string | undefined, among = left) => {
    const n = new Map<string, number>(); for (const m of among) { const s = say(m); if (s) n.set(sameName(s), (n.get(sameName(s)) ?? 0) + 1); }
    left = left.filter((m) => { const s = say(m), key = s && sameName(s); if (!key || n.get(key) !== 1 || used.has(key)) return true; out.set(m.account, s); used.add(key); return false; });
  };
  const everyone = [...left], card = new Map<string, string>(); for (const p of people) if (p.account && !ISMAIL.test(p.name)) card.set(p.account, p.name.trim());
  pass((m) => first(m.name), everyone); pass((m) => m.name, everyone);
  // (only where it says more than the name they gave themselves, and isn't what someone else here is called)
  const called = new Set(everyone.flatMap((m) => [sameName(m.name), sameName(first(m.name))])); pass((m) => { const c = card.get(m.account); return c && !called.has(sameName(c)) ? c : undefined; });
  const day = (m: Known) => dayAt(zone, m.joined), year = (m: Known) => day(m).slice(0, 4), date = (m: Known) => dateName(day(m), day(m));
  for (const when of [(m: Known) => `in ${monthName(day(m))}`, (m: Known) => `in ${monthName(day(m))} ${year(m)}`, (m: Known) => `on ${date(m)}`, (m: Known) => `on ${date(m)} ${year(m)}`]) pass((m) => `${m.name}, who joined ${when(m)}`);
  const nth = new Map<string, number>(); for (const m of left) { let s: string; do { const n = (nth.get(sameName(m.name)) ?? 0) + 1; nth.set(sameName(m.name), n); s = `${m.name} ${n}`; } while (used.has(sameName(s)) || called.has(sameName(s))); used.add(sameName(s)); out.set(m.account, s); }
  return out;
}
/** A name with what they do after it. One that says when they joined needs its second comma: "Sam Lee, who joined in March, owes you £5". */
export const withName = (name: string, does: string) => `${name}${name.includes(', who joined ') ? ',' : ''} ${does}`;
