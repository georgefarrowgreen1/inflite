// The valley where they live, for any page the app draws: today's own forecast, which is on this device already, and none at all when they've hidden the weather.
import { onceIf } from '../parts/once.ts';
import { me } from '../data.ts';
import { hello } from '../native.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { NONE, shown } from '../parts/shows.ts';
import { addDays } from '../parts/words.ts';
import type { Scene, View } from './paper.ts';
import { ofDay, sceneOf } from './scene.ts';
import { shapesIf } from './shape.ts';

/** Whether the app has the glass look, and the parts of a page that came with it (paper.ts). */
export const glassy = (): boolean => (hello.value?.can.native ?? 0) >= 2;
/** Whether it draws any day and any week, and not only this one. An older app shows the web's own page for those. */
export const daily = (): boolean => (hello.value?.can.native ?? 0) >= 3;
/** Whether it's the app that was built from the ground up: a month, a plan, a person and an activity are its own pages too. */
export const whole = (): boolean => (hello.value?.can.native ?? 0) >= 4;
/** Whether a `?` after an address is for the web's page to answer, which is then read, and the app draws what's read. `knows`: what that page does something with and the app's own doesn't. An app that draws every page takes no notice of any
 *  other, as from a link that's been through somewhere else, or an address that's out of date; for one from before, any at all is the web's. There's only this one rule: a page that answers one of them itself from 14 on asks it only before then. */
export const asksMore = (query: Record<string, string>, knows: readonly string[] = []): boolean => Object.keys(query).some((k) => !whole() || knows.includes(k));
/** Whether it draws the weather a day at a time, and anywhere's as well as home's. */
export const skied = (): boolean => (hello.value?.can.native ?? 0) >= 5;
/** Whether recording a ride is its own page, and it looks for their sensors as that opens. */
export const rides = (): boolean => (hello.value?.can.native ?? 0) >= 6;
/** Whether it records a ride indoors, and holds a trainer to the session. A word of its own, as Ask's are, and only with the app's own pages on: the web's has no − and +. */
export const insides = (): boolean => rides() && hello.value?.native === 'on' && !!hello.value.can.inside;
/** Whether the rest of Fitness has pages of its own: the plan, workouts, what's been done, races, bikes and friends, and planning a route. */
export const fits7 = (): boolean => (hello.value?.can.native ?? 0) >= 7;
/** Whether writing an email, adding something, investments, Library’s inner pages, the rain map, about a chat and the first time have pages of their own. */
export const rest8 = (): boolean => (hello.value?.can.native ?? 0) >= 8;
/** Whether Fitness begins with today's answer over the last six weeks, and shows what they did as it was. */
export const front9 = (): boolean => (hello.value?.can.native ?? 0) >= 9;
/** Whether Library begins with what's in each of Mail, Money and what's kept, on the page itself. */
export const rooms10 = (): boolean => (hello.value?.can.native ?? 0) >= 10;
/** Whether Ask has a mind there: a model that looks things up here, and a page that's made of what it comes to. */
export const mind11 = (): boolean => (hello.value?.can.native ?? 0) >= 11 && !!hello.value?.can.mind;
/** Whether Ask's pages there have the line at their foot, and so are told of it. It's a word of its own and not a number, as what's going back to today's foot is that alone (ios: `FootLine.isOn`). */
export const talks = (): boolean => mind11() && !!hello.value?.can.talk;
/** Whether a figure on Ask's pages can be held there to see where it's from, and so they're told of it. It's a word of its own, as the line is, and goes with that (ios: `HeldFigure.isOn`). */
export const holds = (): boolean => talks() && !!hello.value?.can.held;
/** Whether a message can be held there to react to it, and answered in its box. It's a word of its own, as it's no new sort of page (ios: `TalkHold.isOn`). */
export const marked = (): boolean => whole() && !!hello.value?.can.marks;
/** Whether Fitness is seven pages side by side, in one paper. */
export const fits12 = (): boolean => (hello.value?.can.native ?? 0) >= 12;
/** Whether Library is seven pages side by side, in one paper, with Search and + over the menu. Before that (10 to 12) it's ./rooms.tsx's. */
export const shelf13 = (): boolean => (hello.value?.can.native ?? 0) >= 13;
/** (only for Lock with Face ID, where an app from before 14 is given the web's for any at all: every other page goes by `asksMore`) */
export const astray = (query: Record<string, string>): boolean => !deep14() && Object.keys(query).length > 0;
/** Whether it has the rebuilt pages' own parts (parts-deep.ts), the eight shapes of a sheet, and pages for what was still the web's, signing in among them. What's made only of those says it has nothing to an app from before, which reads the web's own as it did. */
export const deep14 = (): boolean => (hello.value?.can.native ?? 0) >= 14;
shapesIf(deep14); onceIf(deep14);
/** Whether Money there can be gone into: a colour, a cost tried, the year, and what Files take up. So it's told of them. It's a word of its own, as Library is still the seven pages it was (ios: `ShelfPurse.isOn`). */
export const purses = (): boolean => shelf13() && !!hello.value?.can.purse;
/** Whether Money, Mail and Chats can be put behind Face ID there. An app from before has no such thing, and nothing's said of it. */
export const locksHere = (): boolean => hello.value?.can.locks === true;
/** (the week is what Today asks for as well, so it's one question between them) */
export function useScene(view: View, more?: Pick<Scene, 'climb'>): Scene | undefined {
  const { now, today } = useNow(), from = mondayOf(today), r = useDays({ from, to: addDays(from, 7) }), d = r.data?.days.find((x) => x.date === today), who = me.value;
  return sceneOf(d && ofDay(shown(d, who?.day ?? NONE, today), r.at || now, who?.home?.lat), view, now, more);
}
