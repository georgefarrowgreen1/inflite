// What the first generation makes of two hundred things made up from a seed (packages/fit/test/golden/made.ts), kept beside them so that ours can be
// held to it without that repository:  TZ=UTC node tools/fit-golden.mjs   (--check only says whether they're still what it says)
// Run by hand, with its repository beside this one or named in GF_ROOT. Nothing in it is changed. The plans are asked of it on a phone's clock in three
// places too, and have to come to the same days there, over both clock changes: so ours, which are always made at UTC, are what each would have had.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { ANSWERS, HOW_MANY } from '../packages/fit/test/golden/made.ts';

const root = resolve(import.meta.dirname, '..'), older = resolve(process.env.GF_ROOT ?? resolve(root, '../../georgefarrowgreen'), 'fitness'), kept = resolve(root, 'packages/fit/test/golden');
if (!existsSync(older)) { console.error(`The first generation isn’t at ${older}. Set GF_ROOT to where it is.`); process.exit(1); }
if (new Date(2026, 6, 1).getTimezoneOffset()) { console.error('Run it as TZ=UTC node tools/fit-golden.mjs'); process.exit(1); }
const of = (name) => import(pathToFileURL(resolve(older, `${name}.js`)).href), [formats, fit, load, workouts, efforts, review, rhythm, rhythm2, progress, besttime, today, model] = await Promise.all(['formats', 'fit', 'load', 'workouts', 'efforts', 'workout-review', 'rhythm', 'rhythm2', 'progress', 'besttime', 'todaycalc', 'max-model'].map(of));
// (under the names they have here, where each engine's `plan` and the Lab's three go by others: src/gen1.js)
const sums = { ...model, modelIntensity: model.intensity, modelEfficiency: model.efficiency, modelStreak: model.streak, ...fit, ...formats, ...workouts, ...load, ...efforts, ...review, ...progress, ...besttime, ...today, ...rhythm2, ...rhythm, rhythmPlan: rhythm.plan, rhythm2Plan: rhythm2.plan };

/** When it was, on the clock here, that it read what that wall does. */
const at = (wall) => { const d = new Date(wall); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getTime(); };
let wrong = 0; const line = (a) => `[\n${a.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
for (const [what, n] of Object.entries(HOW_MANY)) {
  const answers = Array.from({ length: n }, (_, i) => ANSWERS[what](i, sums, at)), file = resolve(kept, `${what}.json`), text = line(answers);
  // (the days and what's on them. How long ago a best was, to the hour, is in the small print, and an hour comes and goes with the clocks)
  const days = (a) => what === 'plans' ? JSON.stringify(a.days) : JSON.stringify(a);
  if (what === 'plans' || what === 'programmes') for (const zone of ['Europe/London', 'Pacific/Auckland', 'America/Los_Angeles']) { process.env.TZ = zone; answers.forEach((want, i) => { const got = days(ANSWERS[what](i, sums, at)); if (got !== days(want)) { wrong++; console.log(`${what} ${i} is different in ${zone}:\n  ${days(want)}\n  ${got}`); } }); process.env.TZ = 'UTC'; }
  if (!process.argv.includes('--check')) writeFileSync(file, text); else if (!existsSync(file) || readFileSync(file, 'utf8') !== text) { wrong++; console.log(`${what}.json isn’t what the first generation says now.`); }
  console.log(`${what}: ${n}, ${Math.round(text.length / 1024)} KB`);
}
process.exitCode = wrong ? 1 : 0;
