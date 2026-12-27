// What Ask says could be asked of it, one at a time and in no order: every one is something it understands, whoever's asking
// (test/asks.test.ts tries them all), and pressing it asks it. By the clock where they are, as the hellos on the way in are.
import { by } from './hellos.ts';

/** With hours, only from the one until the other. */
export const ASKS: readonly (readonly [say: string, from?: number, until?: number])[] = [
  ['What have I forgotten?'], ['Plan my week'], ['When’s best for a ride this week?'], ['Am I getting fitter?'], ['When do the clocks change?'],
  ['When am I next free?'], ['When am I free this week?'], ['What’s on this weekend?'], ['What have I got on next week?'], ['Will it rain on Saturday?'],
  ['Whose birthday is next?'], ['Any new mail?'], ['What bills are due this week?'], ['What did I spend this month?'], ['How are my investments doing?'], ['How far did I ride this week?'],
  ['Plan Saturday around a long ride and dinner at seven'], ['Remind me to water the plants tomorrow at 6pm'], ['Remind me to put the bins out every Tuesday'], ['What’s the weather like this weekend?'],
  ['Lunch with a friend on Friday at 1'], ['Schedule a 45 minute run tomorrow at 7am'], ['How long until Christmas?'], ['What’s 15% of 240?'],
  ['What should I do today?', 5, 17], ['What’s on today?', 5, 12], ['Do I need a coat?', 5, 12], ['What’s next?', 7, 17], ['Am I free this evening?', 11, 18], ['What’s left to do today?', 13, 21],
  ['What’s on tomorrow?', 16, 24], ['Will it be dry tomorrow?', 16, 24], ['Am I free tomorrow?', 18, 24],
];
/** Those there are at this hour, one that's only for now first. */
export const asks = (hour: number, chance?: () => number): string[] => by(ASKS, hour, chance).map((x) => x[0]);
