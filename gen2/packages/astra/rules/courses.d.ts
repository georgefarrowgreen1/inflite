// What courses.js gives. A course is one of the public, made-up ones: a road of someone's own is never in it.
/** Metres, by course. */
export const astraCourses: Readonly<Record<string, number>>;
/** The lake's eight junctions, in metres from its start, and the end. */
export const lakeGates: readonly number[];
/** The roads with a café, by number. What a space's café is chosen from. */
export const cafeRoads: readonly number[];
export const summitRoads: readonly number[];
/** Whether riders can meet there. `course` is the code of the road being ridden, and empty for the open world. */
export function validRegroup(point: unknown, course: string | null | undefined, dir: number): boolean;
