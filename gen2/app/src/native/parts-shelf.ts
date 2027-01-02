// (can.native 13) What the app's Library is made of: seven pages side by side, as Fitness's are, each one part of its own (./parts-fits.ts). The same in ios/Native/Sums/ShelfBits.swift, and held
// together by the made-up pages in ios/Fixtures/papers. What has to be so of all of them is in app/test/native-shelf-good.ts (`isShelf`), and what's pressed in ios/Native/NATIVE.md: `page` says which
// of them is open, and what's pressed as `page:mail` goes to that one, which the app does by itself. Every figure and word comes ready to be shown; only shapes are worked out in the app.
import type { Act, Face, Part } from './paper.ts';
import type { Due, PostRow } from './parts-rooms.ts';

/** The seven, in this order, always all of them but Mail, which isn't there for a guest nor where mail isn't turned on. A page's `id` is its name here. */
export type ShelfId = 'all' | 'mail' | 'money' | 'files' | 'notes' | 'lists' | 'trips';
/** A row that opens something, with an arrow at its end: “All your files”, or “Updates, 9 unread”. */
export interface ShelfDoor { id: string; title: string; text?: string; href: string }
/** What every page has. Always one of `got`, `none` and `waits`, and never two. */
type Of<K extends string, G> = {
  k: K; /** in the bar */ label: string; /** the bar's button, for whoever's listening. It begins with `label` */ says: string;
  got?: G; /** there's nothing to draw, or it couldn't be read, or it's hidden: what that is, and what would change it */ none?: { title: string; text?: string; acts?: Act[] }; /** it isn't known yet */ waits?: true;
  /** before its picture: what there is to say on this page alone (little room left, what's on its way up). Notes only, `say` and `list` */ now?: Part[];
  /** the rows at its foot, which open all of that sort */ doors?: ShelfDoor[];
  /** what + offers on this page: always a menu, this page's own first (one, or Money's and Files' two), and then the rest in the order they're always in */ add: Act;
};
/** What wants doing, and a line of each. Its line, covers and small pictures are drawn from the other pages of this same paper. */
export interface ShelfAll {
  /** not there till Mail and Money are both known, as nothing's said to be quiet till then */ title?: string; text?: string; /** what's known of when it asks about */ then?: string; /** something wants doing: its first bar is orange */ lit?: true; /** two at most, the first of them `go` */ acts?: Act[];
  /** at the end of Money's heading: “£412” and “left”, or “Hidden” alone. Its line is drawn where Money has one, and the heading isn't there where Money has nothing */ money?: { value: string; unit?: string };
  /** at the end of Files' heading: “The lake, yesterday”. Not there with no files */ files?: { end: string };
  /** in the bar's order. Mail only where the title's about something else and there's something new */ lines: { to: 'mail' | 'notes' | 'lists' | 'trips'; title: string; text: string; value?: string; unit?: string }[];
  /** kept at the top: six at most, and only their names */ top: { id: string; title: string; href: string; sealed?: true }[];
}
/** Whoever wants an answer, or wrote last. `title` and what's after it are said while it's the one that's chosen, which the first is, but where there's nothing new. */
export interface ShelfFace { id: string; face: Face; /** under it, short */ name: string; /** and when, short: “40 min ago”, “18 Dec” */ time: string; title: string; /** what they wrote */ says: string; /** what's known of the day it asks about */ then?: string; /** it wants an answer */ asks?: true; href: string; acts: Act[] }
export interface ShelfMail {
  /** one to five, the newest first after whoever wants an answer. At most the letters that are unread, or with nothing new the last three to write */ faces: ShelfFace[]; /** how many are new */ unread: number;
  /** nothing's new: what's said in place of the first one's, till one's chosen */ quiet?: { title: string; text: string }; /** the rest of the inbox, 12 at most, and none of those above */ rows: PostRow[];
}
export interface ShelfMoney {
  value: string; /** always there: “left this month” */ says: string; /** both, for whoever's listening */ about: string;
  /** as Money in ./parts-rooms.ts has them: one for each day so far, how high from 0 to 1; none where the month isn't known whole */ days: { label: string; value: string; part: number }[]; long: number; last?: number; zero?: number; /** late ones first, six at most */ bills: Due[];
  /** where it went, largest first and what's left of it last (`other`, in grey): two to four. `part`s add up to 1. Only where it's known */ spent?: { id: string; label: string; value: string; part: number; /** (with `more` only) its colour, 0 to .7; not there is grey */ ink?: number }[];
  /** (only where `purses()`: ./here.ts) what can be tapped, tried and turned to. With it, `days`, `long`, `last`, `bills`, `value` and `says` are from one pay to the next, and `days` and `long` may be as many as 50 */ more?: ShelfPurse;
}
/** What Money has more of, for an app whose `can.purse` is there. Each part is sound by itself: the app leaves out one that isn't, and the rest of Money stays. What's chosen there (a colour, a cost, the year) is its own and is never told to the page. */
export interface ShelfPurse {
  /** every day there's a `days` for: “22 December” */ dates: string[];
  /** the same ids as `spent`, in its order */ sorts?: ShelfSort[];
  try?: ShelfTry; year?: ShelfYear;
  /** the one thing offered or asked, under the bills: two buttons at most, the first gold */ offer?: { text: string; then?: string; acts: Act[] };
  /** quiet lines after Try a cost and The year, four at most */ rows?: { id: string; title: string; text: string; amount?: string; href?: string; act?: Act }[];
}
/** One colour of the strip, tapped. */
export interface ShelfSort {
  id: string; /** 0 to .7; not there is grey */ ink?: number; value: string; /** “on food, £24 less than usual” */ says: string; about: string;
  /** its own line, as far as payments have been seen, which may be a day or three short of Money's own. It and `was` are on one scale, 0 to 1 */ days: number[]; /** one for each of `days`: “£265 by 21 December” */ at: string[]; was?: number[]; wasName?: string;
  /** six at most; pressed with `sort:<id>` */ rows: { id: string; title: string; when: string; amount: string }[]; more?: { title: string; href: string }; /** “Sorted from names. Tap one to change it.” */ note?: string;
}
/** A cost, tried: what it would leave a day. */
export interface ShelfTry {
  act: string; /** a day to a place from today to the day before payday */ days: string[]; /** which step it opens at */ from: number;
  /** a step at a time, 30 at most */ costs: { cost: string; day: string; says: string; is: 'easy' | 'just' | 'tight' | 'over' | 'plain'; /** how high the dotted line ends, on the line's own scale; below 0 is under nothing, -1 at the least */ end: number; title: string; /** `wait` is said of it, and not `or` */ wait?: true }[];
  wait: string; or: string; /** what it goes by, where there's no balance to check it with */ note?: string; /** Remind me then, and Never mind */ acts: [Act, Act];
}
export interface ShelfYear {
  value: string; says: string; about: string; /** which of `months` is this one */ now: number; /** “The year”, “£1,750 kept so far” */ row: { title: string; text: string }; /** “Back to December” */ back: string;
  /** twelve at most */ months: { id: string; short: string; /** -1 to 1; null is a gap */ part: number | null; title: string; text: string; going?: true; partly?: true }[];
  /** under it: bills a good way off, and any that's gone up. Five at most */ ahead?: { id: string; title: string; says: string; amount: string; href?: string }[]; by?: { text: string; acts: Act[] };
}
/** What their files take up, and of what: two to four, whose `part`s add up to 1. */
export interface ShelfSpace { value: string; says: string; sorts?: { id: string; label: string; value: string; part: number; ink?: number }[] }
export interface ShelfFiles {
  /** what isn't in a folder, newest first, ten at most: one at least. `is`: “PDF, 240 KB” */ items: { id: string; title: string; /** not there only as the app has kept it (./shelf-kept.ts), where it isn't known to be so all day */ when?: string; is?: string; glyph: string; pic?: string; sort: 'paper' | 'picture' | 'other'; href: string }[];
  /** what runs out, soonest first: “Expires in March, in Papers” */ ends: { id: string; title: string; says: string; href: string }[];
  /** three at most. `two`: the newest things in it, the newest first; left out until it's known. `is`: a few letters for one that's no picture, “PDF” */ folders: { id: string; title: string; says: string; href: string; two?: { pic?: string; is?: string }[] }[];
  /** under three files, the gold button */ act?: Act;
  /** (only where `purses()`) the room they take */ space?: ShelfSpace;
}
export interface ShelfNotes {
  /** newest first, six at most: the first is the one that's large, with as much as 700 of its `words`; of the rest `words` is one line. `sealed`: it has its lock. `shut`: and it isn't open here, so nothing of it is in this paper */
  items: { id: string; title: string; words?: string; /** not there only as the app has kept it, by its name alone: what's in it is grey then */ when?: string; href: string; sealed?: true; shut?: true }[]; /** what opens them, where the first is shut */ act?: Act;
}
export interface ShelfLists {
  /** which of them the bar and All go by: the newest with something left, or the first where all are done */ now: number;
  /** the first is the one that's large. In the order they were in as Library opened. `done` and `of` count to-dos as well as ticks; 0 of 0 has nothing on it, or can't be read here. `says`: “8 of 14 done”; `left`: “6 left” or “Done”. Neither is there only as the app has kept it, by its name alone: it's 0 of 0 then too, and nothing's said of what's on it, nor that nothing is */
  lists: { id: string; title: string; done: number; of: number; says?: string; left?: string; href: string; sealed?: true; /** what's left, and what's been ticked since they came, 12 at most. `off`: only to be looked at */ items: { id: string; text: string; on: boolean; off?: true }[]; /** the last line of them, which opens it: “and 9 more”, “and 2 to-dos” */ more?: string }[];
}
export interface ShelfTrips {
  /** the large figure: “17”, “Today”, “Day 2”. Not there where it has no dates: its name's large then */ value?: string; /** beside it: “days to Whitby”, “in Whitby” */ unit?: string; /** “8 to 10 January. Shared with Ada”, or “No dates yet” */ text?: string; name: string; href: string;
  /** `side`: how far over it stands, 0 home and 1 there. `gap`: how far below it the next one is in points, or the line's end below the last (0: it ends there). `day`: the heading over it, where a day begins */ stops: { id: string; title: string; text?: string; day?: string; side: number; gap: number }[];
  /** which side the line ends at, where it goes on past the last of them */ end?: number; /** how far they've come: `part` of the way from that stop to the next. Not there before it begins */ now?: { after: number; part: number };
  /** what's between the fourth and the last, where there are more than seven: “and 5 more”. `stops` is five then */ more?: string;
  /** “3 of 12 packed” */ pack?: { done: number; of: number; says: string; href: string }; /** the trips after it, soonest first, and then those that are over, the last first: five at most */ rows: { id: string; title: string; text: string; href: string }[];
}
/** (`id` is one of the seven, in their order: a type that said so couldn't be told from every other part's by those that put one together) */
export type ShelfParts = { id: string } & (Of<'shelfAll', ShelfAll> | Of<'shelfMail', ShelfMail> | Of<'shelfMoney', ShelfMoney> | Of<'shelfFiles', ShelfFiles> | Of<'shelfNotes', ShelfNotes> | Of<'shelfLists', ShelfLists> | Of<'shelfTrips', ShelfTrips>);
/** Each page's own kind, in the pages' order. */
export const SHELF_KINDS: readonly ShelfParts['k'][] = ['shelfAll', 'shelfMail', 'shelfMoney', 'shelfFiles', 'shelfNotes', 'shelfLists', 'shelfTrips'];
/** And their names, in the same order. */
export const SHELF_IDS: readonly ShelfId[] = ['all', 'mail', 'money', 'files', 'notes', 'lists', 'trips'];
