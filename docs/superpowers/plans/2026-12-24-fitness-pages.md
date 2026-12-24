# Fitness pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fitness in InFlite 2 has the six parts in a row on a phone, and the figures and pages the older one had that it hasn't.

**Architecture:** Core gains two read-only routes and two fields on `fitness.progress`; no migration. The app gains three lazy screens (Ride, You, Explore) that share pure sums in new `*-said.ts` files, and `packages/ui` gains one chart (dots) and one head.

**Tech Stack:** TypeScript run as it is, Preact and signals, zod contract, Workers with D1, node:test, Playwright.

**Spec:** docs/superpowers/specs/2026-12-24-fitness-pages-design.md

## Global Constraints

- Everything is under `gen2/`; run commands there. No enums; imports keep `.ts`.
- Screens draw only with `@inflite/ui` and ask only through `app/src/data.ts`; `npm run lint` holds this.
- Lazy parts use `load.quietly(() => import('./x.ts'))`. First visit stays under 60 KB of script.
- A route is added to the contract first, then `npm run docs`.
- Words are plain British English. People in tests are Maya, Tom and Ada.
- Never change a `KEEP_KEY`, a migration, or the release number.

## Review Focus

- Someone still in the older Fitness opens Routes: no row of six, and their own menu as before (Task 1).
- A kept answer from before midnight, a new week or a new month: it's called by its own week or month (Task 6).
- Activities with load 0, or with no distance, power or heart: they count for days in a row, and are gaps and not noughts in Explore (Tasks 4 and 5).
- A key without leave for what only Strava knows of: neither new route counts those (Task 4).
- Every dot in the same place, or only one: the chart still draws, and says there's too little to go on (Task 5).

---

### Task 1: The row of six

**Files:** `packages/ui/src/patterns.tsx` (Title), `packages/ui/src/ui.css`, `app/src/screens/fitness/top.tsx`, `app/src/router.ts`, `app/src/parts/home.ts`, `packages/contract/src/old.ts` if it lists `you`; tests `packages/ui/test/parts.test.ts`, `app/test/router.test.ts`, `app/test/fitness-home.test.ts`, new `tests/e2e/fitness-row.test.ts`.

**Interfaces:** Produces `Title({ …, row?: boolean })`: the parts are a row on a phone too, and the menu has the rest. `PARTS` keys `today | plan | progress | ride | friends | you`; Activities and Routes are in `MORE`. Addresses `/fitness/ride` (`is: 'ride'`) and `/fitness/you` (`is: 'you'`).

- [x] Tests: `look('/fitness/ride')` is `['fitness', 'ride']` and the same for `you`; `newAt({rest:'you'})` is `/fitness/you`, `newAt({rest:'ride'})` is null-safe as the address is ours now; `olderAt({is:'ride'})` and `olderAt({is:'you'})` lead to pages of the older one.
- [x] End to end at 390 and 320 px: the row has the six in order, the open one has `aria-current="page"` and is in view, nothing scrolls sideways but the row, the menu has Activities and Routes and not Plan; an account on the older side sees no row at `/fitness/routes`.
- [x] Build it, run those tests, commit.

### Task 2: The score beside the word

**Files:** `app/src/screens/fitness/overview.tsx`; test in `tests/e2e/fitness-front.test.ts`.

- [x] Test: with `ready: { score: 72, word: 'Ready' }` the card says "Ready" and "72 out of 100"; with `ready: null` there's no number. Build, run, commit.

### Task 3: Critical power, W′ and held for

**Files:** `packages/contract/src/fitness.ts`, `services/core/src/fitness/progress.ts`, `app/src/screens/fitness/says.ts`, `app/src/screens/fitness/power.tsx`; tests `services/core/test/fit-progress.test.ts`, `app/test/progress.test.ts`.

**Interfaces:** `model` gains `held?: { watts: number; seconds: number } | null`; the answer gains `was?: { critical: number; reserve: number } | null`, from `before`. Produces `limitsOf(got: Got, before: string): Tile[]`.

- [x] Core test: two spans of rides give `was.critical` lower than `model.critical`, and `held.seconds` within the longest best; a run has neither.
- [x] App test: `critical 236, was 248, reserve 18600, held 238 W for 2460 s` gives `236 W`, "critical power, 12 W down on the 3 months before"; `18.6 kJ`; `41 min`, "the longest you’ve held 238 W". The same critical says "the same as". With no `was` there's no change said; with no `model` there are no tiles; a kept answer with neither field still draws.
- [x] Build, `npm run docs`, run, commit.

### Task 4: Two routes: totals and figures

**Files:** `packages/contract/src/fitness.ts`; new `services/core/src/fitness/totals.ts`; `services/core/src/fitness/index.ts`; new test `services/core/test/fit-totals.test.ts`.

**Interfaces:**
- `fitness.totals` GET `/v2/fitness/totals` → `{ on: Day, sport: Sport | null, week: Total, month: Total, year: Total, row: int }`, `Total = { count, minutes, distance, climb }`.
- `fitness.figures` GET `/v2/fitness/figures?sport&from&to` → `{ activities: { id, day, title, minutes, load, distance?, climb?, work?, power?, share?, heart?, cadence? }[] }`, oldest first, a year and a month at most, 2,000 at most.

- [x] Tests: a ride on Monday, one last month and one last year fall in the right totals; a week that began last year still counts all its days; rides win over runs, runs are used when there are no rides; a day with load 0 keeps a run of days going; nothing today still counts to yesterday; what's in the Bin is in neither; a key doesn't get what only Strava knows of; nothing yet is noughts and `sport: null`; a figure that isn't known is left out.
- [x] Build, `npm run docs`, run, commit.

### Task 5: Explore

**Files:** `Dots` in `packages/ui/src/more/chart.tsx`, `chart.css` and `gallery/chart.tsx` (with the other charts, so their tests press and photograph it too); new `app/src/screens/fitness/explore.tsx`, `explore-said.ts`; `app/src/screens/fitness.tsx`; `says.ts` (`doorsOf`); tests `packages/ui/test/dots.test.ts`, `app/test/explore.test.ts`, new `tests/e2e/explore.test.ts`.

**Interfaces:** `Dots({ label, summary, dots: { x, y, at, said }[], across: Axis, up: Axis, line?, at, onAt, table })`, `Axis = { name, format }`. `figuresKnown(all, sport)`, `overTime(all, figure, by, today)`, `together(all, across, up)`.

- [x] Tests: sums add up and means are averaged, an empty week is 0 for a sum and a gap for a mean, weeks begin on Monday and the last isn't said to be falling because it isn't over; `together` says "closely" over .7, "loosely" over .4, else "hardly", and "Too few to say" under eight; same x for all doesn't divide by nought.
- [x] End to end: choosing a figure changes the chart and the address, Back leaves the page, a dot is read by arrow key and opens its activity, it works with no connection once opened.
- [x] Build, run, commit.

### Task 6: Ride and You

**Files:** new `app/src/screens/fitness/ride.tsx`, `you.tsx`, `you-said.ts`; `app/src/screens/fitness/routes/list.tsx` (its list is shared as `Kept`); `packages/ui/src/more/fitness.tsx`, `fitness.css` (`WhoHead`); `app/src/screens/fitness.tsx`; tests `app/test/you.test.ts`, new `tests/e2e/fitness-pages.test.ts`.

**Interfaces:** `Kept({ at, by })` draws the routes and their menu. `WhoHead({ face, name, detail, end })`. `spanName(which: 'week' | 'month' | 'year', on: Day, today: Day): string`.

- [x] Tests: `spanName('week', on, today)` is "This week" in the same week and the week's own name in another; month and year are by name; a total with no climbing leaves climbing out.
- [x] End to end: Ride opens Record, Astra and Plan a route, and lists a kept route that opens; You has the name, the totals change with the choice, the newest activity opens, the numbers lead to Your numbers; somebody new sees what to do first on both; a very long name at 320 px doesn't scroll sideways.
- [x] Build, run, commit.

### Task 7: The whole of it

- [ ] Every check in `npm run check`, in parts at once. Photograph each page in light and dark at three sizes, and look at them. Update `docs/moving-across.md` where it says what's on which page.
- [ ] One fresh review of the branch; settle what it finds; push the branch.
