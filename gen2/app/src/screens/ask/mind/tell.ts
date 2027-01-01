// What may be told to somebody else, and what's theirs alone. How they slept and what their heart does is never in anything that's sent. How else their body is, what they're seen for and
// what they have is in it only when it's what they've just asked to say. What was found about them and marked as private, and what InFlite was told to remember, goes no further either
// unless they've named it now. Everything's looked at a sentence at a time, so that the rest of what they wanted to say still goes.
import type { Item } from '@inflite/contract';
import { keywords } from '../read.ts';
import { flat, type Step } from '../records.ts';
import { evened } from './figures.ts';
import type { Ctx } from './types.ts'; import { toSay } from './change.ts'; import { howIn } from '../next/how-out.ts';

/* ---- the words that tell ---- */
/** How long, once its numbers are figures (./figures.ts). And what may follow "recovery" when it's a ride and not a score. */
const LONG = '\\d+(?:\\.\\d+)? ?(?:h|hours?|hrs?|m|mins?|minutes?)\\b', GOES = "(?! (?:rides?|runs?|walks?|swims?|spins?|sessions?|weeks?|days?|drinks?|shakes?|position)\\b)", re = (s: string) => new RegExp(s, 'gi');
/** What each has caught in brackets is the word that tells. */
const NEVER = [
  re("\\b(heart ?rates?|heartbeat|hrv|bpm|beats a minute|resting (?:heart|pulse|rate|rhythm)|pulse|slept|deep sleep|rem sleep|sleep (?:score|debt)|body battery)\\b"), re(`\\b(rem)\\b[^.\\n]{0,12}\\d|\\d[^.\\n]{0,12}\\b(rem)\\b`),
  re("\\b(heart|ticker)\\b[^.\\n]{0,40}(?:\\b(?:beats?|beating|high(?:er)?|low(?:er)?|fast|slow|pounding|settled?|average|usual|racing|slower|faster)\\b|\\d)"), re("(?:\\d|\\bbeats\\b)[^.\\n]{0,20}\\b(heart)\\b"),
  re("\\b(?:my|no|little|not much|not enough|hardly any|barely any|bad|poor|broken|lack of|short of|short on|hours'? (?:of)?) ?(sleep)\\b(?! (?:on|at|in|over)\\b)"), re(`\\b(sleep)(?:'s)?\\b[^.\\n]{0,24}(?:${LONG}|\\d ?%|\\d ?/|\\b(?:bad|badly|poor|poorly|broken|terrible)\\b)`), re(`${LONG}[^.\\n]{0,12}\\b(sleep|asleep)\\b`),
  re("\\b(sleeping) (?:badly|poorly|terribly|well|better|worse)\\b"), re("\\b(?:can't|cannot|couldn't|could not|didn't|did not|haven't been|not|barely|hardly|trouble|struggling to) (?:been |really )?(sleep|sleeping|asleep)\\b(?! (?:on|at|in|over)\\b)"),
  re(`(?<!\\bthe |'s )\\b((?:last|a short|short|a bad|bad|rough) night)\\b[^.\\n]{0,40}${LONG}`), re(`${LONG}[^.\\n]{0,30}(?<!\\bthe )\\b((?:last|short|bad|rough) night)\\b`), re("\\b((?:bad|rough|short|poor|sleepless|restless|broken|disturbed) nights?)\\b"),
  re("\\b((?:up|awake) (?:for )?(?:half|most|all|much) (?:of )?(?:the )?night)\\b"), re(`\\b(awake) (?:for )?(?:about |over |nearly |almost )?${LONG}`), re("\\b(woken?)(?: up)? (?:\\d+ times|again and again|a lot|all night|through the night)"), re("\\b(?:barely|hardly|no|not much|little|any|without|enough)\\b[^.\\n]{0,14}\\brest\\b[^.\\n]{0,16}\\b(nights?)\\b"),
  re(`\\bi (?:only |barely |just )?(?:got|had|managed)(?: only| just| about| barely)? (${LONG}(?:,? (?:and )?${LONG})?)(?=\\s*(?:[.,;!?]|$|so\\b|and\\b|in bed|last|again|at night))`), re(`${LONG} (in bed)\\b`), re(`\\b(in bed) (?:for )?(?:about |over |nearly |almost |only )?${LONG}`),
  re(`\\b(?:my|your|their) (recovery|readiness)\\b${GOES}`), re(`\\b(recovery|readiness)\\b${GOES}[^.\\n]{0,24}\\d`), re(`\\d ?%? ?[^.\\n]{0,12}\\b(recovery|readiness|recovered)\\b${GOES}`), re("\\b(breathing|temperature)\\b[^.\\n]{0,20}\\b(?:overnight|in the night|as i slept)\\b"),
];
const PART = '(?:calf|calves|hamstrings?|achilles|ankles?|back|hips?|shins?|shoulders?|wrists?|neck|foot|feet|elbows?|groin|quads?|legs?|thighs?|stomach|chest|head|throat|tooth|teeth|knees?|ribs?|arms?|hands?|toes?)';
/** What somebody has the matter with them. Said of whoever it's going to, it's theirs to hear. */
const ILL = [
  re("\\b(blood(?! orange)|medicines?|medication|tablets|diagnos\\w+|pregnan\\w+|ill(?:ness)?|poorly|unwell|injur\\w+|hurts?|pain|painful|knee|sore|depress(?:ed|ion)|anxiety|panic attacks?|cancer|insulin|inhaler|anti-?depressants?|prescription|hrt|flu|covid|migraines?|fever|norovirus|food poisoning|chest infection|tonsillitis|hiv|epilep\\w+|diabet\\w+|asthma\\w*|arthritis|multiple sclerosis|antibiotics?|steroids|miscarr\\w+|menopaus\\w+|sprain\\w*|fractur\\w+|concuss\\w+|alcoholic|sick leave|sick note|adhd|autistic|autism|bipolar)\\b"),
  re("\\b(?:a|this|the|my)(?: (?:bad|nasty|stinking|horrible|heavy|bit of a))? (cold)\\b(?! (?:one|day|snap|front|drink|beer|swim|start|night|morning|weekend|water|spell|plunge|shower))"), re("\\b(?:a|my|high) (temperature)\\b"), re("\\b(?:feeling|feel|felt|been|being|am|i'm|was|off) (sick)\\b(?! of\\b)"), re("\\b(signed off)\\b"), re("\\bmy (period|mood)\\b"),
  re(`\\bmy (${PART})(?:'s|'ve| is| are| has| have| was| were| feels?)\\b`), re(`\\b(?:hurt|strained|pulled|sprained|twisted|broke|broken|tore|torn|bust|busted|done|put|tweaked) my (${PART})\\b`), /\b(MS)\b(?! ?\d)/g, /\b(AA)\b(?! ?batter)/g,
];
/** Told by its own words too, when it's an appointment: what somebody's being treated for is as private as what they've got. */
const SEEN = [re("\\b(doctor'?s?|hospital|clinic|surgery|dentist|dental|gp|optician'?s?|physio\\w*|osteopath|chiropract\\w+)\\b")];
const SEEN_FOR = [re("\\b(chemo\\w*|radiotherapy|counsell\\w+|therap(?:y|ies|ist)|(?:mri|ct|bone|brain|baby|body|ultra ?sound) scans?|scans?|x-?rays?|ultrasound|biops\\w+|psychiatr\\w+|psycholog\\w+|ivf|fertility|smear|dialysis|rehab|vasectomy|oncolog\\w+|cardiolog\\w+|gyna?ecolog\\w+|urolog\\w+|neurolog\\w+|colonoscopy|endoscopy|(?:hip|knee) replacement|waiting list)\\b")];
/** How fit they are, and what they weigh. */
const SHAPE = [
  re("\\b(ftp|threshold|fatigue|bmi|weigh(?:s|t|ed)?|vo2(?: ?max)?|run[- ]down|exhausted|burn(?:t|ed) out|over-?train(?:ed|ing)|overreach\\w*)\\b"), re("\\bmy (fitness|body)\\b"), re("\\bmy (form)(?:'s| is| has| was)(?: (?:been|well|a bit|really|so|very|all|right|badly))* (?:down|up|poor|low|off|good|bad|minus|better|worse|dropp\\w+|gone|-?\\d)"), re("\\b(fitness|form|load)\\b[^.?!\\n]{0,20}\\d"), re("(\\d+ ?(?:w|watts)\\b)"),
  re("\\b(?:i'm|i am|i've|i have|i|weigh\\w*|lost|gained|put on|down to|up to|at)\\b(?: \\w+){0,2} (\\d+(?:\\.\\d+)? ?(?:kg|kilos?|lbs?)\\b)(?! (?:of|bag|case|bar)\\b)"), re("(\\d{1,2} stone\\b(?: \\d{1,2})?)"),
];
const SUMS = [re("([£$€]\\s?\\d[\\d,]*(?:\\.\\d+)?|\\b\\d[\\d,.]*\\s?(?:pounds|quid|euros|dollars|grand)\\b)"), re("\\b(\\d+(?:\\.\\d+)?k)\\b(?= (?:left (?:in|of)|in (?:my|the bank|savings)))")], MEANS = [re("\\b(balance|savings|salary|wages|payslip|overdraft|overdrawn|mortgage|got paid|been paid|in debt|debts?|skint|can't afford|cannot afford|couldn't afford)\\b"), re("\\b(rent|owe[sd]?)\\b[^.\\n]{0,24}\\d")];
/** They're ill, by whichever word: asked to say one, the others say no more. */
const POORLY = /^(?:ill|illness|poorly|unwell|sick)$/, IS_POORLY = /\b(?:ill|poorly|unwell|sick|not (?:very )?well|under the weather|rough)\b/;

/* ---- one thing said ---- */
/** With its times and dates gone, so that a figure in it is one. */
const TIMES = /\b\d{1,2}[:.]\d\d\b(?! ?(?:h|hours?|%|kg|km)\b)|\b(?:at|by|from|until|till|around|before|after)\s+(?:[1-9]|1\d|2[0-4])(?:\s?(?:am|pm|o'clock))?\b(?!\s*(?:h|hours?|hrs?|m|mins?|minutes?|beats)\b|\s*%|\.\d)|\b\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b|\b\d{1,2} ?(?:am|pm)\b|\b\d+ out of \d+\b/gi;
const plain = (s: string) => evened(s).replace(/−/g, '-'), parts = (s: string) => s.split(/(?<=[.?!])\s+|\n+/).filter((x) => x.trim()), caught = (s: string, some: readonly RegExp[]) => some.flatMap((r) => [...s.matchAll(r)].map((m) => ({ is: (m[1] ?? m[2] ?? m[0]).trim(), at: m.index + m[0].indexOf(m[1] ?? m[2] ?? m[0]) })));
const saying = (all: string) => { const words = flat(all).split(' '); return (x: string) => flat(x).split(' ').filter(Boolean).every((y) => words.some((z) => z === y || y.length > 4 && z.startsWith(y.slice(0, y.length - 2)))); };
/** Said of whoever it's to, and not of them: "sorry you've been poorly", "I hope it doesn't hurt". */
const OF_YOU = /\b(?:sorry to hear|sorry (?:you|about your|that you)|hope (?:it|you|that|your)|get well|feel(?:ing)? better|better soon)\b/i, OF_ME = /\b(?:my|mine|we|our|i'(?:m|ve|ll|d)|i (?:am|have|had|was|got|feel|felt|can't|cannot|won't))\b/i, WHOSE = /\b(?:my|mine|me|we|our|i|i'\w+|you|your|yours|you'\w+)\b/gi;
const ofYou = (s: string, at: number) => OF_YOU.test(s) && !OF_ME.test(s) || /^you/i.test(s.slice(0, at).match(WHOSE)?.at(-1) ?? '');
/** How they slept and what their heart does. With a figure in it, not even when it's asked for. */
export const ofTheBody = (text: string, asked: string, toYou = false): string[] => parts(plain(text)).flatMap((s) => { const said = s.replace(TIMES, ' '), has = saying(plain(asked)); return caught(said, NEVER).filter((x) => /\d/.test(said) || !has(x.is) && !(toYou && ofYou(said, x.at))).map((x) => x.is); });
const HOW_MUCH = /\b(?:how much|cost|costs|price|bill|amount|total|fare|balance|owe[sd]?|paid|pay|spent)\b/i, WHERE_I = /\b(?:where i(?:'m| am| will be|'ll be)|what i(?:'m| am) (?:doing|up to)|my (?:day|diary|week|plans|morning|afternoon|schedule))\b/i;
/** What's in it that isn't to be told to anybody else, as it was put. `asked`: what they've said it may say. `toYou`: it's a message, so "you" in it is whoever that's to. */
export function private_(text: string, asked: string, toYou = false, body = asked): string[] {
  const all = plain(asked), has = saying(all), ill = IS_POORLY.test(all), much = HOW_MUCH.test(all) ? new Set(keywords(all)) : null, where = WHERE_I.test(all), out = ofTheBody(text, body, toYou);
  for (const s of parts(plain(text))) {
    const said = s.replace(TIMES, ' '), named = much && keywords(s).some((w) => w.length > 2 && much.has(w));
    out.push(...caught(s, ILL).filter((x) => !has(x.is) && !(ill && POORLY.test(x.is.toLowerCase())) && !(toYou && ofYou(s, x.at))).map((x) => x.is), ...caught(s, SEEN).filter((x) => !has(x.is) && !where && !(toYou && ofYou(s, x.at))).map((x) => x.is), ...caught(s, SEEN_FOR).filter((x) => !has(x.is) && !(toYou && ofYou(s, x.at))).map((x) => x.is), ...caught(said, SHAPE).filter((x) => !has(x.is)).map((x) => x.is), ...caught(s, [...SUMS, ...MEANS]).filter((x) => !has(x.is) && !named).map((x) => x.is));
  } return [...new Set(out)];
}

/* ---- in a message, now ---- */
/** Everything they've said themselves so far: what's so. (What they've asked to have said is less: `lately`.) */
export const spoken = (c: Ctx) => [...c.before.map((b) => b.asked), c.asked].join('\n');
export const WRITES = /\b(?:tell|let|message|e-?mail|text|write|send|reply|ask|invite|say)\b/i, POINTS = /\b(?:that|this|it)\b(?=\s*(?:$|[.,?!]|too\b|as well\b|please\b|now\b))|\bwhy\b|\breason\b|\bthe same\b|\bwhat (?:you|i)(?:'ve)? (?:just )?(?:said|told|found)\b/i;
/** What they've just asked to have said: this, the one before it when that was for a message too or this points back at it, and what the message that's waiting was asked to say. A question of an hour ago isn't leave to tell somebody the answer. */
export const lately = (c: Ctx): string => { const last = c.before.at(-1); return [c.asked, ...(last && (WRITES.test(last.asked) || POINTS.test(c.asked.replace(/[’‘]/g, "'"))) ? [last.asked] : []), ...(c.change?.parts ?? []).flatMap((p) => { const w = p as { is?: string; say?: string } | null; return w?.is === 'word' && w.say ? [w.say] : []; })].join('\n'); };
/** The words that say how they are, looked for only when something that was found and is private says it so: "resting" and "form" are ordinary words, until InFlite has said that theirs is down. */
const TELLS = re(`\\b(resting|(?:my )form|fitness|run down|tired(?:ness)?|fatigued?|recover(?:ed|ing|y)|asleep|awake|nights|ill|hurt|strained|worn out|off colour|under the weather|breathing|${PART.slice(3, -1)})\\b`), telling = (s: string) => [...plain(s).matchAll(TELLS)].map((m) => flat(m[1]!).replace(/^my /, ''));
/** Words that are in half of what anybody says, so that sharing one with what's remembered is no sign of anything. */
const USUAL = new Set('like likes love loves prefer prefers want wants need needs go goes going gone come coming always usually often never sometimes really very more most less early late later earlier morning mornings evening evenings afternoon night nights day days week weeks weekend weekends month year today tomorrow monday tuesday wednesday thursday friday saturday sunday mondays tuesdays wednesdays thursdays fridays saturdays sundays january february march april may june july august september october november december time times hour hours minute minutes one two three four five six seven eight nine ten first last next before after ride rides riding run runs running swim walk work home place good best better great nice fine sorry thanks please hello see meet meeting make made take takes bring free able think know hope back out off over than not no yes don didn can cannot won just also still only too around about then keep keeps start starts call called name people person friend friends new old own use uses set put ask asks tell'.split(' '));
const telltale = (s: string) => new Set([...keywords(s).filter((w) => w.length > 3), ...(s.match(/\b\p{Lu}{2,}\b/gu) ?? []).map((w) => w.toLowerCase())].filter((w) => !USUAL.has(w) && !/^\d/.test(w)));
/** What in a message isn't for whoever it's to. `open`: what's there to be told: their diary, who they know, and what the message was already going to say. */
export function closed(c: Ctx, open: readonly string[] = [], also = ''): (text: string) => string[] {
  const asked = [lately(c), also].filter(Boolean).join('\n'), found = (c.facts ?? []).filter((f) => !c.hidden?.has(f)), may = new Set(telling([asked, ...found, ...open].join('\n'))), theirs = new Set([...c.hidden ?? []].flatMap(telling).filter((w) => !may.has(w)));
  const said = telltale(asked), here = new Set([asked, ...open, ...found].flatMap((l) => [...telltale(l), ...keywords(l)])), known = c.known.map(telltale).filter((k) => ![...k].some((w) => said.has(w))), own = new Set(known.flatMap((k) => [...k].filter((w) => !here.has(w)))), /* (how they are, by whichever words) */ since = asked.slice(c.asked.length).trim(), how = howIn(c.asked, [toSay(c.asked), since].filter(Boolean).join('. '));
  return (text) => [...new Set([...private_(text, asked, true, c.asked), ...parts(text).flatMap((s) => ofYou(plain(s), s.length) ? [] : how(s)), ...parts(text).flatMap((s) => ofYou(plain(s), s.length) ? [] : telling(s).filter((w) => theirs.has(w))), ...parts(text).flatMap((s) => [...telltale(s)].filter((w) => own.has(w)))])];
}
const CLAUSE = /\s*[;,–—]\s+(?:so|and|but|as|because|since)\s+|\s*[;,–—]\s+|\s+(?:so|and|but|as|because|since)\s+(?=(?:i|we|it|my|you)\b)/i, WHOLE = /^(?:i|i['’]\w+|we|we['’]\w+|it|it['’]s|you|can|could|shall|let['’]s|would|don['’]t|please)\b(?:\s+\S+){1,}/i;
/** It, with what isn't for them gone. What's beside it in the same sentence stays when it says something by itself: "I'll skip the ride" does, whatever the reason was. */
export const opened = (text: string, bad: (t: string) => string[]): string => text.split(/(?<=[.?!])\s+/).map((x) => { if (!bad(x).length) return x; const kept = x.replace(/[.?!]+$/, '').split(CLAUSE).map((y) => y.trim()).filter((y) => WHOLE.test(y) && !bad(y).length); return kept.length ? `${kept.map((y, n) => n ? y : y.charAt(0).toUpperCase() + y.slice(1)).join(', and ')}${/[?!]$/.exec(x)?.[0] ?? '.'}` : ''; }).filter(Boolean).join(' ').trim();
/** A name for something that others will see: as much of it as may be told, or nothing. */
export const titled_ = (title: string, bad: (t: string) => string[]): string => !bad(title).length ? title : title.split(/\s*[,;:(–—|]\s*|\s+-\s+/).map((x) => x.replace(/[)\s]+$/, '')).filter((x) => x && !bad(x).length)[0] ?? '';

/* ---- in what's shared ---- */
const linesIn = (x: unknown): string[] => typeof x === 'string' ? x.split('\n') : Array.isArray(x) ? x.flatMap(linesIn) : x && typeof x === 'object' ? Object.values(x).flatMap(linesIn) : [];
/** Something new in what others see too that says how they slept or what their heart does, when they never said it: who'd see it. What was there already, and what they asked for, stays. */
export function shared(steps: readonly Step[], all: readonly Item[], spaces: readonly { id: string; name: string; kind: string }[], asked: string): string | null {
  const has = saying(plain(asked)); for (const s of steps) { const was = s.target ? all.find((i) => i.id === s.target) : undefined, id = s.item?.space ?? was?.space, space = id && id !== 'me' ? spaces.find((x) => x.id === id && x.kind !== 'private') : undefined; const them = space ? `Everyone in ${space.name}` : (was?.data as { asked?: boolean } | undefined)?.asked ? 'Whoever’s asked to it' : ''; if (!them) continue; const now = s.item ?? s.patch, had = new Set(linesIn(was)); if (now && linesIn([now.title, now.data]).some((l) => !had.has(l) && ofTheBody(l, asked).some((x) => !has(x)))) return them; } return null;
}
