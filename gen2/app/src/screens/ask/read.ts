// What someone means by what they typed, worked out on this device by rules that can be read here: a place to go, a
// question about their own records, a change to propose, something to remember, or words to look for. Only ever what the
// person typed is read this way. Nothing found in a record is, so a record can't ask for anything. Pure.
import { MIN, addDays, dayAt, dayShort, daysFrom, instantOn } from '../../parts/words.ts';
import { readWhen, tidy, type Clock, type When } from './when.ts';

export type About = 'day' | 'next' | 'free' | 'thing' | 'with' | 'todo' | 'weather' | 'fitness' | 'money' | 'cost' | 'spent' | 'person' | 'birthdays' | 'expires' | 'list' | 'travel' | 'mail' | 'waiting' | 'why' | 'clock' | 'until' | 'removed';
/** What about it: its time, its place, who's coming, how long; or a person's number, address, email, birthday. */
export type Field = 'when' | 'where' | 'who' | 'long' | 'what' | 'theirs' | 'phone' | 'email' | 'address' | 'birthday' | 'rain' | 'wind' | 'temp' | 'distance' | 'minutes' | 'climb' | 'count' | 'last' | 'due' | 'subscriptions' | 'balance' | 'investments' | 'reference' | 'stay' | 'left' | 'time' | 'day';
export interface Ask { kind: 'ask'; about: About; when: When; q?: string; /** asked the other way round */ busy?: boolean; field?: Field; sport?: string; /** what was removed: as it was said, and who by. 'me' is whoever's asking */ said?: string; by?: string }
/** What someone means among what's been removed. */
export interface Meant { q: string; /** its name as it was said, with any day left in: that may be part of the name */ said?: string; /** when it went */ when: When; /** 'me', or a name */ by?: string; /** the very one, as Ask asks which: its whole name, what it is, where it was and the minute it went */ exact?: { title: string; kind: string; place?: string } }
export type Part =
  | { do: 'remind'; title: string; when: When } | { do: 'event'; title: string; who: string[]; where?: string; when: When } | { do: 'session'; sport: Sport; title: string; when: When }
  | { do: 'meal'; title: string; who: string[]; where?: string; when: When } | { do: 'move'; q: string; when: When; from?: When; by?: number } | { do: 'cancel'; q: string; when: When } | { do: 'done'; q: string; paid: boolean } | { do: 'rename'; q: string; title: string }
  | { do: 'put'; what: string[]; list: string } | { do: 'list'; title: string; lines: string[] } | { do: 'note'; text: string } | { do: 'message'; to: string[]; text: string; subject: string; way: 'mail' | 'any'; invite?: { title: string; when: When } }
  | { do: 'bill'; title: string; amount: number; currency: string; when: When } | { do: 'birthday'; who: string; when: When } | { do: 'trip'; title: string; place: string; when: When }
  | { do: 'restore'; meant: Meant; /** the clause it was asked in */ text: string; all?: boolean; /** only the last so many to go */ last?: number };
export type Sport = 'ride' | 'run' | 'swim' | 'walk' | 'strength' | 'other';
export type Intent =
  | { kind: 'go'; href: string; label: string } | { kind: 'open'; q: string } | { kind: 'undo' } | { kind: 'fresh' } | { kind: 'yes' } | { kind: 'no' } | { kind: 'help' } | { kind: 'thanks' }
  | { kind: 'memory' } | { kind: 'remember'; fact: string } | { kind: 'forget'; q: string } | { kind: 'sum'; say: string } | { kind: 'pay'; q: string }
  | Ask | { kind: 'plan'; parts: Part[]; day?: When } | { kind: 'wrong'; say: string } | { kind: 'find'; q: string; question: boolean };
/** What the first generation's own rules add, once they've loaded: sums, and what sounds like something to remember. */
export interface Helpers { sum(text: string): string | null; remembers(text: string): string | null }

/* ---- places ---- */
const PLACES: [RegExp, string, string][] = [
  [/^(?:day|today|my day|home|calendar|diary|agenda|reminders)$/, '/', 'Day'], [/^(?:people|contacts|chats?|address book)$/, '/people', 'People'], [/^(?:library|documents|everything)$/, '/library', 'Library'], [/^files$/, '/library?kind=file', 'Files'], [/^notes$/, '/library?kind=note', 'Notes'], [/^lists$/, '/library?kind=list', 'Lists'], [/^(?:trips|travel)$/, '/library?kind=trip', 'Trips'], [/^routes$/, '/library?kind=route', 'Routes'],
  [/^(?:weather|forecast)$/, '/weather', 'Weather'], [/^(?:fitness|training|rides|activities)$/, '/fitness', 'Fitness'], [/^(?:money|bills|markets|investments|portfolio|subscriptions|bank)$/, '/money', 'Money'], [/^(?:mail|e-?mails?|inbox)$/, '/mail', 'Mail'], [/^drafts$/, '/mail/box/drafts', 'Drafts'], [/^astra$/, '/astra', 'Astra'], [/^(?:bin|trash)$/, '/bin', 'Bin'],
  [/^(?:settings|preferences|options)$/, '/settings', 'Settings'], [/^(?:connections|connected apps)$/, '/settings/connections', 'Connections'], [/^(?:changes|history)$/, '/settings/changes', 'Changes'], [/^(?:what can get in|devices|access)$/, '/settings/access', 'What can get in'], [/^(?:status)$/, '/status', 'Status'], [/^(?:privacy)$/, '/privacy', 'Privacy'],
  [/^(?:memory|what you remember)$/, '/ask/memory', 'What Ask remembers'], [/^(?:conversations|earlier conversations|earlier)$/, '/ask/earlier', 'Earlier conversations'], [/^(?:downloads?|the download|the model)$/, '/ask/device', 'On this device'],
];
const KINDS: [RegExp, string][] = [[/^events?$/, 'event'], [/^(?:to-?dos?|tasks?|reminders?)$/, 'todo'], [/^notes?$/, 'note'], [/^lists?$/, 'list'], [/^(?:person|contact)$/, 'person'], [/^places?$/, 'place'], [/^bills?$/, 'bill'], [/^trips?$/, 'trip']];
const place = (s: string) => { const t = s.toLowerCase().replace(/^(?:my|the)\s+/, '').replace(/\s+(?:app|page|screen)$/, ''), p = PLACES.find(([re]) => re.test(t)); return p && { kind: 'go' as const, href: p[1], label: p[2] }; };

/* ---- small readers ---- */
const plain = (s: string) => s.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\S\n]+/g, ' ').trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), curly = (s: string) => s.replace(/(\w)'(\w|$)/g, '$1’$2').replace(/"([^"]*)"/g, '“$1”');
/** Without "my", "the" and "a" in front, or an apostrophe behind. */
const bare = (s: string) => s.replace(/^(?:my|the|our|a|an|some|any)\s+/i, '').replace(/^["'“]|["'”?.!]+$/g, '').trim();
export const names = (s: string) => s.split(/\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+/i).map((x) => bare(x)).filter(Boolean);
const NOT_WORDS = new Set('a an and any are about all am as at be been but by can could did do does for from had has have he her him his how i if in into is it its me my of on or our she should so some tell that the their them then there they this to up us was we were what when where which who whose why will with would you your show find search look get got give please much many long far anything something'.split(' '));
/** The words worth looking for. */
export const keywords = (s: string) => (plain(s).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'-]*/gu) ?? []).map((w) => w.replace(/'s$/, '')).filter((w) => !NOT_WORDS.has(w) && w.length > 1);
const QUESTION = /^(?:what|when|where|who|whose|which|how|why|is|are|am|do|does|did|will|can|should|have|has|was|were|any|tell me|show(?: me)?|list|check|anything|summarise|sum up|recap)\b|\?$/i, PAST = /\b(?:did|was|were|went|had|rode|ran|swam|spent|walked|cycled|ridden|done)\b/i;
const SPORT: [RegExp, Sport][] = [[/\b(?:ride|rides|riding|rode|ridden|cycle|cycled|cycling|bike|turbo|spin)\b/i, 'ride'], [/\b(?:run|runs|running|ran|jog|jogged)\b/i, 'run'], [/\b(?:swim|swims|swimming|swam|swum)\b/i, 'swim'], [/\b(?:walk|walks|walked|walking|hike)\b/i, 'walk'], [/\b(?:gym|weights|strength|workout|workouts)\b/i, 'strength']];
const sportOf = (s: string) => SPORT.find(([re]) => re.test(s))?.[1];
const LEADS = /^(?:(?:ok|okay|hey|hi|hello)\b[, ]*)?(?:hive\b[, ]*)?(?:(?:please|can you|could you|would you|will you|can we|let's|let us|i'd like (?:you )?to|i would like (?:you )?to|i want (?:you )?to|help me(?: to)?|just)\s+)*/i;
const lead = (s: string) => s.replace(LEADS, '').replace(/[,\s]+please$/i, '').trim();

/* ---- what was removed ---- */
/** A name as it's compared with one that was typed whole: quotes in it would end it early, so neither has any. */
export const typed = (s: string) => plain(s).toLowerCase().replace(/["']/g, '').replace(/\s+/g, ' ').trim();
const BIN = '(?:in|inside|into) (?:my |the |our )?(?:bin|trash)', GONE = '(?:deleted?|removed?|bin(?:ned)?|trash(?:ed)?|erased?|thr(?:ow|ew|own) (?:away|out)|g[eo]t rid of)', WENT = '(?:deleted|removed|binned|trashed|erased|thr(?:ew|own) (?:away|out)|got rid of)', LATELY = '(?:(?:just|last|already|ever|all|accidentally|recently) )?';
const ONES = 'i|we|you|they|someone|somebody|anyone|anybody', NAME = `(?!(?:${ONES}|that|which|what|the|been|was|were|has|have|had|got|get|just|last|already|ever|all|did|and|is|are|by|everything|anything|something)\\b)\\p{L}[\\p{L}'-]*`;
const WHO = `(?<who>(?:${ONES})\\b|my \\p{L}[\\p{L}'-]*|${NAME}(?: ${NAME})?)`, HAS = "(?:'ve|'s|'d| have| has| had)?", OPEN = '(?:(?:show|tell|give|find|see|list)(?: me)? )?', reg = (s: string) => new RegExp(`^${s}$`, 'iu');
const byOf = (who?: string) => !who ? {} : /^i$/i.test(who) ? { by: 'me' } : new RegExp(`^(?:${ONES})$`, 'i').test(who) ? {} : { by: who };
/** "the notes Tom", which came before "deleted": a second name is only one when both begin as names do. */
const headed = (head: string, who?: string): [string, string?] => { const m = who && /^(?!my )(\S+) (\S+)$/i.exec(who); return m && !/^\p{Lu}.* \p{Lu}/u.test(who) ? [`${head} ${m[1]}`.trim(), m[2]] : [head, who]; };
const MANY: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, few: 3, 'couple of': 2 };
const NAMED = /(?<!\b(?:in the|at|this|last|that|\w+day|\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*) )\b(morning|afternoon|evening|night)\b/gi;
/** When something went, which has always been: "since Monday", "in the last three days", "just now", or any day there's been. */
function whenGone(s: string, c: Clock): When {
  let m = /^(.*?)\s*\bsince (.+)$/i.exec(s); if (m) { const x = readWhen(m[2]!, c, { past: true, asks: true }); if (x.day && !x.wrong && !x.rest && x.day <= c.today) return { day: x.day, to: c.today, name: x.day === c.today ? 'today' : `since ${x.name ?? dayShort(x.day, c.today)}`, rest: tidy(m[1]!) }; }
  const lately = (n: number, of: string, at: RegExpExecArray): When => { const start = c.now - n * { minute: 1, hour: 60, day: 1440, week: 10080, month: 43200 }[of]! * MIN; return { day: dayAt(c.zone, start), to: c.today, at: new Date(start).toISOString(), name: `in the last ${n === 1 ? of : `${n} ${of}s`}`, rest: tidy(`${s.slice(0, at.index)} ${s.slice(at.index + at[0].length)}`) }; }, N = `(\\d{1,3}|${Object.keys(MANY).join('|')})`;
  if ((m = new RegExp(`\\b(?:(?:in|over|within|during) )?(?:the |these )?(?:last|past) ${N} (minute|hour|day|week|month)s?\\b`, 'i').exec(s))) return lately(MANY[m[1]!.toLowerCase()] ?? Number(m[1]), m[2]!.toLowerCase(), m); if ((m = /\b(?:(?:in|over|within|during) )(?:the )?(?:last|past) (hour|day|week|month)\b/i.exec(s))) return lately(1, m[1]!.toLowerCase(), m);
  if ((m = new RegExp(`\\b${N} (minute|hour)s? ago\\b`, 'i').exec(s))) return lately(/^m/i.test(m[2]!) ? 1 : (MANY[m[1]!.toLowerCase()] ?? Number(m[1])) + 1, 'hour', m); if ((m = /\bjust now\b|\ba moment ago\b/i.exec(s))) return lately(1, 'hour', m);
  // ("film night" went at any time of day: a part of one is only when it went after a day, or "in the")
  const w = readWhen(s.replace(/\b(yesterday|today|\w+day)'s\b/gi, '$1').replace(/\b(?:recently|lately|so far)\b/gi, ' ').replace(NAMED, 'qz$1'), c, { past: true, asks: true }); w.rest = w.rest.replace(/qz(?=[mane])/gi, '');
  return w.time && !w.day ? { ...w, day: Date.parse(instantOn(c.zone, c.today, w.time)) <= c.now ? c.today : addDays(c.today, -1) } : w;
}
/** A question about what's been removed: what, whether something was, when, or who by. */
function goneOf(text: string, c: Clock): Ask | null {
  const all = text.replace(/[?.!\s]+$/, '').replace(/^(?:and|so)\s+/i, ''); if (!new RegExp(`\\b(?:${GONE}|${BIN})\\b`, 'i').test(all)) return null; const w = whenGone(all, c), q = w.rest.replace(/[?.!\s]+$/, '');
  const ask = (field: Field, what = '', who?: string, said?: string): Ask => { const name = bare(what.replace(/^(?:any|all)(?: of)?(?: the| my)?(?=\s|$)/i, '')); return { kind: 'ask', about: 'removed', when: w, field, ...byOf(who), ...(name && !/^(?:things?|items?|stuff|else|anything|something|everything|ones?|it|that|this|them|those)$/i.test(name) ? { q: name } : {}), ...(said && w.day && bare(said) !== name ? { said: bare(said) } : {}) }; };
  const is = (re: string) => { const m = reg(re).exec(q), g = m?.groups ?? {}, [what, who] = headed(g.what ?? '', g.who); return m && { who, what }; }, raw = (re: string) => reg(re).exec(all)?.groups?.what; let m;
  if (new RegExp(`^how long (?:do|does|did|are|is|will|can|have) (?:.+ (?:stay|kept|keep|last|got)\\b.* ${BIN}$|(?:the |my |our )?(?:bin|trash) keep .+|(?:.+ )?${WENT} .*(?:stay|kept|last)\\b.*)`, 'i').test(all)) return ask('long');
  if (is(`${OPEN}(?:what(?:'s| is| was| are| went| has gone| have i got| is there)?|everything|anything|is there anything|was there anything)(?: (?:still|left|gone|that's))* ${BIN}`)) return ask('what'); if ((m = is(`(?:how (?:many|much)|which|what|any|(?:is|are) there(?: any| a)?|have (?:i|we) got(?: any| a)?|${OPEN})\\s*(?<what>.{0,40}?)(?: (?:is|are|were|there|i've got|that are|still))* ${BIN}`)) && !/^(?:is|are|was|were) (?!there\b)/i.test(q) && (m.what || /^how/i.test(q))) return ask('what', m.what);
  if ((m = is(`(?:what(?:'s| is| was)|which(?: is| was)?|${OPEN}) ?the last (?<what>.{1,40}?)(?: (?:that|which))?(?: ${WHO}${HAS})?(?: (?:was|to be|been))? ${GONE}`)) || (m = is(`what (?<what>.{0,40}?) ?(?:did|have|has) ${WHO} (?:just|last) ${GONE}`)) || (m = is(`what (?<what>.{0,40}?) ?did ${WHO} ${GONE} last`))) return ask('last', m.what, m.who);
  if ((m = is(`(?:what|which|how (?:many|much))(?: (?:else|all))?(?: (?:of )?(?<what>.{1,40}?))? (?:did|have|has|had) ${WHO} ${LATELY}${GONE}`))) return ask('what', m.what, m.who);
  if ((m = is(`(?:when) (?:did|have|has) ${WHO} ${LATELY}${GONE} (?<what>.+)`)) || (m = is(`when (?:was|were|did|has|have) (?<what>.+?)(?: (?:been|get|got))* ${WENT}`))) return ask('when', m.what, m.who); if ((m = is(`who(?:'s| has| had)? ${LATELY}${WENT} (?<what>.+)`))) return ask('who', m.what);
  if ((m = is(`(?:did|have|has|had) ${WHO} ${LATELY}${GONE} (?<what>.+)`))) return /^(?:any|some|every)(?:thing)?\b/i.test(m.what) ? ask('what', m.what, m.who) : ask('where', m.what, m.who, raw(`(?:did|have|has|had) ${WHO} ${LATELY}${GONE} (?<what>.+)`));
  if ((m = is(`${OPEN}(?:has |have |was |were |is |did )?(?:what|which|anything|something|any)(?:'s)?(?: (?<what>(?!was\\b|were\\b|has\\b|have\\b|got\\b|been\\b|is\\b|are\\b|by\\b|i\\b|i've\\b).{1,30}?))?(?: (?:was|were|has|have|had|been|got|get|is|are|that))* ${LATELY}${WENT}(?: by ${WHO})?`))) return !m.who && /^\p{Lu}[\p{L}'-]*$/u.test(m.what) && !reg(THINGS).test(m.what) && /\bwhat \p{Lu}/u.test(q) ? ask('what', '', m.what) : ask('what', m.what, m.who);
  if ((m = is(`${OPEN}(?:(?:what|everything|anything)|(?<what>.{1,40}?))(?: (?:that|which))? ${WHO}${HAS} ${LATELY}${WENT}`)) && (new RegExp(`^(?:${OPEN.replace(/\)\?$/, ')')}|what|everything|anything)`, 'i').test(q) || new RegExp(`^(?:all |the |my )*(?:${THINGS})(?: that| which)? `, 'i').test(q))) return ask('what', m.what, m.who);
  if ((m = is(`${OPEN}(?:all )?(?:my |the )?(?:recently )?deleted(?: (?<what>${THINGS}))?`))) return ask('what', m.what);
  if ((m = is(`(?:is|are|was|were|has|have|did) (?<what>.+?)(?: (?:still|been|get|got|already|gone))* (?:${BIN}|${WENT})`))) return ask('where', m.what, undefined, raw(`(?:is|are|was|were|has|have|did) (?<what>.+?)(?: (?:still|been|get|got|already|gone))* (?:${BIN}|${WENT})`)); if ((m = is(`where(?:'s| is| are| has| have)? (?<what>.+?)(?: (?:that|which))? ${WHO}${HAS} ${LATELY}${WENT}`))) return ask('when', m.what, m.who); return null;
}
const THINGS = 'things?|items?|stuff|notes?|lists?|files?|documents?|photos?|pictures?|folders?|events?|appointments?|to-?dos?|tasks?|reminders?|people|contacts?|places?|trips?|routes?|rides?|runs?|activities|bills?|payments?|e-?mails?|mail|messages?|letters?';
/** The one that's asked for by its whole name, as the choices Ask gives say it. The words in a name are never read as a request. */
const EXACT = /\bput back the ([a-z][a-z -]{1,20}?) "(.+?)"(?:(?: in (.{1,200}?))?, removed (.{3,40}? at \d\d:\d\d))?(?=[?.!]*$|,? and |,? then |;)/gi, HELD = '\uE000';
const SAME = '(?:it|that|this|them|these|those|both|all|everything|all of (?:it|them|that|those)|(?:it|them|those) (?:all|both))', VERB = '(?:restore|undelete|un-delete|unbin|recover|retrieve|rescue|reinstate)';
/** What's asked back, or null when it isn't that: putting a dinner back an hour is moving it. */
function restoreOf(text: string, c: Clock): Extract<Part, { do: 'restore' }> | null {
  const end = text.replace(/[?.!\s]+$/, '').replace(/,? please$/i, ''), ask = /^(?:(?:how )?(?:can|could|may|do) (?:i|we) |i(?:'d| would)? (?:like|want|need) (?:to )?)/i.exec(end)?.[0] ?? '', t = end.slice(ask.length), clause = `(?:that |which |what )?${WHO}${HAS} ${LATELY}${WENT}\\b.*`; let m: RegExpExecArray | null, raw = '';
  if ((m = new RegExp(`^${VERB}(?: back)? (?!from\\b)(.+)$`, 'i').exec(t)) || (m = /^undo (?:deleting|removing|binning|the (?:deletion|removal) of) (.+)$/i.exec(t)) || (m = new RegExp(`^i (?:didn't mean to|shouldn't have|did not mean to|accidentally) ${GONE} (.+)$`, 'i').exec(end)) || (m = new RegExp(`^i(?:'ve| have)? ${WENT} (.+?) (?:by (?:mistake|accident)|accidentally)$`, 'i').exec(end))) raw = m[1]!;
  else if ((m = /^(?:take|get|pull|fetch|move|bring|fish|have|put) (.+?) (?:back )?(?:out of|out from|from|off) (?:the |my |our )?(?:bin|trash)$/i.exec(t))) raw = m[1]!;
  else if ((m = /^(?:put|bring|get|move|have) back (?!(?:to|in|into|on|onto|at|home|by|up|from|with)\b)(.+)$/i.exec(t))) { if (!new RegExp(`\\b${WENT}\\b`, 'i').test(m[1]!)) { const to = /\s(to|until|till|by|for) (.+)$/i.exec(m[1]!), w = to && readWhen(`${/^(?:by|for)/i.test(to[1]!) ? 'for' : /^\d|^\w+$/.test(to[2]!) && !/day$|^to|morrow/i.test(to[2]!) ? 'at' : ''} ${to[2]}`, c, { asks: true }); if (w && (w.minutes || ((w.time || w.day) && !w.rest)) || /\s(?:on|onto|to|in) .*\blist$/i.test(m[1]!)) return null; } raw = m[1]!; }
  else if ((m = new RegExp(`^(?:put|bring|get|have|give me) (.+?) back (${clause})$`, 'iu').exec(t))) raw = `${m[1]} ${m[2]}`;
  else if ((m = new RegExp(`^${ask ? '(?:(?:put|bring|get|have|give me) )?' : '(?:put|bring|get|give me) '}(.+?) back(?: again)?(?: (?:to|in|into|where) (?:my |the |our )?(?:library|(?:it|they) (?:was|were)|its place))?$`, 'i').exec(t))) raw = m[1]!;
  raw = raw.replace(/\s+(?:out of|from|in) (?:the |my |our )?(?:bin|trash)$/i, '').trim(); if (!raw || reg(SAME).test(raw) && !/^every/i.test(raw) || /^(?:me|you|us|him|her|my own)$/i.test(raw)) return null;
  /* which: a name, and when it went or who by */
  const every = /^(?:all(?: of)?|every|both)\b\s*/i.exec(raw), took = reg(`(?<head>.*?)(?:^|\\s+)(?:(?:that|which|what)\\s+)?(?:${WHO}${HAS}\\s+)?(?:(?:was|were|got|been|has|have)\\s+)*(?<just>${LATELY})${WENT}(?:\\s+(?<when>.*))?`).exec(raw)?.groups; let name = every ? raw.slice(every[0].length) : raw, when: When = { rest: '' }, by: string | undefined, said: string | undefined, all = !!every, last: number | undefined;
  const at = took && whenGone(took.when ?? '', c);
  if (took && at && !at.rest && !at.wrong) {
    when = at; let [head, who] = headed(took.head!.replace(/^(?:all(?: of)?|every|both)\b\s*/i, ''), took.who); const that = new RegExp(`\\b(?:that|which|what)\\s+${WHO}${HAS}\\s`, 'iu').test(raw);
    // ("the shopping list deleted yesterday" wasn't deleted by somebody called List)
    if (who && !that && !new RegExp(`^(?:${ONES}|my .+)$`, 'i').test(who) && !/^\p{Lu}/u.test(who)) { head = `${head} ${who}`; who = undefined; } by = byOf(who).by; name = head.trim();
    if (/just|last/i.test(took.just ?? '')) last = 1; if (/^(?:what(?:ever)?|everything|anything)?$/i.test(name)) { name = ''; all = !last; }
  } else {
    // ("restore the table on Saturday" is something to do: what went is "from Saturday")
    const w = whenGone(name, c); if (w.day && !/"/.test(name) && ((w.day > c.today && /(?:tomorrow|next \w+|day|week|\d)$/i.test(name)) || (reg(`${VERB}\\b.*`).test(t) && /\s(?:on|at) \S+(?: \S+)?$/i.test(name)))) return null; if (w.day && !w.wrong && !/\b(?:called|named)\b/i.test(name)) { said = bare(name); name = w.rest.replace(/\s+(?:from|of)$/i, ''); if (!w.time) when = w; } if (/^everything$/i.test(name)) { name = ''; all = true; }
  }
  const called = /^(?:everything|anything|things?|those|one) (?:called|named) (.+)$/i.exec(name); if (called) { name = called[1]!; all = !/^one/i.test(called[0]); said = undefined; }
  const latest = /^(?:the |my )?(?:very )?last (?:(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|few|couple of) )?(.+)$/i.exec(name); if (latest && (took || new RegExp(`^(?:${THINGS}|ones?)$`, 'i').test(latest[2]!))) { last = latest[1] ? MANY[latest[1].toLowerCase()] ?? Number(latest[1]) : 1; name = latest[2]!; all = false; }
  name = bare(name).replace(/^(?:recently )?deleted (?=.)/i, '').replace(/^(?:things?|items?|stuff|ones?)$/i, ''); if (!name && !all && !last && !when.day && !by) { if (!took) return null; all = true; } if (!name && !last) all = true;
  return { do: 'restore', text, meant: { q: name, when, ...(by ? { by } : {}), ...(said && said !== name ? { said } : {}) }, ...(all ? { all } : {}), ...(last ? { last } : {}) };
}

/* ---- changes ---- */
const STARTS = 'restore|undelete|remind|set|add|put|book|schedule|create|make|move|shift|push|reschedule|postpone|cancel|delete|remove|mark|tick|email|mail|message|text|tell|ask|let|invite|write|note|plan|send|arrange|buy|call|ring|dinner|lunch|breakfast';
/** Things that are nothing but something in the calendar, however far off. */
const DATED = /\b(?:dinner|supper|lunch|breakfast|brunch|drinks|coffee|dentist|doctor|optician|haircut|appointment|meeting|party|wedding|concert|holiday|exam|interview|visit)\b/i;
const PLANS = /^(?:plan|organise|organize|sort out|arrange)\s+(?:me\s+|out\s+)?(.+?)\s*(?:\b(?:around|with|to include|including)\b|:)\s+(.+)$/i, MEAL = /\b(dinner|supper|lunch|breakfast|brunch|drinks)\b/i;
const linesOf = (s: string) => s.split(/\s*(?:,|;|\n)\s*(?:and\s+)?|\s+and\s+/i).map((x) => curly(cap(x.replace(/^(?:some|a|an)\s+/i, '').replace(/[.\s]+$/, '')))).filter(Boolean).slice(0, 100);

/** One clause of a request, or null when it isn't one. `any`: a bare name for something counts, because it's one of a list of things to plan. */
function partOf(said: string, c: Clock, any = false, held: Part[] = []): Part | { kind: 'wrong'; say: string } | null {
  const text = lead(said); let m: RegExpExecArray | null; const read = (s: string) => readWhen(s, c), wrong = (w: When) => w.wrong ? { kind: 'wrong' as const, say: w.wrong } : null;
  if (said.includes(HELD)) return held[Number(/^put back \uE000(\d+)[?.!]*$/i.exec(text)?.[1] ?? NaN)] ?? null; const back = restoreOf(text, c); if (back) return back;
  /* what someone has to do */
  if ((m = /^(?:remind me|set (?:me )?a reminder|(?:add |make |create )?(?:a )?(?:new )?(?:reminder|to-?do|task)(?=[: ]+(?:to|for|about|that)\b|:)|don't let me forget|remember to|make sure (?:that )?i|i(?:'ve)? (?:need|have|got|must|ought)(?: got)?(?=\s+to\b| \w+ )|i must)[: ]*(.+)$/i.exec(text)) && !/^i must say/i.test(text) || (m = /^((?:buy|call|ring|phone|pick up|collect|renew|return|post|order|fix|clean|feed|water|wash|take out|put out|pack|book(?= (?:a |an |the |some )?(?:table|flights?|hotel|train|tickets?|appointment|taxi|room|restaurant)))\s+(?!number\b).+)$/i.exec(text)) || (m = /^(?:(?:set|add)(?: me)? an? alarm|wake me(?: up)?)\b ?(.+)$/i.exec(text))) {
    if (/^wake me|^\w+(?: me)? an? alarm/i.test(text)) { const w = read(`${m[1]} in the morning`), to = w.rest.replace(/^(?:to|for)\b\s*/i, ''); return wrong(w) ?? { do: 'remind', title: to ? curly(cap(to)) : 'Wake up', when: w }; }
    const w = read(m[1]!), title = w.rest.replace(/^(?:(?:to|that|about|for|i need to|i have to|i|and)\s+)+/i, ''); return wrong(w) ?? (title ? { do: 'remind', title: curly(cap(title)), when: w } : null);
  }
  /* what's there already */
  if ((m = /^(?:mark|tick(?: off)?|check off|set)\s+(.+?)(?:\s+(?:as|off as))?\s+(done|complete|completed|finished|off|paid)$/i.exec(text)) || (m = /^(?:tick off|complete|finish)\s+(.+)()$/i.exec(text)) || (m = /^i(?:'ve| have)?(?: just| already)?\s+(paid)\s+(.+)$/i.exec(text)) || (m = /^i(?:'ve| have)(?: just| already)?\s+(done|finished|completed|booked|renewed|watered|called|rung)\s+(.+)$/i.exec(text))) {
    const first = /^(?:paid|done|finished|completed|booked|renewed|watered|called|rung)$/i.test(m[1]!); return { do: 'done', q: bare(first ? m[2]! : m[1]!), paid: /paid/i.test(first ? m[1]! : m[2] ?? '') };
  }
  if ((m = /^(?:move|shift|push|bring|reschedule|change|put|postpone|delay)\s+(.+?)\s+(?:(forward|back)\s+)?by\s+(.+)$/i.exec(text)) && (m[2] || !/^(?:put|change)/i.test(text))) { const w = read(`for ${m[3]}`), days = /^(?:a|an|one|two|three|\d+)\s+(day|week)s?$/i.exec(m[3]!), n = days ? (readWhen(`in ${m[3]}`, c).day ?? '') : ''; const by = w.minutes ?? (n ? (Date.parse(n) - Date.parse(c.today)) / 6e4 : 0); if (by) return { do: 'move', q: bare(m[1]!), when: { rest: '' }, by: /forward/i.test(m[2] ?? '') || /^bring/i.test(text) ? -by : by }; }
  if ((m = /^(?:move|shift|push|bring|reschedule|change|put|postpone|make)\s+(.+?)\s+(?:back |forward |off )?(?:to|until|till)\s+(.+)$/i.exec(text) ?? /^(?:move|shift|push|bring|reschedule|change|put|postpone|make)\s+(.+?)\s+(?:back |forward |off )?(?:for|at|on)\s+(.+)$/i.exec(text))) {
    const w = read(m[2]!.replace(/^(?=\d{1,2}(?:[:.]\d\d)?$)/, 'at ')); if (w.wrong && !/^(?:put|make)/i.test(text)) return wrong(w);
    if ((w.day || w.time) && !w.rest && !/^make\s+(?:a|an|some)\s/i.test(text)) { const from = readWhen(m[1]!.replace(/^(\w+?day|today|tomorrow|tonight)'s\s+/i, '$1 '), c, { asks: true }), dated = !!from.day && !!from.rest; return { do: 'move', q: bare((dated ? from.rest : m[1]!).replace(/^back\s+/i, '')), when: w, ...(dated ? { from } : {}) }; }
  }
  if ((m = /^(?:make|have)\s+(?!an?\b|some\b)(.+?)\s+(?:be\s+)?(\d{1,2}(?:[:.]\d\d)?(?: ?[ap]\.?m\.?)?|half (?:past )?\w+|quarter (?:past|to) \w+|noon|midday)(?: instead)?$/i.exec(text))) { const w = read(`at ${m[2]}`); if (w.time && !w.wrong) return { do: 'move', q: bare(m[1]!), when: w }; }
  if ((m = /^rename\s+(.+?)\s+(?:to|as)\s+(.+)$/i.exec(text))) return { do: 'rename', q: bare(m[1]!), title: curly(cap(bare(m[2]!))) };
  if ((m = /^(?:cancel|delete|remove|call off|drop|get rid of|scrap)\s+(.+)$/i.exec(text))) { const w = read(m[1]!.replace(/^(\w+?day|today|tomorrow|tonight)'s\s+/i, '$1 ')); return wrong(w) ?? { do: 'cancel', q: bare(w.rest), when: w }; }
  /* lists and notes */
  if ((m = /^(?:make |create |start |write )?(?:me )?(?:a |an )?(?:new )?(?:(.+?) )?list(?: (?:called|named|of|for) (.+?))?\s*:\s*(.+)$/is.exec(text))) { const title = bare(m[2] ?? (m[1] ? `${m[1]} list` : 'List')); return { do: 'list', title: curly(cap(title)), lines: linesOf(m[3]!) }; }
  if ((m = /^(?:make |create |start )(?:me )?(?:a |an )?(?:new )?list (?:called|named|for) (.+)$/i.exec(text))) return { do: 'list', title: curly(cap(bare(m[1]!))), lines: [] };
  if ((m = /^(?:add|put)\s+(.+?)\s+(?:to|on|onto)\s+(?:my |the |our )?(.+?)$/i.exec(text)) && (/\blist$/i.test(m[2]!) || /^(?:shopping|packing|groceries)$/i.test(m[2]!))) return { do: 'put', what: linesOf(m[1]!.replace(/^back\s+|\s+back$/gi, '')), list: bare(m[2]!.replace(/\s*\blist$/i, '')) || 'list' };
  if ((m = /^(?:(?:make|take|write|add|create|jot down|jot)\s+)?(?:a )?(?:quick )?note(?: that| to self| saying| down)?[: ]+(?!on\b)(.+)$/is.exec(text)) || (m = /^(?:jot|write) down[: ]+(.+)$/is.exec(text))) return { do: 'note', text: curly(cap(m[1]!.trim())) };
  /* writing to someone */
  const message = messageOf(text, c); if (message) return message;
  /* what someone is owed, when they were born, and going away */
  if ((m = /[£$€]\s?(\d{1,7}(?:,\d{3})*(?:\.\d\d)?)/.exec(text)) && /\bbill\b|\bdue\b|\bowe\b/i.test(text) && !QUESTION.test(text)) { const w = read(text.replace(m[0], ' ')), title = bare(tidy(w.rest.replace(/^(?:add|create|make|new)\s+/i, '').replace(/\b(?:a|the|new)\s+(?=bill\b)/gi, '').replace(/^bill(?:\s+(?:for|from|to))?[: ]+/i, '').replace(/\b(?:due|is|i owe|for|of)\b/gi, ' '))); return wrong(w) ?? { do: 'bill', title: curly(cap(title || 'Bill')), amount: Math.round(Number(m[1]!.replaceAll(',', '')) * 100), currency: { '£': 'GBP', '$': 'USD', '€': 'EUR' }[m[0]![0]!]!, when: w }; }
  if ((m = /^(.+?)'s? birthday (?:is|falls)(?: on)? (.+)$/i.exec(text))) { const w = read(m[2]!); return wrong(w) ?? (w.day && !w.to ? { do: 'birthday', who: bare(m[1]!), when: w } : null); }
  if ((m = /^(?:add |plan |book |create |we're |i'm |going )*(?:on )?(?:a |our |my )?(?:trip|holiday|weekend|going)(?: away)? (?:to|in) (.+)$/i.exec(text))) { const w = read(m[1]!), where = bare(w.rest); if (w.wrong) return wrong(w); if (w.day && where) return { do: 'trip', title: `${curly(cap(where))} trip`, place: curly(cap(where)), when: w }; }
  /* something happening */
  if (/^(?:move|shift|push|bring|reschedule|change|postpone|delay|cancel|delete|remove|rename|mark|tick)\b/i.test(text)) return null;
  const booked = /^(?:book|schedule|add|put(?: in)?|plan|arrange|set up|create|organise|organize|block(?: out)?|make|i'm|we're|i've got|we've got|there's|go(?:ing)?(?: for| on)?)\s+(.+)$/i.exec(text), body = booked?.[1] ?? text; if (!booked && !any && QUESTION.test(text)) return null;
  const w = read(body); if (w.wrong) return booked || any || !/\?$/.test(text) ? wrong(w) : null;
  // ("photos from 12 December" is looking for something, not planning it)
  if (!booked && !any && !w.time && !w.repeat && w.day && (daysFrom(c.today, w.day) > 60 && !w.to && !DATED.test(w.rest) || /\b(?:photos?|invoices?|receipts?|e-?mails?|letters?|bills?|statements?|notes?|files?)\b/i.test(w.rest))) return null;
  if (/^block/i.test(text) && !w.rest && w.day) return { do: 'event', title: 'Blocked out', who: [], when: w };
  const title = bare(w.rest.replace(/\s+(?:to|in|on|into) (?:my |the )?(?:calendar|diary|day)$/i, '').replace(/^(?:having|for|on|to|event|an event)[: ]+/i, '')); if (!title) return null;
  const dated = !!w.day && (!w.to || !w.name) && (any || w.day >= c.today), sport = sportOf(title), session = !!sport && /(?:^|\s)(?:ride|run|swim|jog|cycle|walk|hike|turbo|spin|workout|gym(?: session)?|strength(?: session)?|weights)$/i.test(title) && !/\bwith\b/i.test(title);
  if (!any && !(dated && (booked || w.time || w.to || w.repeat || MEAL.test(title) || title.split(' ').length < 7))) { if (!booked || !w.name) return null; }
  if (!any && !w.day) return null; const who = /\bwith (.+?)(?=\s+(?:at|in|for)\s|$)/i.exec(title), at = /\s(?:at|in) (?!all\b)((?:the )?[^,]+?)(?=\s+with\s|$)/i.exec(title), shown = curly(cap(title));
  if (session) return { do: 'session', sport: sport!, title: shown, when: w }; const more = { who: who ? names(who[1]!) : [], ...(at ? { where: curly(cap(at[1]!)) } : {}), when: w };
  return any && MEAL.test(title) ? { do: 'meal', title: shown, ...more } : { do: 'event', title: shown, ...more };
}
/** "you" for whoever it's written to: "if he's free" is "if you’re free". */
const toYou = (s: string) => s.replace(/\b(?:he|she|they)(?:'s| is|'re| are)\b/gi, "you're").replace(/\b(?:he|she|they) (has|was|does)\b/gi, (_, v: string) => `you ${{ has: 'have', was: 'were', does: 'do' }[v.toLowerCase()]!}`).replace(/\b(?:he|she|they)\b/gi, 'you').replace(/\bhis\b|\btheir\b/gi, 'your').replace(/\b(want|need|like|get|come|bring|know|eat)s\b/gi, '$1');
const ended = (s: string, end = '.') => /[.?!…]$/.test(s) ? s.replace(/!+$/, '.') : `${s}${end}`;
/** "you're free" as a question: "Are you free". */
const asks = (s: string) => { const m = /^you(?:'re| (can|could|will|would|have|are)) (.+)$/i.exec(s); return m ? `${cap(m[1]?.toLowerCase() ?? 'are')} you ${m[2]}` : /^you /i.test(s) ? `Do ${s}` : `Can you tell me if ${s}`; };
function messageOf(text: string, c: Clock): Part | null {
  const m = /^(?:(email|mail|write|send)(?:\s+(?:an?\s+)?(?:e-?mail|message|text|note))?(?:\s+to)?|(text|message|tell|let|ask|invite|reply to|send))\s+(.+)$/i.exec(text); if (!m) return null; const verb = (m[1] ?? m[2]!).toLowerCase(), way = /^(?:e?mail)$/.test(verb) || /e-?mail/i.test(text.slice(0, 20)) ? 'mail' : 'any', rest = m[3]!;
  const make = (to: string, words: string, invite?: { title: string; when: When }): Part | null => { const t = words.trim(), who = names(to); if (!t || !who.length || who.some((n) => n.split(' ').length > 4)) return null; const said = curly(cap(t)); return { do: 'message', to: who, text: said, subject: subjectOf(said), way, ...(invite ? { invite } : {}) }; };
  let x: RegExpExecArray | null;
  if ((x = /^(.+?)\s+an?\s+(?:quick\s+)?(?:e-?mail|message|text|note)\s*(?::|saying|that says|to say)\s*(?:that\s+)?(.+)$/is.exec(rest))) return make(x[1]!, ended(x[2]!));
  if (verb !== 'ask' && (x = /^(.+?)\s+to ask\s+(for|about|if|whether)\s+(.+)$/i.exec(rest))) return make(x[1]!, ended(/for/i.test(x[2]!) ? `Could I have ${x[3]}` : /about/i.test(x[2]!) ? `Can you tell me about ${x[3]}` : asks(toYou(x[3]!)), '?'));
  if (verb === 'invite') { x = /^(.+?)\s+(?:to|for|over for|round for)\s+(.+)$/i.exec(rest); if (!x) return null; const w = readWhen(x[2]!, c), title = curly(cap(bare(w.rest))); return make(x[1]!, `Would you like to come to ${x[2]!.replace(/[.?!]+$/, '')}?`, w.day && !w.wrong && title ? { title, when: w } : undefined); }
  if (verb === 'ask') { if (/^(?:hive|you)\b/i.test(rest)) return null; if ((x = /^(.+?)\s+(?:if|whether)\s+(.+)$/i.exec(rest))) return make(x[1]!, ended(asks(toYou(x[2]!)), '?')); if ((x = /^(.+?)\s+to\s+(.+)$/i.exec(rest))) return make(x[1]!, ended(`Could you ${toYou(x[2]!)}`, '?')); if ((x = /^(.+?)\s+(?:about|for)\s+(.+)$/i.exec(rest))) return make(x[1]!, ended(/\sfor\s/i.test(x[0]) ? `Could I have ${x[2]}` : `Can you tell me about ${x[2]}`, '?')); return null; }
  if (verb === 'let') { x = /^(.+?)\s+know\s+(?:that\s+|about\s+)?(.+)$/i.exec(rest); return x && make(x[1]!, ended(x[2]!)); }
  if ((x = /^(.+?)\s*(?::|,?\s+(?:to say|saying|and say|that says))\s*(?:that\s+)?(.+)$/is.exec(rest))) return make(x[1]!, ended(x[2]!.replace(/^["“]|["”]$/g, '')));
  if (verb === 'tell' || verb === 'text' || verb === 'message') { if (/^(?:me|us)\b/i.test(rest)) return null; if ((x = /^(.+?)\s+to\s+(.+)$/i.exec(rest))) return make(x[1]!, ended(`Could you ${toYou(x[2]!)}`, '?')); x = /^([\p{L}'-]+(?:\s+(?:and\s+)?(?!I(?:'|\s))\p{Lu}[\p{L}'-]+)*)\s+(?:that\s+)?(.+)$/u.exec(rest); return x && make(x[1]!, ended(x[2]!)); }
  if ((x = /^(.+?)\s+(?:about|re)\s+(.+)$/i.exec(rest))) { const said = make(x[1]!, `About ${x[2]!.replace(/[.?!]+$/, '')}: `); return said?.do === 'message' ? { ...said, subject: curly(cap(x[2]!.replace(/[.?!]+$/, ''))) } : null; }
  return null;
}
/** What the message is about, for the top of a mail: its first few words. */
export function subjectOf(s: string): string { const t = s.replace(/^(?:can you tell me (?:if|about)|would you like to come to|(?:are|can|could|will|would|do|have|did) you|could i have)\s+/i, '').replace(/[.?!…]+$/, '').split(/[.?!:;]\s|\n/)[0]!, w = t.split(' '); return cap(w.slice(0, 7).join(' ')) + (w.length > 7 ? '…' : ''); }

/** Everything that's asked for, one clause after another. */
function planOf(text: string, c: Clock): Extract<Intent, { kind: 'plan' | 'wrong' }> | null {
  const around = PLANS.exec(lead(text)); if (around) {
    const day = readWhen(around[1]!.replace(/^(?:my|the)\s+/i, ''), c); if (day.wrong) return { kind: 'wrong', say: day.wrong };
    if (day.day && !day.rest) { const from = day.day < c.today ? c.today : day.day, there: Clock = { ...c, today: from, now: from === c.today ? c.now : Date.parse(instantOn(c.zone, from, '00:00')) }, parts: Part[] = []; for (const x of around[2]!.split(/\s*(?:,|;)\s*(?:and\s+|then\s+)?|\s+(?:and then|and|then)\s+/i).filter(Boolean)) { const p = partOf(x, there, true); if (!p) continue; if ('kind' in p) return p; parts.push(p); } if (parts.length) return { kind: 'plan', parts, day }; }
  }
  const held: Part[] = []; text = text.replace(EXACT, (one: string, kind: string, title: string, place?: string, at?: string) => { held.push({ do: 'restore', text: one, meant: { q: title, when: at ? readWhen(at, c, { past: true, asks: true }) : { rest: '' }, exact: { title: typed(title), kind: kind.toLowerCase(), ...(place ? { place: typed(place) } : {}) } } }); return `put back ${HELD}${held.length - 1}`; });
  const all = text.split(new RegExp(`\\s*(?:;|\\n)\\s*|(?<=[a-z\\d)])\\.\\s+(?=[A-Z])|,?\\s+(?:and then|then|and also|also)\\s+|,?\\s+and\\s+(?=(?:${STARTS})\\b)|,\\s+(?=(?:${STARTS})\\b)`, 'i')).map((x) => x.trim()).filter(Boolean), whole = partOf(text, c, false, held);
  if (all.length > 1 && all.length <= 12) { const parts = all.map((x) => partOf(x, c, false, held)); const bad = parts.find((p) => p && 'kind' in p); if (bad && 'kind' in bad) return bad; if (parts.every((p) => p !== null)) return { kind: 'plan', parts: parts as Part[] }; }
  return !whole ? null : 'kind' in whole ? whole : { kind: 'plan', parts: [whole] };
}

/* ---- questions ---- */
const WEATHER = /\b(?:weather|forecast|rain(?:ing|y)?|snow(?:ing)?|sunny|windy?|gusts?|umbrella|coat|jacket|temperature|degrees|frost|storm)\b/i;
function askOf(text: string, c: Clock): Ask | null {
  const removed = goneOf(text, c); if (removed) return removed;
  const q = text.replace(/[?.!\s]+$/, ''), t = q.toLowerCase(), asks = QUESTION.test(text), past = PAST.test(t) && !/\b(?:will|next|tomorrow)\b/.test(t), w = readWhen(q, c, { past, asks: true }), rest = w.rest.replace(/[?.!\s]+$/, ''), low = rest.toLowerCase(); let m: RegExpExecArray | null;
  const ask = (about: About, more: Partial<Ask> = {}): Ask => ({ kind: 'ask', about, when: w, ...more }), about = (s: string) => bare(s.replace(/\s+(?:on|at|for|in|due|again|please)$/i, ''));
  if ((!rest || /^(?:show|tell|give|list|summarise|sum up|recap)(?: me)?$/i.test(rest)) && (w.day || w.time) && !w.wrong) return ask('day');
  if (/^(?:what(?:'s| is) the time|what time is it)(?: now)?$/.test(t)) return ask('clock', { field: 'time' }); if ((m = /^what time is it in (.+)$/i.exec(q))) return ask('clock', { field: 'time', q: bare(m[1]!) });
  if (/^(?:what(?:'s| is) the date|what (?:date|day) is(?: it)?|what's today)\b/.test(low) || /^what's the date/.test(t)) return ask('clock', { field: 'day' });
  if ((m = /^how (?:long|many (?:days|weeks|sleeps))(?: is it| is there| are there| to go)? ?(?:until|till|to|before|'til|have i got until) ?(.*)$/i.exec(q))) { const x = readWhen(m[1]!, c); return { kind: 'ask', about: 'until', when: x, ...(x.day ? {} : { q: bare(m[1]!) }) }; }
  /* weather */
  if ((asks && WEATHER.test(t) || /^(?:weather|forecast)\b/.test(t) || /\bis it (?:going to be )?(?:cold|warm|hot|dry|wet)\b|\bwill it be (?:cold|warm|hot|dry|wet|sunny)\b|\bhow (?:cold|warm|hot|wet|windy)\b/.test(t)) && !/\b(?:proof|jacket list|dry clean)/.test(t)) {
    const where = /\b(?:in|at|for|near) (?!the (?:morning|evening|afternoon)\b)(.+)$/i.exec(rest)?.[1] ?? /^(?:weather|forecast) (?!in\b|for\b|like\b)(.+)$/i.exec(rest)?.[1], spot = where && bare(where.replace(/\s+(?:like|be|going to be)$/i, '')); return ask('weather', { ...(spot ? { q: spot } : {}), field: /\brain|umbrella|\bdry\b|\bwet\b|coat|jacket|snow|storm/.test(t) ? 'rain' : /wind|gust/.test(t) ? 'wind' : /cold|warm|hot|temperature|degrees|frost/.test(t) ? 'temp' : 'what' });
  }
  /* time */
  if ((m = /^(?:is|when(?:'s| is)) (?!there\b|it\b|anything\b|anyone\b|my\b|the\b|he\b|she\b)([\p{L}' -]{1,40}?) (?:next )?(?:free|available|busy)$/iu.exec(rest))) return ask('with', { q: bare(m[1]!), field: 'theirs' });
  if (/\b(?:free|available|got time|have time|spare|busy|any time)\b/.test(t) && /^(?:am|are|when|do|have|is|what|find|how)\b/.test(t) && !/\bfree (?:space|storage)\b/.test(t)) return ask('free', { ...(/\bbusy\b/.test(t) ? { busy: true } : {}), field: /^when|^find|\bnext\b/.test(t) ? 'when' : 'what' });
  if ((m = /^(?:what(?:'s| is)|when(?:'s| is)|where(?:'s| is)|who(?:'s| is)) (?:my |the |our )?next (.+)$/i.exec(q)) || (m = /^(?:what(?:'s| is)) (?:on |up |coming up )?next()$/i.exec(q)) || (m = /^next (ride|run|swim|event|meeting|trip|birthday|session|flight|bill)$/i.exec(q))) { const x = bare(m[1]!); return /^birthday/i.test(x) ? ask('birthdays', { field: 'when' }) : /^bill|^payment/i.test(x) ? ask('money', { field: 'due' }) : /^(?:flight|train|ferry)/i.test(x) ? ask('travel', { q: x, field: 'when' }) : ask('next', x && !/^(?:thing|event|one)$/i.test(x) ? { q: x } : {}); }
  if (/\b(?:to-?dos?|tasks|reminders|overdue|left to do)\b/.test(t) && asks || /^(?:what do i (?:need|have|still need|still have) to do|what(?:'s| is) (?:overdue|left to do|on my (?:to-?do )?list)|my (?:to-?dos?|tasks|reminders)|to-?dos?|tasks)\b/.test(t) && !/\bpack/.test(t)) return ask('todo', { field: /overdue|late/.test(t) ? 'last' : 'what' });
  if (/^(?:what(?:'s| is| am i| are we| have i| have we| do i have| do we have|'ve i| did i| did we)|anything|have i|do i have|have we|show(?: me)?|how(?:'s| is| does)|my|tell me|is there anything|give me|am i doing|are we|what does)\b/.test(t) && /\b(?:on|doing|do|happening|planned|plans|diary|calendar|agenda|schedule|day|look(?:ing)?(?: like)?|got|anything|events)\b/.test(t) && !/\b(?:list|weather|cost|spend|spent)\b/.test(t)) {
    if ((m = /\bwith (.+)$/i.exec(rest))) return ask('with', { q: bare(m[1]!) }); const left = keywords(rest).filter((x) => !/^(?:on|doing|do|happening|planned|plan|plans|planning|diary|calendar|agenda|schedule|day|look|looking|like|got|events|event|going|today|tomorrow|week|evening|see|i'm|i've|what|else|coming|today's|tomorrow's|day's)$/.test(x)); if (!left.length) return ask('day');
  }
  if ((m = /^(?:when am i (?:next )?(?:seeing|meeting)|when do i (?:next )?(?:see|meet)|when did i last see|what am i doing with) (.+)$/i.exec(rest))) return ask('with', { q: bare(m[1]!.replace(/\s+(?:next|again)$/i, '')), ...(/last/i.test(rest.slice(0, 16)) ? { field: 'last' as const } : {}) });
  /* people */
  if (/\bbirthdays?\b/.test(t)) { m = /^(?:when(?:'s| is)|what(?:'s| is)|how old is|is it|is) (.+?)(?:'s?)? birthday\b/i.exec(q) ?? /^(.+?)'s? birthday$/i.exec(q); const who = m && bare(m[1]!); return who && !/^(?:whose|next|today|a|anyone|any)/i.test(who) ? ask('person', { q: who, field: 'birthday' }) : asks || /^(?:next |upcoming )?birthdays?$/.test(t) ? ask('birthdays') : null; }
  if ((m = /^(?:what(?:'s| is)|show me|find|get|have you got|do (?:i|we|you) have)?\s*(.+?)(?:'s?)? (?:(?:home |mobile |phone |telephone )?(phone|mobile|number|telephone|e-?mail(?: address)?|address|postcode)(?: number)?)$/i.exec(q)) && !/^(?:my|the|our|water|meter|account|reference|booking)\b/i.test(m[1]!) && (asks || /'s? /.test(q))) return ask('person', { q: bare(m[1]!), field: /mail/i.test(m[2]!) ? 'email' : /address|postcode/i.test(m[2]!) ? 'address' : 'phone' });
  if ((m = /^(?:what(?:'s| is) )?(?:the )?(phone|telephone|mobile|number|e-?mail|address)(?: number| address)? (?:for|of) (.+)$/i.exec(q))) return ask('person', { q: bare(m[2]!), field: /mail/i.test(m[1]!) ? 'email' : /address/i.test(m[1]!) ? 'address' : 'phone' });
  if ((m = /^how old is (.+)$/i.exec(q))) return ask('person', { q: bare(m[1]!), field: 'birthday' }); if ((m = /^what(?:'s| is) ([\p{L}'-]+) (?:doing|up to)$/iu.exec(rest))) return ask('with', { q: bare(m[1]!) });
  if ((m = /^(?:any|what|which) (trips?|rides|holidays?)(?: (?:do (?:i|we) have|have (?:i|we) got|are|is))?(?: (?:coming up|planned|booked|next))*$/i.exec(rest))) return ask('next', { q: m[1]!.replace(/^holidays?$/i, 'trip').replace(/s$/i, '') });
  if ((m = /^(?:how (?:do|can) i (?:contact|reach|get hold of|call|ring|phone)|who is|who's|tell me about|what do (?:i|you|we) know about) (.+)$/i.exec(q)) && !/\b(?:coming|going|invited|next|at|in|on|to)\b/i.test(m[1]!)) return ask('person', { q: bare(m[1]!), field: /contact|reach|hold|call|ring|phone/i.test(q.slice(0, 26)) ? 'phone' : 'what' });
  if ((m = /^where does (.+?) live$/i.exec(q))) return ask('person', { q: bare(m[1]!), field: 'address' });
  /* training */
  const sport = sportOf(t);
  if (/\bhow (?:far|much|many|long|often|hard)\b/.test(t) && (sport || /\b(?:train(?:ed|ing)?|exercised?|climb(?:ed)?|km|kilometres?|miles|load)\b/.test(t)) && past || /\b(?:training|fitness) (?:this |last |next )?(?:week|load|plan)\b|\bhow(?:'s| is) (?:my )?training\b|^my (?:rides|training|runs)\b|\bweek's training\b/.test(t) || /^(?:what(?:'s| is| was)|when was|show(?: me)?) my last (?:ride|run|swim|walk|workout)\b/.test(t))
    return ask('fitness', { ...(sport && !/training/.test(t) ? { sport } : {}), field: /\blast (?:ride|run|swim|walk|workout)\b/.test(t) ? 'last' : /climb/.test(t) ? 'climb' : /\bhow many (?:rides|runs|swims|walks|times|workouts)|often/.test(t) ? 'count' : /\bhow (?:long|many (?:hours|minutes))/.test(t) ? 'minutes' : /\bhow (?:far|many (?:km|kilometres|miles))/.test(t) ? 'distance' : 'what' });
  /* money */
  if (/\b(?:spend|spent|spending|outgoings)\b/.test(t) && asks) { m = /\b(?:on|at) (.+)$/i.exec(rest); return ask('spent', m ? { q: bare(m[1]!) } : {}); }
  if (/\bsubscriptions?\b/.test(t) && (asks || /^(?:my )?subscriptions$/.test(t))) return ask('money', { field: 'subscriptions' });
  if (/\b(?:investments?|portfolio|shares|holdings)\b/.test(t) && (asks || /^my\b/.test(t))) return ask('money', { field: 'investments' });
  if (/\b(?:balance|in the bank|bank account|how much (?:money|cash) (?:do|have) (?:i|we))\b/.test(t) && !/investments/.test(t)) return ask('money', { field: 'balance' });
  if (/\bbills?\b/.test(t) && /\b(?:what|any|which) bills?\b|\bbills\b/.test(t) && (asks || /^(?:my )?bills\b/.test(t)) || /^(?:what |how much )?do (?:i|we) owe\b|^what(?:'s| is) due\b/.test(t)) return ask('money', { field: 'due' });
  if ((m = /^(?:how much (?:is|are|was|does|do i pay for|did i pay for)|what does|what(?:'s| is) the price of) (.+?)(?: cost)?$/i.exec(rest)) && (!/^what does/i.test(rest) || / cost$/i.test(rest))) return ask('cost', { q: about(m[1]!) });
  /* keeping and packing */
  if ((m = /^(?:when (?:does|do|will|is)|has|is|how long (?:is|until)) (.+?) (?:expires?|run(?:s|ning)? out|ends?|expired|up for renewal|valid(?: until)?|need(?:s)? renewing|due for renewal)$/i.exec(rest)) && !/^anything\b/i.test(m[1]!)) return ask('expires', { q: about(m[1]!) });
  if (/^(?:what|anything|is anything|which)\b.*\b(?:expir(?:es|ing|e)|run(?:s|ning)? out|renew)/.test(t)) return ask('expires');
  if ((m = /^(?:what(?:'s| is)(?: left)? on|show(?: me)?|read(?: me)?|what do (?:i|we) need from|what's still on) (?:my |the |our )?(.+?) list$/i.exec(rest)) || (m = /^(?:my |the |our )?((?!is\b|are\b|did\b|have\b).{2,30}) list$/i.exec(rest))) return ask('list', { q: bare(m[1]!), field: /left|still/.test(t) ? 'left' : 'what' });
  if (/^what(?:'s| is)?(?: do (?:i|we)(?: still)? (?:need|have) to| left to| still to)? ?(?:pack|buy)\b|left to (?:pack|buy)\b|still need to (?:pack|buy)\b/.test(t)) return ask('list', { q: /pack/.test(t) ? 'packing' : 'shopping', field: 'left' });
  if ((m = /^(?:is|are|have (?:i|we) (?:got|packed)|did (?:i|we) pack|do we have) (.+?)(?: (?:on|in) (?:my |the |our )?(.+?) list| packed)?$/i.exec(rest)) && (m[2] || /pack/i.test(rest))) return ask('list', { q: m[2] ? bare(m[2]) : 'packing', field: 'left', sport: bare(m[1]!) });
  /* travel */
  if (/\b(?:flight|fly|flying|train to|booking reference|check in|hotel|staying|boarding)\b/.test(t) && asks) return ask('travel', { q: keywords(rest).filter((x) => !/^(?:time|booking|reference|flight|flights|fly|flying|train|check|hotel|staying|boarding|stay|next|leave|leaving)$/.test(x)).join(' ') || undefined, field: /reference/.test(t) ? 'reference' : /hotel|stay/.test(t) ? 'stay' : 'when' });
  /* mail, plans and why */
  if (/\b(?:unread|new) (?:e-?mails?|mail|messages)\b|\b(?:any|have i got) (?:e-?mails?|mail)\b/.test(t) || (m = /\b(?:e-?mails?|mail|messages?|letters?) from (.+)$/i.exec(rest)) || (m = /^(?:did|has) (.+?) (?:e-?mail(?:ed)?|write|written|repl(?:y|ied)|message[d]?)\b/i.exec(rest))) return ask('mail', m ? { q: bare(m[1]!) } : {});
  if (/^(?:what(?:'s| is)|anything|any(?: plans)?|show(?: me)?(?: the)? plans?) (?:waiting|suggest|to approve)/.test(t) || /\b(?:waiting for me|to approve|suggestions)\b/.test(t)) return ask('waiting');
  if ((m = /^why (?:is|was|did|has|are|does) (.+?)(?: (?:moved?|on|at|there|here|changed?|been moved|gone|move to|in my day))*$/i.exec(rest)) && !/^(?:the sky|it|there|this|that|life|people)\b/i.test(m[1]!)) return ask('why', { q: about(m[1]!) });
  /* one thing, and one thing about it */
  if ((m = /^(?:when(?:'s| is| are| was| does| do| did)|what time(?:'s| is| does| do)|what (?:day|date) is) (.+?)(?: (?:start|begin|finish|end|happen|go|open|on))?$/i.exec(rest))) return ask('thing', { q: about(m[1]!), field: 'when' });
  if ((m = /^(?:where(?:'s| is| are| was)) (.+)$/i.exec(rest))) return ask('thing', { q: about(m[1]!), field: 'where' });
  if ((m = /^(?:who(?:'s| is| are|'s all)(?: (?:coming|going|invited|at|in))+(?: (?:to|for|on|at))?|who(?:'s| is) at) (.+)$/i.exec(rest)) || (m = /^who did i invite to (.+)$/i.exec(rest))) return ask('thing', { q: about(m[1]!), field: 'who' });
  if ((m = /^how long (?:is|does|will|was) (.+?)(?: (?:take|last|be))?$/i.exec(rest))) return ask('thing', { q: about(m[1]!), field: 'long' });
  if ((m = /^(?:tell me about|what(?:'s| is) happening (?:at|with)|details (?:of|for)) (.+)$/i.exec(rest))) return ask('thing', { q: about(m[1]!), field: 'what' });
  if ((m = /^(?:is|are|do i have|have i got|am i going to|do we have) (.+)$/i.exec(rest)) && w.day) return ask('thing', { q: about(m[1]!.replace(/^(?:there|a|an|any)\s+/i, '')), field: 'when' });
  return low && asks && (m = /^what(?:'s| is) (?:the |my |our )(\S+(?: \S+){0,3})$/i.exec(rest)) ? ask('thing', { q: bare(m[1]!), field: 'what' }) : null;
}

/** What it means. `was`: the question before, so that "and on Sunday?" has something to be about. */
export function understand(raw: string, c: Clock, o: { was?: Intent; hive?: Helpers | null } = {}): Intent {
  const said = plain(raw), led = lead(said) || said, text = new RegExp(`^(?:${STARTS})\\b`, 'i').test(led) ? led.replace(/\s*\?+$/, '') : led, t = text.toLowerCase().replace(/[.?!\s]+$/, ''); let m: RegExpExecArray | null;
  if (!text) return { kind: 'find', q: '', question: false };
  /* what was removed, once it's been said what that is: "put them back" */
  if (o.was?.kind === 'ask' && o.was.about === 'removed' && (m = new RegExp(`^(?:(?:put|bring|get|have|can i have|can i get|i want) (?:(${SAME}) back|back (${SAME}))|${VERB} (${SAME}))$`, 'i').exec(t))) { const { q = '', said: name, by, when, field } = o.was, one = /^(?:it|that|this)$/i.test(m[1] ?? m[2] ?? m[3]!); return { kind: 'plan', parts: [{ do: 'restore', text, meant: { q, when, ...(by ? { by } : {}), ...(name ? { said: name } : {}) }, ...(field === 'last' ? { last: 1 } : one ? {} : { all: true }) }] }; }
  EXACT.lastIndex = 0; if (EXACT.test(text)) { const plan = planOf(text, c); if (plan) return plan; }
  if (new RegExp(`^(?:${VERB}|bring|get) (?:it|that)(?: back)?$`).test(t)) return { kind: 'undo' }; if (/^empty (?:the |my )?(?:bin|trash)$/.test(t)) return place('bin')!;
  if (/^(?:undo|undo (?:that|it|all|everything|the last (?:one|thing|change))|put (?:it|that|them|those|everything) back|put back (?:it|that|them|those)|take (?:it|that) back)$/.test(t)) return { kind: 'undo' };
  if (/^(?:(?:start )?(?:a )?new (?:conversation|chat)|start (?:again|over|afresh)|clear(?: this)?)$/.test(t)) return { kind: 'fresh' }; if (/^(?:yes|yep|yeah|ok|okay|do it|go ahead|go for it|approve(?: (?:it|all|them))?|sounds good|perfect)$/.test(t)) return { kind: 'yes' }; if (/^(?:no|nope|never mind|not now|no thanks|forget it|don't|dismiss(?: it)?)$/.test(t)) return { kind: 'no' };
  if (/^(?:help|what can (?:you|i) (?:do|ask|say)(?: here)?|how does this work|how do you work|what are you|hi|hello|hey|good (?:morning|afternoon|evening))$/.test(t)) return { kind: 'help' }; if (/^(?:thanks|thank you|cheers|ta)\b.{0,12}$/.test(t)) return { kind: 'thanks' };
  if (/^(?:what do you (?:remember|know)(?: about me)?|what have i told you|what's in your memory|show me what you remember)$/.test(t)) return { kind: 'memory' };
  if ((m = /^forget (?:that |about |what i (?:said|told you) about )?(.+)$/i.exec(text)) && !/^(?:it|that)$/i.test(m[1]!)) return { kind: 'forget', q: /^(?:everything|all|all of it|everything about me)$/i.test(m[1]!) ? '' : m[1]!.replace(/[.\s]+$/, '') };
  if ((m = /^(?:remember|bear in mind|keep in mind)(?: that|:) (.+)$/is.exec(text) ?? /^remember (?!to\b|me\b|when\b)((?:my|i|we|our|that)\b.+)$/is.exec(text))) return { kind: 'remember', fact: curly(cap(m[1]!.trim().replace(/[.\s]+$/, ''))).slice(0, 280) };
  const sum = sumOf(t) ?? o.hive?.sum(text); if (sum) return { kind: 'sum', say: sum };
  /* going somewhere */
  if ((m = /^(?:open|go to|take me to|launch|switch to|go back to|show(?: me)?|list)\s+(.+)$/i.exec(text)) && !(/^(?:show|list)/i.test(text) && askOf(text, c))) { const p = place(m[1]!.replace(/[?.!]+$/, '')); if (p) return p; if (/^(?:open|go to|take me to|launch)/i.test(text)) return { kind: 'open', q: bare(m[1]!) }; }
  if ((m = /^(?:message|text|chat (?:to|with)|open (?:a )?chat with|dm) ([\p{L}'’-]+(?: [\p{L}'’-]+)?)$/iu.exec(text))) return { kind: 'open', q: bare(m[1]!) };
  if ((m = /^what(?:'s| is) in (?:the |my )?(.+?) folder\??$/i.exec(text))) return { kind: 'open', q: bare(m[1]!) };
  if (/^(?:mail|email|inbox|settings|library|people|money|fitness|astra|memory|conversations|connections|calendar|diary|notes|lists|files|trips|bin|trash)$/.test(t)) return place(t)!;
  if (/^(?:dark mode|light mode|change (?:the )?theme|sign out|log out|notifications|turn (?:on|off) notifications)$/.test(t)) return { kind: 'go', href: '/settings', label: 'Settings' };
  if ((m = /^(?:new|create|make|start|add|write)(?: a| an)?(?: new)? ([\w-]+)$/i.exec(text))) { const k = KINDS.find(([re]) => re.test(m![1]!.toLowerCase())); if (k) return { kind: 'go', href: `/new/${k[1]}`, label: `New ${m[1]!.toLowerCase()}` }; }
  if (/^(?:new|write|compose|start)(?: an?)?(?: new)? (?:e-?mail|message|mail)$/.test(t) || t === 'compose') return { kind: 'go', href: '/mail/new', label: 'New message' };
  if ((m = /^pay\s+(.+)$/i.exec(text))) { const w = readWhen(m[1]!, c); return { kind: 'pay', q: bare(w.rest) }; }
  /* "and on Sunday?" */
  if (o.was?.kind === 'ask' && o.was.about === 'removed' && (m = /^(?:and|what about|how about|and what about)\s+(.+?)\??$/i.exec(text))) { const w = whenGone(m[1]!, c), left = bare(w.rest), { said: _, ...was } = o.was; if (w.wrong) return { kind: 'wrong', say: w.wrong }; if (!left && w.day) return { ...was, when: w }; const when = w.day ? w : was.when; if (new RegExp(`^(?:${THINGS})$`, 'i').test(left)) return { ...was, q: left, field: 'what', when }; if (left && left.split(' ').length < 5) return /^\p{Lu}[\p{L}'-]*$/u.test(left) && !was.q ? { ...was, by: left, when } : { kind: 'ask', about: 'removed', field: 'where', q: left, when: w }; }
  if (o.was?.kind === 'ask' && (m = /^(?:and|what about|how about|and what about)\s+(.+?)\??$/i.exec(text))) { const w = readWhen(m[1]!, c, { asks: true }); if (w.wrong) return { kind: 'wrong', say: w.wrong }; const left = bare(w.rest.replace(/^(?:in|for|on|at|with)\s+/i, '')); if (w.day && !left) return { ...o.was, when: w }; if (left && left.split(' ').length < 5 && (o.was.q !== undefined || ['weather', 'day'].includes(o.was.about))) return { ...o.was, q: left, ...(o.was.about === 'day' ? { about: 'with' as const } : {}), when: w.day ? w : o.was.when }; }
  if ((m = /^(?:find|search(?: for)?|look for|look up)\s+(.+)$/i.exec(text)) && !/\b(?:a |some )?(?:free )?time\b/i.test(m[1]!)) return goneOf(`find ${m[1]!.replace(/^out /i, '')}`, c) ?? { kind: 'find', q: bare(m[1]!), question: false };
  const asks = QUESTION.test(text), back = asks ? restoreOf(text, c) : null; if (back) return { kind: 'plan', parts: [back] }; const first = asks ? askOf(text, c) : null; if (first) return first.when.wrong ? { kind: 'wrong', say: first.when.wrong } : first;
  const plan = asks && !/^(?:list|have)\b/i.test(text) ? null : planOf(text, c); if (plan) return plan;
  const second = asks ? null : askOf(text, c); if (second) return second.when.wrong ? { kind: 'wrong', say: second.when.wrong } : second;
  const fact = o.hive?.remembers(text); if (fact) return { kind: 'remember', fact: curly(cap(fact)) };
  return { kind: 'find', q: text.replace(/[?.!]+$/, ''), question: asks };
}
/** "15% of 80", "42.10 split 3 ways". Two numbers and a sign are Hive's own sums. */
function sumOf(t: string): string | null {
  const x = t.replace(/^(?:what(?:'s| is)|how much is|work out)\s+/, ''); let m = /^(\d+(?:\.\d+)?)\s?(?:%|percent|per cent) of ([£$€]?)(\d+(?:,\d{3})*(?:\.\d+)?)$/.exec(x); const n = (s: string) => Number(s.replaceAll(',', '')), show = (v: number, sign: string) => sign ? `${sign}${v.toFixed(2).replace(/\.00$/, '')}` : String(Number(v.toPrecision(12)));
  if (m) return `${m[1]}% of ${m[2]}${m[3]} is ${show(n(m[1]!) * n(m[3]!) / 100, m[2]!)}.`; m = /^([£$€]?)(\d+(?:,\d{3})*(?:\.\d+)?) (?:split|divided|shared) (?:between |by |among )?(\d+|two|three|four|five|six)(?: ways| people| of us)?$/.exec(x); const k = m && ({ two: 2, three: 3, four: 4, five: 5, six: 6 }[m[3]!] ?? Number(m[3])); return m && k ? `${m[1]}${m[2]} split ${k} ways is ${show(n(m[2]!) / k, m[1]!)} each.` : null;
}
