// How they are, as Ask holds it, and what the one gate goes by. Only shapes are here, so that whoever reads it, keeps it, holds a session to it and draws it agree on them.
import type { Session, Sport, Workout } from '@inflite/contract';
import type { Clock } from '../when.ts';
import type { Used } from '@inflite/fit';
import type { Usual } from '../mind/usual.ts';
import type { Wellness } from '../mind/well.ts';
import type { Change, Once, Reply } from '../mind/types.ts';

export type Is = 'ill' | 'hurt' | 'worn out' | 'expecting' | 'well';
/** Who it's from: both readers, one of them, themselves by a button, or Fitness. */
export type By = 'both' | 'words' | 'model' | 'them' | 'fitness';
export interface HowYouAre {
  is: Is; /** what of them, in a word of theirs: "cold", "knee" */ part?: string; /** the day they said it, and not the day it began */ since: string; /** what they said, word for word. It's never shown, sent or given to the model */ quote: string; by: By; /** only one of the two readers took it that way, so it's a question until they answer it, and no page says that it's so */ asks?: true;
  /** the last day they said that it still is */ still?: string; /** Fitness's own says which sports it stops, and that nothing at all is to be done */ sports?: readonly Sport[]; worse?: true;
  /** when they said it, in ms: only what they'd said before that can be over by it */ at?: number; /** expecting, and they've said something since of their own body that isn't that: it's still gone by, and never said again */ hush?: true; /** expecting, and only asked about: the day they last said that they're fine */ fine?: string;
}
/** What's kept, locked, on this phone. `well`: when they last said that they're well, in ms: nothing they'd said before that counts. `asked`: the day it was asked about as InFlite was opened, which is done once. `no`: words of theirs that something was made of, and they said wasn't so, with when they did: it's good for a few days, as the same words may be true by then. `is` is the worst of it, and `also` whatever else there is: a knee and a cold are two things, and one getting better says nothing of the other. */
export interface HeldHow { v: 1; account: string; epoch: number; at: number; is: HowYouAre | null; also?: readonly HowYouAre[]; well?: number; asked?: string; no?: readonly NotSo[] }
export interface NotSo { words: string; at: number }

/** What the model said of one thing they've said, once it's been held to their words. Null: nothing that can be gone by. */
export interface Read1 { whose: 'me' | 'other' | 'nobody'; is: Is; when: 'now' | 'past' | 'later'; words: string }
/** How they are as far as anybody can tell, by all there is. `how` is what every look-up goes by: `surely`, no hard way at all; `maybe`, the easy one and a question. */
export interface Weighed { how: Wellness; is: HowYouAre | null; /** whatever else there is, beside the worst of it */ also?: readonly HowYouAre[]; /** the two don't agree, or it was days ago: they're asked */ asks?: true; /** they've said in this very thing how they are */ just?: true; /** they've said that they're better, and something's over by it */ cleared?: true; /** they've said that something's over, and that isn't certain: it's asked about there and then, and nothing's changed */ now?: true; /** the second reader hasn't read what they've just said. It does before any session goes by, and otherwise by itself once the page is made, so that nobody waits; and no line says that it's so until then */ owed?: true }

/** The line under the title. `heard`: what VoiceOver says. */
export interface HowLine { says: string; heard: string }
/** What a page has of it (`Minded.how`). `line`: it was so when the page was made. `asks`: the page is that question, and `wants` is what they'd asked for. `rest`: the page is the one with the two equal ways, and this is the session it's of. */
export interface HowOn { line?: HowLine; asks?: { is: HowYouAre; wants: string; /** by InFlite, as it was opened */ opened?: true }; rest?: Resting; /** what they'd asked for, where it was held back: it's asked for again if they say that they're fine */ wants?: string }
export interface Resting { session: string; day: string; sport: Sport; minutes: number; name: string }

/* ---- the gate ---- */
type Act = NonNullable<Change['acts']>[number];
/** What an act does to their training, said by whoever makes it. `no`: nothing, or only ever easier. `plan`: it makes sessions that can't be seen here. Otherwise it's one session, and `with` is the same act with another workout in it. An act that says nothing can't be measured. */
export type Trains = 'no' | 'plan' | { day: string; sport: Sport; workout: Workout; /** the session it takes the place of */ over?: string; /** it was made easier than they'd asked, for how they are */ eased?: true; with(w: Workout): Act };
export interface Sized { minutes: number; load: number; hard: boolean; /** the hardest any of it is, as a share of what they can hold for an hour */ top: number }
/** One session that a change would put, move or alter. `at`: its step's id or its act's words. With no `is`, it can't be measured. */
export interface Trained { at: string; by: 'step' | 'act'; does: 'made' | 'moved' | 'altered' | 'plan' | 'written'; day?: string; sport?: Sport; workout?: Workout; /** the session or the thing in the diary it's of */ of?: string; is?: Sized }
/** What the gate needs to have read, all of it once. */
export interface GateSeen { how: Weighed; clock: Clock; numbers: Used; sessions: ReadonlyMap<string, Session>; usual(sport: Sport): Usual;
  /** what they asked for */ wants?: string; /** Fitness isn't set up here, so there are only things in the diary */ bare?: true; /** their plan couldn't be read just now */ blind?: true }
/** What comes of it. `easier`: this instead. `page`: none of it's offered, and this is the page. */
export type Gated = { is: 'same' } | { is: 'easier'; change: Change; reply: Reply; day?: string } | { is: 'page'; reply: Reply; how?: HowOn; day?: string; /** the easy one, for once they've said yes */ once?: Once };
