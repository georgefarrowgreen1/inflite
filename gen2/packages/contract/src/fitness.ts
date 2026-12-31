// Fitness's part of the contract: its shapes, and its routes, which routes.ts takes in one line. What's done and what's
// planned are ordinary `activity` items, in the Day and in search as any item is; here is what they're too small to say.
import { z } from 'zod';
import { Day, Id, Instant, Item, RouteBy, SpaceId, data } from './items.ts';
import { route } from './route.ts';

const O = z.object, S = z.string, none = O({ ok: z.literal(true) }), idP = O({ id: Id }), page = { cursor: S().max(200).optional(), limit: z.coerce.number().int().min(1).max(100).default(40) };
const flag = z.enum(['0', '1']).transform((v) => v === '1'), HHMM = /^([01]\d|2[0-3]):[0-5]\d$/, YEAR = z.coerce.number().int().min(1970).max(2200);

/* ---- shapes ---- */
export const Sport = data.activity.shape.sport;
export type Sport = z.infer<typeof Sport>;
/** How an activity's load was found, best first. */
export const How = z.enum(['power', 'heart', 'pace', 'given', 'time']);
export type How = z.infer<typeof How>;
/** `from` and `to` are shares of threshold: 0.95 is 95%. One without `secs` or `metres` is a minute. */
export const WorkoutStep = O({ kind: z.enum(['warmup', 'work', 'steady', 'rest', 'cooldown', 'free']), secs: z.int().min(1).max(86400).optional(), metres: z.number().min(1).max(1e6).optional(),
  from: z.number().min(0).max(5), to: z.number().min(0).max(5).optional(), cad: z.tuple([z.int().min(20).max(250), z.int().min(20).max(250)]).optional(), name: S().max(40).optional(), note: S().max(100).optional() });
export type WorkoutStep = z.infer<typeof WorkoutStep>;
export const Workout = O({ id: S().min(1).max(80), sport: Sport, kind: S().max(30), name: S().max(60), about: S().max(500), steps: z.array(z.union([WorkoutStep, O({ repeat: z.int().min(1).max(100), steps: z.array(WorkoutStep).max(300) })])).max(300) });
export type Workout = z.infer<typeof Workout>;
export const Measured = O({ minutes: z.int(), load: z.int(), intensity: z.number(), hard: z.boolean() });
export type Measured = z.infer<typeof Measured>;
/** One from the library, or one of their own. */
export const KeptWorkout = Workout.extend({ is: Measured, mine: z.boolean() });

/** The numbers sums are done with: watts, beats a minute, kilos, centimetres, and seconds for a kilometre's run and 100 metres' swim. */
export const NumberName = z.enum(['ftp', 'heart', 'max', 'rest', 'weight', 'height', 'run', 'swim']);
export type NumberName = z.infer<typeof NumberName>;
const HowKnown = z.enum(['you', 'seen', 'older']), known = O({ value: z.number(), since: Day, how: HowKnown }).optional();
/** Each as it stands today. One that isn't known isn't there. */
export const Numbers = O({ ftp: known.describe('watts they could hold for an hour'), heart: known.describe('heart rate at threshold'), max: known.describe('highest heart rate'), rest: known.describe('resting heart rate'), weight: known.describe('kilos'), height: known.describe('centimetres'), run: known.describe('threshold pace, seconds a kilometre'), swim: known.describe('threshold pace, seconds for 100 metres') });
export type Numbers = z.infer<typeof Numbers>;
export const NumberEntry = O({ what: NumberName, day: Day, value: z.number(), how: HowKnown });
export type NumberEntry = z.infer<typeof NumberEntry>;
/** Where each zone begins, lowest first. */
export const Zones = O({ power: z.array(z.int()).nullable(), heart: z.array(z.int()).nullable(), run: z.array(z.int()).nullable().describe('seconds a kilometre') });
export type Zones = z.infer<typeof Zones>;

export const FitSettings = O({
  days: z.array(z.int().min(0).max(480)).length(7).describe('minutes you have, Monday first'), at: z.array(S().regex(HHMM).nullable()).length(7).describe('when you’d like to start, or any time'),
  run: z.boolean(), swim: z.boolean(), aim: z.enum(['balanced', 'endurance', 'threshold', 'topend']), mode: z.enum(['build', 'hold']), level: z.enum(['none', 'some', 'regular', 'lots']),
  plan: z.union([O({ is: z.literal('rhythm'), since: Day }), O({ is: z.literal('programme'), id: z.enum(['sportive', 'ftp', 'base', '10k', 'tri']), from: Day }), O({ is: z.literal('none') })]),
  nights: z.enum(['auto', 'garmin', 'apple-health', 'you']), strava: z.boolean().describe('send what’s recorded or added here to Strava'), stravaNotes: z.boolean().describe('with what they wrote about it'),
  remind: S().regex(HHMM).nullable().describe('when to say what today’s session is; no other notice has a setting here'), examples: z.boolean(), maps: z.enum(['now', 'ask']), ask: z.boolean().describe('ask how they feel') });
export type FitSettings = z.infer<typeof FitSettings>;

export const Form = O({ fitness: z.int(), fatigue: z.int(), form: z.int(), on: Day, before: z.int().describe('fitness four weeks earlier'), said: z.int(), of: z.int().describe('how many of the last six weeks’ activities say their load'), guessed: z.int().default(0).describe('how many had only their time to go by') });
export type Form = z.infer<typeof Form>;

/** An activity's figures, under the names the sums have always used, so that they take it as it is. Seconds, metres, watts, beats a minute, metres a second. */
export const Sum = O({ kind: z.enum(['power', 'hr', 'pace']).optional().describe('what its training stress was found from'),
  secs: z.number(), moving: z.number(), dist: z.number(), ascent: z.number(), ftp: z.number(), lthr: z.number(), runPace: z.number(), css: z.number(), avgPwr: z.number(), maxPwr: z.number(), kj: z.number(), np: z.number(), iF: z.number(), tss: z.number(), avgHr: z.number(), maxHr: z.number(), avgCad: z.number(), maxSpd: z.number(), avgSpd: z.number(), kcal: z.number(),
  drift: z.number().describe('heart rate against power, second half on first, in %'), late20: z.number().describe('the best 20 minutes after two hours'), xv: z.number(), efforts: z.number(), held: z.number(), effortPct: z.number(), effFtp: z.number(), effFam: z.number(), faded: z.number(),
  curve: z.record(S(), z.number()).describe('best watts, by seconds'), fast: z.record(S(), z.number()).describe('best seconds, by metres'), zones: z.array(z.number()).max(7).describe('seconds in each power zone'), hrZones: z.array(z.number()).max(7), route: z.array(z.number()).max(96).describe('its outline: across, down, in a box of 100'),
  by: O({ ftp: z.number(), heart: z.number(), max: z.number(), run: z.number(), swim: z.number() }).partial().describe('the numbers it was worked out with'), garmin: z.number().describe('Garmin’s own load, only ever shown'), felt: z.literal(true).describe('its load is from how hard they said it was'), astra: O({ course: S().max(80), ridden: z.number().nullable() }).describe('which of Astra’s roads, and how many metres of it') }).partial();
export type Sum = z.infer<typeof Sum>;
export const Lap = O({ at: z.number().describe('seconds from the start'), secs: z.number(), metres: z.number().optional(), avgPwr: z.number().optional(), np: z.number().optional(), avgHr: z.number().optional(), avgCad: z.number().optional(), ascent: z.number().optional(), kind: S().max(30).optional() });
export type Lap = z.infer<typeof Lap>;
/** What was ridden or run, beside what was asked: stretch by stretch. */
export const Review = O({ metric: z.enum(['power', 'pace']).nullable(), alignment: z.enum(['elapsed', 'moving', 'distance', 'mixed']).nullable(), plannedSeconds: z.number().nullable(), recordedSeconds: z.number().nullable(), reason: S().nullable().describe('why it couldn’t be looked at'),
  intervals: z.array(O({ index: z.int(), name: S().nullable(), kind: S(), rep: z.unknown().optional(), plannedSeconds: z.number().nullable(), plannedMetres: z.number().nullable(), start: z.number().nullable(), end: z.number().nullable(), recordedSeconds: z.number().nullable(), actual: z.number().nullable(), measuredSeconds: z.number().nullable(), target: z.looseObject({ average: z.number() }).nullable(), status: z.enum(['no-data', 'not-recorded', 'partial', 'untargeted', 'below-target', 'above-target', 'on-target']) })) });
export type Review = z.infer<typeof Review>;

export const SessionState = z.enum(['planned', 'done', 'reduced', 'skipped', 'missed']);
export type SessionState = z.infer<typeof SessionState>;
export const Went = O({ completion: z.enum(['completed', 'reduced', 'skipped']), reason: z.enum(['none', 'fatigue', 'traffic', 'time', 'equipment', 'other']), effort: z.int().min(0).max(10), marks: z.array(O({ from: z.int(), to: z.int(), step: z.int() })).max(60).optional().describe('stretches matched to steps by hand') });
export type Went = z.infer<typeof Went>;
const goal = { kind: z.enum(['ftp', 'kilo', 'distance', 'time', 'count', 'climb']), sport: Sport.optional(), value: z.number().min(0).max(1e9), per: z.enum(['week', 'month', 'year']).optional(), by: Day.optional() };
/** How much a race matters: the one it’s all for, one on the way, or one for the fun of it. */
export const Matters = z.enum(['main', 'some', 'fun']);
export type Matters = z.infer<typeof Matters>;
const RaceKind = z.enum(['sportive', 'race', 'tt', 'run', 'tri', 'other']);
/** Something about someone's training that a plan would change. The session a `went` is about is the step's `target`, and so is the goal or the race that's changed or let go. */
export const Training = z.discriminatedUnion('what', [
  O({ what: z.literal('session'), day: Day, starts: Instant.optional().describe('left out: the time they usually start'), workout: z.union([S().min(1).max(80).describe('one that’s kept, by its id'), Workout]) }).describe('a session of its own. It takes the place of one of that sport that’s still to do that day'),
  O({ what: z.literal('went'), completion: Went.shape.completion, reason: Went.shape.reason, effort: Went.shape.effort }).describe('how a session went'),
  O({ what: z.literal('number'), name: NumberName, value: z.number().min(0).max(2000), day: Day }).describe('a number, from a day on'),
  O({ what: z.literal('settings'), days: FitSettings.shape.days.optional(), aim: FitSettings.shape.aim.optional(), level: FitSettings.shape.level.optional() }).describe('what their plan goes by'),
  O({ what: z.literal('goal'), ...goal }).describe('something to work towards. With a `target`, that goal is changed to this'),
  O({ what: z.literal('race'), name: S().trim().min(1).max(80), kind: RaceKind, day: Day, matters: Matters.optional().describe('needed for a new one'), starts: Instant.optional(), time: z.int().min(60).max(864000).optional().describe('how long they’d like it to take, in seconds') }).describe('a race to come. With a `target`, that race is changed to this'),
  O({ what: z.literal('let-go'), of: z.enum(['goal', 'race']) }).describe('takes the `target` away'),
]);
export type Training = z.infer<typeof Training>;
export const Session = O({ id: Id, version: z.int(), day: Day, starts: Instant.nullable(), sport: Sport, workout: Workout, is: Measured, why: S().describe('why the plan chose it. Always empty for an app that was given only some of their spaces: they can see it in InFlite'), eased: O({ was: S(), say: S() }).nullable(), held: z.boolean().describe('moved or chosen by hand: the plan leaves it where it is'), by: z.enum(['plan', 'you', 'rule']), state: SessionState, activity: Id.nullable(), went: Went.nullable(), revision: z.int(), light: z.literal(true).optional().describe('past the plan’s first week, and likely to change') });
export type Session = z.infer<typeof Session>;

export const FitBrief = O({ id: Id, title: S(), sport: Sport, starts: Instant, day: Day, minutes: z.int(), distance: z.number().optional(), climb: z.number().optional(), load: z.int(), how: How, indoor: z.boolean(),
  power: z.int().optional(), heart: z.int().optional(), effort: z.int().optional(), gear: Id.optional(), shape: S().optional(), from: z.array(S()).describe('where it came from, in words'), records: z.array(S()).default([]), recorded: z.boolean().describe('there’s a recording of it') });
export type FitBrief = z.infer<typeof FitBrief>;
export const FitActivity = FitBrief.extend({ version: z.int(), notes: S().optional(), device: S().optional(), line: S().optional().describe('where it went; never given to a key or an app'), sums: Sum, laps: z.array(Lap), sources: z.array(O({ source: S(), ref: S(), said: S(), page: S().optional(), used: z.boolean() })),
  session: O({ id: Id, name: S(), state: SessionState, went: Went.nullable(), revision: z.int(), review: Review.nullable() }).nullable(), shares: z.array(O({ space: SpaceId, name: S(), kudos: z.int(), words: z.int().describe('how many comments'), said: S().describe('what you wrote with it'), drawn: z.boolean().describe('its outline’s shown too') })), sent: O({ to: S(), state: S(), say: S() }).nullable(), alone: z.boolean().describe('may only be seen by you: it’s known only from Strava'),
  same: z.array(O({ id: Id, title: S(), day: Day, minutes: z.int(), power: z.int().optional(), heart: z.int().optional(), route: z.boolean() })).max(20).describe('ones like it, to compare'), places: z.array(O({ kind: S(), at: z.number(), value: z.number(), rank: z.int() })).describe('where its bests stand among all of theirs') });
export type FitActivity = z.infer<typeof FitActivity>;

export const Night = O({ day: Day, source: S().max(40), hrv: z.number().optional(), low: z.number().optional(), high: z.number().optional(), rest: z.int().optional(), minutes: z.int().optional(), score: z.int().optional(), asleep: z.int().optional().describe('how fast your heart beat as you slept, a minute') });
export type Night = z.infer<typeof Night>;
const beat = z.number().min(20).max(260), quarter = z.tuple([z.int().min(0).max(95), z.int().min(1).max(100_000), beat, beat, beat]), took = z.tuple([z.int().min(0).max(1439), z.number().min(1).max(400)]);
/** A day of a heart, by their own clocks. */
export const HeartDay = O({ day: Day, beats: z.array(quarter).max(96).describe('for each quarter of an hour there are readings in: which one, how many, the lowest, their mean and the highest'), hrv: z.array(took).max(1440).describe('its variability whenever it was taken: the minute of the day, and milliseconds') });
export type HeartDay = z.infer<typeof HeartDay>;
const feel = z.int().min(0).max(2);
/** 0 bad, 1 so-so, 2 good. */
export const Check = O({ sleep: feel, legs: feel, mood: feel });
export type Check = z.infer<typeof Check>;
export const Goal = O({ id: Id, ...goal, now: z.number(), share: z.number(), say: S(), expect: Day.nullable(), reached: Day.nullable() });
export type Goal = z.infer<typeof Goal>;
const race = { name: S().trim().min(1).max(80), kind: RaceKind, day: Day, matters: Matters.optional().describe('left out, it’s one the plan builds to if it’s the next ride, and only its own day if not'), starts: Instant.optional(), target: z.int().min(0).optional().describe('seconds'), route: Id.optional(), bike: Id.optional(), plan: z.unknown().optional().describe('its pacing, kept as it’s given: 256 KB at most'), result: O({ seconds: z.int().min(0), activity: Id.optional() }).optional() };
export const Race = O({ id: Id, revision: z.int(), item: Id.nullable().describe('its day in the diary'), ...race });
export type Race = z.infer<typeof Race>;
/** A stretch that isn’t like the rest. Without `to`, it isn’t over. */
const stretch = { kind: z.enum(['away', 'busy', 'ill', 'hurt']), from: Day, to: Day.optional().describe('its last day'), asks: Day.optional().describe('ill or hurt: the day they’re next asked how it is. It isn’t over until they say so'), name: S().trim().min(1).max(60).optional().describe('where they are, or what hurts'), sports: z.array(Sport).max(8).optional().describe('which it stops. Left out, all of them'), worse: z.literal(true).optional().describe('ill with more than a cold, or hurt enough to change how they move'), share: z.number().min(0).max(1).optional().describe('how much of their usual time they still have, away or busy') };
export const Stretch = O({ id: Id, revision: z.int(), ...stretch });
export type Stretch = z.infer<typeof Stretch>;
const Phase = z.enum(['base', 'build', 'race', 'taper', 'easier']);
export const SeasonWeek = O({ from: Day, phase: Phase, nth: z.int().describe('which week of building this is, 1 to 3; 0 in an easier one'), load: z.int(), minutes: z.int(), fitness: z.int().describe('as it ends'), low: z.int(), high: z.int(), fatigue: z.int().optional().describe('as it ends, if the plan’s ridden') });
export type SeasonWeek = z.infer<typeof SeasonWeek>;
/** One that's only being tried has no id of its own yet. */
const Tried = z.union([Id, z.literal('new')]);
export const SeasonRace = O({ id: Tried, name: S(), day: Day, kind: RaceKind, matters: Matters, days: z.int().describe('until it; less than nought once it’s been'), fitness: z.int().describe('that morning'), low: z.int(), high: z.int(), form: z.int(), taper: z.int().describe('days of doing less before it'), state: z.enum(['been', 'week', 'taper', 'building', 'far']), wants: z.enum(['time', 'longer']).nullable() });
export type SeasonRace = z.infer<typeof SeasonRace>;
/** The year: what’s been, and where it’s going. */
export const Season = O({ today: Day, from: Day, to: Day, fitness: z.int().describe('this morning'), guessed: z.boolean().describe('too little is known, so it’s from the level they gave'), past: z.array(O({ from: Day, load: z.int(), minutes: z.int(), fitness: z.int(), phase: Phase.optional().describe('what the plan had it down as') })).describe('each whole week that’s been'), weeks: z.array(SeasonWeek), races: z.array(SeasonRace), breaks: z.array(Stretch.extend({ id: Tried })), title: S(), say: S(), hours: z.int().describe('minutes a week, in the weeks before the next race, or the next twelve') });
export type Season = z.infer<typeof Season>;
const gear = { kind: z.enum(['bike', 'shoes', 'other']), name: S().trim().min(1).max(60), weight: z.number().min(0).max(200).optional().describe('kilos'), cda: z.number().min(0.12).max(0.9).optional(), crr: z.number().min(0.001).max(0.05).optional() };
const look = O({ id: S().max(40), name: S().max(60), every: z.number().min(0).describe('metres'), done: z.number().default(0).describe('its distance when last seen to') });
export const Gear = O({ id: Id, ...gear, usual: z.array(Sport), began: z.number().describe('metres it had done before it was added'), look: z.array(look), retired: Day.nullable(), distance: z.number(), count: z.int(), last: Day.nullable(), due: z.array(S()).describe('what wants looking at now') });
export type Gear = z.infer<typeof Gear>;
const kudos = O({ count: z.int(), mine: z.boolean(), names: z.array(S()) });
/** An activity as a space sees it: never when it began, where, a heart rate, power or a file. */
export const Shared = O({ id: Id, space: SpaceId, by: O({ account: Id, name: S() }), name: S(), sport: Sport, day: Day, minutes: z.int(), distance: z.number().optional(), climb: z.number().optional(), indoor: z.boolean(), shape: S().optional(), words: S(), kudos, comments: z.int(), mine: z.boolean(), at: Instant });
export type Shared = z.infer<typeof Shared>;
/** 1.0's year in review, typed. */
export const YearReview = O({ year: z.int(), count: z.int(), rides: z.int(), dist: z.number(), secs: z.number(), ascent: z.number(), tss: z.number(), days: z.int(), months: z.array(z.number()).length(12).describe('seconds in each'), longest: O({ id: Id.optional(), name: S(), start: Instant, secs: z.number(), dist: z.number() }).nullable(), bigWeek: O({ from: Day, secs: z.number() }).nullable(), best20: O({ value: z.number(), id: Id.optional(), day: Day.optional() }).nullable(), peak: O({ value: z.number(), day: Day }).nullable().describe('the fittest they were') });
export type YearReview = z.infer<typeof YearReview>;

/** The one format for samples. `t`, `lat`, `lon`, `alt` and `dist` are each the first value and then differences; a gap is null. (Here so that a connector can make one without the sums; Astra reads the same.) */
const run = z.array(z.int().nullable());
export const Streams = O({ v: z.literal(1), start: Instant, n: z.int().min(0), t: z.array(z.int()), lat: run.optional().describe('millionths of a degree'), lon: run.optional(), alt: run.optional().describe('tenths of a metre'), dist: run.optional().describe('metres'), power: run.optional(), heart: run.optional(), cadence: run.optional(), speed: run.optional().describe('centimetres a second'), temp: run.optional().describe('tenths of a degree') });
export type Streams = z.infer<typeof Streams>;
export const STREAMS = 'application/vnd.inflite.streams';
/** What a service's list says of an activity that its item has no room for: enough for a fair load until its recording comes. */
export const Detail = O({ seconds: z.number(), moving: z.number(), np: z.number(), tss: z.number(), garmin: z.number(), maxPower: z.number(), maxHeart: z.number(), cadence: z.number(), kcal: z.number(), device: S().max(200), trusted: z.boolean().describe('its power came from a power meter') }).partial();
export type Detail = z.infer<typeof Detail>;
/** What a recording can be. */
export const Recording = z.enum(['fit', 'gpx', 'tcx', 'zip', 'streams']);
export type Recording = z.infer<typeof Recording>;

/* ---- answers more than one route gives ---- */
const Fact = O({ what: z.enum(['sleep', 'hrv', 'rest', 'week']), now: z.number(), low: z.number(), high: z.number(), ok: z.boolean() }), best = O({ from: Instant, to: Instant, say: S() }).nullable(), Ready = O({ score: z.int(), word: S(), say: S(), parts: z.array(O({ what: z.enum(['sleep', 'body', 'legs']), got: z.int(), of: z.int(), say: S() })).length(3).optional().describe('what the score’s made of: `got` of each adds up to it, and `of` to 100. Left out where one of the three isn’t known, or is past its end') }).nullable(), suggest = O({ what: NumberName, value: z.number(), say: S() }).nullable();
const Fitness = O({ home: z.enum(['here', 'moving', 'older']).describe('where your training is. Unless it’s here, it’s in the older InFlite, and the rest of this is empty for that reason'), note: S().optional().describe('why this is empty, when your training isn’t here'), settings: FitSettings, version: z.int(), numbers: Numbers, zones: Zones, form: Form.nullable(),
  today: O({ day: Day, session: Session.nullable(), done: z.array(Id), night: Night.nullable(), check: Check.nullable(), ready: Ready, best, why: z.array(Fact).default([]).describe('what it goes by, beside what’s usual for them'), off: Stretch.nullable().default(null).describe('what they’re in the middle of: ill, hurt, away or busy') }), goals: z.array(Goal), next: Session.nullable(), race: O({ id: Id, name: S(), day: Day, days: z.int() }).nullable(),
  stopped: z.array(O({ connection: S(), name: S() })).describe('connections that have stopped'), waiting: z.int().describe('recordings still to read'), pace: O({ road: z.number(), offroad: z.number() }).partial().describe('km/h, the middle of the last 90 days’ outdoor rides over 10 km'),
  suggest, count: z.int(), first: Day.nullable(), room: O({ used: z.number(), limit: z.number() }).describe('bytes of recordings') });
export type Fitness = z.infer<typeof Fitness>;
const KnownNumbers = O({ entries: z.array(NumberEntry), zones: Zones, suggest });
const Total = O({ count: z.int(), minutes: z.int(), distance: z.int().describe('metres'), climb: z.int().describe('metres') });
const Load = O({ day: Day, load: z.number(), fitness: z.number(), fatigue: z.number(), form: z.number() }), Curve = z.array(O({ at: z.int(), value: z.number(), id: Id, day: Day }));
/** A day they ask about, which sums are then done from: years that nobody trains in would run off the end of what a date can say. */
const Asked = Day.refine((d) => d >= '1900-01-01' && d < '9900-01-01', 'That day is too far away.'), spanned = { from: Asked, to: Asked }, by = { rides: 'rides:read', save: 'rides:write' } as const, core = { service: 'core', access: 'member' } as const;
const outing = O({ id: SpaceId, item: Id }), Said = O({ words: z.array(O({ id: Id, account: Id, who: S(), mine: z.boolean(), text: S(), at: Instant })) });

export const fitnessRoutes = {
  'fitness.get': route({ method: 'GET', path: '/v2/fitness', ...core, scope: by.rides, tool: 'read_fitness', summary: 'Your training today: how you are, what’s planned, and your numbers. If `home` isn’t `here`, your training is in the older InFlite and this is empty for that reason, not because nothing’s been done: read_training_week has it', query: O({ look: z.literal('1').optional().describe('only look: Fitness isn’t opened by this for someone who’s never opened it') }), output: Fitness }),
  'fitness.routes': route({ method: 'GET', path: '/v2/fitness/routes', ...core, scope: by.rides, tool: 'list_routes', summary: 'Routes to ride: the ones kept in InFlite, newest first, and Astra’s roads for riding indoors. How long each is and how much it climbs, and never where it goes', query: O({ q: S().max(100).optional().describe('only those with this in their name, or in a place they go through') }),
    output: O({ kept: z.array(O({ id: Id, title: S(), distance: z.number().nullable().describe('metres'), climb: z.number().nullable().describe('metres'), by: RouteBy.optional(), through: z.array(S()).describe('places it goes through that have a name'), open: z.url().optional().describe('its page, which has a GPX file of it') })), more: z.int().describe('how many more there are: ask with `q`'),
      astra: z.array(O({ id: S(), title: S(), like: S(), distance: z.number(), climb: z.number(), open: z.url().optional().describe('begins a ride on it') })) }) }),
  'fitness.set': route({ method: 'PATCH', path: '/v2/fitness', ...core, summary: 'Change what the plan works from', body: O({ version: z.int(), settings: FitSettings.partial(), clear: z.literal(true).optional().describe('a plan that’s only just been made is being taken back: what it put today goes too, unless it’s been done, moved or changed') }), output: Fitness }),
  'fitness.week': route({ method: 'GET', path: '/v2/fitness/week', ...core, scope: by.rides, tool: 'read_training_week', summary: 'The training week: planned and done', query: O({ from: Asked }), output: O({ from: Day, plan: O({ name: S(), week: z.int().optional(), of: z.int().optional() }).nullable(), days: z.array(O({ date: Day, planned: z.array(Item), done: z.array(Item), sessions: z.array(Session).default([]), split: O({ hard: z.int(), known: z.int() }).optional().describe('of what was done, the minutes that say how hard they were, and those of them that were hard') })), totals: O({ minutes: z.number(), distance: z.number(), climb: z.number(), load: z.number() }),
    weeks: z.array(O({ from: Day, minutes: z.number(), distance: z.number(), climb: z.number(), load: z.number(), count: z.int() })).default([]).describe('what was done in this week and the eleven before it, oldest first'),
    form: Form.nullable().default(null).describe('from the load of each day: a 42-day average, a 7-day one, and one less the other as that day began. Null when too few say theirs') }) }),
  'fitness.move': route({ method: 'POST', path: '/v2/fitness/sessions/{id}/move', ...core, scope: 'items:write', summary: 'Move a session to another time or day', params: idP, body: O({ starts: Instant }), output: O({ item: Item, journal: Id }) }),

  'fitness.activities': route({ method: 'GET', path: '/v2/fitness/activities', ...core, scope: by.rides, tool: 'list_activities', summary: 'Everything you’ve done', query: O({ q: S().max(200).optional(), sport: Sport.optional(), from: Day.optional(), to: Day.optional(), gear: Id.optional(), sort: z.enum(['day', 'distance', 'load', 'climb', 'power']).default('day'), ...page }), output: O({ activities: z.array(FitBrief), next: S().nullable(), count: z.int() }) }),
  'fitness.activity': route({ method: 'GET', path: '/v2/fitness/activities/{id}', ...core, scope: by.rides, tool: 'read_activity', summary: 'One activity, whole', params: idP, output: FitActivity }),
  'fitness.streams': route({ method: 'GET', path: '/v2/fitness/activities/{id}/streams', ...core, raw: 'out', summary: 'Its samples, packed (gzip): the app unpacks them itself', params: idP, query: O({ points: z.coerce.number().int().min(100).max(5000).optional() }), output: z.unknown() }),
  'fitness.file': route({ method: 'GET', path: '/v2/fitness/activities/{id}/file', ...core, raw: 'out', summary: 'Its recording, to keep', params: idP, query: O({ as: z.enum(['original', 'fit', 'gpx', 'tcx']).default('original') }), output: z.unknown() }),
  'fitness.add': route({ method: 'POST', path: '/v2/fitness/files', ...core, scope: by.save, raw: 'in', limit: 300, summary: 'Add a recording, or a zip of up to 50. With an `id` it’s one ride however often it’s sent', query: O({ name: S().min(1).max(255), id: Id.optional(), title: S().max(200).optional(), sport: Sport.optional(), indoor: flag.optional(), gear: Id.optional(), session: Id.optional(), route: Id.optional(), by: z.enum(['file', 'recorder', 'astra']).default('file'), course: S().max(80).optional(), ridden: z.coerce.number().min(0).max(1e7).optional().describe('metres of that course') }),
    output: O({ added: z.array(Id), already: z.array(Id), unread: z.array(O({ name: S(), say: S() })), kept: O({ id: Id, size: z.int(), sha256: S() }).nullable().describe('with an `id` only: what was read back from the store. A device lets go of its own when both match') }) }),
  'fitness.change': route({ method: 'PATCH', path: '/v2/fitness/activities/{id}', ...core, scope: by.save, summary: 'Rename it, or say how it was', params: idP, body: O({ version: z.int(), title: S().trim().min(1).max(500).optional(), sport: Sport.optional(), indoor: z.boolean().optional(), notes: S().max(5000).optional(), effort: z.int().min(0).max(10).nullable().optional(), gear: Id.nullable().optional(), session: Id.nullable().optional() }), output: O({ activity: FitActivity, journal: Id }) }),
  'fitness.join': route({ method: 'POST', path: '/v2/fitness/activities/{id}/join', ...core, summary: 'These two are the same one', params: idP, body: O({ other: Id }), output: O({ activity: FitActivity }) }),
  'fitness.part': route({ method: 'POST', path: '/v2/fitness/activities/{id}/part', ...core, summary: 'What came from there is another one', params: idP, body: O({ source: S().max(40), ref: S().max(400) }), output: O({ activity: FitActivity, other: Id }) }),
  'fitness.send': route({ method: 'POST', path: '/v2/fitness/activities/{id}/send', ...core, summary: 'Send it to another service', params: idP, body: O({ to: z.enum(['strava']) }), output: O({ state: z.enum(['waiting', 'sending', 'sent', 'had', 'failed']), say: S() }) }),
  'fitness.progress': route({ method: 'GET', path: '/v2/fitness/progress', ...core, scope: by.rides, summary: 'How it’s going, over up to three years', query: O({ sport: z.union([Sport, z.literal('all')]).default('all'), ...spanned }), output: O({ days: z.array(Load), ahead: z.array(Load).describe('the next 28 days, if the plan’s ridden'),
    weeks: z.array(O({ from: Day, minutes: z.number(), distance: z.number(), climb: z.number(), load: z.number(), count: z.int(), power: z.array(z.int()).optional(), heart: z.array(z.int()).optional() })), curve: Curve, before: Curve.describe('the same length of time earlier'), model: O({ critical: z.number(), reserve: z.number(), peak: z.number(), held: O({ watts: z.int(), seconds: z.int() }).optional().describe('about an hour’s power, and the longest they’ve held it') }).nullable(), was: O({ critical: z.number(), reserve: z.number() }).optional().describe('the model of `before`'), efficiency: z.array(O({ day: Day, value: z.number() })), numbers: z.array(NumberEntry), says: z.array(O({ tone: S(), title: S(), body: S() })) }) }),
  'fitness.records': route({ method: 'GET', path: '/v2/fitness/records', ...core, scope: by.rides, summary: 'Your bests', query: O({ sport: Sport.default('ride'), since: z.enum(['all', 'year', '90']).default('all') }), output: O({ bests: z.array(O({ kind: S(), at: z.number(), name: S(), value: z.number(), id: Id, day: Day, before: z.number().optional() })), longest: FitBrief.nullable(), highest: FitBrief.nullable(), hardest: FitBrief.nullable(), years: z.array(z.int()), weeks: z.int().describe('in a row'), rider: O({ name: S(), says: S(), scores: z.record(S(), z.number()) }).nullable() }) }),
  'fitness.year': route({ method: 'GET', path: '/v2/fitness/years/{year}', ...core, scope: by.rides, tool: 'read_training_year', summary: 'A year of training: how much, month by month, the longest, the biggest week and the best twenty minutes, beside the year before', params: O({ year: YEAR }), output: O({ year: YearReview.nullable().describe('null: nothing that year'), sofar: z.boolean().describe('it isn’t over'), lastYear: YearReview.nullable().describe('as far as the same day, if it isn’t over') }) }),
  'fitness.totals': route({ method: 'GET', path: '/v2/fitness/totals', ...core, scope: by.rides, summary: 'What you’ve done this week, this month and this year', output: O({ on: Day.describe('the day it was asked'), sport: Sport.nullable().describe('rides, or what you’ve done most of this year if there are none. Null with nothing yet'), week: Total, month: Total, year: Total, row: z.int().describe('days in a row with anything done, up to today or yesterday') }) }),
  'fitness.figures': route({ method: 'GET', path: '/v2/fitness/figures', ...core, scope: by.rides, summary: 'Each activity’s figures, over up to a year and a month', query: O({ sport: Sport.optional(), ...spanned }).refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 400 * 864e5, 'That’s too long. Ask for a year at a time.'),
    output: O({ activities: z.array(O({ id: Id, day: Day, title: S(), minutes: z.int(), load: z.int(), distance: z.int().optional(), climb: z.int().optional(), work: z.int().optional().describe('kJ'), power: z.int().optional().describe('normalised'), share: z.number().optional().describe('of their FTP'), heart: z.int().optional(), cadence: z.int().optional() })).describe('oldest first, and the newest 2,000 at most') }) }),
  'fitness.nights': route({ method: 'GET', path: '/v2/fitness/nights', ...core, scope: by.rides, summary: 'How you’ve slept', query: O(spanned), output: O({ nights: z.array(Night), usual: O({ hrv: z.tuple([z.number(), z.number()]), rest: z.tuple([z.number(), z.number()]), asleep: z.tuple([z.number(), z.number()]), minutes: z.tuple([z.number(), z.number()]).describe('how long they sleep') }).partial() }) }),
  'fitness.night': route({ method: 'PUT', path: '/v2/fitness/nights/{day}', ...core, scope: 'health:write', summary: 'Write in a night yourself, or take it out', params: O({ day: Day }), body: O({ hrv: z.number().min(1).max(400).optional(), rest: z.int().min(20).max(200).optional(), minutes: z.int().min(0).max(1440).optional() }).nullable(), output: O({ night: Night.nullable() }) }),
  'fitness.heart': route({ method: 'GET', path: '/v2/fitness/heart/{day}', ...core, summary: 'Your heart through a day', params: O({ day: Day }), output: HeartDay.extend({ night: Night.nullable(), why: z.array(Fact), usual: O({ hrv: z.tuple([z.number(), z.number()]), rest: z.tuple([z.number(), z.number()]), asleep: z.tuple([z.number(), z.number()]), minutes: z.tuple([z.number(), z.number()]).describe('how long they sleep') }).partial(), first: Day.nullable().describe('the first day there’s any for'), last: Day.nullable() }) }),
  'fitness.heart.forget': route({ method: 'DELETE', path: '/v2/fitness/heart', ...core, summary: 'Take away every reading of your heart through the day', output: O({ ok: z.literal(true) }) }),
  'fitness.check': route({ method: 'PUT', path: '/v2/fitness/checks/{day}', ...core, scope: by.save, summary: 'How you feel that day', params: O({ day: Day }), body: Check.nullable(), output: O({ ready: Ready, changed: S().nullable().describe('what the plan did about it') }) }),
  'fitness.sources': route({ method: 'GET', path: '/v2/fitness/sources', ...core, summary: 'What each place has given of your training, and what of it couldn’t be read', output: O({ sources: z.array(O({ source: S(), count: z.int(), last: Instant.nullable(), waiting: z.int().describe('recordings still to fetch'), missed: z.int().describe('recordings that couldn’t be read'), unread: z.array(O({ id: Id, title: S(), day: Day })).describe('those, the newest fifty') })) }) }),
  'fitness.sources.again': route({ method: 'POST', path: '/v2/fitness/sources/{source}/again', ...core, summary: 'Ask a place again for the recordings that couldn’t be read', params: O({ source: S().max(40) }), output: O({ asked: z.int() }) }),
  'fitness.numbers': route({ method: 'GET', path: '/v2/fitness/numbers', ...core, scope: by.rides, summary: 'Your numbers, and what they were', output: KnownNumbers }),
  'fitness.number.set': route({ method: 'PUT', path: '/v2/fitness/numbers/{what}/{day}', ...core, summary: 'A number, from a day on. What was done since is worked out again', params: O({ what: NumberName, day: Day }), body: O({ value: z.number().min(0).max(2000).nullable() }), output: KnownNumbers.extend({ redone: z.int(), journal: Id.optional().describe('what to undo, when it’s any different') }) }),

  'plan.get': route({ method: 'GET', path: '/v2/fitness/plan', ...core, scope: by.rides, summary: 'Your training plan, for up to 120 days', query: O(spanned), output: O({ sessions: z.array(Session), weeks: z.array(O({ from: Day, phase: z.enum(['base', 'build', 'race', 'taper', 'easier']).nullable() })), changed: z.array(O({ at: Instant, say: S() })) }) }),
  'plan.preview': route({ method: 'POST', path: '/v2/fitness/plan/preview', ...core, limit: 60, summary: 'What the plan would be, changing nothing', body: O({ settings: FitSettings.partial() }), output: O({ sessions: z.array(Session), weeks: z.array(O({ from: Day, minutes: z.number(), load: z.number(), phase: S().nullable() })), say: S() }) }),
  'session.get': route({ method: 'GET', path: '/v2/fitness/sessions/{id}', ...core, scope: by.rides, summary: 'One session: what to do, and why', params: idP, output: O({ session: Session, best, instead: z.array(O({ workout: Workout, is: Measured, say: S() })).describe('easier, shorter, indoors') }) }),
  'session.add': route({ method: 'POST', path: '/v2/fitness/sessions', ...core, scope: by.save, summary: 'Put a session in', body: O({ id: Id.optional(), day: Day, starts: Instant.optional(), workout: z.union([S().min(1).max(80).describe('one that’s kept, by its id'), Workout]) }), output: O({ session: Session, journal: Id }) }),
  'session.change': route({ method: 'PATCH', path: '/v2/fitness/sessions/{id}', ...core, scope: by.save, summary: 'Another workout, day or time; or let the plan choose', params: idP, body: O({ version: z.int(), workout: z.union([S().min(1).max(80), Workout]).optional(), day: Day.optional(), starts: Instant.nullable().optional(), free: z.literal(true).optional().describe('let the plan have it back') }), output: O({ session: Session, journal: Id }) }),
  'session.went': route({ method: 'PUT', path: '/v2/fitness/sessions/{id}/went', ...core, scope: by.save, summary: 'How it went', params: idP, body: Went.extend({ revision: z.int(), activity: Id.nullable().optional() }), output: O({ session: Session, next: S().nullable().describe('what it means for the plan') }) }),
  'workouts.list': route({ method: 'GET', path: '/v2/fitness/workouts', ...core, scope: by.rides, tool: 'list_workouts', summary: 'Workouts: the library, and your own', query: O({ sport: Sport.optional(), q: S().max(200).optional() }), output: O({ workouts: z.array(KeptWorkout) }) }),
  'workouts.get': route({ method: 'GET', path: '/v2/fitness/workouts/{id}', ...core, scope: by.rides, summary: 'One workout', params: O({ id: S().min(1).max(80) }), output: O({ workout: KeptWorkout }) }),
  'workouts.set': route({ method: 'PUT', path: '/v2/fitness/workouts/{id}', ...core, summary: 'Keep a workout of your own', params: O({ id: S().min(1).max(80) }), body: Workout, output: O({ workout: KeptWorkout }) }),
  'workouts.remove': route({ method: 'DELETE', path: '/v2/fitness/workouts/{id}', ...core, summary: 'Remove one of your own', params: O({ id: S().min(1).max(80) }), output: none }),
  'workouts.read': route({ method: 'POST', path: '/v2/fitness/workouts/read', ...core, raw: 'in', summary: 'Read a workout file. Nothing’s kept until you keep it', query: O({ name: S().min(1).max(255) }), output: O({ workout: Workout }) }),
  'workouts.file': route({ method: 'GET', path: '/v2/fitness/workouts/{id}/file', ...core, raw: 'out', summary: 'A workout, or a session, as a file for a bike computer or a trainer', params: O({ id: S().min(1).max(80) }), query: O({ as: z.enum(['fit', 'zwo', 'erg', 'mrc']) }), output: z.unknown() }),
  'goals.set': route({ method: 'PUT', path: '/v2/fitness/goals/{id}', ...core, summary: 'Set a goal, or change it', params: idP, body: O(goal), output: O({ goal: Goal }) }),
  'goals.remove': route({ method: 'DELETE', path: '/v2/fitness/goals/{id}', ...core, summary: 'Let a goal go', params: idP, output: none }),
  'races.list': route({ method: 'GET', path: '/v2/fitness/races', ...core, scope: by.rides, tool: 'list_races', summary: 'Your races, and how they went', output: O({ races: z.array(Race) }) }),
  'races.get': route({ method: 'GET', path: '/v2/fitness/races/{id}', ...core, scope: by.rides, summary: 'One race', params: idP, output: O({ race: Race }) }),
  'races.set': route({ method: 'PUT', path: '/v2/fitness/races/{id}', ...core, summary: 'Add a race, or change it', params: idP, body: O({ revision: z.int().min(0).describe('the one you were looking at; 0 for a new one'), ...race }), output: O({ race: Race, journal: Id.optional() }) }),
  'races.remove': route({ method: 'DELETE', path: '/v2/fitness/races/{id}', ...core, summary: 'Remove a race', params: idP, output: O({ journal: Id.optional() }) }),
  'season.get': route({ method: 'GET', path: '/v2/fitness/season', ...core, summary: 'Your year: how fit you’ve been, how fit you’ll be if it goes to plan, and what’s in it', output: O({ season: Season }) }),
  'season.try': route({ method: 'POST', path: '/v2/fitness/season/try', ...core, limit: 120, summary: 'What your year would be, changing nothing', body: z.discriminatedUnion('do', [
    O({ do: z.literal('race'), name: S().trim().min(1).max(80), kind: race.kind, day: Day, matters: Matters.default('main') }), O({ do: z.literal('break'), ...stretch }), O({ do: z.literal('day') })]),
    output: O({ season: Season, says: z.array(S()).describe('what else it moves'), days: z.array(z.int()).optional().describe('the minutes they’d have, Monday first') }) }),
  'breaks.set': route({ method: 'PUT', path: '/v2/fitness/breaks/{id}', ...core, summary: 'Say you’re away, busy, ill or hurt, or change it. The plan goes round it', params: idP, body: O({ revision: z.int().min(0).describe('the one you were looking at; 0 for a new one'), ...stretch }), output: O({ stretch: Stretch, changed: S().nullable().describe('what the plan did about it') }) }),
  'breaks.remove': route({ method: 'DELETE', path: '/v2/fitness/breaks/{id}', ...core, summary: 'Take one out, as if it had never been', params: idP, output: O({ changed: S().nullable() }) }),
  'fitness.after': route({ method: 'GET', path: '/v2/fitness/activities/{id}/after', ...core, summary: 'What an activity did for you', params: idP, output: O({ gained: z.number().describe('fitness, to a tenth: what they have today less what they’d have had without it'), fitness: z.int(), best: O({ kind: S(), at: z.number(), value: z.number(), say: S() }).nullable(), race: O({ name: S(), days: z.int() }).nullable(), changed: O({ say: S(), journal: Id.nullable(), session: Id.nullable() }).nullable().describe('what the plan did about it') }) }),
  'gear.list': route({ method: 'GET', path: '/v2/fitness/gear', ...core, scope: by.rides, summary: 'Your bikes and shoes, and how far they’ve been', output: O({ gear: z.array(Gear) }) }),
  'gear.set': route({ method: 'PUT', path: '/v2/fitness/gear/{id}', ...core, summary: 'Add a bike or shoes, or change them', params: idP, body: O({ ...gear, usual: z.array(Sport).max(7).optional(), began: z.number().min(0).optional(), look: z.array(look).max(20).optional(), retired: Day.optional() }), output: O({ gear: Gear }) }),
  'gear.remove': route({ method: 'DELETE', path: '/v2/fitness/gear/{id}', ...core, summary: 'Remove a bike or shoes. What was done on them stays', params: idP, output: none }),

  'share.set': route({ method: 'PUT', path: '/v2/fitness/activities/{id}/shares/{space}', ...core, summary: 'Share an activity with a space: never when it began, or where', params: O({ id: Id, space: SpaceId }), body: O({ words: S().max(500).optional(), shape: z.boolean().optional().describe('its outline too, with both ends cut off. Either that’s left out stays as it is, or isn’t shown') }), output: O({ activity: FitActivity }) }),
  'share.remove': route({ method: 'DELETE', path: '/v2/fitness/activities/{id}/shares/{space}', ...core, summary: 'Stop sharing it there', params: O({ id: Id, space: SpaceId }), output: O({ activity: FitActivity }) }),
  'share.list': route({ method: 'GET', path: '/v2/fitness/outings', ...core, scope: by.rides, summary: 'What’s been shared with your spaces', query: O({ space: SpaceId.optional(), ...page }), output: O({ outings: z.array(Shared), next: S().nullable() }) }),
  'share.kudos': route({ method: 'PUT', path: '/v2/spaces/{id}/outings/{item}/kudos', ...core, summary: 'Like it, or not', params: outing, body: O({ on: z.boolean() }), output: O({ kudos }) }),
  'share.words': route({ method: 'GET', path: '/v2/spaces/{id}/outings/{item}/words', ...core, summary: 'What’s been said of it', params: outing, output: Said }),
  'share.say': route({ method: 'POST', path: '/v2/spaces/{id}/outings/{item}/words', ...core, summary: 'Say something', params: outing, body: O({ id: Id.optional(), text: S().trim().min(1).max(500) }), output: Said }),
  'share.unsay': route({ method: 'DELETE', path: '/v2/spaces/{id}/outings/{item}/words/{word}', ...core, summary: 'Take a comment away: your own, or any on what’s yours', params: outing.extend({ word: Id }), output: Said }),
  'share.board': route({ method: 'GET', path: '/v2/spaces/{id}/board', ...core, summary: 'This month, of those who’ve said yes to it', params: O({ id: SpaceId }), query: O({ month: S().regex(/^\d{4}-(0[1-9]|1[0-2])$/).describe('YYYY-MM') }), output: O({ on: z.boolean(), every: z.boolean(), rows: z.array(O({ account: Id, name: S(), distance: z.number(), minutes: z.number(), climb: z.number(), count: z.int() })) }) }),
  'share.board.set': route({ method: 'PUT', path: '/v2/spaces/{id}/board', ...core, summary: 'Be on the board or not, and share each new activity there by itself or not', params: O({ id: SpaceId }), body: O({ on: z.boolean(), every: z.boolean().optional() }), output: O({ on: z.boolean(), every: z.boolean() }) }),

  /* live asks these, for each connection that has recordings or nights */
  'fitness.wanted': route({ method: 'POST', path: '/internal/fitness/wanted', service: 'core', access: 'internal', summary: 'Recordings to fetch from a service, and ones to send it', body: O({ connector: S().max(40), limit: z.int().min(1).max(40).default(20) }), output: O({ fetch: z.array(O({ ref: S(), starts: Instant, tries: z.int() })), send: z.array(O({ item: Id, title: S(), sport: Sport, indoor: z.boolean(), notes: S().optional(), kind: z.enum(['fit', 'gpx', 'tcx']) })), more: z.boolean() }) }),
  'fitness.ingest': route({ method: 'POST', path: '/internal/fitness/ingest', service: 'core', access: 'internal', raw: 'in', summary: 'A recording a connector fetched. Twice does it once', query: O({ connector: S().max(40), ref: S().min(1).max(400), kind: Recording, name: S().max(255).optional() }), output: O({ id: Id, fresh: z.boolean() }) }),
  'fitness.passed': route({ method: 'POST', path: '/internal/fitness/passed', service: 'core', access: 'internal', summary: 'How fetching or sending one went', body: O({ connector: S().max(40), ref: S().max(400).optional(), item: Id.optional(), did: z.enum(['fetch', 'send']), ok: z.boolean(), had: z.boolean().optional().describe('it was there already'), to: S().max(400).optional().describe('its id there now'), again: z.int().min(0).optional().describe('try again in this many seconds'), say: S().max(300).optional() }), output: none }),
  'fitness.out': route({ method: 'GET', path: '/internal/fitness/out/{id}', service: 'core', access: 'internal', raw: 'out', summary: 'One recording, for sending', params: idP, output: z.unknown() }),
  'fitness.nights.apply': route({ method: 'POST', path: '/internal/fitness/nights', service: 'core', access: 'internal', summary: 'Nights a connector read', body: O({ connector: S().max(40), nights: z.array(Night).max(400) }), output: O({ added: z.int(), changed: z.int() }) }),
  'fitness.heart.apply': route({ method: 'POST', path: '/internal/fitness/heart', service: 'core', access: 'internal', summary: 'Hearts through the day, as a connector read them. Twice does it once', body: O({ connector: S().max(40), days: z.array(HeartDay).max(62) }), output: O({ changed: z.int() }) }),
  'fitness.tick': route({ method: 'POST', path: '/internal/fitness/tick', service: 'core', access: 'internal', summary: 'What’s due: the night’s plan, a reminder, sums to do again', output: O({ next: Instant.nullable() }) }),
} as const;
