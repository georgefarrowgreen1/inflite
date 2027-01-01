# The app’s own pages

The iPhone app draws every page itself. The pages it has makers for are said as they are; any other is read off the web’s own page. The design is the owner’s, approved: “InFlite for iPhone, from the ground up”.

**The web page does the thinking.** It’s always at the same place as the app, under what the app draws, with the sign-in, the keys, the queue for when there’s no connection and the words. For a page the app can draw it says a `Paper`: what’s on it, already worded. The app draws that and says what’s pressed. So nothing new can be reached, no chat’s key leaves the page, and a page can change without an app update. What it can’t draw, or was never told, is the web page itself, so nobody’s ever stuck. `native.use` turns it all off, from Settings, and InFlite is as it was.

## 0. How it looks: from the ground up

The owner’s approved design (30 December) for **every page of the iPhone app**. The website doesn’t change. Where this and an older line of this file differ, this is right.

**The idea: everything opens out of what was touched, and can be held and thrown back.** The month, a week and a day are one place seen from further away or nearer. Nothing appears from nowhere.

1. **Pages are plain and easy to read.** `Room.ground` behind, `Room.paper` for a card (`.card()`), hairlines from where the titles start. The lake is only behind Today, any one day, Weather, Ask, Astra and the way in (`look: full`); every other page is `plain`, the week and the month as well. Nothing sheer, nothing frosted, no picture behind words but in a hero.
2. **Glass is only what floats**: the menu, the corner’s buttons, a control over the lake or a map, and the one thing that’s held or slid on a picture (`.lens`). Never on a card, never on other glass.
3. **A page about one thing begins with a hero** (`paper.hero`, `HeroScroll`, `HeroView`, `ThingPage`): its colour (`Glow.of`), its route or its picture, up behind the clock, let out as it’s pulled; its name on the page under it. Lists begin with a large title that tucks itself into the bar (`PageScroll`; the frame does the bar).
4. **What’s pressed is what opens.** Everything that leads to a page has `.grows(href, corner:)`, with where it goes, on the very thing that’s pressed (the row, the bubble, the hill). The frame does the rest: opening, pulling down, the edge, the pinch, closing back into it.
5. **Something on each page to put a finger on**: the sun, the season’s hills, a route’s climbs, the people, two weeks of a heart, a balance over time. It follows the finger at once, says what it’s at in words and figures that roll, ticks (`.sensoryFeedback(.selection)`) and rests when it’s let go. Always with another way (`accessibilityAdjustableAction`, a button).
6. **Springs**: `Animation.page` for pages, `.small` for what’s pressed, `.menu` for the menu. Things that arrive do it once, quickly (under .5 s) and only the first time a page is seen; nothing loops but the lake, the orb, a heart and a hero’s light. Everything can be interrupted. With Reduce Motion things only fade.
7. **Type** is Apple’s text styles only, so it grows: 34 bold for a page’s name, `PartTitle` (20 bold), 17 semibold for a row with 15 under it. Figures that matter are big, rounded nowhere, with `monospacedDigit()` where they change.
8. **Colour**: `Glow.go` with `Glow.onAccent` for the one main button; `Glow.words` for an accent as words; `Glow.of(sort)` for a sort of thing; `Glow.zone(n)` for how hard, but on Fitness’s seven, which have one scale of their own from easy to hard (`FitsInk`). **No lime.** Light and dark both, by `Ink`, `Room` and the environment, never by plain white or black but on a hero.
9. **Fewer words.** Nothing’s said twice on a page. An icon that’s understood needs no label beside it, but always has one for VoiceOver. No page explains itself.
10. Anything tapped is 44 points. Words are 4.5:1 on what’s behind them. The largest text, VoiceOver, Reduce Motion, Reduce Transparency and Increase Contrast all work.

The menu is four places (Today, People, Fitness, Library) and Ask. A finger slides along it; it draws in to one round button as they read down.

## 1. What’s said

Types: `Native/Sums/Paper.swift` and `app/src/native/paper.ts`, the same, held together by `Fixtures/papers/paper-*.json`. The bridge’s own rules (README, section 6) hold for every message.

| `do`, from the page | |
| --- | --- |
| `native.at { path, clear?, stays? }` | Where the page is, each time that changes. The path alone. `clear`: this page has the app’s skin on and is see-through, so the app puts the lake and its frost behind it. `stays`: back from here is the same path with less asked of it (one person in Settings › People, and then all of them), so the app heads nowhere else |
| `native.paper { paper }` | What’s on it, whole, each time that changes. At most 256 KB. `refused` with nobody signed in |
| `native.keep { paper, till }` | A page to open on the next time, before this one has spoken: `paper` as above, and `till`, when it stops being true. Only pages that need nobody asked first, and only where `can.keeps` says so. Which they are is the page’s to say (`app/src/native/keep.ts`: the week, the month, People, Fitness and Library’s front page, once each has been still for three seconds, till the end of that day). It isn’t quite the page they see: money, messages, votes, suggestions, anything sealed and whatever’s gone wrong are left out of it, and the month is only marks and how many there are. People is only names, faces and birthdays soon, and Fitness only today’s answer, what’s next, the six week line, the week and the figures; or for an app at 12 what `app/src/native/fits-kept.ts` names of each of its seven pages, and the rest of them `waits`. Library is only the names of notes, lists and files and the day each file came, with Mail, Money and trips as buttons that say nothing of what’s in them; or for an app at 13 what `app/src/native/shelf-kept.ts` names of each of its seven pages, and the rest of them `waits`. When somebody’s been taken away, a space left, a thing sealed, or something shared or read has gone, or Money’s been hidden or shown again (for an app at 13: a name can have an amount in it), each is written over at once with one that has only its title and is good for two seconds, so it’s gone by the next opening. `wrong` for the way in, or what’s over a page. `refused` with nobody signed in |
| `native.none { path }` | It has none for that: the web page shows |
| `native.pic { key, jpeg }` | A picture that a `Face`, a row or a message names. Small, once each |
| `native.said { text, act? }` | Something said in passing, with a way to undo it |
| `native.use { on }` | Whether these pages are used. The answer is a new `hello` |
| `pace { copy?, more? }` | How fast the app is on this iPhone, in a line: `{ says }`. With `copy: true` all its figures are on the clipboard too, for them to send, and after them `more`: what only the page knows, at most 2,000 characters. Only where `hello` says `can.pace` |
| `make.pick { id, question, parts, views }` | Ask: which parts, in which order, and which view → `{ parts: [id], view: id }`. `off` with no model: the page then chooses |
| `mind.run { id, instructions, text, looks?, shape?, pic?, loose?, most?, live?, talk? }` | Ask’s mind, only where `can.mind` is: Apple’s model with look-ups that are the page’s own → `{ text, json?, held?, on?, used? }`. Each look-up it wants comes as `look`, and is answered with `mind.found`. With a `shape` the answer is JSON in those fields; with `live` it comes as `wrote` while it’s written. `talk { id, more? }` keeps the conversation (`held`), and goes on with it (`on`) by saying only `more` where the app has it still; `used` is how many tokens are in it |
| `mind.found { id, call, text }`, `mind.stop { id }` | What a look-up found, or that nobody’s waiting any more |
| `mind.ready { instructions, looks }` | What most questions will be told and given, for the model to have read before the first. An older app doesn’t know it, and nothing’s lost |
| `eye.take { from }` | A picture they take (`camera`) or choose (`photos`), and the words on it → `{ pic, words, wide, high }`, or null when they thought better of it. The picture never leaves the app: the page only has its key |
| `trainer { how }` | `find`, `use`, `forget`, or `aim` with `watts`, `grade` or `free` → `TrainerNow` |
| `tv { on }` | Shows the page on the other screen, with the phone as its controls → `{ here, on }`. `off` with none |

| `t`, from the app | |
| --- | --- |
| `go { url }`, `back { to? }` | They went somewhere, or back. `to`: the page the app shows for it already. This page goes there, though its own history may have another just behind (`app/src/native/behind.ts`) |
| `press { at, id, value? }` | An act, a tick, a switch (`on`/`off`), a choice (its item’s id) or a field (what was typed), by its `id` |
| `look { id, call, name, args }`, `wrote { id, text }` | While `mind.run` is going: something it wants looked up, and all it’s written so far |
| `asked { text, on }` | What they said to the orb, and the page they said it on. This page goes to `/ask` and takes it up |
| `trainer { now }` | At most four times a second |
| `tv { here, on }` | When either changes |
| `heat { level, low }` | How warm the phone is, 0 to 3 as iOS has it, and whether it’s saving power. Only while Astra’s open, for it to ease off by: as either changes, and every minute |

Rules both keep:

1. The app never works anything out about their life. If it isn’t in the paper it isn’t shown. It never writes a figure of its own.
2. Papers and pictures stay in memory, but for the pages the app opens on (Today, and what `native.keep` gives), which are locked with the phone. They all go when anyone signs out, or someone else signs in.
3. The valley means the weather, the hour and the season where they are, and nothing else ever. A real warning is always said in words, first. No scene where the weather isn’t known. (The one exception is the top of the races and a race: a still evening with their mountains, the same for everyone, that says nothing of the weather.)
4. The menu, Settings and anything that sends, pays or deletes never move or rearrange themselves. What can’t be undone has `sure`.
5. One `go` button on a page at most, and Fitness’s seven are pages. Words are plain, short and the same as the web’s own.
6. What a page shows works with VoiceOver, the largest text, Reduce Motion, Reduce Transparency and Increase Contrast. Anything tapped is 44 points.
7. `can.native` is 2 from the glass look on: `arc`, `tiles`, `cards`, `faces`, a menu on an act (`acts`) and the small extras beside them are only for such an app (`glassy()` in `app/src/native/here.ts`), and an older one still gets a whole page without them.
8. A part this app hasn’t got, or has a word in it that it can’t read, is left out by itself, and the page says “See all of it”, which shows the web page. So does a page that has lost one of its corner’s buttons. Nothing’s mended inside a part: a row or an act that can’t be read takes all of its part with it, never only its `sure`. The whole page is the web’s, as it always was, where what’s lost is a `say`, `note`, `write`, `input`, `people`, `pick`, `slide`, `talk`, `mind`, `ride` or `planner` (`PartRead` in `Paper.swift`), or all there is; and what’s over a page, the way in and a ride on the TV are read whole or not at all.
9. An app that’s out can’t be put right, so a new word in an old kind of part is only said to an app that knows it (`here.ts`). `Send/older.sh` gives today’s `Fixtures/papers` to the reader of the last app released, and names any it can’t read. The quick look runs it. It stops nothing being sent.

### Every other page

`can.native` 3 is this. A page nothing’s made for is read off the web’s own, from what’s on it (`app/src/native/reader.ts`, kept up by `reads.ts`), and said as a
paper at its own path. So is **any** day and any week (`/day/2026-12-31`, `/week/2026-12-28`), by the same makers as today’s.

- **What’s in it**: `head`, `input`, `pick`, `slide`, `note`, `none`, `going`, `code`, `image`, `drawn`, `chart`, and `fold` and `card`, which hold parts of their own (all in
  `app/src/native/paper.ts`). `drawn` is a chart, a month or a route’s climb as its shapes and words, from its top left corner, with what can be pressed on it as `spots`. An `input` that’s `plain` is a key, typed as it’s written; a `code` that’s `brief` opens something, so it’s copied for ten minutes only.
- **Ids** say what’s done: `press:`, `open:`, `tick:`, `turn:`, `choose:`, `pick:`, `slide:`, `fold:`, `type:`. Typing is told a letter at a time as `type:Name`; `type:Name:enter` is Return and
  `type:Name:out` that they’ve gone on from it. `focus` is the field to type in at once.
- **What’s over a page** (a sheet, a question, a menu) is a paper at `/~over`, `menu: true` for a menu, and `native.none { path: "/~over" }` once it’s gone. While there is one, presses are `at: "/~over"`. One that’s refused is said to be gone, and the page under it to have no paper, so that the web page shows with it open till it’s shut.
  A press that ends in `<input type="file">` (a `FileButton`, or one pressed for them) is answered by the app at whatever they pressed, and not by WebKit: `App/Chooser.swift`. It has to be pressed there and then, before
  anything’s waited for. With no sheet first, `chooseHere` in `app/src/native/wires.tsx` does it, where `can.picks`. A field asked for by its ending says so in `data-wants`.
  Pulling it away presses `close`. The page may answer with the sheet again, as it does to ask about something typed and not kept.
- **Astra’s own screens** (setting up a ride, the garage, the devices, the routes to choose) are the engine’s, with its own names for things: `app/src/native/engine.ts` reads them, at whatever address they’re over. Its flat drawings go as pictures (`image`). Its bike and rider are a `model`: the app draws them itself, by the engine’s own shader and shapes put into Metal (`Native/Model`, made by `npm run model`), from the record the engine says.
- **What can’t be read** is left to the web page, whole, by `native.none`: a ride itself, which is the engine’s to draw.
- **A map** is `chart` (`app/src/native/chart.ts`, `Sums/ChartSums.swift`, `Parts/ChartPartView.swift`): its lines, its places and where it’s looked at from. The app draws the land
  itself, and while it does the page doesn’t. What a finger does is one press of the part’s id with a few words of JSON: `point`, `tap`, `move` a place, `hold` a line and pull it.
  The page works out what that means (which line was under it, which point of it) and says the map again.
- **A note or an email being written** is `write`: its lines (`app/src/native/lines.ts`, `Sums/WriteSums.swift`), each with its sort, how far in and its runs. The app
  shows them in a text view of its own (`Parts/WriteBox.swift`) with its own bar of styles, and presses the part’s id with all the lines, as JSON, at each change. The page
  makes them its own words again, element by element, and never as HTML. What the app can’t show the inside of (a picture, a table, a rule) is a `thing`: a number, which
  the page puts its own piece back for. The page’s Style, Bold, Italic and Link are left out, since the bar has them. Who an email’s to is `people`.

### The pages built from the ground up

`can.native` 4 is this. `/month`, `/item/:id`, `/people/:id`, `/trip/:id`, `/mail/:id`, `/fitness/heart` and `/fitness/activities/:id` have makers of their own (`SINCE4` in `paper.ts`). Where one’s
maker says null (`Not`), or the app is an older one, the page is read as any other is, so a maker only takes on what it can say whole.

- **`hero`** on a paper; **`plan`** in a message; `near`, `says` and `count` on a face; and the parts `month`, `hills`, `blocks`, `beat`, `dots` and `track`. Only for such an app: `whole()` in `here.ts`.
- The app goes to a page as it’s pressed, before the web page has got there, and back the same way. If the web page doesn’t follow within a moment, the app comes back to it.
- The menu’s places, the week and the month are made ready once Today has settled (`Warm` in `run.tsx`), with `shows` false.

### Recording a ride

`can.native` 6 is this (`rides()`). `/fitness/record` has one part, `ride` (`RideShown` in `paper.ts`, `OutPart` in Swift), said again each second while it’s going, from before it starts until it’s
saved. The page has the whole screen: no menu and no bar, and it’s left by its own button (`leave`). `look` is `plain` until it’s over and `full`, over the lake, after.

- **What’s worked out and what’s drawn.** Everything said is a figure or a word, ready to be shown, with `said` beside it for VoiceOver. `Sums/OutSums.swift` works out only shapes: the ridge, the water, the line in two.
- **`faces`** are what it can be swiped between. The first one is where it opens: a climb or a part of a session goes there by itself as it begins, and as it ends they’re back on the road. One they’ve swiped to stays.
- **`hills`**: the route’s heights, or with no route the hills so far. `shows` is how much of it there’s room for.
- **`pill`**: `soon` from 300 m, `now` from 80, when it’s the whole of the top.
- **`dim`** is saving power: black, and a touch says `wake`. Locking is the app’s own, and nothing’s said of it.
- **`more.sensors`**: any that somebody’s used before is joined again by itself, from when the page opens and whenever it drops (`ride.sensors { how: 'near' }`). One that’s only nearby says `use:<id>`, and nothing’s joined until they do.

### The way in

Signing in shows at whatever address somebody was going to, so it isn’t one of the paths. While it’s there and `can.native` is 2, the page says a paper at
`/signin` (`app/src/native/way-in.ts`), with nobody signed in, and `native.none { path: "/signin" }` as it goes. The app draws it over everything
(`Pages/SignInPage.swift`): `hello` is typed out, the `say` parts are what went wrong, the `acts` part is its buttons and the corner’s `acts` the quieter
ones under them. `waiting` is while it’s signing them in, or before it’s known what’ll be on it. The web page stays shown underneath, since the phone only
asks for a passkey for a page that is. Every step after it is the web page’s own, in its skin, over the same lake.

## 2. What it needs

iOS 18 or later. Behind `if #available(iOS 26, *)`: Liquid Glass (`glassEffect`), Apple’s model. Ray tracing only where `supportsRaytracing` and the chip’s built for it (Apple9 family or later); everyone else gets the same picture by shadow map and mirrored drawing. No packages from anyone else.

**Quality:** drawn at one and a half times the screen’s own size or more and brought down, never under it; as often as the screen changes (up to 120 a second, `CADisableMinimumFrameDurationOnPhone`) while anything moves, thirty once it’s only the water, and not at all when covered, in the background, or with Low Power Mode or Reduce Motion, which get one still picture. At rest it’s twenty after half a minute, or at once where the phone’s at all warm (`thermalState` fair or more). Serious or worse comes down a step at a time.

## 3. The files, and whose

Everything’s in `ios/Native`. `Sums` is pure (Foundation only), in the tests too. Two files in one target can’t share a name.

| Where | What’s in it |
| --- | --- |
| `Sums/` | What’s worked out, and nothing drawn: the paper and its parts (`Paper.swift`), the way between pages (`Trail`), the light and the weather (`SceneSums`), the sun’s way (`ArcSums`), people’s places in the pool (`PoolSums`), training (`FitSums`), a line that’s slid along (`TrackSums`) and the rest |
| `Valley/`, `Model/` | The lake and its mountains, and Astra’s bike and rider, drawn by the phone |
| `Frame/` | The whole window (`NativeScreen`), the pages one over another and going between them (`OwnPages`, `Opening`), which page is for which path (`OwnPage`), the menu, glass, colours (`Glow`), glyphs, what’s over a page (`OverSheet`) |
| `Frame/Pulls.swift`, `Frame/FitsHand.swift`, `Frame/SidePages.swift` | What a finger does that SwiftUI has no word for: pulled from an edge or a side, a page swiped across (`PagePull`, Library’s and Fitness’s), held for a moment and then slid (`DayHold`), something pulled along its way (`SunPull`). And five to seven pages side by side with a bar over them, Fitness’s and Library’s: where they are among them, and how they’re turned |
| `Pages/` | One file for each page that’s laid out in its own way. `PaperPage` is every other |
| `Parts/` | One view for each kind of part, chosen by `PartView`; and what only one page has (`WheelRow`, `PoolView`, `WayHero`, `ProfileView`) |
| `Ask/`, `Trainer/` | Ask and Apple’s own model; the trainer, the other screen and Astra |
| `app/src/native/` | The web’s side: `x.tsx` gathers what’s on page x, and `x-paper.ts` sets it out, pure. `reader.ts`, `tidy.ts` and `reads.ts` read every other page |

What each gives the others:

```swift
// valley
struct ValleyView: View { init(scene: Scene, hour: Double? = nil, day: Int? = nil, height: CGFloat? = nil) }
//   `hour` draws the scene as at that hour, from scene.hours; `day` which of scene.days is widest; the light, sky and water move from one scene to the next
@MainActor final class ValleyPlace: ObservableObject { static let shared; @Published var top: CGPoint?; @Published var you: CGPoint? }  // where the climb’s two ends are, 0…1 across and down the view
// frame
struct NativeScreen: View { init(web: Web, native: Native) }      // the whole window: the valley, the page, the menu, or the web page
struct PartView: View { init(_ part: Part) }                       // any part. Those of `pages` are MapPartView(_: MapPart), PeaksPartView(_: PeaksPart), TalkPartView(_: TalkPart), FieldPartView(_: FieldPart, id: String)
struct PaperPage: View { init(_ paper: Paper) }                    // the usual way to lay one out: PageScroll with PartView for each part, and “See all of it” when there’s more
struct PageScroll<Inside: View>: View { init(_ paper: Paper, title: String? = nil, says: String? = nil, low: Bool = false, @ViewBuilder inside: () -> Inside) }
//   the title and what’s said under it, then Inside, scrolling. The title tucks itself up into the bar. `low`: opened at its foot, as a chat is. Inside is a VStack already: give it the parts, one after the other
struct HeroScroll<Hero, Inside>: View { init(_ paper: Paper, tall: CGFloat = 392, titled: Bool = true, @ViewBuilder hero: () -> Hero, @ViewBuilder inside: () -> Inside) }
//   begins with something as wide as the phone, up behind the clock. `titled: false` where the page says its name itself
struct HeroView: View { init(_ hero: Hero) }; struct ThingPage: View { init(_ paper: Paper, tall: CGFloat = 320) }   // paper.hero drawn; and the usual page about one thing: hero, name, parts
extension View { func grows(_ href: String? = nil, corner: CGFloat = 20) -> some View }   // on whatever’s pressed to open a page: it opens out of this, and closes into it. `corner` is how round this is
extension Stage { func touched(_ rect: CGRect, corner: Double) }    // the same, for something that isn’t a view: in the screen’s points, just before native.open
extension View { func glass(_ corner: CGFloat = 26, live: Bool = false) -> some View } // Liquid Glass, or a material before iOS 26, or solid with Reduce Transparency and Increase Contrast
extension View { func card(_ corner: CGFloat = 26) -> some View }  // what a list sits on: calm and flat. Put the padding inside it (Room.card)
extension View { func lens(_ corner: CGFloat, held: Bool = false) -> some View }      // the one thing that’s held or slid on a picture, on Fitness’s seven. Real glass (iOS 26 on) only while its page is open and still and all of it’s clear of the bar and the menu, or while a finger’s on it (`held`); a plain fill and edge at any other time
@MainActor @Observable final class FitsHand { var place: Int; var slid, wide, tall: Double; var held: Double?; let ids: [String]; let isStill: Bool; var drew: Set<String>; func begins(); func rests() }   // where they are among five to seven pages, in the environment of all of them. Call `begins()` as the pages begin to move and `rests()` once they’re still
extension View { func fitsKeeps(_ id: String) -> some View; func fitsDraws(_ id: FitsId) -> some View }   // slid by itself, so a side swipe that begins there never turns the page; and a picture that draws itself in, once: read `\.fitsDrawn` inside
struct SidePages<Behind, Mini, Inside>: View { init(_ paper: Paper, seats: [SideSeat], notes: [Part], tools:, foot:, slack:, leaves:, behind:, mini:, inside:) }   // the frame of both: the bar (`FitsBar`), swipes, what’s said to the page (`page`), and `stage.barred` and `stage.tools`. Whoever has it hands it each place’s name, small picture and page (and how far apart those first two are in the bar, `SideSeat.gap`: 7, and 5 for Library’s Money). What’s in `mini` and `inside` reads nothing of the hand that goes with a finger. `slack`: a page that would end under `stage.tools` can be read down by that at least
extension View { func fitsKeeps(_ id: String); func fitsDraws(_ id: FitsId); func shelfDraws(_ id: ShelfId) }   // a side swipe on this is its own; this draws itself in the first time its page is opened on (`fitsDrawn`)
struct ShelfLaid, ShelfActs, ShelfBig, ShelfHead, ShelfRow, ShelfRule, ShelfEnd, ShelfFig, ShelfArrow, ShelfDoors, ShelfArc, ShelfHoop, ShelfCover: View; enum ShelfInk   // (Parts/ShelfCommon.swift) the same for Library: a page laid out with its grey picture where there’s nothing; its rows, whose words are 58 in where there’s a picture and at the margin where there’s none; how much of something’s done; what’s due; a file as it looks
struct StageTools { var at: String; var search, add: Act }   // `stage.tools`: what’s over the menu’s right end while the page at `at` shows. PageMenu draws it: over the menu, in the room it leaves as it draws in (which it does after 12 points there, and not 48), or right of the orb with the phone on its side (`ShelfSpots.place`). It’s away while something’s said in passing, unless VoiceOver or Switch Control is on or it’s in the largest words
struct FitsLaid, FitsSay, FitsFigs, FitsHead, FitsNoneView, FitsUnder: View // (Parts/FitsCommon.swift) one of the seven laid out, whichever of `got`, `none` and `waits` it is; a title and a line; figures two across; “This week ›”; why there’s nothing; and parts with no boxes round them
enum FitsInk { static func of(_ hard: Double, _ scheme: ColorScheme) -> Color; static func zone(_ zone: Int) -> Color }   // 0 easy to 1 hard; where each thing is on it is in Sums/FitsScale.swift. Never for words
struct Glyph: View { init(_ name: String, size: CGFloat = 22) }    // InFlite’s own names (packages/ui glyphs), as SF Symbols. Not said by VoiceOver
struct FaceView: View { init(_ face: Face, size: CGFloat = 44) }; struct ActButton: View { init(_ act: Act, flat: Bool = false) }; struct RowView: View { init(_ row: PaperRow) }
struct Picture: View { init(_ key: String?) }                      // native.pictures[key], filling its frame, or nothing yet
@MainActor final class Stage: ObservableObject { static let shared; @Published var hour: Double?; @Published var day: Int? } // what the page showing asks of the valley behind it. `hour` and `day` go to ValleyView; both are nil again on another page
@Environment(\.paperLook) var look: Paper.Look                     // which of the three this is drawn on. PageScroll says it; the gallery and NativeScreen do too
@Environment(\.pageShows) var shows: Bool                           // pages they’ve been to stay ready behind the one that shows: only that one plays, marks or moves anything
@Environment(\.valleyRests) var rests: Bool                        // said to ValleyView: it’s covered, or the web page shows, so nothing need be drawn
enum Ink: ShapeStyle { case main, soft, line, fill }               // words, quieter words, hairlines and quiet fills, right on all three looks: .foregroundStyle(Ink.soft). (AnyShapeStyle(…) to choose between one of these and a colour of Look’s)
enum Room { static let side: CGFloat = 16; static let card: CGFloat = 16; static let between: CGFloat = 10 }
// each page:  struct WeekPage: View { init(_ paper: Paper) }  (and TodayPage, SeasonPage, …)
// ask, trainer
@MainActor final class PagePicker { static let shared; func pick(_ pick: MakePick) async throws -> PageChoice; func stop() }   // PageChoice.words: ["parts": [String], "view": String]
@MainActor final class Trainer { static let shared; find(for:), use(_:for:), forget(_:for:), aim(_:) -> TrainerNow }           // as Bridge.swift calls them
@MainActor final class TVScreen { static let shared; func show(_ on: Bool) throws -> [String: Any] }
```

Room for the menu, the back button and the corner’s acts is already in the page’s safe area, so what’s at the foot of a page (a chat’s field) is `.safeAreaInset(edge: .bottom) { … }` round its `PageScroll`, and it’s right with the keyboard up too. `NativeScreen` draws `paper.up` and `paper.acts`, so a page doesn’t. `strip` and `plain` are light or dark as the phone is.

Some pages lay out what they’re given by its `id`, so say it in this order, with these names. A part a page doesn’t know by name is drawn like any other, after the rest:

- **Today**: `title` and `says`; any `say` parts (a warning first); `arc`, the day’s things on the sun’s way; `next`, a list of one row, which the menu reads as well; `now`, its buttons; then everything under the first screen. Which of the arc’s own things is said as the sun’s dragged is the app’s choice (`Sums/ArcSums.swift`), and what’s said of each is the paper’s.
- **Weather**: `title` is how warm it is (`10°`) and `says` what it’s doing. `say` parts come first, then `now`, then `hours`, whose `at` are the hours of `scene.hours`: pressing one, or drawing a finger over the lake, shows that hour’s own `temp` and `says`. Then `days:all`, and the rest.
- **The weather a day at a time** (an app at 5, `skied()`; one before that has the page above): `warned` (each warning once, as a button), any `say`, then `sky`: the days, and the hours of the one in `on`. Another day pressed is `{id: 'day', value: its date}`, and the paper that follows is about that day: `title`, `says`, `sky`, and every tile. `sky.at`, `nights` and each hour’s `at` go on past 24 for the days after today, as `scene.hours` do. Then `dials` (`wear`, `detail`, `usual`, `map`) and `places`, a `lakes`. It’s white over the lake whatever the hour, and anywhere of theirs is drawn as well as home.
- **One route**: the map (`ground:map`), `figures`, `go` (its buttons), then `along` (what’s on the way, by how far along). An app before 4 has the map under the buttons.
- **Ask**: `openers`, `then` (what else could be asked) and the act `new`. **A chat**: `who` and `add`. There’s no menu over a conversation. What’s typed in its box is told by `say:typed` half a second after the last letter (and before anything else is pressed, or as the app’s left), and the page keeps it, sealed, as it keeps what’s written in its own: the app keeps it only in memory. `foot`, `off` or `on`, says they’ve gone further up than the newest or are back at it: nothing’s marked as read while it’s `off`.
- **Settings**: a row’s group is what’s before the `:` in its part’s `id`.
- **Your week**: a `days` part, a row for each day, and `turn` with the ways to the week before and after (`before`, `after`), which a sideways swipe presses as well. **The month** is `month` and `turn`, the same.
- **The rest of Fitness** (an app at 7, `fits7()`; one before that reads the web’s own): the plan, workouts and one workout (`app/src/native/parts-plan.ts`, `Sums/PlanBits.swift`), activities, progress and their numbers (`parts-done.ts`, `DoneBits.swift`), races, bikes and shoes, and friends (`parts-kit.ts`, `KitBits.swift`), and planning a route (`parts-planner.ts`, `PlannerBits.swift`). Each has kinds of part of its own, said in those two files and drawn by `Parts/<Plan|Done|Kit|Planner>MoreView.swift`; made-up pages of each are in `Fixtures/papers`. One workout and planning a route have the whole screen, with no menu over them. The plan’s `turn` acts are presses, not links. Where a page is unusual (being set up, a month of the plan, a sheet that’s open) its maker says `Not`, and it’s read.
- **Everything else** (an app at 8, `rest8()`; one before that reads the web’s own): investments and a company (`parts-invest.ts`, `Sums/InvestBits.swift`), search, a file, a space and the Bin (`parts-kept.ts`, `KeptBits.swift`), the rain map, about a chat and the first time in (`parts-late.ts`, `LateBits.swift`), Astra’s garage, events, times and second screen (`parts-studio.ts`, `StudioBits.swift`), jobs, what Ask remembers and what it checked (`parts-trust.ts`, `TrustBits.swift`), and connections, the ways back in, storage and the look (`parts-tune.ts`, `TuneBits.swift`). They’re drawn by `Parts/<Invest|Kept|Late|Studio|Trust|Tune>MoreView.swift`. Writing an email and adding something are still read off the web’s own page, so that nothing written can be lost, and `Sums/LetterBits.swift` and `LetterSums.swift` set out what’s read. The rain map, the first time in and Astra’s pages have no menu; Astra’s are always dark. A recovery key (`data-secret`) is never read: the web’s own page shows it.
- **Fitness** (an app at 9, `front9()`; `app/src/native/parts-front.ts`, `Sums/FrontBits.swift`, drawn by `Pages/FrontPage.swift` and `Parts/Front*.swift`): `land` first, then what was done today (`did`, with `felt` as five colours) or what’s next (`next`), `body`, `form`, `week`, `lately` and `doors`. Everywhere there’s no picture of is in the corner’s More. (An app at 12 has the seven below.) One before that: `hills` (the season), `what` and `today` (what’s to be done, and Start), then the rest. **Your heart** begins with `beat`.
- **Fitness’s seven** (an app at 12, `fits12()`; one before that has the Fitness above, as it was): one paper for `/fitness`, `plain` and with nothing in its corner, that has All, Ready, Week, Shape, Power, Race and Ride, always all of them and in that order, each a part of a kind of its own (`fitsAll` … `fitsRide`; `app/src/native/parts-fits.ts`, `Sums/FitsBits.swift`, drawn by `Pages/FitsPage.swift` and `Parts/Fits*.swift`). Whatever else is in the paper is a note, drawn under the bar on all seven.
  - Each has its `label` in the bar and what the bar’s button `says`, which begins with that name; one of `got` (what’s drawn), `none` (why there’s nothing, and what would change that) and `waits`, never two; `now`, parts straight under its heading; and `parts`, at its foot. One with nothing to draw keeps its place, in grey, and so does one that can’t be read, which is lost by itself: a word that’s wrong inside a page is only ever that page’s. A part in its `now` or `parts` that can’t be read is left out by itself as on any page (rule 8), even where it’s the only one there, and what’s drawn stays. Lists that go together are as long as each other, or the page can’t be read.
  - An `id` is used once in the whole paper, inside the pages too. All’s two pictures are drawn from Week and Shape, so All only has their headings.
  - What’s pressed: `page` with `all`, `ready`, `week`, `shape`, `power`, `race` or `ride`, which one is open, a moment after it settles, each time Fitness shows and each time the web page has begun again; it’s answered with nothing. `add` puts the session that would help on its day. `felt:` and a ride’s id, `2` to `10`, is how that ride on Ride felt, where `felt` is today’s. `again:week` opens the week again. `say:ready` is Ready’s own button to say how they feel, where there’s no score yet: it does what `say` does. What’s on Ready as well as on All has `:ready` after it there and does the same: `over:ready`, `still:ready`, `worse:ready`. The rest are as they were. Something whose `press` or `id` is `page:ready` goes to that page there and then, and the web page never hears of it but as `page` (`Native.turns`).
  - What’s kept of it to open on is all seven, with every figure as its page says it and every button only a way to a page. It’s made of today’s answers alone, and of a season only where today’s own answer doesn’t say another race is next. Any ride that was out `waits`, as it’s a map of where they were, and so does a week with anything sealed in it, a page that isn’t in or is of another day, and Ready with no score. Nobody’s told that they’re ill or hurt by it, or asked how they are. The web page isn’t told which page is open until it’s there to hear it, and then only the one that is: that’s said once, so it’s held for as long as the page takes to be got to, where a press is held for five seconds. Nothing’s said of Fitness until the web page has looked for all of it on the device (a second at most), so what was there as it was kept doesn’t go grey and come back: what fills in after that is on the same pages where they were left, and All’s pictures, drawn in once, are only changed.
- **Library** (an app at 10, `rooms10()`; `app/src/native/parts-rooms.ts`, `Sums/RoomBits.swift`, drawn by `Pages/RoomsPage.swift` and `Parts/Room*.swift`): `jump` first, the round buttons, in the order of the rooms after it and with those that have none last; anything there is to say; `top` (what’s kept at the top); then the rooms, each with the `id` of its button: `mail`, `money`, `files`, `notes`, `lists`, `trips`; and `rest`. The buttons draw in to a bar as it’s read, and a swipe to a side goes to the next room. (An app at 13 has the seven below.) One sort of thing (`/library?kind=…`, with `up`), and an app before 10: `search`, `recent`, `places`, `kind`, `space`, `kept`. **Money**: `whole`, `track`, `month`, then the lists.
- **Library’s seven** (an app at 13, `shelf13()`; one at 10 to 12 has the Library above, to the letter): one paper for `/library`, `plain`, called Library, with nothing in its corner and no `up`, that has All, Mail, Money, Files, Notes, Lists and Trips, always in that order, each a part of a kind of its own (`shelfAll` … `shelfTrips`; `app/src/native/parts-shelf.ts`, `Sums/ShelfBits.swift`, drawn by `Pages/ShelfPage.swift` and `Parts/Shelf*.swift`). Only Mail may be missing, where it isn’t theirs. Whatever else is in the paper is a note, under the bar on all of them.
  - Each has its `label`, what its button `says`, exactly one of `got`, `none` and `waits`, and `add`: what + offers on it, a menu with that page’s own first. `now` is what’s said on that page alone, before its picture (little room left, what’s on its way up), and `doors` are the rows at its foot. All’s line, covers and small pictures, and the bar’s, are drawn from the other six, so nothing’s said twice.
  - All’s `title` is an answer, a bill, new letters or that all’s quiet, and isn’t there while something still on its way could come before it: its room’s kept. Where Mail or Money can’t be read and there’s nothing to do, it’s that which is said. A page with no rows of its own (`ShelfLaid(page, hasRows: false)`) has no line over the first at its foot.
  - Something pressed may be on two pages (an answer is on All and on Mail), and has one `id` that does one thing. `page`, with one of the seven as its value, says which is open; `page:money` pressed goes to that one, which the app does by itself. Ticks are `tick:<list>:<item>` with `on` or `off`. Search is always `/search`, so it isn’t in the paper.
  - Search and + are `stage.tools`, over the menu while it shows. What + offers has a line in it after that page’s own, which are all that come before `add:event`. Where they are, the page fades into its own ground (`ShelfFade` in `Frame/OwnPages.swift`).
  - Every small picture is `ShelfMini`, by the sums of the large ones (`Sums/ShelfLines.swift`, `Sums/ShelfSpots.swift`): in the bar, and larger on All’s rows.
  - What’s kept of it to open on (`app/src/native/shelf-kept.ts`) is all seven, or six, with what notes, lists and files are called, and the day a file came where that’s the day the page says of it. Mail, Money and Trips always `waits`, and so does any with nothing to name, All as well: nobody’s told by it that there’s nothing, that all’s quiet, that Money’s hidden or that something’s sealed. So `when` of a file or a note, and `says` and `left` of a list, may be missing, and only there: a page itself always has them. A note with no `when` has grey marks where its words will be, a list with no `says` a ring with nothing in it, and each line that isn’t here yet has its room; VoiceOver is told that what’s in the large one isn’t here yet. While Money `waits`, All has its heading over a grey line, so what’s under it stays where it is when there’s a month to draw. Nothing’s said of Library until the web page has looked on the device for the four that are named (a second at most, as with Fitness: `app/src/native/disk-first.ts`), so none of them goes grey and comes back.
  - It’s 60,000 bytes at the most, by how many there may be of each thing (`app/test/native-shelf-good.ts`, which also has all else that must be so).
- **Ask’s mind** (an app at 11 with `can.mind`, `mind11()`; any other has the Ask above): `/ask` is one part, `mind`, and it’s the whole of the page (`app/src/native/parts-mind.ts`, `Sums/MindParts.swift`, drawn by `Mind/`). What it says is made by `app/src/native/mind-paper.ts` out of what Ask’s mind has kept (`app/src/screens/ask/mind/`), and `mind-does.ts` does what’s pressed.
  - `state` is `ready` (nothing asked: `openers`), `look` (what’s been found so far, each with where it came from), `made`, or `done` once it’s kept, with `undo`. While words are still coming it’s `made` with `writing`: what was found stays under them, a `figure` is there from the first of it, and there’s nothing to keep. Stopped then, it keeps its whole sentences, and what it had ready with `keep` and `drop`.
  - `picture` is one of `day`, `line`, `bars`, `climb`, `effort`, `swap`, `ways` or `photo`, with all of it in words (`says`). A block’s `id` stays as it was from paper to paper, so only what’s new comes in. On a day’s arc a pin keeps its `id` as it moves, and the ring where it was has the same one with `is: 'was'`: nothing else on the page has an id twice.
  - `pill` is what’s at the foot. `press` with `words`: what it’s doing (`stop`, with `busy`), or what they might say next. `keep` is the one gold button, and there’s always a `drop` beside it. `field`: something can be typed or said. **Nothing’s changed or sent until `keep` is pressed**, and `drop` leaves everything as it was.
  - These are pressed as they’re named: `say` with what was typed, `eye:camera` and `eye:photos` with what’s been typed so far, a `draft` or a `wrote` by its own `id` with the new words. Anything with an `href` is gone to.
  - `scene` is what it’s about: a day’s own light and weather, Fitness’s ridge for training, or the reeds where they are. With `look: 'plain'` (a letter, a map, a photo, something written) there’s none.
  - Limits are `LIMITS` in `mind-paper.ts`, and `isMind` in `app/test/native-good.ts` holds every one of `Fixtures/papers/paper-mind-*.json` to them. `Fixtures/mind-bad.json` has ones that must not pass, each with why.
  - What InFlite offers by itself is a row on Today, `offer`, once a day at most (`app/src/native/offered.ts`). It opens at `/ask?first=…` with `first`, and `offer:no` puts it away.

Every page finds `Native` as `@EnvironmentObject var native: Native`, (and `Stage` as `@EnvironmentObject var stage: Stage`), and only ever changes anything with `native.press(…)`, `native.open(…)` or `native.back()`.

## 4. Seeing it

`-IFDown <points>` and `-IFOpen <tile>` go with `-IFGallery weather` for the pictures further down. `-IFGallery <name>` (a Debug build only) opens the app on `Fixtures/papers/paper-<name>.json`, one `Paper`, with no web page and nobody signed in. One or more for each path, all made up, by whoever draws the page. The Mac check takes a picture of each, light and dark.

Fitness’s seven are all in one paper: `-IFGallery fits -IFOpen ready` (or `week`, `shape`, `power`, `race`, `ride`) begins on that page, `-IFSwipe half` or `whole` is swiped on to the next, `-IFDown <points>` is further down, and `-IFHold 1` has each picture as it is with a finger on it (`FitsHand.isHeldForItsPicture`). Library’s are in `shelf`, the same way: `-IFGallery shelf -IFOpen money`. Its pictures (`made:lake`, `made:above`) are drawn by `Frame/Gallery.swift`.

`Touches/EaseTests.swift` looks at each as well, by Apple’s own audit: words that are cut off or don’t grow, things too small to press, and anything VoiceOver has no name for; then one of each way a page is laid out, in the largest words. A page inside a page is looked at as one of its own: `fits@ready` is `fits`, opened at Ready. What’s known to be all right is in `Fixtures/ease-known.txt`, each with its reason. A line with none isn’t taken, and one that isn’t so any more fails. How words stand out from what’s behind them is told and never fails.

## Staying fast

- **A view reads only what it draws.** `Native` and `Stage` are `@Observable`, taken with `@Environment(Native.self)`: a view is drawn again when something it read has changed, and not for anything else. What nothing draws is `@ObservationIgnored`. A picture is asked for by its key (`native.picture(key)`), so one arriving draws only where it goes.
- **Nothing heavy on the thread that moves the screen.** Papers are read and pictures unpacked away from it, and put in place in the order they came. Nor does it wait for the lake: what the lake’s drawn on is asked for elsewhere (`Valley/ValleySheets.swift`), and a turn with none to hand is passed over.
- **What moves costs nothing to draw.** A blur, or a shadow of something with a shape of its own, is worked out again each time it moves: make it one picture first (`drawingGroup()`), as People’s faces do.
- **With a keyboard** (`Frame/KeyWays.swift`): Escape or Command-[ goes back or shuts what’s open (Escape while typing only stops that), Command-1 to 4 are the menu’s places, Command-K is Search, and Command-Return sends, on the box’s own button.
- **What’s covered rests.** The lake is drawn plainly under frost, stops there once nothing’s moving and no finger’s down, and stops under a page, or under a sheet once the rain or snow has gone; the web page is hidden once it’s covered, and goes on running.
- **Today opens as it was left** (`Frame/KeptPages.swift`), for the same person, on the same day, within twelve hours, and the page puts it right a moment later. It’s locked with the phone, never backed up, and gone when they sign out. The same is asked again as the app comes back to the front before the page has spoken. What the web page keeps isn’t backed up either (`Web.keepHere`). What `native.keep` gave is there a moment after Today, for as long as it’s true, and never in place of what the page has said. Nor is Today all it can open on: within fifteen minutes it’s where they were.
- **Measuring.** `-IFGallery all -IFStrain 1` in a Debug build goes about between made-up pages and writes how much work that was (`Frame/Strain.swift`; a branch with `strain` in its name does only that). On somebody’s own iPhone, `Frame/Nimble.swift` keeps a week of how long it took to open and how late the screen was, by sort of page. It stays on the phone unless they copy it.
