// Investments moving here from the older InFlite, in words, and the one question only they can answer. The page, and every
// other area's words, are in ./moved.ts and ../screens/settings/moved.tsx: what's here is joined on there. Nothing here reads anything.
import type { AnswerOf } from '@inflite/contract';

type Part = AnswerOf<'moves.list'>['moves'][number]['parts'][number];

export const MONEY = {
  name: 'your investments', title: 'Move your investments here', says: ['Your investments and savings show here, but they’re still kept in the older InFlite. Moving them makes this their home, so you can write down buys, sales and interest here.'],
  happens: ['Every number is checked on both sides first, to the penny', 'Price alerts and the evening’s summary come from here instead', 'Nothing in the older InFlite is deleted', 'You can go back'], stays: ['Your goal and what you add each month. Those were kept on your old phone, so set them again in Looking ahead.'], go: 'Move my investments',
  here: 'Your investments live here now', kept: ['What you write down here doesn’t go back to the older InFlite.'], back: ['Your investments will be kept in the older InFlite again, and it tells you about prices.', 'How many you have, what they cost and your balances are sent there first. You can move again later.'],
};

/** Two numbers that can't both be right: the older one's, and what the buys written here come to (services/core/src/money-moves.ts asks it). Null for anything else that wants an answer. */
export function buysAsked(p: Pick<Part, 'id' | 'note' | 'needs' | 'held'>): { note: string; keep: string; remove: string; under: string; said: { keep: string; remove: string } } | null {
  const [, there] = p.id === 'gen1-markets' && p.needs === 'answer' && !p.held && / (\S+) in the older InFlite, and the buys you wrote here come to \S+\.$/.exec(p.note ?? '') || []; if (!there) return null;
  return { note: p.note!, keep: 'Use my buys', remove: `Keep ${there}`, under: `Nothing else waits for this. If you keep ${there}, the buys you wrote are listed in Changes.`, said: { keep: 'Your buys are back', remove: `Kept ${there}` } };
}
/** What live says of buys that are kept while they're away: nothing to be put right first, so there's nothing to press beside it. */
export const keptFor = (note: string | undefined) => !!note && / go(?:es)? back if you move again\.$/.test(note);
/** What going back would leave, for the sheet that asks: live's own words for it, with the numbers. */
export const leavesSaid = (p: Pick<Part, 'id' | 'state' | 'note' | 'needs'>): string[] => p.id === 'gen1-markets' && p.state === 'moved' && !p.needs && p.note ? [p.note] : [];
