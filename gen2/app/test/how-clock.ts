// A clock that a test can set, for what's said on one day and asked about on another. It goes on from there as a real one does. It's taken in before anything that reads the time.
const Real = Date; let shift = 0;
class Set_ extends Real { constructor(...a: ConstructorParameters<DateConstructor> | []) { if (a.length) super(...(a as [number])); else super(Real.now() + shift); } static override now(): number { return Real.now() + shift; } }
globalThis.Date = Set_ as DateConstructor;
/** Thursday 14 January 2027, half past eight in the morning: nobody's day but Ada Lind's, who isn't real. */
export const DAY0 = '2027-01-14';
export const clockAt = (day: string, time = '08:30'): void => { shift = Real.parse(`${day}T${time}:05.000Z`) - Real.now(); };
clockAt(DAY0);
