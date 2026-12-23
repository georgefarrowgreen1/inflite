# Training's sums

Files read and written, load and form, zones, records, workouts and plans. It imports nothing, asks for nothing and keeps nothing, so core, the app and a test all get the same answer.

```ts
import { activityFromFit, summarise, unpack } from '@inflite/fit';
import { routeOf } from '@inflite/fit/route/route.ts';
import { planTimeTrial } from '@inflite/fit/pacing/model.js';
```

**The `.js` files are the first generation's, with only their import lines changed**, so that they can be compared with where they came from. `model.js` was `max-model.js` there. Two are parts: `ride.js` is the sums out of `ride-recorder.js`, and `geometry.js` the few that are needed from `routes-geometry.js` and `route-sampling.js`. So carry a fix to either across by hand, never by copying the file. What they're called here, and their types, are in one place: `src/gen1.js` and `src/gen1.d.ts`. A name added to one goes in the other, and `test/gen1.test.ts` says when it hasn't. Import them from there and not by their own names: `load.js` and `load.ts` are both here, and TypeScript takes either for the second.

Five have another name at that door, as two files used one: `rhythmPlan` and `rhythm2Plan` (each file's `plan`), and `modelIntensity`, `modelEfficiency` and `modelStreak`.

**The `.ts` files are new.** `wall`, `same`, `unpack`, `sound`, `shown`, `streams`, `numbers`, `load`, `plan`, `figures`, and the folder `route`.

- **Routes** are in `route`, each file asked for by its own name. `routeOf` is the one way to make one to keep, and `wayOf` the one way to read one. `routesIn` and `fileOf` take them from GPX, FIT and TCX files and back. `begin` and `step` follow one, a fix at a time, and `ios/Fixtures/follow.json` holds the iPhone app to the same rule. Heights and climbing are null when nobody knows them, and a turn only ever comes from the router or a file, never from the line's shape.
- **Which day it was.** The first generation's sums take the clock they run beside for the person's own. On a server that's nobody's, so give them walls: `toWall(ms, zone)`, the person's own time written as if it were UTC. Then a ride at twenty past midnight in July is that day's. `wallOf` and `dayOf` go between a wall and `YYYY-MM-DD`. In a browser, where the clock is theirs, there's nothing to do.
- **On a server, a file from anyone** is opened by `unpack`, which limits what may come out, and read by `work`, which looks it over first (`sound`): 200,000 readings, 2,000 laps, and nothing that would keep a reader for ever. The first generation's own readers and `readAny` have no limits. They're for the app, with one file of the person's own, and core isn't let use them.
- **`work`** gives an activity's figures from its file, and the streams to keep. They're worked out from the streams, so the file isn't needed to do them again when a number changes. What streams don't say (laps, name, device) is only in the file. A figure that needs a number nobody has given is left out, not guessed.
- **`planOf`** gives the days ahead, from today, and what changed since `before` in a few words. The same things asked give the same plan. Leave out today's check and night, and today's session is what it was before they eased it. A rhythm keeps to the minutes someone has. A programme's days and lengths are its own, and only a race of theirs changes what's beside it. What it says of each day is in our words: the engine's own are put plainly in `plan.ts`.
- **`shownOf`** gives what someone else sees of an activity that's been shared: never when it began or where, a heart rate or power. The page that asks before sharing draws its preview from it.
- **Pacing a race** isn't at the front door: loading it in a worker makes that worker answer messages.

**Held to the first generation.** Its own tests of these sums are here as `test/*.test.mjs`. Two hundred answers of its own code are in `test/golden`, for things made up from a seed in `made.ts`, and `test/golden.test.ts` asks the same of ours. `TZ=UTC node tools/fit-golden.mjs` makes them again, with its repository beside this one, and `--check` only compares. Do that when `made.ts` or its sums change, never to make a test pass.

`node --test "packages/fit/test/*.test.{ts,mjs}"` from `gen2`.
