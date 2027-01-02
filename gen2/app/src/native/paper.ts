// A page the iPhone app draws itself. The page here works out what's on it, in words, and the app draws it: what's said, what's private and
// what each button does stay in one place. ios/Native/Paper.swift says the same, and ios/Fixtures/papers holds both to it.
// The rules are in ios/NATIVE.md: change that first.

/** What the sky's doing at a time. Only ever a real forecast, or a real day that's been. */
import type { WroteLine } from './lines.ts';
import type { StudioParts } from './parts-studio.ts'; import type { TrustParts } from './parts-trust.ts'; import type { TuneParts } from './parts-tune.ts'; import type { FrontParts } from './parts-front.ts'; import type { RoomParts } from './parts-rooms.ts'; import type { LetterParts } from './parts-letter.ts'; import type { InvestParts } from './parts-invest.ts'; import type { KeptParts } from './parts-kept.ts'; import type { LateParts } from './parts-late.ts';
import type { DeepParts, Shape } from './parts-deep.ts'; import type { WholeParts } from './parts-whole.ts'; import type { NearParts } from './parts-near.ts'; import type { MindParts } from './parts-mind.ts'; import type { FitsParts } from './parts-fits.ts'; import type { ShelfParts } from './parts-shelf.ts';
import type { WayParts } from './parts-wayin.ts'; import type { PurseParts } from './parts-purse.ts';
import type { AstraParts } from './parts-astra.ts'; import type { DoneParts } from './parts-done.ts'; import type { KitParts } from './parts-kit.ts'; import type { PlanParts } from './parts-plan.ts'; import type { PlannerParts } from './parts-planner.ts';
type Spot = [lat: number, lon: number];
export interface Chart {
  size: 'row' | 'card' | 'fill';
  /** encoded, five places. `ink` only where its colour means something; `behind` is less than the others, `busy` a dark edge under them */
  lines: { id: string; line: string; wide: number; ink?: string; dash?: 'long' | 'dots' | 'short'; behind?: true; busy?: true; hold?: true }[];
  points: { id: string; at: Spot; kind: 'start' | 'end' | 'number' | 'stop' | 'place' | 'photo' | 'person'; label: string; n?: number; glyph?: string; picked?: boolean; wrong?: boolean; moves?: boolean }[]; dots?: { id: string; at: Spot }[];
  /** `fit` shows all of it, again when there's a new `key` */ view: { is: 'fit'; key: string } | { is: 'at'; at: Spot; zoom: number } | { is: 'follow'; zoom?: number; turn?: boolean };
  me?: { at: Spot; near: number; course?: number }; cursor?: Spot; chip?: string; /** the land can be pressed */ taps?: boolean; /** its points can */ picks?: boolean; acts?: Act[]; /** at its foot */ foot?: Part[];
}
export interface Sky {
  /** hours after midnight where they are */ at: number; /** 0 to 1 */ cloud: number; /** millimetres an hour, melted */ rain: number; snow: number;
  /** how far it can be seen, in km */ see: number; /** km an hour */ wind: number; /** °C, whatever's chosen to read it in */ temp: number;
}
/** Where the valley's looked at from. */
export type View = 'shore' | 'wood' | 'bank' | 'reeds' | 'high' | 'ridge' | 'low';
/** The valley behind a page. It means the weather, the time and the season, and nothing else ever. */
export interface Scene {
  view: View; now: Sky;
  /** 0 to 12, as 9.45 is the middle of October; six months on, south of the equator */ month: number;
  /** hours after midnight, or null for a day without one */ up: number | null; down: number | null; /** 0 new, 0.5 full, 1 new again */ moon: number;
  /** the last months' rain against what's usual: -1 a drought, 0 as usual, 1 very wet. Left out where it isn't known */ ground?: number;
  /** the hours of the day it can be drawn through, in order */ hours?: Sky[];
  /** a day each, side by side, at its worst hour of daylight */ days?: Sky[];
  /** a way up the mountain: how far they are, and how far they'd get, each 0 to 1 of it */ climb?: { done: number; reach: number };
}

export interface Act {
  /** what the app says was pressed */ id: string; label: string; /** `go`: the one that stands out, one at most on a page */ kind?: 'go' | 'plain' | 'danger'; glyph?: string;
  /** somewhere in InFlite. The app shows its own page for it, or this one's */ href?: string;
  /** asked first */ sure?: { title: string; detail?: string; label: string }; off?: boolean;
  /** (from an app whose `can.native` is 2) it opens these, as a menu, and does nothing itself */ acts?: Act[]; /** (3) one of several that can each be on, and is */ on?: boolean; /** (3) only its glyph's drawn, and its label's said */ small?: boolean;
}
export interface Face { id: string; name: string; /** a picture the app has been given, by `native.pic` */ pic?: string; /** (3) its colour, `#rrggbbaa` */ ink?: string }
/** (3) Some words of a sentence: `press` or `href` where they lead somewhere */
/** What's typed, large, with the words that were understood picked out, and what each came to under it: when, who with, where. `marks` are from and up to where in it, and `of` is which of them one's from. */
export interface Understood { marks: [number, number][]; bits: { id: string; label: string; glyph: string; says?: string; of?: number }[] }
export interface Run { t: string; b?: boolean; i?: boolean; code?: boolean; /** struck through */ gone?: boolean; href?: string; press?: string }
/** (3) Something drawn on this page, as its shapes and its words, from its top left corner. Colours are `#rrggbbaa`, or two of them with a > between for one that fades down into the other. `d` is moves, lines, curves and closings only (path.ts). */
export interface Drawn {
  w: number; h: number; /** for someone who can't see it */ says: string; shapes: { d: string; fill?: string; line?: string; wide?: number; dash?: number[]; round?: boolean }[];
  /** `x` is its start, its middle or its end, and `y` its middle */ words: { text: string; x: number; y: number; size: number; ink: string; bold?: boolean; from?: 'middle' | 'end' }[]; /** what on it can be pressed */ spots?: { id: string; label: string; x: number; y: number; w: number; h: number; href?: string }[];
}
export interface Row {
  id: string; title: string; detail?: string; /** at its end: a time, an amount */ end?: string; glyph?: string; face?: Face; pic?: string; /** (14) several, one over the edge of the next: who a space is */ faces?: Face[];
  /** `late` stands out, `past` steps back, `unread` is bold with a dot */ tone?: 'late' | 'past' | 'unread';
  href?: string; /** (3) what's told when it's pressed, where it isn't somewhere to go */ press?: string; tick?: { id: string; on: boolean; off?: boolean; /** ticked, it's done, and crossed out. Without it ticking only chooses, and nothing's crossed out */ todo?: true }; /** a switch */ turn?: { id: string; on: boolean; off?: boolean };
  /** under it */ acts?: Act[]; /** behind it, by pulling it to the right or the left */ right?: Act; left?: Act; /** which of a choice it is. (3) false: one that isn't, of a few */ chosen?: boolean; /** (3) it can't be pressed now */ off?: boolean;
}
/** (6) A figure of a ride, for reading at arm's length. `said` is all of it, for whoever's listening. */
export interface Fig { id: string; value: string; unit: string; said: string; tone?: 'heart' | 'power'; /** how hard that is, 1 to 5 */ zone?: number }
/** (6) A part of a session: as wide as it's long and as high as it's hard, both 0 to 1. `hard`: it's what the session's for. */
export interface Bit { wide: number; high: number; hard?: true }
/** A part of a ride indoors, in its own colour: a warm-up and the like, a rest between, in the middle, and hard. */
export type Tone = 'easy' | 'rest' | 'mid' | 'hard'; export interface InsideBit { wide: number; high: number; tone: Tone }
/** (6) What's small, in a row: the signal, a sensor. `press`: what's told when it's pressed; without one it opens what's behind the corner's button. */
export interface Sign { id: string; glyph: string; text: string; /** there's nothing from it yet */ waits?: true; press?: string }
/** (6) Recording a ride, a run or a walk, from before it starts until it's saved: the app's own page for it, whole (native/record-paper.ts, ios/Native/Ride). */
export interface RideShown {
  state: 'ready' | 'on' | 'paused' | 'over' | 'cut' | 'finished' | 'kept'; /** ride, run or walk */ one: string;
  /** just said, for whoever's having it read to them */ told?: string; /** one thing at a time, over everything but the figures */ note?: { text: string; bad?: true; acts?: Act[] };
  /** the map. `way`: the route, encoded, and `along` how much of it is behind them, 0 to 1; `been`: where they've been; `back`: a way back to it */ land?: { way?: string; along?: number; been?: string; back?: string; me?: { at: Spot; near: number; course?: number }; north?: true };
  /** the hills: metres up, evenly along `far` metres. `along`: where they are, 0 to 1. `shows`: how many metres of it there's room for at once. `top`: a climb worth a word, and where its top is */ hills?: { heights: number[]; far: number; along: number; shows: number; top?: { at: number; text: string } };
  /** what's at the top. `turn`: which way, as a route says it. `soon`: it's shown whatever else is. `now`: it's all across the top */ pill?: { text: string; then?: string; glyph?: string; turn?: string; soon?: true; now?: true; said?: string };
  /** which there are, the one it opens at first */ faces?: ('session' | 'climb' | 'road' | 'figures')[];
  main?: Fig; side?: Fig[]; cells?: Fig[]; /** a line under them */ detail?: string;
  climb?: { title: string; value: string; unit: string; detail: string; heights: number[]; along: number; /** metres, foot to top */ long: number; grade: string; steep?: { at: number; text: string }; cells: Fig[] };
  session?: { title: string; left: string; says: string; /** the watts it's to be between, and what they're giving */ low?: number; high?: number; now?: number; cells: Fig[]; bits: Bit[]; /** 0 to 1 */ at: number; next: string };
  all?: { main: Fig; detail?: string; pair: Fig[]; cells: Fig[] };
  /** it's indoors, in an app that records that itself (native/inside-paper.ts): the whole of its page. What's above is said beside it, for the app to fall back on */
  inside?: { title: string; tone: Tone; left?: string; /** the big one */ main: Fig; aim?: string; /** 0 to 1 along the bar */ bar?: { from: number; to: number; now?: number }; figures: Fig[]; bits: InsideBit[]; /** 0 to 1 */ at: number; /** how high, 0 to 1, in so many even shares of the whole of it: null where nothing was heard */ line?: (number | null)[]; /** the line's and the parts', for whoever's listening */ says?: string; /** − and +. `says`: how hard it's been made */ turns?: { less: Act; more?: Act; says: string } };
  /** the same ride in Astra, where there's a bigger screen */ tv?: Act;
  /** before it starts */ sports?: { on: string; items: { id: string; label: string; glyph: string }[] }; route?: { title: string; detail?: string; /** what it is, in three figures; `detail` is there instead while they aren't known */ cells?: Fig[]; press: string }; plan?: { title: string; detail: string; press: string; bits: Bit[] }; signs?: Sign[];
  /** behind the corner's button */ more?: { turns: { id: string; label: string; glyph: string; on: boolean }[]; sensors: { id: string; title: string; detail?: string; value?: string; glyph: string; tone?: 'heart' | 'power'; act?: Act }[]; add?: Act; adding?: string; looking?: true; laps: { value: string; label: string; /** 0 to 1 */ part: number; best?: true }[]; says?: string };
  /** two figures on black: the battery's to last */ dim?: true;
  /** once it's over */ title?: string; says?: string; /** encoded, thinned */ drawn?: string; felt?: { on: number | null; /** a few words for each, 1 to 10 */ words: string[] };
  /** what there is to press at its foot, the main one last */ acts: Act[]; busy?: true;
}
/** `id` is the same from one paper to the next, so what changes moves and what doesn't stays. */
export type Part = { id: string } & (
  | { k: 'list'; title?: string; rows: Row[]; end?: Act; /** folded away until it's pressed */ fold?: string; /** one letter of a long list, which the page's edge has a way straight to */ letter?: boolean }
  | { k: 'say'; text: string; quiet?: boolean; /** (3, all of these) the same words, where some are bold or lead somewhere */ runs?: Run[]; strong?: boolean; tone?: 'bad' | 'good'; /** 1 the smallest to 7, and 3 is what's usual */ size?: number; /** a list's mark before it: •, or 2. */ dot?: string; quote?: boolean; code?: boolean }
  | { k: 'figures'; items: { label: string; value: string; detail?: string }[] }
  | { k: 'line'; title: string; value?: string; detail?: string; points: (number | null)[]; /** what it shows, for someone who can't see it */ says: string; ends?: [string, string]; /** which of the points what's to come starts at: dotted from there */ ahead?: number }
  | { k: 'bars'; title?: string; rows: { name: string; value: string; /** 0 to 1 */ part: number; /** still to come */ ahead?: boolean }[]; /** side by side, standing up: the days of a week */ stand?: boolean }
  | { k: 'acts'; acts: Act[] }
  | { k: 'choose'; label: string; /** (3) over it */ title?: string; items: { id: string; label: string; /** (4) every one of them has one, or none has */ glyph?: string }[]; on: string }
  | { k: 'field'; hint: string; send: string; /** already in it */ text?: string; busy?: boolean; /** (only where `marked()` is, ./here.ts) what's being answered, over the box; `off` stops */ re?: { label: string; text?: string; off: Act }; /** (14) put in the box whatever's in it, once for each `n` */ fill?: { n: number; text: string } }
  | { k: 'talk'; items: Said[]; /** (14) the one it's opened at, lit for a moment */ at?: string; /** (14) the one that stays where it is while others come and go round it */ stay?: string; /** (14) asks for what's after, where the newest aren't here */ later?: Act; /** asks for what's before */ more?: Act; /** (the same) what can be done with one that's held, in words said once: each message only has the ids of its own (`can`). `six` are the reactions offered */ hold?: { six: { r: string; name: string }[]; acts: HoldAct[] } }
  | { k: 'hours'; items: { at: number; time: string; glyph: string; says: string; temp: string; rain?: string }[] }
  | { k: 'days'; items: { day: string; short: string; name: string; says: string; count: number; href: string; glyph?: string; high?: string; low?: string; /** how cold and how warm, each 0 to 1 of all the days there are */ from?: number; to?: number; /** (4) a week's days, each a piece of its own sky: the hours of it, when the sun's up and down, and what's on it that has a time */ skies?: Sky[]; up?: number; down?: number; plans?: { at: number; glyph: string }[] }[]; on?: string }
  | { k: 'map'; /** encoded, five places */ line: string; says: string; fly?: boolean; /** metres up, evenly along it */ heights?: number[] }
  | { k: 'peaks'; /** the race, and them */ top: string; you: string }
  | { k: 'breathe' }
  // (from here on, only for an app whose `can.native` is 2 or more: ./here.ts has `glassy()`. An older one would only say there's more to see)
  | { k: 'arc'; /** the day's things with a time, along the sun's way over the lake */ items: { id: string; /** hours after midnight */ at: number; time: string; title: string; detail?: string; glyph?: string; face?: Face; href: string; /** (4) it's to do, at a time */ tick?: { id: string; on: boolean } }[]; /** today, with no weather to say it with: the hour it is where their diary is, to five minutes */ now?: number }
  | { k: 'tiles'; /** a few places, each with the one thing worth knowing about it */ items: { id: string; name: string; glyph: string; value?: string; detail?: string; href: string; /** the lake as it is now behind it */ lake?: boolean; line?: number[]; /** 0 to 1 */ ring?: number }[] }
  | { k: 'cards'; title?: string; /** things as they look, side by side */ items: { id: string; title: string; detail?: string; glyph: string; pic?: string; /** the first of what's written in it */ words?: string[]; /** a route's shape, encoded, five places */ line?: string; href: string }[] }
  | { k: 'faces'; items: { id: string; name: string; face: Face; on?: boolean; href: string; /** (4) how close they are, 0 to 1, which is how big they're drawn; and what's waiting from them */ near?: number; says?: string; count?: number }[] }
  // (from here on, only where `can.native` is 3 or more: what a page read by reader.ts is made of. Whatever's typed is told as it's typed, by `id`; `id:enter` is Return, and `id:out` that they've gone on from it)
  | { k: 'head'; text: string; says?: string; href?: string; press?: string; acts?: Act[] }
  /** A map that can be moved, and what's on it can be pressed, dragged and put there: `chart.ts` says what comes back. */
  | ({ k: 'chart'; label: string } & Chart)
  /** (3) Astra's bike and rider, which the app draws from the engine's own record of them, in base 64. Turned about, it says which way it's left: `{id, value: '120'}`. */
  | { k: 'model'; says: string; record: string; /** degrees round it */ angle: number; /** all, bike, rider or fit (from over it) */ focus: string }
  /** What's being written, a line at a time (`lines.ts`): its bold, its lists and where its words lead are the app's own to change, and it says it all again as it does. */
  | { k: 'write'; label: string; holds?: string; lines: WroteLine[] }
  /** Who it's to: each can be taken out by its `id`, and `options` are people they know who are like what's typed. */
  | { k: 'people'; label: string; items: { id: string; label: string; bad?: boolean }[]; value: string; options: { id: string; label: string; detail?: string }[]; error?: string; acts?: Act[] }
  | { k: 'input'; label: string; kind: 'text' | 'email' | 'url' | 'search' | 'date' | 'time' | 'datetime-local' | 'number' | 'password' | 'tel' | 'long' | 'color'; value: string; hint?: string; error?: string; off?: boolean; /** in it while it's empty */ holds?: string; /** as `autocomplete` */ fill?: string; /** as `inputmode` */ keys?: string; /** a key, typed as it’s written: capitals, and nothing put right or learned */ plain?: boolean; most?: number; min?: string; max?: string; /** what always comes after what's typed: @inflite.ai */ after?: string; /** (14) something's been typed in it, which isn't said back */ typed?: true; /** (4) what was understood of it */ said?: Understood }
  | { k: 'pick'; label: string; on: string; items: { id: string; label: string }[]; hint?: string; error?: string; off?: boolean }
  | { k: 'slide'; label: string; value: number; from: number; to: number; step: number; says?: string; hint?: string; error?: string; off?: boolean }
  | { k: 'note'; text: string; bad?: boolean; acts?: Act[] }
  | { k: 'none'; title: string; text?: string; acts?: Act[]; /** (4) */ glyph?: string }
  | { k: 'going'; label: string; /** 0 to 1; left out while nobody knows */ part?: number; said?: string }
  | { k: 'code'; /** to be copied exactly */ label: string; text: string; /** it opens something, so it’s only copied for a few minutes */ brief?: boolean; hint?: string; acts?: Act[] }
  | { k: 'fold'; label: string; open: boolean; press: string; parts: Part[] }
  | { k: 'card'; parts: Part[]; says?: string; href?: string; press?: string; chosen?: boolean }
  | ({ k: 'ride' } & RideShown)
  // (from here on, only where `can.native` is 7 or more: the rest of Fitness. `fits7()` in ./here.ts. Each file has what its own pages are made of)
  | PlanParts | DoneParts | KitParts | PlannerParts
  // (and only where it’s 8 or more: writing an email, adding something, investments, Library’s inner pages, the rain map, about a chat and the first time. `rest8()`)
  | LetterParts | InvestParts | KeptParts | LateParts | StudioParts | TrustParts | TuneParts
  // (and only where it’s 9 or more: what Fitness begins with. `front9()`)
  | FrontParts
  // (and only where it’s 10 or more: what Library begins with. `rooms10()`)
  | RoomParts
  // (and only where it’s 11 or more: the page Ask makes to answer something. `mind11()`)
  | DeepParts
  | WholeParts
  | NearParts
  | PurseParts
  | AstraParts
  | MindParts
  // (and only where it’s 12 or more: Fitness as seven pages side by side, each with parts of its own inside. `fits12()`)
  | FitsParts
  // (and only where it’s 13 or more: Library as seven pages side by side, with what + offers on each. `shelf13()`)
  | ShelfParts
  // (and only where it’s 14 or more: signing in, and what’s open to anybody. `deep14()`)
  | WayParts
  | { k: 'image'; pic: string; says: string; /** its width over its height */ shape: number }
  // (from here on, only where `can.native` is 4 or more: what came with the pages built from the ground up. `whole()` in ./here.ts)
  /** A month to look over: every day of its weeks, Monday first, with a mark for each sort of thing on it. A week's `href` is all seven. */
  | { k: 'month'; weeks: { href: string; label: string; days: { day: string; n: number; href: string; says: string; /** of the month before or after */ out?: boolean; on?: boolean; marks: Mark[] }[] }[] }
  /** The season as a range of hills, a week to each, that a finger's slid along: what's said of the one it's at goes in place of the figure. `part` is how high, 0 to 1. */
  | { k: 'hills'; title?: string; value?: string; detail?: string; says: string; on: number; items: { label: string; value: string; detail?: string; part: number; /** still to come */ ahead?: boolean; /** a race that week, said on it */ flag?: string; href?: string }[] }
  /** What a session or an activity's made of, side by side: how long each is, how hard (0 to 1), and which of the seven zones. */
  | { k: 'blocks'; says: string; items: { wide: number; high: number; zone: number; label: string }[] }
  /** Their heart, beating at the rate it says. */
  | { k: 'beat'; rate: number; value: string; label: string; detail?: string }
  /** A figure a day, as dots, with what's usual for them as a band behind: all 0 to 1 of what's drawn. */
  | { k: 'dots'; title: string; value?: string; detail?: string; says: string; low?: number; high?: number; items: { label: string; value: string; part: number | null; on?: boolean }[]; href?: string }
  /** A figure over time: slid along, it says what it was then. `part` is 0 to 1. */
  | { k: 'track'; title: string; says: string; items: { label: string; value: string; detail?: string; part: number }[]; tone?: 'up' | 'down'; choose?: { items: { id: string; label: string }[]; on: string } }
  | ({ k: 'drawn' } & Drawn)
  // (from here on, only where `can.native` is 5 or more: the weather, a day at a time. `skied()` in ./here.ts)
  /** The days side by side, and the hours of the one that's picked, which everything under it is about. Another's pressed: `{id: 'day', value: its day}`. Hours go on past 24 for the days after today, as they do for `scene.hours`. */
  | { k: 'sky'; /** where it's for, when it isn't home */ where?: string; big: string; word: string; line?: string; on: string; days: SkyDay[]; /** over its hours: "Today", "Tonight" */ name: string; hours?: SkyHour[]; /** they're on their way, or why there are none */ waiting?: boolean; none?: string; /** where it's looked at first */ at?: number; nights?: [number, number][] }
  /** What's worth a picture of its own about that day, two side by side. */
  | { k: 'dials'; items: Dial[] }
  /** Their places, each with its own weather over the lake. */
  | { k: 'lakes'; title?: string; items: { id: string; name: string; temp?: string; word?: string; href: string; scene?: Scene; left?: Act }[] }
);
/** A day among them. `low` and `high` are words, `from` and `to` how far up all the days there are, and `cool` and `warm` how warm those are to anyone, each 0 to 1. */
export interface SkyDay { day: string; short: string; says: string; glyph: string; chance?: string; low: string; high: string; from: number; to: number; cool: number; warm: number }
/** An hour of it. Each of `t`, `r`, `w` and `g` is how high it's drawn, 0 to 1: how warm, how much rain, the wind and its gusts. `warm` is its colour. */
export interface SkyHour { at: number; time: string; temp: string; word: string; t: number; warm: number; r: number; w: number; g?: number; /** what's said of each */ says: { temp: string; rain: string; wind: string } }
/** What a dial opens: all of the day by the hour, and the days beside it. */
export interface DialMore { value: string; unit?: string; says: string; hours?: { time: string; value: string; part: number; more?: number }[]; /** up the side, from the top */ marks?: [string, number][]; days?: { short: string; value: string; /** where it blows to, in degrees */ turn?: number }[] }
export type Dial = { id: string; title: string; detail?: string; /** all of it, for someone who can't see it */ says: string; more?: DialMore; href?: string } & (
  | { d: 'wear'; value: string; wears: 'coat' | 'jacket' | 'top'; wet?: boolean }
  | { d: 'wind'; value: string; unit: string; /** degrees it blows from */ from?: number }
  | { d: 'sun'; up: string; down: string; from: number; to: number; now?: number }
  | { d: 'scale'; value: string; part: number }
  | { d: 'moon'; value: string; /** 0 new, 0.5 full */ age: number }
  | { d: 'gauge'; value: string; unit: string; part: number }
  | { d: 'words'; value: string; glyph: string }
  | { d: 'tide'; tides: { at: number; time: string; high: boolean }[]; now?: number; note: string }
  | { d: 'range'; value: string; low: string; high: string; usual: string; its: string; /** 0 to 1 along it */ from: number; to: number; at: number }
  | { d: 'map'; spot: Spot });
/** The sort of thing a mark's for, which has its own colour in the app. */
export type Mark = 'event' | 'task' | 'train' | 'person' | 'trip' | 'other';
/** (4) What a page about one thing begins with, up behind the clock: a colour of its own, a picture, a route's shape, a face. */
export interface Hero { sort: Mark | 'note' | 'money' | 'mail' | 'route'; glyph?: string; face?: Face; faces?: Face[]; pic?: string; /** encoded, five places */ line?: string; /** said large on it, and under that */ big?: string; says?: string }
/** A reaction to something said. `n` have given it, and `mine`: this person's among them. `says` is it for whoever's listening: "Love from you and Sam". */
export interface SaidMark { r: string; n: number; mine?: boolean; says: string }
/** What a message answers: which one, whose, its words, and where it is when it isn't on the page. */
export interface SaidRe { id: string; who: string; text: string; href: string }
/** One row of what can be done with a message that's held. Pressed, it's `<id>:<message>`. `more`: it's behind More. */
export interface HoldAct { id: string; label: string; glyph?: string; more?: boolean; kind?: 'danger'; sure?: Act['sure'] }
export interface Said { id: string; me: boolean; who?: Face; text?: string; pic?: string; time: string; /** over it, when the day changes */ day?: string; state?: string; /** anything the app can't draw: opens this page's own */ other?: { label: string; href: string; /** (14) what's pressed instead: it opens over the chat */ press?: string }; /** (4) an invitation, or a plan that's shared: it's answered where it is */ plan?: { title: string; when?: string; detail?: string; glyph?: string; href?: string; /** what they've said */ mine?: 'yes' | 'maybe' | 'no'; says?: string; acts?: Act[] };
  /** (all four only where `marked()` is, and then none of them's in `other`) what it answers */ re?: SaidRe; /** its reactions */ marks?: SaidMark[]; /** a line over its words: "Forwarded" */ over?: string; /** which of `hold.acts` can be done with it, and `mark` where it can be reacted to */ can?: string[] }

export interface Paper {
  /** the path it's for, as the app asked for it */ at: string; title: string; says?: string;
  /** the whole page over the valley, a strip of it at the top, or none */ look: 'full' | 'strip' | 'plain'; scene?: Scene;
  parts: Part[]; /** in the corner */ acts?: Act[]; /** where back goes, if it isn't one of the three places */ up?: { href: string; label: string };
  /** nothing's known yet: the app shows it's opening */ waiting?: boolean;
  /** only the way in (way-in.ts): what's typed out over the lake, one after another */ hello?: string[];
  /** (3) what's open over a page, at `/~over`: it's a menu, and not a sheet */ menu?: boolean; /** (14) and which of the eight shapes a sheet has (parts-deep.ts). Without, it's laid out as a page is */ shape?: Shape; /** (3) the field that's to be typed in at once, by its `id` */ focus?: string;
  /** (4) */ hero?: Hero;
}

/** The paths the app has pages of its own for. Anything else is this page. `:id` is one part of a path. */
export const NATIVE = ['/', '/day/:id', '/week', '/week/:id', '/weather', '/fitness', '/fitness/season', '/fitness/routes', '/fitness/routes/:id', '/people', '/people/chat/:id', '/people/group/:id', '/library', '/ask', '/mail', '/money', '/settings', '/astra', '/astra/ride',
  '/month', '/month/:id', '/item/:id', '/people/:id', '/trip/:id', '/mail/:id', '/fitness/heart', '/fitness/activities/:id', '/fitness/record',
  '/fitness/plan', '/fitness/workouts', '/fitness/workouts/:id', '/fitness/activities', '/fitness/progress', '/fitness/numbers', '/fitness/races', '/fitness/races/:id', '/fitness/gear', '/fitness/gear/:id', '/fitness/friends', '/fitness/routes/new',
  '/mail/new', '/money/held/:id', '/money/company', '/search', '/file/:id', '/space/:id', '/bin', '/weather/map', '/people/chat/:id/about', '/people/group/:id/about', '/welcome',
  '/astra/garage', '/astra/events', '/astra/event/:id', '/astra/times', '/astra/phone', '/settings/jobs', '/settings/jobs/:id', '/settings/likes', '/ask/checked/:id', '/settings/connections', '/settings/recovery', '/settings/storage', '/settings/look', '/settings/lock',
  '/fitness/progress/training',
  '/fitness/progress/power', '/fitness/progress/engine', '/fitness/progress/explore', '/fitness/progress/heart', '/fitness/progress/year/:id', '/fitness/activities/:id/review', '/fitness/you', '/fitness/ride',
  '/weather/day/:id', '/ask/plan/:id', '/ask/earlier', '/ask/memory', '/ask/device', '/ask/job/new', '/ask/job/:id', '/ask/left/:id', '/ask/like/:id', '/ask/more/:id', '/ask/:id',
  '/library/folder/:id', '/mail/box/:id', '/people/mail/:id', '/people/ask', '/fitness/friends/:id',
  '/settings/you', '/settings/notifications', '/settings/rules', '/settings/chats', '/settings/spaces', '/settings/invitations', '/settings/moved', '/settings/bring', '/settings/key', '/settings/changes', '/settings/export', '/settings/delete', '/settings/tools', '/settings/shortcuts', '/settings/access', '/settings/access/:id', '/settings/access/:id/sees', '/settings/assistants', '/settings/assistants/everyone', '/settings/connections/:id', '/settings/iphone', '/settings/iphone/ask', '/settings/fitness', '/settings/mail', '/settings/mail/addresses', '/settings/mail/senders', '/settings/mail/who', '/settings/running', '/settings/people', '/settings/people/first', '/settings/:id', '/settings/spaces/:id', '/settings/people/:id', '/fitness/sources',
  '/astra/mac',
  '/money/bills', '/money/subscriptions', '/money/payments', '/money/accounts', '/money/spent', '/money/spent/:id',
  '/money/held', '/money/income', '/money/income/paid', '/money/income/tax', '/money/income/tax/:id', '/money/ahead', '/money/isa'] as const;
/** Those that came with `can.native` 4. Before that, or where its maker has nothing to say of one as it is, what's on it is read off the web's own. */
export const SINCE4: readonly string[] = ['/month', '/month/:id', '/item/:id', '/people/:id', '/trip/:id', '/mail/:id', '/fitness/heart', '/fitness/activities/:id', '/fitness/record',
  '/fitness/plan', '/fitness/workouts', '/fitness/workouts/:id', '/fitness/activities', '/fitness/progress', '/fitness/numbers', '/fitness/races', '/fitness/races/:id', '/fitness/gear', '/fitness/gear/:id', '/fitness/friends', '/fitness/routes/new',
  '/mail/new', '/money/held/:id', '/money/company', '/search', '/file/:id', '/space/:id', '/bin', '/weather/map', '/people/chat/:id/about', '/people/group/:id/about', '/welcome',
  '/astra/garage', '/astra/events', '/astra/event/:id', '/astra/times', '/astra/phone', '/settings/jobs', '/settings/jobs/:id', '/settings/likes', '/ask/checked/:id', '/settings/connections', '/settings/recovery', '/settings/storage', '/settings/look', '/settings/lock',
  '/fitness/progress/training',
  '/fitness/progress/power', '/fitness/progress/engine', '/fitness/progress/explore', '/fitness/progress/heart', '/fitness/progress/year/:id', '/fitness/activities/:id/review', '/fitness/you', '/fitness/ride',
  '/weather/day/:id', '/ask/plan/:id', '/ask/earlier', '/ask/memory', '/ask/device', '/ask/job/new', '/ask/job/:id', '/ask/left/:id', '/ask/like/:id', '/ask/more/:id', '/ask/:id',
  '/library/folder/:id', '/mail/box/:id', '/people/mail/:id', '/people/ask', '/fitness/friends/:id',
  '/settings/you', '/settings/notifications', '/settings/rules', '/settings/chats', '/settings/spaces', '/settings/invitations', '/settings/moved', '/settings/bring', '/settings/key', '/settings/changes', '/settings/export', '/settings/delete', '/settings/tools', '/settings/shortcuts', '/settings/access', '/settings/access/:id', '/settings/access/:id/sees', '/settings/assistants', '/settings/assistants/everyone', '/settings/connections/:id', '/settings/iphone', '/settings/iphone/ask', '/settings/fitness', '/settings/mail', '/settings/mail/addresses', '/settings/mail/senders', '/settings/mail/who', '/settings/running', '/settings/people', '/settings/people/first', '/settings/:id', '/settings/spaces/:id', '/settings/people/:id', '/fitness/sources',
  '/astra/mac',
  '/money/bills', '/money/subscriptions', '/money/payments', '/money/accounts', '/money/spent', '/money/spent/:id',
  '/money/held', '/money/income', '/money/income/paid', '/money/income/tax', '/money/income/tax/:id', '/money/ahead', '/money/isa'];
/** And of those, only where the app can lock things (`can.locks`), which is a word of its own and not a number. */
export const LOCKS: readonly string[] = ['/settings/lock'];
/** And of those, with 6. */
export const SINCE6: readonly string[] = ['/fitness/record'];
/** And with 7. */
export const SINCE7: readonly string[] = ['/fitness/plan', '/fitness/workouts', '/fitness/workouts/:id', '/fitness/activities', '/fitness/progress', '/fitness/numbers', '/fitness/races', '/fitness/races/:id', '/fitness/gear', '/fitness/gear/:id', '/fitness/friends', '/fitness/routes/new'];
/** And with 8. */
export const SINCE8: readonly string[] = ['/mail/new', '/money/held/:id', '/money/company', '/search', '/file/:id', '/space/:id', '/bin', '/weather/map', '/people/chat/:id/about', '/people/group/:id/about', '/welcome',
  '/astra/garage', '/astra/events', '/astra/event/:id', '/astra/times', '/astra/phone', '/settings/jobs', '/settings/jobs/:id', '/settings/likes', '/ask/checked/:id', '/settings/connections', '/settings/recovery', '/settings/storage', '/settings/look'];
/** And with 14: what was read off the web's own until then, and still is for an app from before, whose maker says it has nothing. Each of these is in SINCE4 as well. */
export const SINCE14: readonly string[] = ['/fitness/progress/training',
  '/fitness/progress/power', '/fitness/progress/engine', '/fitness/progress/explore', '/fitness/progress/heart', '/fitness/progress/year/:id', '/fitness/activities/:id/review', '/fitness/you', '/fitness/ride',
  '/weather/day/:id', '/ask/plan/:id', '/ask/earlier', '/ask/memory', '/ask/device', '/ask/job/new', '/ask/job/:id', '/ask/left/:id', '/ask/like/:id', '/ask/more/:id', '/ask/:id',
  '/library/folder/:id', '/mail/box/:id', '/people/mail/:id', '/people/ask', '/fitness/friends/:id',
  '/settings/you', '/settings/notifications', '/settings/rules', '/settings/chats', '/settings/spaces', '/settings/invitations', '/settings/moved', '/settings/bring', '/settings/key', '/settings/changes', '/settings/export', '/settings/delete', '/settings/tools', '/settings/shortcuts', '/settings/access', '/settings/access/:id', '/settings/access/:id/sees', '/settings/assistants', '/settings/assistants/everyone', '/settings/connections/:id', '/settings/iphone', '/settings/iphone/ask', '/settings/fitness', '/settings/mail', '/settings/mail/addresses', '/settings/mail/senders', '/settings/mail/who', '/settings/running', '/settings/people', '/settings/people/first', '/settings/:id', '/settings/spaces/:id', '/settings/people/:id', '/fitness/sources',
  '/astra/mac',
  '/money/bills', '/money/subscriptions', '/money/payments', '/money/accounts', '/money/spent', '/money/spent/:id',
  '/money/held', '/money/income', '/money/income/paid', '/money/income/tax', '/money/income/tax/:id', '/money/ahead', '/money/isa'];
export const isNative = (path: string): boolean => { const p = path.split('/'); return NATIVE.some((n) => { const w = n.split('/'); return w.length === p.length && w.every((x, i) => x === p[i] || x === ':id' && /^[\w.:~-]+$/.test(p[i]!) && !['new', 'ask', 'mail'].includes(p[i]!)); }); };
/** As much as one paper may be, as JSON. */
export const MOST = 256 * 1024;
