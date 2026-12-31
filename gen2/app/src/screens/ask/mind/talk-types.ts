// What makes what's been asked one talk (the approved design's sections 3 and 4). The talk is every `Minded` there is since they last began something new (./store.ts), and these are what's known of it besides.
// Only shapes are here, so that whoever draws it and whoever thinks about it agree on them.

/** What something they've said does to the page they said it on. `new`: there was none. `change`: that page, different. `ask`: a question about it, so its answer takes the title and nothing else goes. `add`: something more joins it. `on`: something else, on a page of its own in the same talk. */
export type Sort = 'new' | 'change' | 'ask' | 'add' | 'on';
/** What InFlite does by itself, with no model: back to the page before; put back what was kept; leave it as it was; where they'd got to; and not to send it, inside the ten seconds. */
export type Plain = 'back' | 'putback' | 'leave' | 'where' | 'wait';
/** Something that holds for as long as the talk does, in their words. `of`: which thing they said it in. One that rules can't read is only `words`, which the model's told and no row is marked by. */
export interface Limit { of: string; said: string; /** things it's not held to, by their ids: what they asked for all the same, and are still saying more of */ but?: readonly string[]; is: { no: 'day'; day: number | string } | { no: 'before' | 'after'; at: number; /** it's to be over by then, and not only begun */ ends?: true } | { no: 'longer'; minutes: number } | { no: 'who'; name: string } | { no: 'words' } }
/** What the page says after gold: "It's in your week", "Saturday, eight until 10:20.", and what they might say next, two at most. */
export interface After { title: string; says?: string; next: string[] }
/** Something that's to go to somebody, and hasn't yet. `till`: when it does, in ms. */
export interface Sending { id: string; to: string; till: number }
