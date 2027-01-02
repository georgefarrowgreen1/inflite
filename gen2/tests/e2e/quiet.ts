// What the iPhone app tells the web page while the app's own pages are over it (ios/Native/Sums/QuietPage.swift), taken from there as it is, so that what's tried here is what's sent.
import { readFileSync } from 'node:fs';

/** `unread`: nothing of the page is read out. `shut`: nothing of it can be reached either. */
export const quiet = (unread: boolean, shut = false): string => {
  const its = /"""\n([\s\S]*?)\n\s*"""/.exec(readFileSync(new URL('../../ios/Native/Sums/QuietPage.swift', import.meta.url), 'utf8'))?.[1];
  if (!its?.includes('\\(unread)') || !its.includes('\\(shut)')) throw new Error('QuietPage.swift isn’t as it was');
  return its.replace('\\(unread)', String(unread)).replace('\\(shut)', String(shut));
};
