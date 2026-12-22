// Which of someone's numbers counted on which day. Each has a value from a day on, until the next one: a ride last March keeps last March's FTP.

/** Watts, beats a minute, kilos, centimetres, and seconds for a kilometre's run and 100 metres' swim. */
export type NumberName = 'ftp' | 'heart' | 'max' | 'rest' | 'weight' | 'height' | 'run' | 'swim';
/** `day` is YYYY-MM-DD. `how`: they said so, it was seen in what they did, or it came from the older InFlite. */
export interface NumberEntry { what: NumberName; day: string; value: number; how: 'you' | 'seen' | 'older' }
/** Each as it stood on a day. One that isn't known isn't there. */
export type Numbers = { [W in NumberName]?: { value: number; since: string; how: NumberEntry['how'] } };
/** Those the sums use, by value alone: what a `sum` keeps as `by`. */
export type Used = { [W in 'ftp' | 'heart' | 'max' | 'run' | 'swim']?: number };

/** Of each, the last from that day or before it: a number changed on the 14th touches the 14th on, and nothing earlier. Entries may come in any order. */
export function numbersOn(_entries: readonly NumberEntry[], _day: string): Numbers { throw new Error('not yet'); }
export function usedOn(_entries: readonly NumberEntry[], _day: string): Used { throw new Error('not yet'); }
