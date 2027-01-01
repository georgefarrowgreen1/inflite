// A session that's only in words, by the figures in it: "4 lots of 8 minutes at 95%", "20 minutes at 320 watts". It goes by the same sums as the gate does (./gate-sums.ts), and by no word for how hard that is. Pure.
import { trains } from '../mind/coach-care.ts';
import { moves } from '../mind/effort.ts';
import { EASY } from './gate-sums.ts';

/** With nothing known of what they can hold for an hour, no more watts than this can be said to be easy. */
const UNKNOWN = 120, AT = String.raw`(?:\bat|@|\bof)\s*(?:about |around |over |up to |roughly )?`, TO = String.raw`(?:\s*(?:-|–|to)\s*(\d+))?`, MUCH = [new RegExp(`${AT}(\\d{2,3})${TO}\\s*(%|per ?cent\\b)`, 'gi'), new RegExp(`${AT}(\\d{2,4})${TO}\\s*(w|watts?)\\b`, 'gi')];
/** How long it's for, or how many times: without one it's a figure of something, and nothing to do. */
const LASTS = /\b(?:\d+\s*)?(?:secs?|seconds?|mins?|minutes?|hrs?|hours?|times|lots|reps|sets|efforts|intervals)\b|\b\d+\s*(?:s|m|h)\b|\d\s*[x×]\s*\d/i;
/** The first of it that's harder than somebody who isn't well may do. `ftp`: what they can hold for an hour, where it's known. `found`: what was read out of their own records, which is of what's been. */
export const hardByFigures = (text: string, o: { ftp?: number | undefined; found?: readonly string[] } = {}): string | undefined => text.split(/(?<=[.!?;])\s+|\n+/).find((s) => LASTS.test(s) && (trains(s) || moves(s)) && MUCH.some((r) => [...s.matchAll(r)].some((m) => { const n = Math.max(Number(m[1]), Number(m[2] ?? 0)); return (/^w/i.test(m[3]!) ? n > (o.ftp ? o.ftp * EASY.ride : UNKNOWN) : n / 100 > EASY.other && n <= 200) && !o.found?.some((f) => f.includes(m[1]!)); })));
