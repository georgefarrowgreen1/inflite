# Weather by itself Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** weather.inflite.ai can be answered by InFlite 2 as Weather alone, with everything the older one does that's worth keeping, ready to be switched on the owner's word.

**Architecture:** One build. The front door recognises the address and serves Weather's own page, manifest, icons and worker. The app reads one marker and draws a frame of its own. New Weather parts are lazy screens, a small device store, one core source and one column in live.

**Tech Stack:** Preact 11, signals, TypeScript run as it is, esbuild, zod contract, Cloudflare Workers, D1, miniflare, Playwright.

**Spec:** docs/superpowers/specs/2026-12-24-weather-by-itself-design.md

## Global Constraints

- All paths are under `gen2/`. No enums. Imports keep `.ts`. A route is added to the contract first, then `npm run docs`.
- Screens are drawn with `packages/ui` only, and read through `app/src/data.ts`. Lazy parts use `load(...)`.
- First load at most 60 KB of script. Maps at most 25 KB.
- A migration only adds. `KEEP_KEY` never changes. Nothing private in the repository, a log or an error.
- Words are plain British English. People in tests are Maya, Tom and Ada.
- No lasting redirect at Weather's address. No request from it to the first generation.
- Nothing is released, and no route is laid.
- Version: 2.6.1.

## Review Focus

- Opened at Weather's address with the older Weather's worker still in charge → the new one takes over and its `wx-` copies go. (Task 1)
- An address from the older Weather (`/#radar`, `/#day=…`, `/?lat=…&name=…`) → the same thing here. (Task 2)
- Two devices of the same name, one with only InFlite → it still gets its alert. (Task 7)
- Storage off, full, or holding nonsense → the forecast opens, and nothing throws. (Task 3)
- No airport near, or its reports missing → the forecast is as it was, and nothing's claimed. (Task 6)

---

### Task 1: The front door knows the address

**Files:** Create `packages/contract/src/alone.ts`, `app/alone/weather/{manifest.webmanifest,icon.svg,icon-180.png,icon-192.png,icon-512.png,icon-maskable-512.png}`. Modify `services/web/src/{env,old,pages,router}.ts`, `services/{web,identity,live}/wrangler.jsonc`, `tools/build.mjs`, `app/public/sw.js`. Test `services/web/test/alone.test.ts`, `app/test/sw.test.ts`, `tools/test/build*.test.ts`.

**Interfaces – Produces:** `type Alone = 'weather'`; `staysAlone(app: Alone, path: string): boolean` (contract); `aloneAt(env, own): Alone | null` (web `old.ts`).

- [ ] Tests: at `https://weather.inflite.ai/` the page is Weather's and its `data-home` is `ORIGIN`; `/manifest.webmanifest`, `/icon-192.png` and `/sw.js` are Weather's; `/people` answers 302 `no-store` to `ORIGIN/people`; `/weather/day/2026-12-26` answers 200; `/weather/` answers 302, not 308; `/api/session` answers 503; `signin.gen1.look` says `shut`, `signin.gen1` refuses, and neither asks the first generation; the same paths at `ORIGIN` are as before. The worker clears `wx-` caches at Weather's and leaves them elsewhere, names its notices Weather, and keeps only the files Weather needs.
- [ ] See them fail, implement, see them pass, commit.

### Task 2: The app alone

**Files:** Create `app/src/alone.ts`. Modify `app/src/{router,old,shell,main}.ts(x)`, `app/src/screens/welcome.tsx`, `packages/ui/src/{patterns.tsx,ui.css}`. Test `app/test/router.test.ts`, `app/test/alone.test.ts`, `tests/e2e/alone.test.ts`.

**Interfaces – Produces:** `ALONE: { app: Alone; home: string } | null`; `Frame` prop `alone?: { name: string; parts: SideLink[]; kept: SideLink[]; home: string }`.

- [ ] Tests: `/` is Weather; `/#radar` opens `/weather/map`; a link to `/item/…` leaves for InFlite's address; signed out the frame has no dock and has “Open InFlite”; at 1280 the side has Rain map and the places; a day opens beside; axe finds nothing.
- [ ] See them fail, implement, see them pass, commit.

### Task 3: Places without an account

**Files:** Create `app/src/parts/weather/device.ts`. Modify `app/src/screens/weather/{places,whole}.tsx`, `app/src/parts/weather/brought.tsx`, `app/src/left/places.ts`. Test `app/test/weather-device.test.ts`, `tests/e2e/alone.test.ts`.

**Interfaces – Produces:** `here: ReadonlySignal<Here>`; `interface Here { places: Spot[]; home: Spot | null; page: Page | null; commute: Commute | null }`; `keepPlace(s)`, `dropPlace(s)`, `makeHome(s | null)`, `setHere(part)`, `letGo(...parts)`.

- [ ] Tests: saved twice is once; 20 at most; survives a reload; `wx:places` taken in once and not after they're removed; nonsense in storage is nothing; signing in offers them, and once added they go from the device.
- [ ] See them fail, implement, see them pass, commit.

### Task 4: Our own warnings, and tips

**Files:** Create `app/src/parts/weather/tips.ts`, `app/src/screens/weather/tips.tsx`. Modify contract `WeatherChoices` (`commute`), `services/core/src/weather/choices.ts`, `services/core/src/carry/weather.ts`, `whole.tsx`. Test `app/test/weather-tips.test.ts`, `services/core/test/weather*.test.ts`.

**Interfaces – Produces:** `Commute = { on: boolean; am: string; pm: string }`; `tipsOf(f: Fcast, now: number, u: Units, commute: Commute | null): Tip[]`; `interface Tip { id: string; level: 'warn' | 'tip'; glyph: GlyphName; title: string; text: string }`.

- [ ] Tests: each rule at and just past its threshold (the older Weather's `T`); an official warning of the same thing hides ours; umbrella at 60 and 30 per cent; after 20:00 it's about tomorrow; the commute isn't said at weekends; °F and mph read as chosen.
- [ ] See them fail, implement, see them pass, commit.

### Task 5: Arrange your page

**Files:** Create `app/src/parts/weather/page.ts`, `app/src/screens/weather/arrange.tsx`. Modify contract `WeatherChoices` (`page`), `choices.ts`, `carry/weather.ts`, `whole.tsx`. Test `app/test/weather-page.test.ts`, `tests/e2e/alone.test.ts`.

**Interfaces – Produces:** `Page = { order: PartId[]; off: PartId[] }`; `arranged(page: Page | null): { main: PartId[]; side: PartId[] }`.

- [ ] Tests: none chosen is today's order; a part that's new since goes where it usually is; one that's off isn't drawn; warnings can't be turned off; moving by keyboard keeps the focus; kept signed out, and for the account signed in.
- [ ] See them fail, implement, see them pass, commit.

### Task 6: How close it's been

**Files:** Create `services/core/src/weather/record.ts`. Modify contract (`weather.record`), `forecast.ts`, `weather/more.tsx`. Test `services/core/test/weather-record.test.ts`, `tests/e2e/weather.test.ts`.

**Interfaces – Produces:** `recordAt(env, spot, now, purse): Promise<Record | null>`; `corrected(f: Forecast, by: Bias, now): Forecast`; route `weather.record` → `{ record: { station, km, days, high, low, corrected } | null }`.

- [ ] Tests: the error and bias of made-up reports are what they should be; under five days says nothing; bounds hold; days either side of a clock change line up; none within 40 km is null; a source that's down leaves the forecast alone; a kept record corrects the next forecast, once.
- [ ] See them fail, implement, see them pass, commit.

### Task 7: One alert, not two

**Files:** Create `services/live/migrations/0005_only.sql`. Modify contract (`push.on`, `push.list`), `services/live/src/{push,notices}.ts`, `app/src/notices.ts`, `app/public/sw.js`, `app/src/screens/weather/notices.tsx`. Test `services/live/test/only.test.ts`, `app/test/notices.test.ts`.

**Interfaces – Produces:** `push.on` body `only?: 'weather'`; `push.list` device `only?: 'weather'`.

- [ ] Tests: a mail notice never reaches a Weather device; rain reaches Weather's and not InFlite's of the same name; it does if Weather's is gone or refused; two InFlite devices of that name and one Weather: all get it; what waited for the morning is split the same way; notifications on at Weather brings the older choices, once.
- [ ] See them fail, implement, see them pass, commit.

### Task 8: The switch, and the way back

**Files:** Modify `tools/{doors,switch,across,practice}.mjs`, `services/doors/wrangler.jsonc`, `docs/{going-live,moving-across}.md`. Test `tools/test/{doors,switch,across}*.test.ts`, `services/doors/test`, `tests/e2e/{switch,doors}*.test.ts`.

- [ ] Tests: `/v2/*` and the page go to web, `/api/*` stays the first generation's; it won't start until a release that knows the address is out and everyone's Weather has moved for a week; it checks the page, worker and sign-in there; `--back` leaves nothing of ours but `/v2`; an open page comes back to the older one.
- [ ] See them fail, implement, see them pass, commit.

### Task 9: Whole

- [ ] Version 2.6.1 and its news. `npm run docs`. Types, lint, docs, every unit test, build, every end-to-end test, in parts. Photograph phone and computer, light and dark, signed in and out. Review the branch. Push.
