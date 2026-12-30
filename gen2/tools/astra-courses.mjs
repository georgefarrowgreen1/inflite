// Astra's public courses in a few words and a small line each, worked out from the engine's own roads, so that a list of events or of times
// needn't fetch the engine. It writes app/src/screens/astra/courses-made.ts, and app/test/astra-courses.test.ts holds that to this:
//
//   node tools/astra-courses.mjs            after a road, or a name, has changed in packages/astra/engine
import { writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { circuits, passes, plan, spawn, travel, at } from '../packages/astra/engine/alpine-course.js'; import { cafes } from '../packages/astra/engine/alpine-land.js'; import { courseList } from '../packages/astra/engine/astra-deck.js'; import { summitCourse, summits } from '../packages/astra/engine/astra-expeditions.js'; import { raceCourse } from '../packages/astra/engine/astra-racing.js';

/** The box every line is drawn in, and the room left round it for where it starts. */
export const W = 700, H = 400, ROOM = 40;
/** (the engine sets its names in small tags, with a dot between: here they're read in a sentence) */
const plain = (s) => { const t = s.replaceAll(' · ', ', ').replaceAll(' & ', ' and '); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Without the points that make no difference to it. */
function fewer(p, by) {
  if (p.length < 3) return p; const [a, z] = [p[0], p.at(-1)], long = Math.hypot(z[0] - a[0], z[1] - a[1]); let far = 0, i = 0;
  p.forEach((q, k) => { const d = long ? Math.abs((z[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (z[1] - a[1])) / long : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > far) { far = d; i = k; } });
  return far <= by ? [a, z] : [...fewer(p.slice(0, i + 1), by).slice(0, -1), ...fewer(p.slice(i), by)];
}
/** Seen from above, as large as the box lets it be, and turned on its side if it's taller than it's wide. */
function drawn(points) {
  const span = (k) => { const v = points.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; }, tall = (([a, b], [c, d]) => d - c > (b - a) * 1.05)(span(0), span(1)), flat = tall ? points.map(([x, z]) => [z, -x]) : points, of = (k) => { const v = flat.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
  const [[l, r], [t, b]] = [of(0), of(1)], s = Math.min((W - 2 * ROOM) / (r - l), (H - 2 * ROOM) / (b - t)), at = ([x, z]) => [Math.round(W / 2 + (x - (l + r) / 2) * s), Math.round(H / 2 + (z - (t + b) / 2) * s)];
  return `M${fewer(flat.map(at), 1.2).map((p) => p.join(' ')).join('L')}`;
}
const round = (key) => { const { length } = plan(key), st = spawn(key), out = [], step = length / 900; for (let i = 0; i <= 900; i++) { const p = at(st); out.push([p.x, p.z]); if (i < 900) travel(st, step); } return out; };
/** [name, what it's like, metres climbed, its line], by course. */
export const made = () => Object.fromEntries(courseList().map(([key]) => {
  const i = summits.findIndex((s) => s.key === key); if (i < 0) return [key, [plain(circuits[key].name), /^pass\d$/.test(key) && passes[key.at(-1)][3] ? `${passes[key.at(-1)][3]} hairpins, and over the top` : plain(circuits[key].kind), Math.round(plan(key).gain), drawn(round(key))]];
  const s = summits[i], { line } = summitCourse(i); return [key, [plain(s.name), `${s.turns} hairpins`, Math.round(line.at(-1)[1] - line[0][1]), drawn(line.map(([x, , z]) => [x, z]))]];
}));
/** The laps a criterium and a track race are ridden on, which are nobody's course to choose. */
export const laps = () => Object.fromEntries(['crit', 'track'].map((kind) => [kind, drawn(raceCourse({ kind }).line.map(([x, , z]) => [x, z]))]));
/** The cafés a space can meet at, by the road each is on. */
export const meeting = () => Object.fromEntries(cafes.map((c) => [c.edge, c.name]));

const q = (s) => `'${s.replaceAll("'", '’')}'`;
export const written = () => `// Made by tools/astra-courses.mjs from the engine's own roads, and not by hand. What reads it is ./courses.ts.
/** [name, what it's like, metres climbed, its line in a box ${W} by ${H}], by course. */
export const ROADS: Record<string, readonly [name: string, kind: string, climb: number, d: string]> = {
${Object.entries(made()).map(([k, [name, kind, climb, d]]) => `  ${k}: [${q(name)}, ${q(kind)}, ${climb}, '${d}'],`).join('\n')}
};
export const LAPS: Record<string, string> = { ${Object.entries(laps()).map(([k, d]) => `${k}: '${d}'`).join(', ')} };
export const CAFES: Record<number, string> = { ${Object.entries(meeting()).map(([k, n]) => `${k}: ${q(n)}`).join(', ')} };
`;
export const FILE = resolve(import.meta.dirname, '../app/src/screens/astra/courses-made.ts');
/** What each is called, for a service, which has no use for how it's drawn. */
export const named = () => `// Made by tools/astra-courses.mjs from the engine's own roads, and not by hand.
/** [name, what it's like, metres climbed], by course. How long each is: ./courses.js. */
export const courseNames = {
${Object.entries(made()).map(([k, [name, kind, climb]]) => `  ${k}: [${q(name)}, ${q(kind)}, ${climb}],`).join('\n')}
};
`;
/** How high each is, start to finish, in whole metres over its lowest: as many places as a hill needs to look like itself across a phone. */
const PLACES = 64, evenly = (p) => { const low = Math.min(...p.map((x) => x[1])), out = []; for (let i = 0, j = 0; i <= PLACES; i++) { const to = p.at(-1)[0] * i / PLACES; while (j < p.length - 2 && p[j + 1][0] < to) j++; const [a, z] = [p[j], p[j + 1]]; out.push(Math.round(a[1] + (z[1] - a[1]) * Math.min(1, Math.max(0, (to - a[0]) / Math.max(1e-9, z[0] - a[0]))) - low)); } return out; };
export const hills = () => Object.fromEntries(courseList().map(([key]) => {
  const i = summits.findIndex((s) => s.key === key); if (i >= 0) { let far = 0; const { line } = summitCourse(i); return [key, evenly(line.map((p, n) => { if (n) far += Math.hypot(p[0] - line[n - 1][0], p[2] - line[n - 1][2]); return [far, p[1]]; }))]; }
  const { length } = plan(key), st = spawn(key), p = [], step = length / 900; for (let n = 0; n <= 900; n++) { p.push([n * step, at(st).y]); if (n < 900) travel(st, step); } return [key, evenly(p)];
}));
export const rising = () => `// Made by tools/astra-courses.mjs from the engine's own roads, and not by hand.
/** How high each course is, evenly from its start to its finish, in metres over its lowest. The iPhone app's pages for events and times are drawn from it. */
export const HILLS: Record<string, readonly number[]> = {
${Object.entries(hills()).map(([k, all]) => `  ${k}: [${all.join(', ')}],`).join('\n')}
};
`;
export const RISING = resolve(import.meta.dirname, '../app/src/native/studio-hills.ts');
export const NAMES = resolve(import.meta.dirname, '../packages/astra/rules/course-names.js');
if (import.meta.main) for (const [file, words] of [[FILE, written()], [NAMES, named()], [RISING, rising()]]) { writeFileSync(file, words); console.log(`Wrote ${file}.`); }
