// Every look-up there is, in groups, and which of them the model's given to begin with. All of them wouldn't leave it room to think, so it
// has the likely ones, from what was asked and where; the rest are a step away, by asking for the group they're in (`look_in`). Each
// group's file is fetched the first time something in it is wanted.
import { load } from '../../../load.ts';
import { isShut, locks, type Area } from '../../../native/locks.ts';
import { onlyAsks } from './asked-for.ts';
import { lookTokens } from './brain.ts';
import { asksDone, goesOn } from './period.ts';
import { WHOLE } from '../next/whole.ts';
import type { Change, Ctx, Found, Look } from './types.ts';

export type Group = 'days' | 'changes' | 'finding' | 'letters' | 'money' | 'training' | 'trips' | 'picture' | 'memory';
/** What each is for, as the model's told of it. */
export const ABOUT: Record<Group, string> = { days: 'what’s on, free time, weather, what they did', changes: 'adding, moving, removing, messages, notes, lists', finding: 'notes, files, people, anything by its words', letters: 'their mail', money: 'bills, spending, sums', training: 'rides, races, plans, fitness, being tired or ill', trips: 'planning a trip, routes, packing', picture: 'the picture they took', memory: 'what they’ve asked you to remember' };
/** What a question about it says. The more of these, the likelier it is. */
const SAYS: Record<Group, RegExp> = {
  days: /\b(?:today|tonight|tomorrow|day|week(?:end)?|month|when|next|coming up|free|time|busy|diary|calendar|appointment|meeting|dinner|lunch|leave|late|early|morning|afternoon|evening|mon|tues?|wed(?:nes)?|thurs?|fri|sat(?:ur)?|sun(?:day)?|weather|rain(?:ing)?|dry|wind|cold|warm|umbrella|coat|sunset|plans?)(?:day)?s?\b/gi,
  changes: /\b(?:add|move|shift|swap|cancel|remove|delete|put|book|schedule|remind|reminder|tick|done|message|tell|email|text|reply|send|invite|ask|write|draft|note|list|make|change|instead|push|bring|rename|share)\b/gi,
  finding: /\b(?:where|find|who|whose|note|notes|list|file|files|password|number|address|phone|birthdays?|called|document|warranty|recipe|passport|know|say|says|said)\b/gi, letters: /\b(?:e-?mails?|mail|letters?|wrote|said|say|says|invoice|quote|quoted|booking|reference|confirmation|replied|heard|promised|charged|order|delivery|parcel|receipt|ticket|seat|plumber|builder|company|paid|price|cost)\b/gi,
  money: /[£€$]|\b(?:money|bills?|owe|owed|cost|costs|spend|spent|spending|pay|paid|subscriptions?|balance|account|savings?|afford|budget|shares|invest\w*|dividends?|cheap|price|much|percent|sum|add up|total|split)\b/gi,
  training: /\b(?:rid(?:e|es|ing)|rode|run|runs|running|ran|swim|train(?:ing)?|session|workout|intervals?|fit|fitness|race|racing|taper|ftp|threshold|watts?|power|climb|climbs|tired|exhausted|legs|sore|hurts?|knee|ankle|back|injur\w*|ill|sick|cold|flu|rest|recover\w*|sleep|slept|heart|coach|marathon|bike|sportive|gym|season|pace|shattered|knackered|hundred|century|event|ready|away|stronger|faster|easier|easy)\b/gi,
  trips: /\b(?:trip|holiday|travel|flight|fly|train to|hotel|pack|packing|stay|away|abroad|tour|route|loop|gpx|weekend in|days? in|visit|itinerary)\b/gi, picture: /(?!)/g, memory: /\b(?:remember|forget|told you|know about me)\b/gi,
};
/** Plain ways of asking for what one look-up does, and the group it's in. The smaller model hasn't room for the whole of a group, so the one that's wanted has to be among those it's given. */
/** Somebody they've named, and that they're coming or being met: what was said about it is in what they wrote. */
const COMING = /(?<![\p{L}’'])(?!(?:Who|What|When|Where|How|That|This|Rain|Snow|Wind|Christmas|Easter|Summer|Winter|Spring|Autumn|Everyone|Nobody|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Is|Are|It|There)\b)(?:\p{Lu}\p{Ll}+|(?:[Mm]y|[Oo]ur) \p{L}+|(?:mum|dad|gran|nan|grandma|grandad)|[Tt]he (?:plumber|builder|electrician|gardener|vet|engineer))(?: \p{Lu}\p{Ll}+)?(?:(?:[’']s| is| are|[’']ll be| will be| and \p{L}+ are) (?:still |only |just )?(?:coming|arriving|visiting|landing|getting (?:in|here|to)|staying|due|here|over|round)| (?:arrives?|comes?|lands?|gets (?:in|here)|visits?))\b|\b(?:meet(?:ing)?|pick(?:ing)? up|collect(?:ing)?|fetch(?:ing)?)(?: up with)? (?!(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b)(?:\p{Lu}\p{Ll}+|(?:my|our) (?:mum|dad|sister|brother|wife|husband|partner|son|daughter|friend)|mum|dad)\b/u;
/** (the first two go before anything else that's asked for: whether something still fits is a question of moving it, whatever else is said of it) */
const SUITS: [RegExp, string, Group, true?][] = [
  [COMING, 'read_mail', 'letters', true], [/\b(?:can|could|will|would)\s+(?:i|we)\s+(?:still|fit|squeeze|get|manage)\b(?!.*\b(?:fitter|faster|stronger|ready|there|home|knee|ankle|hip|shoulder|calf|hurt\w*|sore|ill|injur\w+|poorly)\b)|\b(?:fit|get|squeeze)\s+(?:\S+\s+){1,6}in\b(?!\s+(?:the|my|a|an)\b)/i, 'move_thing', 'changes', true],
  [/\b(?:make|give|build|write|set|design|copy|need|want|do|get)\b.*\b(?:session|workout|intervals?|repeats|reps|sprints|threshold|sweet ?spot|turbo|trainer)\b|\b(?:make|give|build|set) me (?:an?|another) (?:\w+ )?(?:hard|tough|savage|brutal|easy|killer|solid|steady) (?:hour|half hour)\b|\b\d+\s?(?:x|×|by)\s?\d+\b|\b(?:an?|one|two|half\s+an|\d+)\s+(?:hours?|minutes?|mins?|hrs?)\s+(?:(?:\w+\s+){0,2}(?:indoors?|on\s+the\s+(?:turbo|trainer|bike))|of\s+(?:\w+\s+){0,2}(?:climbing|climbs|riding|running|hills?|tempo|effort|spinning|sprints?))\b|\b(?:make|give|build|set|do|need|want)\s+(?:(?:me|us)\s+)?(?:up\s+)?(?:an?|another|one more)\s+(?:[\p{L}\d.’'-]+\s+){0,6}(?:ride|run|swim|jog|spin)\b(?! (?:home|to the|down)\b)|\b(?:make|give|build|set|want|need)\s+(?:it|me|us)\s+(?:[\p{L}’'-]+\s+){0,5}(?:hard|tough|brutal)\b(?! (?:to|copy|copies|drive|boiled|cheese|hat)\b)|\b(?:hard|tough|brutal|easy)\s+(?:[\p{L}’'-]+\s+){0,2}(?:ride|run|swim|jog|spin|one)\b.{0,30}\b(?:make|give|build)\s+me\s+one\b|\b(?:hard|tough|brutal|easy) (?:ride|run|swim|jog|spin)(?=\W*$|\W+(?:please|pls|plz|today|tonight|now|again)\b)|\b(?:something|anything)\s+(?:\w+\s+)?(?:hard|tough|brutal|easy)\b(?=.*\b(?:turbo|bike|ride|run|legs|for me|surprise)\b|\W*$)/iu, 'make_session', 'training'],
  [/\bplan\b.*\b(?:races?|marathon|half|sportive|fondo|hundred|century|triathlon|ironman|parkrun|\d+\s?k(?:m|ms)?|fit(?:ter)?|train\w*)\b|\b(?:race|training|marathon)\s+plan\b|\btrain(?:ing)?\s+for\b|\bget\s+(?:me\s+)?(?:fitter|faster|stronger|ready)\b|\bget\s+(?:me|us)\s+(?:round|through)\b/i, 'make_plan', 'training'],
  [/\b(?:i[’'‘]?m|i am|been|feel(?:ing)?|got|have|having|with)\b.*\b(?:ill|sick|poorly|flu|fever|covid|a (?:\w+ )?cold)\b|\b(?:injur\w+|hurts?|hurting|sore|pain\w*|ach(?:es?|ing|y)|sprain\w*|twisted|pulled)\b|\b(?:i[’']?(?:m|ll be)|we[’']?(?:re|ll be)|i am|be|going)\s+away\b|\b(?:with|on)\s+(?:my|this|a)\s+(?:\w+\s+)?(?:knee|ankle|hip|shoulder|wrist|calf|hamstring|achilles)\b|\b(?:mad|busy|hectic)\s+(?:few\s+)?(?:week|fortnight|month|spell|time|days)/i, 'life_in_the_way', 'training'],
  [/\b(?:rides?|run|swim|session|race|that|it|legs)\b.*\bfelt\b|\bfelt\s+(?:awful|terrible|horrible|hard|easy|great|good|brutal|tough|rubbish|dreadful|heavy|amazing)\b/i, 'after_ride', 'training'],
  [/\bhow(?:[’']s|\s+(?:is|has|have|are))\b.*\b(?:training|riding|running|swimming)\b.*\b(?:going|been|gone|coming)\b|\b(?:am i|i[’']m)\s+getting\s+(?:any\s+)?(?:fitter|faster|stronger|better|slower)\b/i, 'looking_back', 'training'],
  [/\b(?:swap|switch)\b.*\b(?:rides?|run|swim|sessions?|days|training|workout)\b|\b(?:other|wrong)\s+way\s+round\b/i, 'swap_days', 'training'],
  [/\b(?:tell|message|text|email|e-mail|reply\s+to|write\s+to|let\s+\S+\s+know)\b(?!\s+me\b)/i, 'write_message', 'changes'], [/\b(?:write|send|drop|draft)\s+(?!(?:me|us|an?|the|my|our|this|that|it|some)\b)\S+(?:\s+\S+)?\s+an?\s+(?:[\w-]+\s+){0,3}(?:letter|message|note|e-?mail|text|line|card)\b/i, 'write_message', 'changes'], [/\b(?:write|make|take|keep|save)\b.*\bnotes?\b/i, 'write_note', 'changes'], [/\b(?:write|draft|prepare)\b.*\b(?:speech|toast|eulogy|essay|story|article)\b/i, 'write_note', 'changes'], [/\b(?:write|make|start|add|put)\b.*\blist\b/i, 'write_list', 'changes'], [/\binvite\b/i, 'invite_people', 'changes'],
  [/\b(?:rearrange|reorder|sort\s+out|fit\s+(?:it|them|everything)(?:\s+all)?\s+in)\b/i, 'rearrange_day', 'changes'], [/\bplan\s+(?:out\s+)?(?:my|the|this|next|our)\s+(?:\w+\s+)?week\b/i, 'plan_week', 'changes'], [/\b(?:tick|mark)\b.*\b(?:off|done|paid)\b/i, 'tick_off', 'changes'],
  [/\bplan\b.*\b(?:trip|tour|holiday|break|getaway|weekend|days? in)\b/i, 'plan_trip', 'trips'], [/\bpack(?:ing)?\b/i, 'pack_for', 'trips'],
];
/** What was plainly asked for, in the order it was said. */
export const suited = (asked: string, before: readonly { asked: string }[] = []): { name: string; group: Group; at: number }[] => [...(asksDone(asked, before) ? [{ name: 'what_they_did', group: 'days' as const, at: -20 }] : []), ...SUITS.flatMap(([r, name, group, first], i) => { const m = r.exec(asked); return m ? [{ name, group, at: first ? i - 9 : m.index }] : []; })].sort((a, b) => a.at - b.at);
const PLACE: [RegExp, Group][] = [[/^\/(?:day|week|month|weather|$)/, 'days'], [/^\/(?:fitness|season|astra)/, 'training'], [/^\/mail/, 'letters'], [/^\/money/, 'money'], [/^\/trip/, 'trips'], [/^\/(?:note|list|file|library|people|item)/, 'finding']];
export interface Asked { asked: string; on: string; before: readonly { asked: string }[]; change?: Change; seen?: unknown }
/** The groups that what they said has words of. */
export const says = (asked: string): Group[] => (Object.keys(SAYS) as Group[]).filter((g) => asked.search(SAYS[g]) >= 0);
/** The groups in order, the likeliest first, and whether that's more than a guess. */
export function likely(a: Asked): { groups: Group[]; sure: boolean } {
  const n = new Map<Group, number>(), put = (g: Group, by: number) => n.set(g, (n.get(g) ?? 0) + by), hits = (s: string, g: Group) => new Set((s.toLowerCase().match(SAYS[g]) ?? []).map((x) => x.trim())).size; for (const g of Object.keys(SAYS) as Group[]) { const h = hits(a.asked, g); if (h) put(g, h); }
  for (const g of new Set(suited(a.asked, a.before).map((x) => x.group))) put(g, 1.5);
  const sure = n.size > 0 || !!a.change || !!a.seen; const last = a.before.at(-1); if (last) for (const g of Object.keys(SAYS) as Group[]) { const h = hits(last.asked, g); if (h) put(g, goesOn(a.asked) ? h : Math.min(.6, h * .3)); } for (const [r, g] of PLACE) if (r.test(a.on)) put(g, .4);
  if (a.change) put('changes', 5); if (a.seen) put('picture', 9); put('days', .5); put('finding', .3); put('changes', .25); put('letters', .1); return { groups: [...n].sort((x, y) => y[1] - x[1]).map(([g]) => g), sure };
}
/** Said plainly of money, or of what somebody's written. “How much” alone is as much of a ride as of a bill. */
const PLAINLY: [Area & Group | 'mail', Group, RegExp][] = [['money', 'money', /[£€$]\s?\d|\b(?:money|bills?|owed?|owes|costs?|spend(?:ing)?|spent|pay(?:ing|ments?)?|paid|subscriptions?|balance|savings?|afford|budget|shares|invest\w*|dividends?)\b/i], ['mail', 'letters', /\b(?:e-?mail(?:s|ed)?|mail|letters?|inbox|wrote|written)\b/i]];
/** What it's about that's locked on this iPhone, when that's what it's likeliest about. Only asked for where there's something shut. */
export function lockedFor(a: Asked): Area | undefined {
  if (!locks.peek()?.shut.length) return undefined; const { groups } = likely(a), first = groups.filter((g) => g !== 'finding')[0]; return PLAINLY.find(([area, g, is]) => isShut(area) && g === first && is.test(a.asked))?.[0];
}
export type Groups = Record<Group, readonly Look[]>;
/** Those that couldn't be fetched just now aren't offered: the rest still work. */
const some = async <T>(from: Promise<T>, of: (m: T) => readonly Look[]): Promise<readonly Look[]> => { try { return of(await from) ?? []; } catch { return []; } };
let had: Groups | null = null;
/** Those that there's something to look in for: what's locked on this iPhone is as if there were none. (`work_out` only adds up) */
const unlocked = (all: Groups): Groups => ({ ...all, ...(isShut('mail') ? { letters: [] } : {}), ...(isShut('money') ? { money: all.money.filter((l) => l.name === 'work_out') } : {}) });
export async function everyLook(): Promise<Groups> {
  if (had) return unlocked(had); const named = (all: readonly Look[], ...names: string[]) => names.flatMap((x) => all.filter((l) => l.name === x));
  const [read, own, changes, trips, seen, coach] = await Promise.all([some(load.quietly(() => import('./looks-read.ts')), (m) => m.READS), some(load.quietly(() => import('./looks-own.ts')), (m) => m.OWN), some(load.quietly(() => import('./looks-change.ts')), (m) => m.CHANGES), some(load.quietly(() => import('./looks-trip.ts')), (m) => m.TRIPS), some(load.quietly(() => import('./looks-seen.ts')), (m) => m.SEEN), some(load.quietly(() => import('./looks-coach.ts')), (m) => m.COACH)]);
  const all: Groups = { days: named(read, 'read_day', 'find_time', 'weather', 'what_they_did'), changes, finding: named(read, 'search_everything', 'read_thing', 'people'), letters: named(own, 'read_mail'), money: named(own, 'money', 'work_out'), training: coach, trips, picture: seen, memory: named(own, 'remember', 'forget') };
  if (read.length && own.length && changes.length && trips.length && seen.length && coach.length) had = all; return unlocked(all);
}
/** Those that put something forward, which are only for somebody who's asked for something to be done. What a picture's of may well be for the diary, and so it's never kept from that. */
const PUTS = new Set<Group>(['changes', 'trips', 'memory']), READS_ONLY = new Set(['read_training', 'read_season', 'read_activity']);
/** Those that only read, and so can put nothing forward: all that a plain question has. (they're the same as ./thinking.ts has for what may go on side by side, and app/test/plain-ask.test.ts holds the two together) */
export const READS: ReadonlySet<string> = new Set(['read_day', 'what_they_did', 'find_time', 'weather', 'search_everything', 'read_thing', 'people', 'read_mail', 'money', 'work_out', 'read_training', 'read_season', 'read_activity']);
const IT_WAITS = / It waits for their yes\./g, ONLY_TOLD = 'Nothing’s been put forward: they only asked.';
/** Those that read, and offer to change something by what they find. */
const READS_TOO: ReadonlySet<string> = new Set(['looking_back', 'after_ride', 'life_in_the_way']);
/** One that also offers to change something, as how their training's going does, with what it found and without the offer. */
const onlyTold = (l: Look): Look => ({ ...l, run: async (a, c) => { const { change, ...f } = await l.run(a, c); return !change ? f : { ...f, text: `${f.text.replace(IT_WAITS, '')}\n${ONLY_TOLD}`, facts: f.facts.map((x) => x.replace(IT_WAITS, '')), blocks: [...change.blocks, ...(f.blocks ?? []).filter((b) => !change.blocks.some((x) => x.id === b.id))] }; } });
export interface AskedOf { asked: string; before: readonly { asked: string }[]; change?: unknown; seen?: unknown }
/** What there is for that question. Only asked something, there's nothing in it that changes anything, and where it isn't of their training nothing that makes them any. */
export function forThat(all: Groups, a: AskedOf): Groups {
  // (a picture with nothing said of it: what's on it is somebody else's, and it's only ever read. What may be added from it is for InFlite to find)
  if (WHOLE.on && a.seen && !a.asked.trim()) return Object.fromEntries((Object.keys(all) as Group[]).map((g) => [g, all[g].filter((l) => g === 'picture' || READS.has(l.name))])) as unknown as Groups;
  if (a.change || a.seen || !onlyAsks(a.asked)) return all; const trains = SAYS.training.test(a.asked); SAYS.training.lastIndex = 0; const wants = suited(a.asked, a.before).map((x) => x.name);
  // (a question's answered, and nothing's put forward for it, whatever it's about)
  if (WHOLE.on) return Object.fromEntries((Object.keys(all) as Group[]).map((g) => [g, all[g].flatMap((l) => READS.has(l.name) ? [l] : READS_TOO.has(l.name) && (trains || wants.includes(l.name)) ? [onlyTold(l)] : [])])) as unknown as Groups;
  return Object.fromEntries((Object.keys(all) as Group[]).map((g) => [g, all[g].filter((l) => wants.includes(l.name) || !PUTS.has(g) && (g !== 'training' || trains || READS_ONLY.has(l.name)))])) as unknown as Groups;
}
export const LOOK_IN = 'look_in';
/** Asks for more look-ups. What comes of it isn't an answer: whoever's running it starts again with them (./thinking.ts). */
export const lookIn = (rest: readonly Group[], open: (g: Group) => void): Look => ({
  name: LOOK_IN, about: `You have only some look-ups. This gives you more: ${rest.map((g) => `${g} (${ABOUT[g]})`).join('; ')}. Use it whenever what you’ve been given can’t do it.`, takes: [{ name: 'group', about: 'which', is: 'choice', of: rest }], busy: () => 'Looking further',
  async run(a) { const g = rest.find((x) => x === a.group); if (g) open(g); return { text: g ? 'You’ll have those in a moment. Say nothing yet.' : 'There’s no such group.', facts: [] }; },
});
const WRITERS = new Set(['write_list', 'write_note', 'make_session']);
export interface Choosing { asked?: string; /** there's nothing of their life in it: ./kind.ts */ world?: boolean; /** what was asked before it, the last one last */ before?: readonly { asked: string }[]; /** what they asked just before, when what came of it still waits: whoever's coming still is */ last?: string; /** what made it, which can make it again another way: “make it 45 minutes” */ made?: readonly string[]; /** the group it's asked for more of */ opened?: Group; /** those it's been given already */ had?: ReadonlySet<string> }
/** As many as there's room for: what was plainly asked for, the likeliest group, then the next, then the few that any question may need. Each group that's not all in can be asked for, and what comes first then is what it hasn't had. */
export function choose(groups: readonly Group[], all: Groups, room: number, o: Choosing = {}): { looks: Look[]; rest: Group[] } {
  const out: Look[] = [], ALWAYS = ['read_day', 'weather', 'search_everything', 'people', 'read_mail'], every = Object.values(all).flat(), by = (name: string) => every.find((l) => l.name === name); let left = room - 120; const add = (l: Look | undefined, must = false) => { if (!l || out.includes(l)) return; const n = lookTokens(l); if (n > left && !must) return; out.push(l); left -= n; };
  const now = suited(o.asked ?? '', o.before), wants = [...now.slice(0, 3), ...every.filter((l) => o.made?.includes(l.name) && !now.some((y) => y.name === l.name)).map((l) => ({ name: l.name, group: 'training' as Group, at: 0 })), ...suited(o.last ?? '').filter((x) => x.at < 0 && !now.some((y) => y.name === x.name))].slice(0, 3); if (o.opened) { wants.filter((x) => x.group === o.opened && !o.had?.has(x.name)).forEach((x) => add(by(x.name))); (all[o.opened] ?? []).filter((l) => !o.had?.has(l.name)).forEach((l) => add(l, !out.length)); } wants.forEach((x) => add(by(x.name), !out.length));
  // (one of each likely group before the rest of any, as a question's often about two things: "am I fit enough to ride with Ada on Saturday")
  // (and what has nothing of theirs in it needs only what would make it: a list, or a note)
  if (o.world) return { looks: out.filter((l) => WRITERS.has(l.name)), rest: [] };
  const bare = !out.length, first = groups.slice(0, 3); (all[first[0]!] ?? []).slice(0, 3).forEach((l) => add(l, bare)); for (const g of first.slice(1)) (all[g] ?? []).slice(0, 2).forEach((l) => add(l)); for (const g of first) (all[g] ?? []).forEach((l) => add(l)); for (const n of ALWAYS) add(by(n)); for (const g of groups.slice(3)) (all[g] ?? []).forEach((l) => add(l));
  // (where the whole of what's left would go in, it does: nothing has to be asked for, and it's the same few pages from one question to the next, which the phone has read already)
  const over = (Object.keys(all) as Group[]).filter((g) => g !== 'picture').flatMap((g) => all[g] ?? []).filter((l) => !out.includes(l)); if (over.reduce((n, l) => n + lookTokens(l), 0) <= left) over.forEach((l) => add(l));
  return ordered(out, all);
}
/** In the one order, whatever they were chosen for, and the groups that aren't all there. */
const ordered = (out: Look[], all: Groups): { looks: Look[]; rest: Group[] } => { const at = new Map(Object.values(all).flat().map((l, i) => [l.name, i])); return { looks: out.sort((x, y) => at.get(x.name)! - at.get(y.name)!), rest: (Object.keys(all) as Group[]).filter((g) => all[g].length && all[g].some((l) => !out.includes(l)) && (g !== 'picture')) }; };
/** The very ones it had for the question before, where they'd do for this one: what's plainly asked for is among them, and something of what it's likeliest about. Null when they wouldn't. */
export function sameAgain(names: readonly string[], all: Groups, a: Asked): { looks: Look[]; rest: Group[] } | null {
  const every = Object.values(all).flat(), out = names.flatMap((n) => every.find((l) => l.name === n) ?? []), { groups, sure } = likely(a); if (out.length !== names.length) return null;
  return suited(a.asked, a.before).every((x) => names.includes(x.name) || !every.some((l) => l.name === x.name)) && (!sure || !all[groups[0]!]?.length || all[groups[0]!].some((l) => names.includes(l.name))) ? ordered(out, all) : null;
}
/** What's waiting to be kept, changed by what they say next. It's only given when something is. */
export function changeWaiting(amended: (change: Change, words: string, c: Ctx) => Promise<Found | null>): Look {
  return { name: 'change_waiting', about: 'Changes what’s waiting to be kept: its time, day, words or who it’s for, or leaves part of it out. Use it when they want that different: “make it eight”.', takes: [{ name: 'words', about: 'what they want different, in their words', is: 'text' }], busy: () => 'Changing that',
    async run(a, c) { const was = c.change, now = was && (await amended(was, typeof a.words === 'string' ? a.words : c.asked, c) ?? (a.words === c.asked ? null : await amended(was, c.asked, c))); return now || { text: 'Those words don’t change what’s waiting. Use another look-up for what they want.', facts: [] }; } };
}
/** The one above, where there's something to change it with. */
export async function waitingLook(): Promise<Look | null> { try { return changeWaiting((await load.quietly(() => import('./looks-change.ts'))).amended); } catch { return null; } }
