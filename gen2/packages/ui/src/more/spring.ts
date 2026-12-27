// What gives a thing some weight, in numbers. Nothing here touches a page: what moves with it is in fluid.ts, motion.ts and mail.tsx.
/** How far along something on a spring is, from 0 to 1, at `t` of its time. `bounce`: how far it goes past, from none. */
export function sprung(t: number, bounce = 0): number {
  if (t <= 0) return 0; if (t >= 1) return 1; const w = 7.5, d = 1 - bounce, a = w / d, b = a * Math.sqrt(1 - d * d);
  // (the last of it is so slow that it's taken as there)
  const at = (x: number) => 1 - Math.exp(-w * x) * (b ? Math.cos(b * x) + w / b * Math.sin(b * x) : 1 + w * x); return at(t) / at(1);
}
const line = (bounce: number) => `linear(${Array.from({ length: 25 }, (_, i) => +sprung(i / 24, bounce).toFixed(4)).join(', ')})`; let is: string | undefined;
/** The same as an easing, for what moves by itself. (An older Safari has no `linear`) */
export const spring = (): string => is ??= globalThis.CSS?.supports?.('transition-timing-function', 'linear(0, 1)') ? line(0) : 'cubic-bezier(.2, .9, .25, 1)';
/** How fast something under a finger is going, from where it's been in the last moment: a pause before letting go is no throw. In pixels a millisecond. */
export function speedOf(been: { at: number; to: number }[], now: number): number {
  const late = been.filter((x) => now - x.at < 90), a = late[0], b = late[late.length - 1]; return a && b && b.at - a.at > 8 ? (b.to - a.to) / (b.at - a.at) : 0;
}
/** How far a finger has to take a row before letting go does anything: a third of it, and never so little that it could be a slip. */
export const farEnough = (by: number, width: number): boolean => Math.abs(by) >= Math.max(80, width / 3);
/** Which way a finger's going, once it's gone far enough to tell: along the row, or down the page. */
export const wayOf = (x: number, y: number): 'along' | 'down' | null => Math.abs(x) > 10 && Math.abs(x) > Math.abs(y) * 1.2 ? 'along' : Math.abs(y) > 10 ? 'down' : null;
