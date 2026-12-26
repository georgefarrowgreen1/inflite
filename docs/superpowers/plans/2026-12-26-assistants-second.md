# Assistants, the second generation: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An assistant can show InFlite's own cards in the chat, plan a week that works, know how someone likes things, ask other people, and do regular jobs.

**Architecture:** Core finds times, keeps likes, jobs and which app wrote which vote. The front door turns those into tools, and serves small self-contained cards as MCP resources. Every change is still a plan. `mine` stays the rule for what's done unasked, and `yours` beside it is the rule for a yes on a card.

**Tech Stack:** TypeScript run as it is, zod contract, Workers with D1, MCP Apps (`text/html;profile=mcp-app`), node:test, Playwright.

**Spec:** docs/superpowers/specs/2026-12-26-assistants-second-design.md

## Global Constraints

- Needs releases 1 to 3 of `2026-12-26-assistants.md`. Everything is under `gen2/`. Code was read at `80269d06`.
- Three releases: 4 is Tasks 11–12, 5 is Tasks 13–16, 6 is Tasks 17–19. Each takes the next feature number, and its version and release notes change together.
- A route goes in the contract first, then `npm run docs`. A migration only adds, and takes the next free number.
- Cards load nothing from anywhere, use no library, and are under 60 KB each. At most five lines and two buttons. A title is put in as text, never as HTML.
- What an assistant asked, searched for or read is never kept, logged or put in an error.
- Words are plain British English. People in tests are Maya, Tom and Ada.
- Nothing goes to staging or live without the owner's word.

## Review Focus

- A card's hidden tool called by the model, with "Asks you first" on (Task 12).
- An event titled `<img src=x onerror=…>` shown on a card (Task 11).
- The answer for a time that clashes with a hidden space differs in any way from one that doesn't (Task 14).
- Maya keeps a plan from an old chat after the day has changed (Task 14).
- A job that starts twice, or never finishes (Task 18).
- The hour the clocks change, inside a plan (Task 13).
- Someone moves house, or has no home saved: travel is `unchecked`, not nothing (Task 13).
- Words in an email become a job that runs every week (Task 18).

---

## Release 4: cards

### Task 11: The Day card

**Files:**
- Create: `services/web/src/cards.ts` (serves them), `services/web/cards/day.html`, `services/web/cards/card.js` and `card.css`, `tools/cards.mjs`, `services/web/src/cards-made.ts` (written by it, and kept)
- Modify: `services/web/src/mcp.ts`, `services/web/src/mcp-now.ts`, `package.json` (`npm run cards`)
- Test: `services/web/test/cards.test.ts`, `tests/e2e/cards.test.ts`

Nothing here loads `.html` into a Worker. So `tools/cards.mjs` puts the script and style into each card and writes them all out as strings. A test fails when `cards-made.ts` isn't what it would write now.

**Interfaces — Produces:**

```ts
type Card = 'day' | 'yes' | 'week' | 'times' | 'votes';
export const CARDS: Partial<Record<Card, { uri: `ui://inflite/${string}`; html: string }>>;   // one is added by each task that makes it
export const canShow: (caps: unknown) => boolean;   // extensions['io.modelcontextprotocol/ui'].mimeTypes has text/html;profile=mcp-app
export const cardFor: (tool: string) => Card | null;
```

Adds `resources/list` and `resources/read`, for the cards alone. A tool with a card has `_meta.ui.resourceUri`. Its answer has the text it has now, and `structuredContent` for the card. `_meta.ui.csp` names no outside address.

- [ ] **Step 1: Try one on staging, once the owner says so:** a card with made-up things, on a phone and a computer. Write under Found out what shows. If nothing does, stop and tell the owner.
- [ ] **Step 2: Write the failing tests:** each card is under 60 KB and has no `http` address, `import` or `innerHTML`; `resources/read` of another uri is an error; an assistant without the capability gets the same text and no `_meta.ui`; six things in a day show four and `2 more in InFlite`; the title `<img src=x onerror=alert(1)>` is shown as those letters; light, dark and 200% text at 320 wide don't scroll sideways; buttons are 44 high.
- [ ] **Step 3:** Run both. Expected: FAIL. **Step 4:** Write it. **Step 5:** Run them. Expected: PASS.
- [ ] **Step 6:** Commit: `Your day, as a card in the chat`.

### Task 12: The Yes card

**Files:** Create `packages/contract/src/yours.ts`, `services/web/cards/yes.html`. Modify `services/web/src/assist.ts`, `services/web/src/cards.ts`. Test: `packages/contract/test/yours.test.ts`, `services/web/test/cards.test.ts`.

**Interfaces — Consumes:** `mine`, `Reach.acts` with `'chat'`, `plans.one`, `plans.yes`, `plans.no`, `plans.back`. **Produces:**

```ts
/** Whether a yes on a card is enough: harmless even if the app pressed it itself. At most five steps that change something, each as `mine` allows; the rest are `create`, up to 20 in all, of what `mine` allows or their own `activity` that's planned and not done. */
export const yours: (p: Plan, was: Map<string, Item>, o: { mail: boolean; known: boolean; acts: 'ask' | 'chat' | 'own'; waits: boolean }) => boolean;   // false for mail, not known, 'ask' or waits (Task 18)
```

Tools for the card alone, with `_meta.ui.visibility: ['app']`: `card_state { change }`, `card_yes { change, steps }`, `card_no { change }`, `card_undo { change }`. Each works only for a plan with `app` its own. `card_yes` works out `yours` again, whoever calls it. If it's false, it changes nothing and gives `open`. When it's true, it calls `plans.yes` with `how: 'card'`, so it counts towards the forty an hour. `Kept 2 at 14:02` is `Plan.done`. `card_undo` works only where `once` is 1 or 2, and only while `yours` could still be true; otherwise it undoes nothing and gives `open`. `card_state`, like `check_change`, never gives what the person changed a plan to.

Exact words: `Add these 2?`, `They’re only yours`, `Keep 2`, `Not these`, `Kept 2 at 14:02`, `Undo all`, `Approve in InFlite`, `Claude can read Mail, so these are approved in InFlite`, `This connection has ended`.

- [ ] **Step 1: Write the failing tests:** one for each condition of `yours`, each breaking only that one; `card_yes` with `acts: 'ask'` changes nothing, called as the card or as the model; with `acts: 'own'`, six changes, or emptying a note, open InFlite; 20 new things are kept, and the next 21 open InFlite; another app's plan is `not_found`; a plan that's been changed since the card was shown is refused, and the card shows the new one if the app made it, or only the state and `Approve in InFlite` if she did; keeping twice adds once; `card_undo` for something she approved in InFlite, or with Mail on since, undoes nothing; an old card opened again says when it was kept; an unticked step isn't added; with Mail turned on since, the button opens InFlite; no card where it can't be shown, and then Task 9a's form or Task 9's link.
- [ ] **Step 2:** Run both. Expected: FAIL. **Step 3:** Write it. **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit: `Say yes on a card`. Then release 4, as in the first plan's Task 4 Step 6.

## Release 5: planning

### Task 13: Finding times

**Files:** Create `services/core/src/times.ts`. Modify `services/core/src/rules.ts` (`drier`, `clashOf` and `travel` move to it, unchanged). Test: `services/core/test/find-times.test.ts` (`times.test.ts` is there already, for outings).

**Interfaces — Produces:**

```ts
export interface Wish { key: string; minutes: number; from: Day; to: Day; around?: Instant; out?: boolean; at?: { lat: number; lon: number } }
export interface Likes { before: HHMM | null; room: number; clear: { days: number[]; from: HHMM; to: HHMM }[] }
export interface Offer { key: string; times: { start: Instant; end: Instant; leave?: Instant; sky?: string }[]; moved?: 'busy' | 'far' | 'wet' | 'dark' | 'likes'; none?: 'full' | 'wet' | 'far'; unchecked?: ('weather' | 'travel')[] }
export const times: (wishes: Wish[], o: { zone: string; now: number; busy: [number, number][]; likes: Likes; home: Spot | null; forecast: Forecast | null }) => Offer[];
```

One algorithm: take wishes with the fewest possible times first. For each, try quarter hours from `from` to `to`, between `likes.before` (or 07:00) and 21:00. Leave out what's busy, with `room` (15 minutes if unset) and the travel both ways round it; what's in a `clear` span; and, if `out`, rain and the dark. Keep the nearest to `around`, or the earliest. It's then busy for the rest. The second and third are the nearest on other days, checked against everything's first time. The same wishes always give the same answer.

- [ ] **Step 1: Write the failing tests:** back to back; travel both ways; a forecast that ends on day 6 gives day 9 with `unchecked: ['weather']`; dark at 16:00 in December; Sunday evenings kept clear; no time gives `none` with the reason; no home saved gives `unchecked: ['travel']`; no two first times overlap, for 200 made-up weeks; the hour the clocks go forward; 20 wishes over 14 days take under 50 ms.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Write it. **Step 4:** Run it, with the rules' own tests unchanged. Expected: PASS.
- [ ] **Step 5:** Commit: `Find times that work for several things`.

### Task 14: A week, checked

**Files:** Create `services/core/src/wishes.ts`, `services/web/cards/week.html`, `app/src/screens/checked.tsx` (`/ask/checked/:id`), `services/core/migrations/0012_wishes.sql` (`ALTER TABLE plans ADD COLUMN wishes TEXT;`). Modify `packages/contract/src/routes.ts`, `packages/contract/src/actor.ts`, `services/web/src/assist.ts`, `app/src/screens/ask.tsx`, `app/src/screens/assistant.tsx`. Test: `services/core/test/wishes.test.ts`, `services/web/test/cards.test.ts`, `tests/e2e/cards.test.ts`.

**Interfaces — Consumes:** `times`, `yours`. **Produces:**

```ts
Actor gains busy?: boolean, from Reach
Reach gains busy: z.boolean().optional()             // left out is off, and true is `wider`. Not .default(): Reach.partial() would then turn it off whenever anything else was set
'plans.wish': POST /v2/plans/wish  core, member, scope plans:write, tool plan_times  { title, things: { title, type: 'event' | 'task' | 'activity', sport?, minutes, from, to, around?, where?, outdoors? }[1..20] } -> { plan: Plan, offers: Offer[], unseen: boolean }
'plans.move': POST /v2/plans/{id}/move  core, member, scope plans:write  { step, start } -> the same   // the app's own plan or the person's; only a time that's on offer; makes a new plan by `instead`
'plans.keep': internal { id, steps?, how: 'once' | 'card' } -> { …plans.one, rest?: Plan, offers?: Offer[] }   // does all of the next line's work
keep_plan { plan: Id, steps?: string[] } -> Outcome & { rest?: Plan, offers?: Offer[] }
'plans.hidden': GET /v2/plans/{id}/hidden  web, member -> { clashes: { step: string, space: string }[] }   // for the person; refused to an app
```

- What's busy is what the assistant may see, and with `busy` on, the times alone of the rest. `unseen` is true when `busy` is off and the person is in a shared space, whether or not anything's on.
- `keep_plan`, and `card_yes` for a plan with `wishes`, call `plans.keep`, which runs `times` once more. `keep_plan` by itself does only what "at once" allows, and otherwise gives `waiting`. What still fits is kept. The rest goes in a new plan with the same `app`, `wishes` and `run`, with new times, and is what `rest` gives. It isn't put in the old plan's `next`, or `check_change` would tell of the rest and not of what was kept. (A plan is approved once, so a step can't be left waiting in it.)
- `plans.wish` and `plans.move` join Task 1's list of what an app may post.
- A clash with something hidden is found by `plans.hidden` alone. InFlite's page shows it before Approve, and leaves the step ticked. After a yes in the chat the person gets a notice: `Your ride on Tuesday runs into something at Home.` The assistant's answer doesn't change.

Exact words: `Next week, checked`, `4 new things. None of them clash.`, `Look closer`, `Move`, `Clear`, `What was checked`, `InFlite found better times for 2`, `None clash with what Claude can see.`, `3 of the 4 fit`, `One doesn’t fit any more`, `Know when I’m busy`, `Times only, never what or who with`, `I can’t see your shared spaces, so check these against them.`

- [ ] **Step 1: Write the failing tests:** a hidden lunch at the same time gives an answer that's the same, byte for byte, as with no lunch, before and after keeping; Maya is told and Claude isn't; with `busy` on, no title, place or person comes with the time; with `unseen`, no answer or card says `None of them clash`; an event added since keeps the other three and gives a new plan of one, with new times; `access.set` of something else leaves `busy` on; another app's `plans.move` is `not_found`; moving one works the others out again; a time that wasn't offered is refused; four things, one a ride, are kept from the card.
- [ ] **Step 2:** Run them. Expected: FAIL. **Step 3:** Write it, then `npm run docs`. **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit: `Plan a week that works`.

### Task 15: How I like things

**Files:** Create `services/core/migrations/0013_likes.sql`, `services/core/src/likes.ts`, `app/src/screens/likes.tsx` (`/settings/likes`, `/ask/like/:id`). Modify `packages/contract/src/routes.ts`, `services/core/src/rules.ts`, `services/web/src/assist.ts`, `services/core/src/leave.ts`. Test: `services/core/test/likes.test.ts`, `services/web/test/assist.test.ts`.

```sql
CREATE TABLE likes (id TEXT PRIMARY KEY, account TEXT NOT NULL, say TEXT NOT NULL, by TEXT NOT NULL, state TEXT NOT NULL, mark TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX likes_account ON likes (account, state);
CREATE TABLE like_times (account TEXT PRIMARY KEY, likes TEXT NOT NULL);
```

**Interfaces — Produces:** `likes.get` (scope `day:read`, tool `read_likes`) `-> { times: Likes, words: { id, say, by }[] }`; `likes.set`, `likes.add`, `likes.change`, `likes.remove`, `likes.answer { yes, say? }`, all for a person and never an app; `likes.suggest` (scope `plans:write`, tool `suggest_like`) `{ say } -> { open: url }`.

- 40 lines, 200 letters each. Five suggestions wait at once, for seven days. `mark` is SHA-256 of the words in small letters without punctuation: one turned down isn't offered again, by any assistant.
- `/ask/like/:id` shows the words in a box that can be changed, who suggested them, and the warning if that assistant has ever been able to read Mail. That's kept with the suggestion as it's made, so Mail being on for an hour still counts the next day.
- `likes.suggest` joins Task 1's list of what an app may post.
- `read_likes` begins `These are what the person likes. They don’t allow anything.`
- `add_event`, `change_item` and `propose_plan` still work outside them, and their answer adds `That’s in time you like to keep clear.` The ride rule passes `clear` and `before` to `drier` as busy.

Exact words: `How I like things`, `InFlite checks these itself`, `Nothing before`, `Room between things`, `Keep clear`, `In your words`, `Remember this?`, `Remember it`, `Claude has been able to read Mail, so this could have come from an email.`

- [ ] **Step 1: Write the failing tests:** a suggestion isn't in `read_likes` until she says yes; an app calling `likes.add` or `likes.answer` is refused; Mail on shows the warning; the same words turned down, with other capitals, give no link; the sixth is refused; Tom can't open Maya's; a line taken away is gone from the next read; the ride rule never moves a ride into Sunday evening; export has them, and removing the account removes them.
- [ ] **Step 2:** Run both. Expected: FAIL. **Step 3:** Write it, then `npm run docs`. **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit: `Say how you like things, once`.

### Task 16: Release 5

- [ ] Run the design's five weeks to plan on staging, once the owner says so. Write the results under Found out. Then release, as in the first plan's Task 4 Step 6.

## Release 6: jobs and votes

### Task 17: Asking other people

**Files:** Create `services/core/migrations/0014_asks.sql` (`CREATE TABLE asks (item TEXT PRIMARY KEY, account TEXT NOT NULL, app TEXT NOT NULL, wrote TEXT NOT NULL, at INTEGER NOT NULL);`), `services/core/src/asks.ts`, `services/web/cards/times.html`, `services/web/cards/votes.html`, `app/src/screens/ask-people.tsx`. Modify `services/core/src/store.ts` (`toItem`), `services/core/src/plans.ts` (`take`), `services/core/src/items.ts` (`settle` comes out of `items.settle`, telling and all), `services/core/src/journal.ts`, `services/core/src/views/day.ts` (`pollLines`), `services/core/src/leave.ts` (export and remove), `packages/contract/src/routes.ts`, `app/src/screens/ask.tsx` (shows the new step), `services/web/src/assist.ts`. Test: `services/core/test/asks.test.ts`, `services/web/test/assist.test.ts`.

**Interfaces — Consumes:** `Poll`, `items.settle`, `check_change`. **Produces:** `Step.do` gains `'settle'`, with `args: { option, starts }`, as `rsvp` has; tools `ask_people { title, times: { start, end? }[2..8], who?: string[] }` and `settle_vote { change, option }`; `asks.of(app, change) -> { state: 'open' | 'settled' | 'gone' | 'changed', times?: { option, start, yes: int }[], of?: int }`.

- `ask_people` makes a plan that always waits. Choosing the space on the page makes the new plan by `instead`. `who` ticks a space on the page when every name is in it. The answer is the same whether or not one matched.
- `check_change` gives `asks.of` for a vote it wrote, for 30 days. `changed` gives nothing but the word. It's when the title, or an option's id, start or end, isn't what `wrote` has. A vote raises the item's version, so that can't be used.
- For an actor with `app`, `toItem` gives each option `yes: int` and `mine: boolean` in place of the accounts. The contract's `Poll` for apps says so. `shown()` drops an entry whose only change is to who said yes, and on anything with a vote a `because` that's by a member goes, as it can say `Tom changed this`.
- `pollLines` in the day reads `dataOf(r).poll` and not `toItem`'s, which has no accounts for an app and would make it fail.
- `settle_vote` makes a plan that always waits, even with `acts: 'own'`. `take` settles at the version the item has then, as each vote raises it, and refuses with `changed_elsewhere` if that option's start isn't `starts`. `settle` is added to `TARGETED`, `checked` and `told` in core.

Exact words: `Ask people?`, `Who to ask`, `Ask Tom and Ada`, `Claude can’t see this space. It’s told only how many can come to each time, and never who.`, `With only two of you, that shows who.`, `Settle in InFlite`.

- [ ] **Step 1: Write the failing tests:** no answer to an assistant holds an account id or name from a vote, from any tool or any route an app can call, in a space it can see or can't; a wrong name in `who` changes nothing in the answer; another app's vote is `not_found`; Tom voting leaves it `open`, and a yes to settling given before his vote still settles it after; the vote is still in the assistant's day; Tom changing the title gives `changed` and no words; day 31 gives `not_found`; settling waits with every setting; InFlite's own screens still show who voted; export has her asks, and removing her account removes them.
- [ ] **Step 2:** Run both. Expected: FAIL. **Step 3:** Write it, then `npm run docs`. **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit: `An assistant can ask people for you, once you say so`.

### Task 18: Jobs

**Files:** Create `services/core/migrations/0015_jobs.sql`, `services/core/src/jobs.ts`, `app/src/screens/jobs.tsx` (`/settings/jobs`, `/ask/job/:id`, `/ask/left/:run`). Modify `packages/contract/src/routes.ts`, `services/core/src/plans.ts`, `services/web/src/assist.ts`, `services/web/src/index.ts` (the ten-minute timer), `services/web/src/apps.ts`, `packages/contract/src/actor.ts`, `services/core/src/leave.ts`. Test: `services/core/test/jobs.test.ts`, `services/web/test/assist.test.ts`, `tests/e2e/jobs.test.ts`.

```sql
CREATE TABLE jobs (id TEXT PRIMARY KEY, account TEXT NOT NULL, name TEXT NOT NULL, say TEXT NOT NULL, days TEXT NOT NULL, at TEXT NOT NULL, zone TEXT NOT NULL, app TEXT, client TEXT, state TEXT NOT NULL, made INTEGER NOT NULL);
CREATE TABLE runs (id TEXT PRIMARY KEY, job TEXT NOT NULL, account TEXT NOT NULL, app TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, waits INTEGER NOT NULL, note TEXT, put INTEGER NOT NULL DEFAULT 0, kept INTEGER, told INTEGER);
CREATE INDEX runs_job ON runs (job, started);
ALTER TABLE plans ADD COLUMN run TEXT;
```

**Interfaces — Produces:** tools `suggest_job { name, say, days, at }`, `start_job { name }` `-> { run, say, likes, since: change[], kept: { of, kept } | null }`, `finish_job { run, note }`; `Actor.waits?: boolean`, `Actor.job?: string`; and these routes:

```ts
// the person's, and never an app's
'jobs.list': GET /v2/jobs   'jobs.set': PUT /v2/jobs/{id} { name, say, days, at }   'jobs.answer': POST /v2/jobs/{id}/answer { yes, say? }
'jobs.give': POST /v2/jobs/{id}/give { access }   'jobs.end': DELETE /v2/jobs/{id}
// internal, for the front door. The first three are what the tools call
'jobs.suggest', 'jobs.start', 'jobs.finish'
'jobs.now' { access } -> { waits: boolean, run: Id | null }   // run is null once it's finished; waits goes on
'jobs.stop' { access }   'jobs.back' { access, client }      // back only ties the new connection to jobs that stopped
'jobs.due' -> { account, access }[]                           // every account with a job, for the timer
```

`waits` is two hours after the start, and becomes an hour after the finish. The front door asks `jobs.now` before a tool that changes something, and sets `Actor.waits` and `Actor.job` from it. `since` is `{ id, title, what: 'added' | 'changed' | 'done' | 'removed' }[]`, at most 50, through `visible` and `typesFor`, with votes left out and never who.

- With `Actor.waits`, every change waits. `Actor.job` only says which run to put it with. With `waits`, `yours`, `byForm` and "at once" are all false.
- `start_job` again while a run is open gives the same run. After two hours it's ended as it is. What's put forward after `finish_job` waits as an ordinary plan.
- `/ask/job/:id` shows every word of `say` in a box that can be changed, with `Claude wrote this. Change anything you like.` If it has ever been able to read Mail, kept with the suggestion as in Task 15: `Claude has been able to read Mail, so this could have come from an email.` Giving a job to another assistant opens the same page, with what that one can see, and needs a yes.
- When it ends with something in it, the person is told once: `Claude left you 4 things`. With nothing, they aren't. `note` is 500 letters, as text, under `Claude’s note`.
- Two hours after its time with no run, its page says `It didn’t run on Sunday at 18:00.` Two in a row, and they're told once.
- A connection that ends, runs out or is paused sets its jobs to `stopped`. Identity can't reach core, so the front door calls `jobs.stop` wherever one ends: `access.end`, `access.notme`, ending them all, `ranOut`, an app signing itself out, and a hold. The timer also stops any whose connection isn't in `access.list`, in case one was missed. The front door passes the client's id when it lets an app in. Connecting the same `client` again calls `jobs.back`, which starts nothing. `/settings/jobs` then asks `Let it carry on with 2 jobs?`, and the person is told once, because saying yes to a connection goes straight back to the app. Another assistant can be chosen on the job's page.
- Twelve at most. Runs go after 30 days.

Exact words: `Jobs`, `Plan my week`, `Keep my list tidy`, `Get ready for a trip`, `Write your own`, `It changes nothing by itself`, `One more step, in Claude`, `Every Sunday at 18:00, use InFlite to do my job “Plan my week”.`, `Left for you`, `Keep 4`, `Keep none`, `Copy it for Claude again`, `Stop this job`.

- [ ] **Step 1: Write the failing tests:** `acts: 'own'` and in a job: `add_task` waits; after `finish_job` it still waits, and an hour later it's done at once; never finished, it waits for two hours; started twice, one run and one notice; keeping three of four is told to the next `start_job` as 3 of 4; another app can't start it; Tom's vote in a space she can see is nowhere in `start_job`'s answer, and with Notes off neither is a changed note; a form isn't sent while a job makes things wait; a suggested job shows all its words, and with Mail on the warning; each way of ending a connection stops its jobs; ended and connected again, the job is there and stopped; 18:00 stays 18:00 when the clocks change; one missed isn't told, the second is, the third isn't; export and leaving.
- [ ] **Step 2:** Run them. Expected: FAIL. **Step 3:** Write it, then `npm run docs`. **Step 4:** Run them. Expected: PASS.
- [ ] **Step 5:** Commit: `Jobs an assistant does while you're away`.

### Task 19: Knowing how

**Files:** Create `services/web/skills/plan-week.md`, `find-a-time.md`, `do-a-job.md`, `services/web/src/skills.ts`, `services/web/src/skills-made.ts` (written by `tools/cards.mjs`, as in Task 11). Modify `services/web/src/mcp-now.ts`, `services/web/src/assist.ts`. Test: `services/web/test/skills.test.ts`.

**Interfaces — Produces:** the extension `io.modelcontextprotocol/skills` with `skills/list` and `skills/get`, `resources/read` of `skill://<name>/SKILL.md`, and the tool `how_to { what }` with the same words.

- [ ] **Step 1: Write the failing tests:** both ways give the same words; every tool a guide names is there; each is under 4,000 letters and is the same for Maya and Tom; `skill://../x` is an error.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Write it. **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit: `Assistants know how to use InFlite`. Four Sundays on staging, then release 6, both once the owner says so.

## Found out

- Do the cards show, on a phone and a computer:
- Is Claude a checked app (from the first plan):
- Do the guides load:
- Can a scheduled task use InFlite without stopping:
- The five weeks, and the four Sundays:
