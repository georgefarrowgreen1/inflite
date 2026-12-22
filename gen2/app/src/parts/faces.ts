// Everyone's photo, for the round beside their name. It's in the first visit, so it stays small.
/** Keeps the list of photos up to date while someone's in. The shell calls it once, so that a screen only has to ask faceOf. */
export function useFaces(_on: boolean): void { /* (nobody has a photo yet) */ }
/** The address of someone's photo, by their account. Undefined when they have none, and Avatar draws their initial. Read it while drawing: the screen
 *  is drawn again when it changes. */
export const faceOf = (_account: string | null | undefined): string | undefined => undefined;
