# The shared parts

What several screens need, so that they say it and do it the same way. `.ts` files are pure and tested without a browser (`app/test/parts.test.ts`); `.tsx` files draw with `packages/ui` and read through `data.ts`. `tests/e2e/bench.tsx` shows each one in use, and `tests/e2e/parts.test.ts` tries them.

| File | What's in it |
| --- | --- |
| `now.ts` | `useNow()` gives `{ now, zone, today }` and follows the clock; `nowHere()` is the same, once. Every date and time below is given one of these, never the machine's own. |
| `words.ts` | Days: `dayName(day, today)` "Today", "Saturday 26 December"; `dayShort`, `dateName`, `daysName(from, to, today)`; `whenName(item, zone, today)`; `ago(at, now, zone)`. Clocks: `dayAt(zone, at)`, `timeAt(zone, at)`, `instantOn(zone, day, time)`, `addDays`, `daysFrom`, `weekday`. Amounts: `money(minor, currency, { sign })`, `distance(metres)`, `height`, `lengthName(minutes)`, `degrees`, `sizeName(bytes)`, `count(n, 'person', 'people')`, `listOf(names)`. Also `repeatName`, `beforeName`, `birthdayName`. |
| `kinds.ts` | For an Item, a Brief or a Moment: `kindOf`, `kindName`, `glyphOf`, `hrefOf` (where it opens), `sourceOf(item, spaces)` (the chip), `detailOf(item, zone, now)` (the line under its name), `expiryName`. |
| `item.tsx` | `<ItemRow of />`, `<ItemRows all />`, `<MomentLine of zone quiet? />`. `isOpen(href)`: it's what's beside the list. `useOwnScreen(item)`: for `/item/…` only. |
| `acts.tsx` | `<Acts actions title main? onDone? />`: a moment's or an item's own buttons, busy, then a receipt with Undo. Without a button: `act(action, title)`, `approve(plan, { steps, quiet, said })`, `undoPlan(plan)`, `putBack(journal)`. Each says what went wrong by itself, and gives false or null. Approving a plan also puts any message it wrote in Mail as a draft (`draftId(plan, step)`), and undoing it takes that away. |
| `removed.ts` | `removedSaid(what, n?)`: the one line for anything that's been removed, "“Milk” is in the Bin for 30 days." Say it with the way back: `did(removedSaid('“Milk”'), items.remove(id))`. |
| `why.tsx` | `<Because item />`: the line that says who moved it and why, with Undo, for a week; nothing if it was you. `<History entries label? few? />`. |
| `where.tsx` | `useSpaces()` gives `{ spaces, ready, may(space), nameOf(space) }`. `useWhyNot(item)`: null, or the reason it can't be changed here; draw no controls when there's one, and `<LookOnly item />` instead. `<SpacePick value onChange />`, `<MoveSheet item onClose />` (what someone else added stays where they are, so a copy is offered: `staysWith` and `copyOf` in `rights.ts`), and `<Kept item />` for the foot of an item: sealed, private or shared, and with whom. |
| `add.tsx` | `<AddButton kinds? over? />`: the round + of a place. `<AddSheet kind? over? onClose onDone? />` adds; with `item` (and `on`, the day, for one of a repeat) it changes. Kinds: event, todo, note, list, place, person, bill, trip. |
| `draft.ts` | What that sheet holds, checks and sends. |
| `pick.tsx` | `<PeoplePick value onChange />` (ids of people), `<PlacePick onPick />`, `<FilePick onPick onClose />`, `useUploads(to, onDone)` with `<Uploads all />`, `<TickRow />`, `useSettled(value)` for searching as someone types. |
| `mail.ts`, `post.ts` | Mail’s own thinking (names made safe to show, who an answer goes to, what a draft holds), and its outbox: `change(threads, body)`, `keepDraft`, `send`, `takeBack`. Each shows at once and waits on this device for a connection. |
| `days.ts`, `days.tsx` | `<Timeline focus space? within? head none onReading? />`: days that go on both ways, for a person or for one space; key it by the day. `<Moments of next />`: one day's lines with the mark for now, its to-dos together in one `Checklist`, and buttons only on `next`, the id of what's on now or next. `<Glance by="week" or "month" day space? hrefOf onClose />` to pick from. `useDays(span, space)`; `nextOf(days, …)`: what's on now or next. |
| `facts.ts` | What an item says about itself: `leadOf` (the line under its name), `factsOf`, `footOf` (where it's from and who can see it), `actionsFor`, `plainOf` (someone's HTML as words), `webOf` (a web address or nothing). |
| `change.tsx`, `link.tsx`, `trip.ts` | `<ChangeSheet item onClose />` for a file, a route or a training session (`changesHere(item)`); `<LinkSheet item onClose />`; a trip's days and bookings. |
| `members.tsx`, `invite.tsx` | `<Members of all onLeft />`: a space's people and their rights, its name, and leaving or closing it. `<Invite space? spaces onClose />`: the one way to ask someone in, new or already here. |
| `me.tsx`, `whose.ts` | `<Me />`: you, at the end of every place's title. `useWhose()` finds the person an email address belongs to, so that they have one name and colour everywhere. |
| `locked.tsx` | `useUnlock(onOpen?)`: opens what's sealed here with a passkey, or the recovery key when that can't, and makes a key for someone who's never had one. `<OldMessages />` brings what was said in the first generation's Chat. |
| `help-asked.tsx` | `<HelpAsked />`: people who chose this person and are locked out, with both steps of letting them in. `<LettingIn of={held} />`: someone being let in as this person, and stopping it. |
| `renew.ts` | Replacing the account key, without a browser: what's sent, and `renewNotes`, which seals every note again and can stop anywhere. `openWithKey` opens a note with whichever key it takes. |
| `link-to.tsx` | `useLinkSheet(writer)`: where a link in a note or a letter goes. |
| `note.ts` | What a note holds, without a browser: `tidy(html)` (only what core keeps), `plainOf`, `fromText`, `joined(was, mine, theirs)`, `patchFor`, undo's `steps`, and a list's ticks: adding, moving, clearing. |
| `keeping.ts` | `keeper(…)`: saves what's being written, with a draft on this device until it's safely in. |
| `sealed.ts` | `useOpened(when)`: the sealed notes this device can read, by id. `openWords`, `sealWords`, `unlock()`. What they give is for the screen only: never store it, send it or put it in an address. |
| `find.ts` | `finder(words)` matches names and words on this device; `snippetOf`, `grouped`, `recentWith`. |
| `folders.tsx`, `pictures.ts`, `uploads.ts` | `useFolders()`, `<FolderNew />`, `<FolderSheet of onClose onDone? />`; pictures on their way into a note; `putUp(files, to)` and `uploads`, which carry on while you're on other screens and, once written down (`files-going.ts`), after InFlite's been closed. `waitSaid(files)`: the line to say as they're put up. |
| `doing.tsx` | `useDoing()` gives `{ busy, error, run }`: one thing at a time, with what went wrong said in place by `<Trouble of={error} />`, and the cursor given back. `useLatest(save)` for a switch or a choice: shown at once, the latest kept, put back if it couldn't be. |
| `in-hand.ts` | `useInHand(on)`: something would be lost if the page went, such as a recording or a file going up. The browser asks first, and InFlite won't open itself again until it's done. A field that's written down as it's typed has `data-kept`. |
| `not-kept.tsx` | `<LiveOnly>`: `Ready`, for what's never written to the device (what can get in, tokens, webhooks). |
| `getting-in.ts`, `ways-back.tsx`, `connect.tsx`, `ender.tsx`, `you.tsx`, `page.tsx` | Joining, connecting and what can get in, for welcome and settings. `<Connect of onDone />` signs in to any service, whichever way it does it. `<Page>` is a step on a screen of its own. |
| `coming-in.ts`, `invited.tsx` | An invitation, kept until it’s used, for someone new, someone here already, and someone from the older InFlite; and what a sign-in there means for whoever’s here (`foundThere`, `olderSite`, `useBack`). |
| `faces.ts` | `faceOf(account)`: the address of someone's photo, for `src` beside their name, or undefined for their initial. The shell keeps the list. |
| `kept-files.ts` | `srcOf(item)`: where a file is shown from. `bytesOf(item, signal)`: the file itself, to send on. Each from this device when it's kept here. While drawing, `hereOf(id)` says whether a file or a folder is here, on its way or waiting for room, and `keptHere` has the ids of all that are; `keep(item)` and `takeOff(item)` say what they did; `canKeep` is false where a browser won't. Worked out without a browser in `files-here.ts`, and kept in a database of their own (`files-db.ts`). |
| `notifications.tsx`, `notified.ts` | The Notifications page: `<Notifications />`, and its words, without a browser. A kind that can be turned off is a line in `KINDS`. It’s the only page with quiet hours or a switch for a kind. |
| `reaching.tsx`, `setup.tsx`, `setup.ts` | What Day says first, one at a time: `<Reaching><Setup on="day" /></Reaching>`. `setup.ts` works out what's left, without a browser. |
| `views.ts` | Day, Week and Month as one place: `viewsOf('week', day, today)` for the `sections` of each one's Title. It remembers which was used last, and Day opens on it. |
| `copy.ts` | `useCopy()`: the copy of everything, saved with their downloads. |
| `photo.tsx`, `email.tsx`, `units.tsx`, `weather-row.tsx` | One control each for Settings: `<YourPhoto />`, `<Email />`, `<Units />`, `<WeatherRow />`. |
| `report.tsx`, `older.tsx` | Sheets fetched when they're wanted. `<Report of={{ kind: 'problem' }} onClose />`; the other is opened by `askOlder()` in `../older.ts`, and drawn by the shell. |
| `moved.ts` | The words for what's moving here from the older InFlite, and how each part stands. A new area is one more entry in `WORDS`; one that draws its own block goes in `OWN` in screens/settings/moved.tsx. |
| `running.ts` | How InFlite is running, in words, for its page in Settings: `needsOf(look, clock)` (each thing once), `partsOf`, `jobsOf`, `checksOf`, and `Report`, the one shape every report is drawn from. Another place reports come from is one more in `SOURCES` in screens/settings/running.tsx. |
| `browser.ts` | `deviceName()`: what this browser is called in lists. Bytes as text and back. |
| `state.tsx` | `<Ready of={useRoute(…)} what="Your mail" empty none>{(data) => …}</Ready>`: waiting, failed, offline, older and empty, in one go. By themselves: `Failed`, `Gone`, `Older`, `NoMatch`, `MissingSources`, `More`, `NeedsConnection`. |

Worth knowing:

- A search result or a linked thing says its `kind` (a note, a list, a file), so `hrefOf` opens it where it belongs. An address like `/item/…` that someone kept still works: that screen calls `useOwnScreen(item)` first, and draws nothing while it's true.
- One time of a repeat opens at `/item/…?on=2026-12-26`. Give `query.on` to `AddSheet`.
- A screen, a part of Settings or a sheet whose file gives `null` hasn't been made yet: its address says there's nothing there, and nothing leads to it. A part that's drawn inside someone else's screen draws nothing until then. So each can go live before it's finished, and whoever makes it opens only its own file.
- A control that only your screen needs is `packages/ui/src/more/<task>.tsx` and `.css`, with one line in `more/index.ts`. The build, the gallery and the lint find the styles. Begin its classes with `.i-<task>-`.
- `tests/e2e/scene.ts` is the household your tests and photographs use. In a test, `look(page, name, folder)` from `tools/shots.mjs` photographs the page as it is at all three widths, and returns what's wrong with it.
