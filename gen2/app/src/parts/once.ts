// Whether what opens something (a token, a key, a way back in) is drawn by the iPhone app as what's shown once: covered over when InFlite's put away, and never kept. The newest app's own code says
// so (../native/here.ts). Anywhere else it's as it always was.
let is = (): boolean => false;
export const onceIf = (f: () => boolean): void => { is = f; };
/** For a CopyBox: `<CopyBox brief secret={once()} … />`. */
export const once = (): boolean => is();
