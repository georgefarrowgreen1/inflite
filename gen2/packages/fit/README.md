# Training's sums

Files read and written, load and form, zones, records, workouts and plans. It imports nothing, asks for nothing and keeps nothing, so core, the app and a test all get the same answer.

```ts
import { activityFromFit, summarise, unpack } from '@inflite/fit';
import { routeOf } from '@inflite/fit/route/route.ts';
import { planTimeTrial } from '@inflite/fit/pacing/model.js';
```

**The `.js` files are the first generation's, with only their import lines changed**, so that they can be compared with where they came from. `model.js` was `max-model.js` there. Two are parts: `ride.js` is the sums out of `ride-recorder.js`, and `geometry.js` the few that are needed from `routes-geometry.js` and `route-sampling.js`. So carry a fix to either across by hand, never by copying the file. What they're called here, and their types, are in one place: `src/gen1.js` and `src/gen1.d.ts`. A name added to one goes in the other, and `test/gen1.test.ts` says when it hasn't. Import them from there and not by their own names: `load.js` and `load.ts` are both here, and TypeScript takes either for the second.

Five have another name at that door, as two files used one: `rhythmPlan` and `rhythm2Plan` (each file's `plan`), and `modelIntensity`, `modelEfficiency` and `modelStreak`.

**The `.ts` files are new.** `wall`, `same`, `unpack`, `sound`, `streams`, `numbers`, `load`, `plan`, `figures` and `route/route`.

- **Which day it was.** The first generation's sums take the clock they run beside for the person's own. On a server that's nobody's, so give them walls: `toWall(ms, zone)`, the person's own time written as if it were UTC. Then a ride at twenty past midnight in July is that day's. `wallOf` and `dayOf` go between a wall and `YYYY-MM-DD`. In a browser, where the clock is theirs, there's nothing to do.
- **On a server, a file from anyone** is opened by `unpack`, which limits what may come out, and read by `work`, which looks it over first (`sound`): 200,000 readings, 2,000 laps, and nothing that would keep a reader for ever. The first generation's own readers and `readAny` have no limits. They're for the app, with one file of the person's own, and core isn't let use them.
- **Pacing a race** isn't at the front door: loading it in a worker makes that worker answer messages.

`node --test "packages/fit/test/*.test.{ts,mjs}"` from `gen2`.
