// Which of someone's numbers counted on which day. Each has a value from a day on, until the next one: a ride last March keeps last March's FTP.

/** Watts, beats a minute, kilos, centimetres, and seconds for a kilometre's run and 100 metres' swim. */
export type NumberName = 'ftp' | 'heart' | 'max' | 'rest' | 'weight' | 'height' | 'run' | 'swim';
/** `day` is YYYY-MM-DD. `how`: they said so, it was seen in what they did, or it came from the older InFlite. */
export interface NumberEntry { what: NumberName; day: string; value: number; how: 'you' | 'seen' | 'older' }
/** Each as it stood on a day. One that isn't known isn't there. */
export type Numbers = { [W in NumberName]?: { value: number; since: string; how: NumberEntry['how'] } };
/** Those the sums use, by value alone: what a `sum` keeps as `by`. */
export type Used = { [W in 'ftp' | 'heart' | 'max' | 'run' | 'swim']?: number };

const TRUST = { you: 2, seen: 1, older: 0 };
/** Of each, the last from that day or before it: a number changed on the 14th touches the 14th on, and nothing earlier. Entries may come in any order. */
export function numbersOn(entries: readonly NumberEntry[], day: string): Numbers {
  const out: Numbers = {};
  for (const e of entries) {
    const had = out[e.what]; if (e.day > day) continue;
    // (two on one day: what they said, then the higher, so that the order they're read in never matters)
    if (!had || e.day > had.since || e.day === had.since && (TRUST[e.how] - TRUST[had.how] || e.value - had.value) > 0) out[e.what] = { value: e.value, since: e.day, how: e.how };
  }
  return out;
}
export function usedOn(entries: readonly NumberEntry[], day: string): Used {
  const on = numbersOn(entries, day), out: Used = {}; for (const w of ['ftp', 'heart', 'max', 'run', 'swim'] as const) if (on[w]) out[w] = on[w].value; return out;
}
