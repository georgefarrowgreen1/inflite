# The app’s own pages

The iPhone app draws these pages itself, over a valley that’s drawn live and shows the real weather: Today, Your week, Weather, Fitness, Your season, Routes and one route, People, a chat, Library, Ask, Mail, Money, Settings and Astra. Everything else is the web page, as before. The design is the owner’s, approved: “InFlite for iPhone, the living valley”.

**The web page does the thinking.** It’s always at the same place as the app, under what the app draws, with the sign-in, the keys, the queue for when there’s no connection and the words. For a page the app can draw it says a `Paper`: what’s on it, already worded. The app draws that and says what’s pressed. So nothing new can be reached, no chat’s key leaves the page, and a page can change without an app update. What it can’t draw, or was never told, is the web page itself, so nobody’s ever stuck. `native.use` turns it all off, from Settings, and InFlite is as it was.

## 1. What’s said

Types: `Native/Sums/Paper.swift` and `app/src/native/paper.ts`, the same, held together by `Fixtures/papers/paper-*.json`. The bridge’s own rules (README, section 6) hold for every message.

| `do`, from the page | |
| --- | --- |
| `native.at { path }` | Where the page is, each time that changes. The path alone |
| `native.paper { paper }` | What’s on it, whole, each time that changes. At most 256 KB. `refused` with nobody signed in |
| `native.none { path }` | It has none for that: the web page shows |
| `native.pic { key, jpeg }` | A picture that a `Face`, a row or a message names. Small, once each |
| `native.said { text, act? }` | Something said in passing, with a way to undo it |
| `native.use { on }` | Whether these pages are used. The answer is a new `hello` |
| `make.pick { id, question, parts, views }` | Ask: which parts, in which order, and which view → `{ parts: [id], view: id }`. `off` with no model: the page then chooses |
| `trainer { how }` | `find`, `use`, `forget`, or `aim` with `watts`, `grade` or `free` → `TrainerNow` |
| `tv { on }` | Shows the page on the other screen, with the phone as its controls → `{ here, on }`. `off` with none |

| `t`, from the app | |
| --- | --- |
| `go { url }`, `back` | They went somewhere, or back |
| `press { at, id, value? }` | An act, a tick, a switch (`on`/`off`), a choice (its item’s id) or a field (what was typed), by its `id` |
| `trainer { now }` | At most four times a second |
| `tv { here, on }` | When either changes |

Rules both keep:

1. The app never works anything out about their life. If it isn’t in the paper it isn’t shown. It never writes a figure of its own.
2. Papers and pictures stay in memory. They’re never written down, and go when anyone signs out, or someone else signs in.
3. The valley means the weather, the hour and the season where they are, and nothing else ever. A real warning is always said in words, first. No scene where the weather isn’t known.
4. The menu, Settings and anything that sends, pays or deletes never move or rearrange themselves. What can’t be undone has `sure`.
5. One `go` button on a page at most. Words are plain, short and the same as the web’s own.
6. What a page shows works with VoiceOver, the largest text, Reduce Motion, Reduce Transparency and Increase Contrast. Anything tapped is 44 points.
7. A part this app hasn’t got is left out and the page says “See all of it”, which shows the web page.

## 2. What it needs

iOS 18 or later. Behind `if #available(iOS 26, *)`: Liquid Glass (`glassEffect`), Apple’s model. Ray tracing only where `supportsRaytracing` and the chip’s built for it (Apple9 family or later); everyone else gets the same picture by shadow map and mirrored drawing. No packages from anyone else.

**Quality:** drawn at one and a half times the screen’s own size or more and brought down, never under it; as often as the screen changes (up to 120 a second, `CADisableMinimumFrameDurationOnPhone`) while anything moves, thirty once it’s only the water, and not at all when covered, in the background, or with Low Power Mode or Reduce Motion, which get one still picture. Warm (`thermalState` serious) comes down a step at a time.

## 3. The files, and whose

Everything’s in `ios/Native`. `Sums` is pure (Foundation only), in the tests too. Two files in one target can’t share a name.

| Whose | Files |
| --- | --- |
| orchestrator | `NATIVE.md`, `Native.swift`, `Sums/Paper.swift`, `Sums/NativeWords.swift`, `App/Bridge*.swift`, `project.yml`, `Fixtures/bridge.json`; `app/src/native/{paper,made}.ts`, `run.tsx`, `app/src/native.ts` |
| **valley** | `Valley/*` (`ValleyView`, `Valley.metal`, `Ground/*`), `Sums/SceneSums.swift`, `Tests/ValleyTests.swift` |
| **frame** | `Frame/*` (`NativeScreen`, the menu, glass, going between pages, what’s said, glyphs), `Pages/{PaperPage,TodayPage,WeekPage,WeatherPage}.swift`, `Parts/*` for list, say, figures, line, bars, acts, choose, hours, days, breathe; `App/WebScreen.swift` |
| **pages** | `Pages/{Season,Routes,Route,People,Chat,Library,Mail,Money,Settings,Fitness}Page.swift`, `Parts/*` for map, peaks, talk, field |
| **papers one** | `app/src/native/{today,week,weather,fitness,season,routes,route}.tsx`, `scene.ts`; the rain of the last months in `services/core` |
| **papers two** | `app/src/native/{people,chat,library,mail,money,settings}.tsx`; what’s said in passing going to the app; “Pages drawn by this iPhone” in Settings |
| **ask** | `Ask/*` (`AskPage`, `PagePicker`), `Sums/PickSums.swift`; `app/src/native/ask.tsx`, `ask-parts.ts` |
| **trainer** | `Trainer/*` (`Trainer`, `TVScreen`, `AstraPage`), `Sums/TrainerSums.swift`, `Tests/TrainerTests.swift`; `app/src/native/astra.tsx` and Astra’s side of both |

What each gives the others:

```swift
// valley
struct ValleyView: View { init(scene: Scene, hour: Double? = nil, day: Int? = nil, height: CGFloat? = nil) }
//   `hour` draws the scene as at that hour, from scene.hours; `day` which of scene.days is widest; the light, sky and water move from one scene to the next
@MainActor final class ValleyPlace: ObservableObject { static let shared; @Published var top: CGPoint?; @Published var you: CGPoint? }  // where the climb’s two ends are, 0…1 across and down the view
// frame
struct NativeScreen: View { init(web: Web, native: Native) }      // the whole window: the valley, the page, the menu, or the web page
struct PartView: View { init(_ part: Part) }                       // any part. Those of `pages` are MapPartView(_: MapPart), PeaksPartView(_: PeaksPart), TalkPartView(_: TalkPart), FieldPartView(_: FieldPart, id: String)
struct PaperPage: View { init(_ paper: Paper) }                    // the usual way to lay one out; the pages above wrap or replace it
extension View { func glass(_ corner: CGFloat = 26) -> some View } // Liquid Glass, or a material before iOS 26 and with Reduce Transparency
struct Glyph: View { init(_ name: String, size: CGFloat = 22) }    // InFlite’s own names (packages/ui glyphs), as SF Symbols
struct FaceView: View { init(_ face: Face, size: CGFloat = 44) }; struct ActButton: View { init(_ act: Act) }; struct RowView: View { init(_ row: PaperRow) }
// each page:  struct WeekPage: View { init(_ paper: Paper) }  (and TodayPage, SeasonPage, …)
// ask, trainer
@MainActor final class PagePicker { static let shared; func pick(_ pick: MakePick) async throws -> PageChoice; func stop() }   // PageChoice.words: ["parts": [String], "view": String]
@MainActor final class Trainer { static let shared; find(for:), use(_:for:), forget(_:for:), aim(_:) -> TrainerNow }           // as Bridge.swift calls them
@MainActor final class TVScreen { static let shared; func show(_ on: Bool) throws -> [String: Any] }
```

Every page finds `Native` as `@EnvironmentObject var native: Native`, and only ever changes anything with `native.press(…)`, `native.open(…)` or `native.back()`.

## 4. Seeing it

`-IFGallery <name>` (a Debug build only) opens the app on `Fixtures/papers/paper-<name>.json`, one `Paper`, with no web page and nobody signed in. One or more for each path, all made up, by whoever draws the page. The Mac check takes a picture of each, light and dark.
