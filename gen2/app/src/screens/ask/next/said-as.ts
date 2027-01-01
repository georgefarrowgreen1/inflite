// What they've said, put as it's read: a few turns of phrase whose words mean another thing than they'd be read as by themselves. Everybody who reads what a question's of reads it after this (./way-in.ts), InFlite's own pages and the check on a model's alike, and whoever answers it still has it as it was said. Pure.
import { addDays } from '../../../parts/words.ts';
import { onLate } from './claims.ts';

const MONTHS = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)', HOW = '(?:(?:very|too|that|this|quite|really|so|pretty|awfully|a bit)\\s+)?', DAY = "(?:today|tonight|tomorrow|(?:(?:this|next|that)\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+\\p{Lu}\\p{Ll}+|this(?=\\s+(?:morning|afternoon|evening)))(?:[’']s)?(?:\\s+(?:morning|afternoon|evening|night))?";
/** Those who say it of themselves, and what's no one thing. */
const US = /^(?:I|we)$/i, NO_ONE = /^(?:you|there|any\p{L}*|every\p{L}*|some\p{L}*)(?!\p{L})/iu, IT = /^(?:it|that|this|they)$/i, A_DAY = new RegExp(`^\\W*(?:on\\s+)?(${DAY})\\W*$`, 'iu');
/** “Does the quiz go on late”, “is it a late one”, “will that finish late”: how late something goes on is when it ends. What goes on is whatever's between the helping word and that, and where it's whoever's asking, or a day, it's of how late they are out. */
const LATE_ON = new RegExp(`^(\\W*(?:(?:so|and|but|ok|okay|well|oh|then)[, ]+)*)(is|are|was|were|does|do|did|will)\\s+(.+?)\\s+(?:(?:likely|due|meant|supposed|set|going|gonna)\\s+(?:to\\s+)?)?(?:be\\s+)?(?:(?:(?:go|going|run|running|last|lasting|on|finish|finishing|end|ending|over|stay|staying|out|up|home|back|working)\\s+)+(?:until\\s+|till\\s+)?${HOW}late|an?\\s+${HOW}late\\s+(?:one|night|evening|finish|end|do))(?!\\p{L})(.*)$`, 'iu');
/** `of`: the day that the page before it was of, where it was of one and of nothing on it. */
function late(s: string, of?: string): string {
  const it = /^(\W*(?:(?:so|and|but|ok|okay|well|oh|then)[, ]+)*)when(?:\s+(?:does|do|will))\s+(it|that|this)\s+(?:end|finish)(\W*)$/i.exec(s); if (it && of) return `${it[1]}when does ${of} end${it[3]}`; const m = onLate(s) ? LATE_ON.exec(s) : null; if (!m || NO_ONE.test(m[3]!)) return s; const [, lead, aux = '', what = '', rest = ''] = m, day = A_DAY.exec(rest)?.[1], was = /^(?:was|were|did)$/i.test(aux);
  /* (how late they're out, and how late “it” is that night, is when the day's over) */ if (US.test(what) || IT.test(what) && (day || of)) { const on = day ?? (rest.replace(/\W/g, '') ? undefined : of ?? 'tonight'); return on && !was ? `${lead}when does ${on} end` : s; }
  /* (and how late somebody else is out isn't here) */ if (/\b(?:out|up|home|back|working)\s+(?:(?:until|till)\s+)?(?:\S+\s+)?late\b/i.test(s)) return s; return `${lead}when ${was ? 'did' : /^(?:are|do)$/i.test(aux) ? 'do' : 'does'} ${what} end${rest}`;
}
/** “Monday 23rd”, “Friday the 13th”: it's the date that says which, and the day of the week is only which day that is. Where the next 23rd is no Monday nobody knows which they mean, and it's left as it was. */
const DATED = new RegExp(`\\b(mon|tue(?:s)?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?,?\\s+(?:the\\s+)?(\\d{1,2})(st|nd|rd|th)\\b(?!\\s+(?:of\\s+)?${MONTHS})`, 'gi');
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** The day of the week that the next such date is, from today. */
function dayOn(today: string, n: number): string | undefined { for (let i = 0; i < 62; i++) { const d = new Date(`${addDays(today, i)}T12:00:00Z`); if (d.getUTCDate() === n) return DAYS[d.getUTCDay()]; } return undefined; }
/** “This week coming”, said at a weekend, is the week that's coming and not the one that's all but over. */
const COMING = /\b(?:this|the)\s+(?:week\s+coming(?!\s+up)|coming\s+week)\b(?![’']s)/gi, coming = (s: string, today: string): string => /^s/.test(DAYS[new Date(`${today}T12:00:00Z`).getUTCDay()]!) ? s.replace(COMING, 'next week') : s;
export const saidAs = (s: string, today: string, of?: string): string => late(coming(s, today).replace(DATED, (all, w: string, n: string, th: string) => dayOn(today, Number(n)) === w.slice(0, 3).toLowerCase() ? `the ${n}${th}` : all), of);
