// What's behind an address that's only in this page's memory: a photo or a film from a chat, once it's been opened. The page's own rules let such an address be shown and not fetched, so whoever has to hand it on
// (the iPhone app shows films itself: ../native/whole-send.ts) finds the thing here instead. It goes with the address.
const had = new Map<string, Blob>();
export const urlFor = (b: Blob): string => { const url = URL.createObjectURL(b); had.set(url, b); return url; };
export const dropUrl = (url: string): void => { had.delete(url); URL.revokeObjectURL(url); };
export const blobAt = (url: string): Blob | undefined => had.get(url);
