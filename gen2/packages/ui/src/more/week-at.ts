// Which hour a week opens at. In quarters of an hour from the top, as week.tsx has everything.
/** Where the hours open: `at`, or a little earlier when that would cut an hour's own label, or what's nearly over, to a sliver. */
export function opensAt(at: number, slots: { at: number; from: number; to: number }[]): number {
  for (let i = 0; i < 8; i++) { const hour = Math.round(at / 4) * 4; if (Math.abs(at - hour) < .7) at = hour - .7; const top = at, cut = slots.find((s) => s.at < 3 && s.from < top && s.to > top && s.to - top < 2); if (!cut) break; at = cut.to - 2; }
  return Math.max(0, at);
}
