// What's in each letter that's shown in a frame of its own, by the box it's in: nothing outside that frame can look into it, and the iPhone app has the letter's words from here (native/reader.ts).
export interface HeldLetter { /** as it came from Mail, cleaned already */ html: string; /** its pictures from outside were asked for */ images: boolean }
export const letterIn = new WeakMap<Element, HeldLetter>();
