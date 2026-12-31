/** The glyph for something in an answer. An event has no sort of its own, so its name says what it is: a train, a meal, a drive. Only those the iPhone app has are named (MindGlyphs). */
import { glyphOf, type Thing } from '../../../parts/kinds.ts';

const SIGNS: readonly (readonly [RegExp, string])[] = [
  [/\b(trains?|station|rail)\b/i, 'train'], [/\b(flights?|fly|flying|airport)\b/i, 'plane'], [/\b(ferry|boat)\b/i, 'boat'], [/\b(bus|coach to)\b/i, 'bus'],
  [/\b(coffee|café|cafe)\b/i, 'coffee'], [/\b(dinner|lunch|breakfast|brunch|supper|tea with|meal|restaurant|curry|pizza|barbecue|bbq)\b/i, 'meal'],
  [/\b(swim|swimming)\b/i, 'swim'], [/\b(ride|riding|cycle|cycling|bike)\b/i, 'bike'], [/\b(run|running|jog|parkrun)\b/i, 'shoes'],
  [/\b(drive|driving|car|garage|mot)\b/i, 'car'], [/\b(collect|pick up|drop off|shopping|shop)\b/i, 'bag'], [/\b(birthday|party|present)\b/i, 'gift'],
  [/\b(concert|gig|band)\b/i, 'music'], [/\b(cinema|theatre|film|show|match|tickets?)\b/i, 'ticket'], [/\b(hotel|check in|b&b)\b/i, 'bed'], [/\b(camping|campsite)\b/i, 'tent'],
  [/\b(work|office|meeting|interview|stand-?up)\b/i, 'work'],
];
/** What's sealed says nothing about itself, so neither does its glyph. */
export function signOf(x: Thing & { sealed?: boolean }): string {
  const plain = glyphOf(x); if (x.sealed || x.type !== 'event' && x.type !== 'activity') return plain;
  return SIGNS.find(([is]) => is.test(x.title ?? ''))?.[1] ?? plain;
}
