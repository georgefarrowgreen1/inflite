// Every word that InFlite says of how they are: the line under a title, the question, and the two ways on. All of it's set, none of it's a model's, and nothing they said is ever said back as anything else. Pure.
import { NOT_HURT, NOT_ILL } from '../../../parts/fit/stopped.ts';
import { addDays, daysFrom, dateName, weekdayName, within, dayName } from '../../../parts/words.ts';
import { isImWell } from '../mind/well.ts';
import type { HowLine, HowYouAre, Resting } from './how-types.ts';

export const YES = 'Yes', FINE = 'I’m fine', EASY = 'Make it easy', TELL_ILL = 'Tell Fitness I’m ill', TELL_HURT = 'Tell Fitness I’m hurt', TELL_WELL = 'Tell Fitness I’m better';
/** "today", "yesterday", "Monday", "14 December": the day they said it, so never one to come. */
const sinceSaid = (day: string, today: string): string => { const n = daysFrom(day, today); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? weekdayName(day) : dateName(day, today); };
/** What they called the part that hurts, where it's one word. */
const partOf_ = (is: HowYouAre): string | undefined => is.part && /^\p{L}{2,14}$/u.test(is.part) ? is.part : undefined;
/** What they may be told that they said: never a question, never what only the lists made of their words, as a list can't tell their own cold from a friend's, and never that they're expecting once they've said something else of it. */
export const told_ = (is: HowYouAre | null): HowYouAre | null => is && !is.asks && is.by !== 'words' && !is.hush ? is : null;
/** “Not well, since today”. Nothing for somebody who's well, or where it isn't known for certain, as it would tell them something they may not have said. */
export function howSaid(is: HowYouAre | null, today: string): HowLine | undefined {
  if (!is || is.is === 'well') return undefined; const since = `, since ${sinceSaid(is.since, today)}`, part = partOf_(is);
  const says = is.is === 'ill' ? `Not well${since}` : is.is === 'hurt' ? `${part ? `Hurt ${part}` : 'Hurt'}${since}` : is.is === 'worn out' ? `Worn out${since}` : 'Expecting'; return { says, heard: `How you are: ${within(says.charAt(0).toLowerCase() + says.slice(1))}` };
}
/** The question. `was`: they'd said it before now, so it may have gone; otherwise it's asked as something that may be so, as only one reader took it that way. */
export function askHow(is: HowYouAre, was: boolean): string {
  const part = partOf_(is); if (is.is === 'ill') return is.part === 'cold' ? was ? 'Still got a cold?' : 'Have you got a cold?' : was ? 'Still not well?' : 'Are you unwell?';
  if (is.is === 'hurt') { const many = !!part && /[^s]s$/.test(part); return part ? was ? `${many ? 'Do' : 'Does'} your ${part} still hurt?` : `${many ? 'Do' : 'Does'} your ${part} hurt?` : was ? 'Does it still hurt?' : 'Does something hurt?'; }
  // (nobody's asked whether they're expecting)
  return is.is === 'worn out' ? was ? 'Still worn out?' : 'Are you worn out?' : 'Should this be an easy one?';
}
/** Whether what they've said is one of the two buttons, or just that. */
export const saidYes = (t: string): boolean => /^\W*(?:yes|yep|yeah|still|i am|it does|they do)\W*$/i.test(t.replace(/’/g, "'")), /** (a bare “no” is an answer only to a question: on a page that offers a rest it's no to the rest, and says nothing of how they are) */ saidNo = (t: string): boolean => /^\W*(?:no|nope|no thanks|no thank you|neither)\W*$/i.test(t), saidFine = (t: string): boolean => /^\W*(?:i'm fine|i am fine)\W*$/i.test(t.replace(/’/g, "'")) || isImWell(t);
/** The day in the middle of a line: "today", "tomorrow", "Thursday", "Thursday 14 January". */
export const dayIn_ = (day: string, today: string): string => { const n = daysFrom(today, day); return n >= 0 && n < 2 ? within(dayName(day, today)) : n < 7 && n > 0 ? weekdayName(day) : within(dayName(day, today)); };
/** The same, with "on" where it wants one. */
export const onDay = (day: string, today: string): string => daysFrom(today, day) < 2 ? dayIn_(day, today) : `on ${dayIn_(day, today)}`;
/** The two equal ways, and what each is once it's pressed. */
export const restSaid = (r: Pick<Resting, 'day'>, today: string): string => `Rest ${onDay(r.day, today)}`;
export const easySaid = (r: Pick<Resting, 'day'>, today: string): string => `Make ${dayIn_(r.day, today)} easy`;
/** Days that it's kept without being asked about. */
export const DAYS_ON = 3;
/** It was said, or said to be so still, long enough ago that it may have gone. Expecting lasts. */
export const mayHaveGone = (is: HowYouAre, today: string): boolean => is.is !== 'expecting' && is.by !== 'fitness' && today >= addDays(is.still ?? is.since, is.is === 'worn out' ? 1 : DAYS_ON);

/** The one line that whatever writes the answer is given of it. It names no illness, and it's hidden from anything written to somebody. */
export const NOT_AT_BEST = 'They aren’t at their best, so anything to train by is easy and under an hour. Don’t say why.';

/* ---- what the gate's pages say ---- */
type Kind = Pick<HowYouAre, 'is'> | null;
/** Why it's an easy one, and until when something waits. Only what they've said themselves is said back. */
export const easyWhy = (is: Kind): string => is?.is === 'ill' ? 'Easy, as you’re not well.' : is?.is === 'hurt' ? 'Easy, as something hurts.' : is?.is === 'worn out' ? 'Easy, as you’re worn out.' : 'Easy is best for now.';
export const until_ = (is: Kind): string => is?.is === 'hurt' ? 'until it’s better' : is?.is === 'worn out' ? 'until you’re rested' : is?.is === 'ill' ? 'until you’re better' : 'for now';
export const notWhile = (is: Kind): string => is?.is === 'ill' ? NOT_ILL : is?.is === 'hurt' ? NOT_HURT : is?.is === 'worn out' ? 'Not while you’re worn out' : 'Easy is best for now';
export const waitTitle = (is: Kind): string => is?.is === 'expecting' ? 'Ask your midwife or doctor first' : `That can wait ${until_(is)}`;
export const leftOut = (what: string, is: Kind): string => `“${what}” is left out ${until_(is)}.`;
/** “An easy hour on Thursday”, “An easy 40 minutes today”. */
export const easyTitle = (minutes: number, day: string | undefined, today: string): string => `An easy ${minutes === 60 ? 'hour' : `${minutes} minutes`}${day ? ` ${onDay(day, today)}` : ''}`;
export const LATER = 'Only if you’re better by then.', SHORTER = 'Even shorter', JUST_REST = 'Can I just rest?', NOTHING = 'Nothing’s been added or changed.', CANT_LOOK = 'I can’t look at your plan just now, so nothing’s been changed.', THE_EASY = 'This is the easy one, unless you’re fine.', NOT_CHANGED = 'Nothing’s been changed.', GLAD = 'Glad you’re better', GLAD_OF = 'Glad that’s better', AS_YOU_LIKE = 'Just as you like', STILL_EASY = 'Good to hear', PLENTY = 'Easy is still plenty for now.', IF_TO_TRAIN = 'If you’d be training, easy is best for now.', PUT_BACK = 'Put it back', THIS_WEEK = 'What’s on this week?';
