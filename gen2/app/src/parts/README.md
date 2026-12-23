# The shared parts

What several screens need, so that they say it and do it the same way. `.ts` files are pure and tested without a browser (`app/test/parts.test.ts`); `.tsx` files draw with `packages/ui` and read through `data.ts`. `tests/e2e/bench.tsx` shows each one in use, and `tests/e2e/parts.test.ts` tries them.

| File | What's in it |
| --- | --- |
| `now.ts` | `useNow()` gives `{ now, zone, today }` and follows the clock; `nowHere()` is the same, once. Every date and time below is given one of these, never the machine's own. |
| `words.ts` | Days: `dayName(day, today)` "Today", "Saturday 26 December"; `dayShort`, `dateName`, `daysName(from, to, today)`; `whenName(item, zone, today)`; `ago(at, now, zone)`. Clocks: `dayAt(zone, at)`, `timeAt(zone, at)`, `instantOn(zone, day, time)`, `addDays`, `daysFrom`, `weekday`. Amounts: `money(minor, currency, { sign })`, `distance(metres)`, `height`, `lengthName(minutes)`, `degrees`, `sizeName(bytes)`, `count(n, 'person', 'people')`, `listOf(names)`. Also `repeatName`, `beforeName`, `birthdayName`. |
| `kinds.ts` | For an Item, a Brief or a Moment: `kindOf`, `kindName`, `glyphOf`, `hrefOf` (where it opens), `sourceOf(item, spaces)` (the chip), `detailOf(item, zone, now)` (the line under its name), `expiryName`. |
| `item.tsx` | `<ItemRow of />`, `<ItemRows all />`, `<MomentLine of zone quiet? />`. `isOpen(href)`: it's what's beside the list. `useOwnScreen(item)`: for `/item/…` only. |
| `acts.tsx` | `<Acts actions title main? onDone? />`: a moment's or an item's own buttons, busy, then a receipt with Undo. Without a button: `act(action, title)`, `approve(plan, { steps, quiet, said })`, `undoPlan(plan)`, `putBack(journal)`. Each says what went wrong by itself, and gives false or null. Approving a plan also puts any message it wrote in Mail as a draft (`draftId(plan, step)`), and undoing it takes that away. |
| `why.tsx` | `<Because item />`: the line that says who moved it and why, with Undo, for a week; nothing if it was you. `<History entries label? few? />`. |
| `where.tsx` | `useSpaces()` gives `{ spaces, ready, may(space), nameOf(space) }`. `useWhyNot(item)`: null, or the reason it can't be changed here; draw no controls when there's one, and `<LookOnly item />` instead. `<SpacePick value onChange />`, `<MoveSheet item onClose />` (what someone else added stays where they are, so a copy is offered: `staysWith` and `copyOf` in `rights.ts`), and `<Kept item />` for the foot of an item: sealed, private or shared, and with whom. |
| `names.ts` | `useNames()` gives `{ of, full, members }`: what someone in your spaces is called, by as much of their name as tells them apart, "You" for yourself, and who's in a space. |
| `apart.ts` | `tellApart(members, people)`, a different name for each of them however alike they are, and `withName` for a sentence round one. Pure: Ask uses it, and a screen uses `names.ts`. |
| `add.tsx` | `<AddButton kinds? over? />`: the round + of a place. `<AddSheet kind? over? onClose onDone? />` adds; with `item` (and `on`, the day, for one of a repeat) it changes. Kinds: event, todo, note, list, place, person, bill, trip. |
| `draft.ts` | What that sheet holds, checks and sends. |
| `pick.tsx` | `<PeoplePick value onChange />` (ids of people), `<PlacePick onPick />`, `<FilePick onPick onClose />`, `useUploads(to, onDone)` with `<Uploads all />`, `<TickRow />`, `useSettled(value)` for searching as someone types. |
| `mail.ts`, `post.ts` | Mail’s own thinking (names made safe to show, who an answer goes to, what a draft holds), and its outbox: `change(threads, body)`, `keepDraft`, `send`, `takeBack`. Each shows at once and waits on this device for a connection. |
| `days.ts`, `days.tsx` | `<Timeline focus space? within? head none onReading? />`: days that go on both ways, for a person or for one space; key it by the day. `<Moments of />`: one day's lines with the mark for now. `<Glance by="week" or "month" day space? hrefOf onClose />` to pick from. `useDays(span, space)`; `nextOf(days, …)`: what's on now or next. |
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
| `folders.tsx`, `pictures.ts`, `uploads.ts` | `useFolders()`, `<FolderNew />`, `<FolderSheet of onClose onDone? />`; pictures on their way into a note; `putUp(files, to)` and `uploads`, which carry on while you're on other screens. |
| `doing.tsx` | `useDoing()` gives `{ busy, error, run }`: one thing at a time, with what went wrong said in place by `<Trouble of={error} />`, and the cursor given back. `useLatest(save)` for a switch or a choice: shown at once, the latest kept, put back if it couldn't be. |
| `not-kept.tsx` | `<LiveOnly>`: `Ready`, for what's never written to the device (what can get in, tokens, webhooks). |
| `getting-in.ts`, `ways-back.tsx`, `connect.tsx`, `ender.tsx`, `you.tsx`, `page.tsx` | Joining, connecting and what can get in, for welcome and settings. `<Connect of onDone />` signs in to any service, whichever way it does it. `<Page>` is a step on a screen of its own. |
| `faces.ts` | `faceOf(account)`: the address of someone's photo, for `src` beside their name, or undefined for their initial. The shell keeps the list. |
| `kept-files.ts` | `srcOf(item)`: where a file is shown from. `bytesOf(item, signal)`: the file itself, to send on. Each from this device when it's kept here. |
| `reaching.tsx`, `setup.tsx` | What Day says first, one at a time: `<Reaching><Setup on="day" /></Reaching>`. |
| `photo.tsx`, `email.tsx`, `units.tsx`, `weather-row.tsx` | One control each for Settings: `<YourPhoto />`, `<Email />`, `<Units />`, `<WeatherRow />`. |
| `report.tsx`, `older.tsx` | Sheets fetched when they're wanted. `<Report of={{ kind: 'problem' }} onClose />`; the other is opened by `askOlder()` in `../older.ts`, and drawn by the shell. |
| `moved.ts` | The words for what's moving here from the older InFlite. |
| `browser.ts` | `deviceName()`: what this browser is called in lists. Bytes as text and back. |
| `rooms.tsx`, `home.ts` | `useHome('fitness.get')` or `useHome('astra.home')`: which side someone's on, never changing while a ride is on, here or in the older one. `useRoom`, `<Opening />`, `<Sent to />`: a door's rooms. `homeOf`, `olderAt`, `newAt`: what each address is on the other side. |
| `hold.ts` | `holding`: null, or a whole sentence saying why the page mustn't go ("Your ride is being recorded."). `whenFree(go)` runs once it's let go. |
| `rides.ts`, `ride/send.ts` | The one way a ride or a training file gets to InFlite. `saveRide(ride)` answers once it’s on this device’s disk (or throws words to show, with nothing lost), and `sendFile(file)` the same for one that was chosen. They go up by themselves, as often as it takes, and are only let go of when InFlite has the same bytes. `told` hears what became of one; `saving` is what isn’t up yet, with `again(id)`, `letGo(id)` and `copyOf(id)` for one that stopped. `rideQueue(deps)` is the same with no page, for tests. |
| `ride/db.ts`, `ride/bar.tsx` | A ride on this device: `openRides()`, the same one for the whole page. A ride goes in once, by `start`, before its first row, and is only `put` after that: a `put`, a row or a mark for one that isn’t here any more is refused with `GONE`, so stop there. `saveRide` puts its file in and drops it, readings and all, in one write. `ridesHere()`, `unsaved(db, account)` and `forgetRides(db, account)` are for signing out; `packed` and `unpacked` for its readings, `rideId(account, start)` and `isRideOf(id, account)` (in `rides.ts`); and the line that says one's on, in every tab, only to whose it is. |
| `fit/bring.ts`, `fit/read.ts`, `fit/picture.ts` | Training files on this device. `bring(files)` and `bringing`: the list a sheet shows, and `add()` hands each to `rides.ts`. `traces(activity)`: its samples, kept here once opened. `pace`: the pacing model. `ridePicture`, `yearPicture` and `giveAway`. Files are read in a worker, never on the page. |
| `fit/share.tsx` | `<ShareSheet item onClose />`: something they've done, shared with a space, with exactly what everyone there will see. |
| `map/map.tsx` | `<MapView label lines points view use onOpen size instead wanted? … />`: a map on a screen, asked about first. Without one it's `instead`, and says so with another go at it. |
| `map/kept.ts` | Maps kept on this device: `openMaps(account)`, `mapsFor(account)`, `forgetMaps()`. They're only ever for whoever kept them. |
| `state.tsx` | `<Ready of={useRoute(…)} what="Your mail" empty none>{(data) => …}</Ready>`: waiting, failed, offline, older and empty, in one go. By themselves: `Failed`, `Gone`, `Older`, `NoMatch`, `MissingSources`, `More`, `NeedsConnection`. |

Worth knowing:

- A search result or a linked thing says its `kind` (a note, a list, a file), so `hrefOf` opens it where it belongs. An address like `/item/…` that someone kept still works: that screen calls `useOwnScreen(item)` first, and draws nothing while it's true.
- One time of a repeat opens at `/item/…?on=2026-12-26`. Give `query.on` to `AddSheet`.
- A screen, a part of Settings or a sheet whose file gives `null` hasn't been made yet: its address says there's nothing there, and nothing leads to it. A part that's drawn inside someone else's screen draws nothing until then. So each can go live before it's finished, and whoever makes it opens only its own file.
- A control that only your screen needs is `packages/ui/src/more/<task>.tsx` and `.css`, with one line in `more/index.ts`. The build, the gallery and the lint find the styles. Begin its classes with `.i-<task>-`.
- `tests/e2e/scene.ts` is the household your tests and photographs use. In a test, `look(page, name, folder)` from `tools/shots.mjs` photographs the page as it is at all three widths, and returns what's wrong with it.
