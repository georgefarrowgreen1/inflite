// What's nearest to something Ask couldn't answer: the same thing spelt right, what can be asked about whoever or whatever
// it names, or about the same subject. Every one is asked as if it had been typed. What they typed is read here and nowhere else.
import { understand, type Helpers, type Intent } from './read.ts';
import { firstName, flat, type Answer, type Listed, type Records } from './records.ts';

/** What Ask is asked in: a word one or two letters away from one of these was meant to be it. */
const WORDS = 'weather tomorrow today tonight yesterday weekend week morning afternoon evening monday tuesday wednesday thursday friday saturday sunday calendar diary schedule remind reminder birthday birthdays cancel message email shopping packing lunch dinner breakfast meeting appointment money subscriptions subscription balance investments dividends spend spent bills fitness training workout session route forecast raining umbrella free busy passport expire flight holiday'.split(' ');
/** How many letters are wrong, missing, extra or the wrong way round, up to three. */
function apart(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3; let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const row = [i]; for (let j = 1; j <= b.length; j++) row[j] = Math.min(row[j - 1]! + 1, last[j]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2]! + 1 : 9); before = last; last = row; } return Math.min(3, last[b.length]!);
}
/** It with its slips put right, or null when there are none that are plain to see. */
export function spelt(text: string): string | null {
  let any = false; const out = text.replace(/\p{L}{4,}/gu, (w) => { const l = w.toLowerCase(); if (WORDS.includes(l) || WORDS.includes(l.replace(/s$/, ''))) return w; const hit = WORDS.map((x) => [apart(l, x), x] as const).filter(([n, x]) => n <= (x.length > 6 ? 2 : 1) && x[0] === l[0]).sort((a, b) => a[0] - b[0]); if (!hit[0] || hit[1]?.[0] === hit[0][0]) return w; any = true; return hit[0][1]; }); return any ? out : null;
}
const ABOUT: [RegExp, string[]][] = [
  [/\b(?:rides?|riding|cycl\w*|bikes?|train\w*|fit\w*|run|runs|running|swim\w*|workouts?|race|legs|tired)\b/, ['When’s best for a ride this week?', 'Should I ride or rest today?', 'Am I getting fitter?']],
  [/\b(?:route|loop|map|km|miles)\b/, ['Plan me a 40 km loop', 'When’s best for a ride this week?']],
  [/\b(?:weather|rain\w*|sun|sunny|snow|wind\w*|storm|cold|warm|hot|outside)\b/, ['Will it rain tomorrow?', 'What’s the weather like this weekend?']],
  [/\b(?:pay|paid|money|cost|afford|buy|save|saving|bank|price|cash|rent|bills?|budget)\b/, ['What bills are due this week?', 'What did I spend this month?', 'What subscriptions do I pay for?']],
  [/\b(?:invest\w*|shares?|stocks?|markets?|dividends?|news)\b/, ['How are my investments doing?', 'What dividends are coming?']],
  [/\b(?:mails?|emails?|letters?|inbox|reply|wrote|write|messages?)\b/, ['Any new mail?', 'What’s waiting for me?']],
  [/\b(?:trip|travel|holiday|flight|flights|hotel|pack|packing|abroad)\b/, ['When’s my next trip?', 'Make a packing list']],
  [/\b(?:birthday|gift|gifts|present|presents|family|friends?)\b/, ['Whose birthday is next?']],
  [/\b(?:plan|organi[sz]e|busy|time|meet\w*|week|weekend|calendar|diary|schedule|book)\b/, ['What’s on this week?', 'When am I next free?', 'Plan my week']],
  [/\b(?:do|todo|task|tasks|forget|forgotten|remember|important|should|help|stuck|start)\b/, ['What should I do today?', 'What have I forgotten?', 'What can you do?']],
];
const does = (i: Intent) => i.kind !== 'find' && i.kind !== 'wrong';
/** Up to three, nearest first. `anyway`: say what can be asked even when none of it is near, as it was a question. */
export async function near(text: string, r: Records, o: { hive?: Helpers | null; anyway?: boolean } = {}): Promise<Answer['choices']> {
  const out: string[] = [], put = (s: string) => { if (flat(s) !== flat(text) && !out.some((x) => flat(x) === flat(s))) out.push(s); }, right = spelt(text), t = flat(text), words = t.split(' ');
  if (right && does(understand(right, r.clock, { hive: o.hive }))) put(right);
  const all: Listed[] = await r.people().catch(() => []), who = words.length > 1 ? all.filter((p) => p.account !== r.account && firstName(p.name).length > 1 && words.includes(flat(firstName(p.name)))) : []; if (who.length === 1) { const n = who[0]!.name; put(`Who is ${n}?`); put(`When am I seeing ${n}?`); }
  for (const [re, says] of ABOUT) if (re.test(t)) for (const s of says) put(s); if (!out.length && o.anyway) for (const s of ['What should I do today?', 'What’s on this week?', 'What can you do?']) put(s);
  return out.length ? out.slice(0, 3).map((s) => ({ label: s, as: s })) : undefined;
}
