# InFlite for iPhone

The app is InFlite’s own web app in a thin native shell. The shell adds only what a web page can’t do on an iPhone: Apple Health, widgets, the share sheet, storage iOS won’t clear, notifications inside the app, Apple’s own on-device model, and recording a ride, run or walk with the phone locked. The web app does the thinking, under pages the app draws itself: it’s never seen, but for the world in an Astra ride and one press for a passkey that iOS has twice refused (`Native/NATIVE.md`).

This file is the working contract between the app, the page and the services. Change it first, then the code. Nothing here is live: publishing and deploying wait for the owner.

## 1. What’s built

| Target | Kind | What it does | Bundle id |
| --- | --- | --- | --- |
| `InFlite` | app | The web view, the bridge, the pages it draws itself, Health, Apple’s model, notifications, recording, an indoor trainer and a TV | `$(INFLITE_BUNDLE_ID)` |
| `InFliteWidgets` | widget extension | Today, weather, to-dos, training, and Ask and add; five controls; and a ride on the lock screen | `….widgets` |
| `InFliteShare` | share extension | Text, links, pictures and files, to Library or a task; training files to Fitness | `….share` |
| `InFliteNotices` | notification service extension | Opens a locked notification on the phone, so Apple never sees its words | `….notices` |
| `InFliteTests` | unit tests, with no host app | The parts that need no phone | `….tests` |

- **iPhone only, iOS 18.0 or later** (`TARGETED_DEVICE_FAMILY` 1, portrait and landscape). Apple’s model needs iOS 26 and is optional.
- Swift 5 language mode, `SWIFT_STRICT_CONCURRENCY` minimal, SwiftUI with a `UIApplicationDelegateAdaptor`. No packages from anyone else.
- `Kit` and `Sharing` aren’t frameworks. Their files are compiled into each target that needs them, so nothing is public and nothing is embedded. Everything in them must be safe in an extension: no `UIApplication`.
- Two files in one target may not share a name, even in different folders.
- `project.yml` is the project. The `.xcodeproj`, the Info.plists and the entitlements are made from it by XcodeGen and never committed.

## 2. Files, and whose they are

Four builders: **A** app shell, bridge, sign-in and shared kit; **B** Health, widgets, sharing and opening notices; **C** the web side and the services; **D** checks, staging, going live and moving across. Nobody edits another’s file: ask for the change in your report.

```
ios/
  README.md                     this contract (the architect’s; corrections go in reports)
  project.yml                   A  every target, Info.plist and entitlement
  Config/Base.xcconfig          A  what both share
  Config/Live.xcconfig          A
  Config/Staging.xcconfig       A
  Config/Team.example.xcconfig  A  copied to Team.xcconfig (never committed) by the owner
  Fixtures/bridge.json          A  messages both ends test against (section 6)
  Fixtures/ride.json            A  what a ride comes to, for both ends (section 7)
  Fixtures/follow.json             following a route, for both ends (made with packages/fit)
  Kit/                          in all five targets
    Settings.swift              A  what the Info.plist says
    Vault.swift                 A  the keychain, and a pretend one for tests
    Pass.swift                  A  what’s kept in it
    Api.swift                   A  the few calls native code makes
    Shelf.swift                 A  small files in the App Group
    AppLink.swift               A  which addresses open in InFlite
    Here.swift                  A  signing this iPhone in and out
    LockRule.swift              A  what’s locked with Face ID, which paths are whose, and when they’re shut again (pure, tested)
    Look.swift                  A  colours and spaces, written by tools/ios-look.mjs
    NoticeKind.swift            B  which buttons a notification has (pure, tested)
    NoticeShow.swift            B  whether a chat’s notice says who it’s from (pure, tested)
    NoticeHush.swift            B  what a notice says instead, while what it’s about is locked (pure, tested)
    TrainingGiven.swift         B  the week’s training, as the page gives it (pure, tested)
  App/                          the app only
    InFliteApp.swift            A  the app, its delegate, links and wake-ups
    WebScreen.swift             A  the web view
    Locks.swift                 A  Money, Mail and Chats behind Face ID: what’s open now, and asking for a face
    WebRules.swift              A  where each navigation goes (pure, tested)
    Bridge.swift                A  hears the page and answers it
    BridgeWords.swift           A  the messages (pure, tested)
    AppleModel.swift            A  Foundation Models, words in and words out
    Mind.swift                  A  Ask’s mind: the same, with look-ups that are the page’s
    MindShapes.swift            A  what’s asked of it, the JSON made of what it says, the words as they’re heard, how a picture’s read (pure, tested)
    Hearing.swift               A  hold the orb and talk
    Eye.swift                   A  a picture for Ask, and the words on it
    ConnectSheet.swift          A  signing in to another service
    Chooser.swift               A  a file the page asks for: Photos, the camera, a scan or Files, from where they pressed
    Downloads.swift             A  saving and showing a file, and saying that a slow one’s coming
    AppNotices.swift            A  permission, the device’s address and keys, and what’s pressed on one
    NoticeActs.swift            A  what’s pressed that waits for the page (pure, tested)
    NoticesRead.swift           B  which notices have been seen to elsewhere (pure, tested)
    Glance.swift                B  where the widgets can be told that the day has changed
    OfflineScreen.swift         A  all of the screen: a first opening with no connection, or no answer
    RideRecorder.swift          A  recording: where it is, how high, the lock screen, the voice
    RideSensors.swift           A  heart rate, power and cadence over Bluetooth
    RideGoing.swift             A  a ride while it’s on: what to show and say (pure, tested)
    RideRows.swift              A  how it’s kept on the phone (pure, tested)
    RideSums.swift              A  what it comes to (pure, tested)
    RideFollow.swift            A  whether they’re still on their route (pure, tested)
    RideBeats.swift             A  what sensors say, read (pure, tested)
    RideInside.swift            A  indoors: what the trainer’s told at each press and each second (pure, tested)
    Assets.xcassets/            A  the icon (1024, no transparency) and launch colour
    PrivacyInfo.xcprivacy       A
  Native/                       the app only: the pages it draws itself, the valley, the trainer and the TV. NATIVE.md there is their contract
    Sums/                          the pure parts (tested)
  Fixtures/papers/                 what the page says for each, for both ends and the gallery. Never in a release
  Fixtures/pretend.html            a page that isn’t InFlite and speaks as it does (`-IFPretend 1`). Never in a release
  Health/                       the app only
    HealthHands.swift           B  asking, reading and waking
    HealthDays.swift            B  sums and shapes (pure, tested)
    WatchWords.swift            B  the week’s sessions, as the page gives them (pure, tested)
    WatchPlans.swift            B  putting them on their Watch
  Sharing/                      the app, the share extension and tests
    Shared.swift                B  one shared thing, and its queue
    SendShared.swift            B  sending it
    Training.swift              A  what a file from a watch is, and handing it to the page
  Widgets/                      the widget extension
    WidgetsBundle.swift         B
    DayWidget.swift  WeatherWidget.swift  TodoWidget.swift  TrainingWidget.swift  AskWidget.swift    B
    LakeProvider.swift          B  the one timeline all of them have
    LakePush.swift              B  hearing that the day has changed
    LakeLook.swift              B  the lake behind them, its glass and buttons, and the orb
    LakeExample.swift           B  a made-up day, for choosing a widget and for pictures
    OrbStill.swift              B  the orb at rest (pure, tested)
    WidgetAnswers.swift         B  reading the answers, and what to show (in the app too; pure, tested)
    WidgetWords.swift           B  what they say from hour to hour (in the app too; pure, tested)
    Ticks.swift                 B  ticking a to-do, and putting one off (in the app too; pure, tested)
    TickIntent.swift            B  the circle beside a to-do
    Places.swift                B  opening the app at a place (in the app too)
    Controls.swift              B  Control Centre, the Lock Screen and the Action button
    RideActivity.swift          A  a ride on the lock screen and round the camera
    RideLock.swift              A  what it’s about, and its buttons (in the app too)
    RideShown.swift             A  its words and figures (in the app too; pure, tested)
    InsideLock.swift            A  one indoors there: the part, the watts and the session as blocks. It knows nothing of a Live Activity, so it can be drawn for a picture
    InsideBlocks.swift, InsideLay.swift   A  the blocks, and where each thing stands along them (the page draws them too; the second is pure, tested)
  Share/                        the share extension
    ShareController.swift       B
    ShareSheet.swift            B
    ShareRead.swift             B  what the other app handed over
  Notices/                      the notification extension
    NoticeService.swift         B
    OpenNotice.swift            B  RFC 8291, opened (pure, tested)
  Tests/
    BridgeTests.swift  MindTests.swift  WebRulesTests.swift  KitTests.swift  RideTests.swift    A
    HealthTests.swift  SharingTests.swift  WidgetTests.swift  LakeTests.swift  NoticeTests.swift  NoticeKindTests.swift  B
    WidgetPictures.swift        B  every widget as a picture, which Send/look.sh collects
  Touches/                      the app’s own pages used by hand, on made-up ones (`-IFGallery all`), and with a pretend web page (`PretendTests`, and `LateTouches` for when it never answers, can’t be reached or has nothing for a page). Run by the quick look, on `test/native…`; a branch with `few` in its name has only those in `Send/few.txt`
    EaseTests.swift                whether every page can be read, pressed and heard. It has a Mac to itself (`Send/look.sh ease`), or a branch with `-ease` in its name. The rest of Touches/ goes on two (`touch-1`, `touch-2`; a branch with `touch` in its name has only those)
    EaseList.swift                 what’s known to be all right, and why: `Fixtures/ease-known.txt` (pure)
```

`InFliteTests` compiles `Tests`, `Kit`, `Sharing`, `App/WebRules.swift`, `App/BridgeWords.swift`, `App/MindShapes.swift`, the six pure `App/Ride….swift`, `Native/Trainer/Trainer.swift` (the app’s own file, with `Tests/PretendTrainer.swift` in place of Bluetooth and the rest of the app), `Health/HealthDays.swift`, `Health/WatchWords.swift`, `App/NoticeActs.swift`, `App/NoticesRead.swift`, everything in `Widgets` but the bundle, the controls and a ride’s own two that are ActivityKit’s (`RideActivity.swift`, `RideLock.swift`) and `Notices/OpenNotice.swift`, with `Fixtures` as resources. A file listed as pure may import only Foundation and CryptoKit.

`tools/ios-look.mjs` is A’s too. It writes `Kit/Look.swift` from `packages/ui/src/tokens.css`; with `--check` it only says whether the file is up to date.

`tools/valley` draws the lake with no Mac, from the app’s own shader (`Native/NATIVE.md`, Seeing it). `tools/test/valley.test.ts` holds what the Swift gives that shader to what it takes.

## 3. Settings

Owner’s own values are never made up. A build without them still compiles for the simulator.

| Setting | Where | Live | Staging | Whose |
| --- | --- | --- | --- | --- |
| `INFLITE_TEAM_ID` | `Config/Team.xcconfig`, or the release workflow | empty | empty | **the owner’s** |
| `INFLITE_BUNDLE_ID` | `Live` / `Staging.xcconfig` | `ai.inflite.app` | `ai.inflite.app.next` | the owner may change it before the first upload |
| `INFLITE_SITE_HOST` | same | `inflite.ai` | `2-next.inflite.ai` | fixed |
| `INFLITE_PASSKEY_HOST` | same | `inflite.ai` | `2-next.inflite.ai` | must equal identity’s `RP_ID` |
| `INFLITE_SCHEME` | same | `inflite` | `inflite-next` | fixed |
| `INFLITE_NAME` | same | `InFlite` | `InFlite Next` | fixed |
| `INFLITE_APNS` | per configuration in `project.yml` | `development` in Debug, `production` in Release | same | fixed |
| `INFLITE_VERSION`, `INFLITE_BUILD` | `Base.xcconfig` | `2.0.1`, `1` | same | the release workflow sets both, the version from `package.json` |

An xcconfig file treats `//` as a comment, so only hosts are written there, never addresses.

Configurations: `LiveDebug`, `LiveRelease`, `StagingDebug`, `StagingRelease`. Schemes: `InFlite` (live) and `InFlite Next` (staging). Each has the tests in it. The two apps can be installed side by side and share nothing.

Every target’s Info.plist carries `IFSiteHost`, `IFPasskeyHost`, `IFScheme`, `IFAppGroup`, `IFAppBundle`, `IFApns` and `IFStaging` (`YES` or `NO`), which `Settings` reads.

On the services:

| Setting | Service | Value |
| --- | --- | --- |
| `APPLE_APP` (a var, empty until known) | web, live | `<team id>.<bundle id>`. Staging has its own |
| `APNS_KEY_ID`, `APNS_KEY` (secrets, optional) | live | **the owner’s**: an Apple push key’s id, and its `.p8` text |

While `APPLE_APP` is empty the association file answers 404, as today. While either push secret is missing, notifications in the app are off and say so.

### Entitlements

- App: `com.apple.developer.associated-domains`; `com.apple.security.application-groups`; `keychain-access-groups`; `aps-environment` = `$(INFLITE_APNS)`; `com.apple.developer.healthkit` true; `com.apple.developer.healthkit.background-delivery` true; `com.apple.developer.usernotifications.time-sensitive` true.
- Extensions: the App Group and the keychain group only, and `aps-environment` for the widgets.
- The app’s id at Apple needs Time Sensitive Notifications turned on, and the widgets’ id Push Notifications.
- App Group: `group.$(INFLITE_BUNDLE_ID)`.
- Keychain group: `$(AppIdentifierPrefix)$(INFLITE_BUNDLE_ID).shared`, the only one in each list, so it’s the default and no query names it.

### The app’s Info.plist

- `WKAppBoundDomains`: `$(INFLITE_SITE_HOST)`.
- `CFBundleURLTypes`: `$(INFLITE_SCHEME)`.
- `UIBackgroundModes`, all three only while something’s being recorded: `location`, to go on with the phone locked; `bluetooth-central`, to go on hearing the sensors; `audio`, as iOS lets nothing be said aloud from the background without it. Neither notifications that are shown nor Health’s delivery needs one.
- `NSSupportsLiveActivities` true.
- `UTImportedTypeDeclarations`: FIT, GPX and TCX, by their makers’ names for them.
- Words shown when iOS asks:
  - `NSHealthShareUsageDescription`: “InFlite reads your sleep, heart rate, heart rate variability and workouts, and sends them to your InFlite account to show beside your day.”
  - `NSCameraUsageDescription`: “To take a picture or a video, or scan a page, that you’re adding, sending or showing to Ask.” Asked the first time they want the camera, never as Ask opens, or as they’re asked where a file’s to come from.
  - `NSMicrophoneUsageDescription`: “To hear what you ask when you hold the orb and talk, or to record something you’re sending.” Asked the first time the orb’s held, or the camera’s used for a video.
  - `NSSpeechRecognitionUsageDescription`: “To turn what you say to Ask into words, on this iPhone.” iOS asks this only where Apple’s newer way of hearing isn’t there, so mostly before iOS 26.
  - `NSLocationWhenInUseUsageDescription`: “To show the weather where you are, and to record your rides, runs and walks when you ask.” It’s never asked for always: a ride begins with the app in front.
  - `NSLocationTemporaryUsageDescriptionDictionary`, `Ride`: “To measure how far you go while you record, InFlite needs to know exactly where you are.”
  - `NSBluetoothAlwaysUsageDescription`: “To read your heart-rate strap and power meter while you record.” Asked the first time someone looks for a sensor.
  - `NSMotionUsageDescription`: “To measure how much you climb while you record.”
  - `NSPhotoLibraryAddUsageDescription`: “To save a picture to Photos.”
- `ITSAppUsesNonExemptEncryption` is `false`: the owner’s own answers to Apple (standard methods only, not in France) come to that. Being available in France would change it.

## 4. Signing in

People sign in with the same passkey as anywhere else. Every step of it’s the app’s own, and the web page inside the app, which is under them all, is what asks for the passkey.

**The web view.** `WKWebsiteDataStore.default()`, `limitsNavigationsToAppBoundDomains = true`, `applicationNameForUserAgent = "InFliteApp/<version>"`. App-Bound Domains is what lets a service worker run in the web view.

**Associated domains.**

| | Live | Staging |
| --- | --- | --- |
| Passkeys | `webcredentials:inflite.ai` | `webcredentials:2-next.inflite.ai` |
| Links | `applinks:inflite.ai` | `applinks:2-next.inflite.ai` |

Live passkeys belong to `inflite.ai` (identity’s `RP_ID`), which is also where the app opens, so Apple finds one file there for both. No route is ever written in a `wrangler.jsonc`: `tools/switch.mjs` lays them, and the lint refuses one anywhere else.

**What the front door serves** at `/.well-known/apple-app-site-association`: JSON, status 200, no redirect, no sign-in. `services/web/src/pages.ts` already makes it from `APPLE_APP`. The older InFlite’s own paths there (`/auth`, `/account`, `/identity-recovery`) are left out, so links to them open in Safari. Apple fetches the file through its own cache, so a change can take a day to be seen.

**Passkeys from the first generation’s older address** can’t be used by the app. In that case the page’s existing ways in are used: a recovery key, or another device that’s signed in. The page already offers these.

### A pass of the phone’s own

Native code never reads the page’s cookie. It has a **pass**: a personal token with only what the widgets and sharing need.

1. The page calls `token.make` (`POST /v2/tokens`), with `{ "name": "Widgets and sharing, iPhone", "scopes": ["day:read", "weather:read", "items:write"], "days": 365, "here": true }` and an `Idempotency-Key`.
2. It hands the answer to the app over the bridge (`token.set`). The page doesn’t keep it.
3. The app puts it in the keychain, for its extensions to read.

`here: true` is the one change to this route. It means **“ends when this device is signed out”**: the token is tied to the session that made it, and is deleted with it. So signing out here, signing this iPhone out from another device, and “this wasn’t me” all end the pass with nothing further to do. The row in “What can get in” can end it on its own too.

`token.make` needs a sign-in confirmed in the last ten minutes. Just after signing in it is, so the page makes the pass without asking. Otherwise the page shows a button in Settings that confirms first. A pass with less than 60 days left is replaced the next time the sign-in is fresh, and the old one is ended with `access.end`. A guest can’t have one: widgets and sharing say so, and everything else works.

**What it’s used for.** `Authorization: Bearer <pass>`, never a cookie:

| Route | Permission | For |
| --- | --- | --- |
| `GET /v2/me` | `day:read` | Is this phone still signed in? |
| `GET /v2/day?from&to` | `day:read` | Today and To-dos. It brings the day’s own weather, so neither asks for that |
| `GET /v2/weather` | `weather:read` | The weather widget |
| `POST /v2/items` | `items:write` | A task from the share sheet |
| `PATCH /v2/items/{id}` | `items:write` | A tick on a widget, and Done and Tomorrow on a notification. Only `done`, or `due` and `alert`, are ever sent. The answer has the to-do’s new `version`, and nothing else of it that the pass can’t read |
| `POST /v2/files`, `PUT /v2/files/{id}/parts/{n}`, `POST /v2/files/{id}/finish` | `items:write` | A picture or file from the share sheet |

Every `POST`, `PUT` and `PATCH` carries an `Idempotency-Key` that’s the same each time the same thing is tried.

**Losing it.** Any 401 to the pass (`Here.passEnded`): the app deletes the pass, the Health key, what the widgets kept and anything waiting. So ending “Widgets and sharing, iPhone” in What can get in stops Health from this phone as well, and the page says so. Notifications go on, as whoever ended it may still be signed in: the page knows, and says `hello` with nobody if not. When the page signs out it sends `out`, or if it finds nobody or someone else signed in it says so in `hello`: then the keys for notifications go too.

Whichever it was, once the pass has gone the app also takes its notifications off the lock screen and out of Notification Centre, as each shows its words there, and deletes any file it was showing. If a widget or the share sheet found out first, the app does that the next time it runs.

`Shelf` refuses to keep an answer for a pass that has gone or changed meanwhile.

The keychain outlives a deleted app, so on the first opening after an install it’s cleared before anything reads it.

## 5. The web view’s manners

`WebRules.where(…)` decides, in this order:

| Asked for | What happens |
| --- | --- |
| The page marks it a download, or the answer can’t be shown | Saved to a temporary folder and shown with Quick Look, over the page, with Done and Share |
| Main frame or new window, the site’s own `/v2/…`: a stored file, an attachment, the API’s description | The same. In the page’s place it would fill the screen, with no way back |
| Main frame or new window, the older InFlite’s own addresses: `/gen1`, `/hive`, `/auth`, `/account`, `/identity-recovery` | Never here. “That’s in the older InFlite”, with Open in Safari |
| Main frame, `https`, the site’s own host, default port, and `/v2/connections/{id}/back` | Loads |
| A frame inside our page, `https`, `about:blank`, `about:srcdoc` or `blob:` | Loads |
| A new window for any other page of the site’s own host | Loads in the same view |
| Main frame or new window, any other `https` host | Opens outside the app |
| Main frame or new window, any `http` address, after a tap | Opens outside the app: older emails are full of them |
| `mailto:`, `tel:`, `sms:`, `maps:` after a tap | Opens outside the app |
| Anything else, including `http:` in a frame or without a tap, `file:` and `javascript:` | Refused. Within a second of a tap, or of a press in the app’s own pages, it says “That link can’t be opened here”, with Copy |

Also: swipe back works; the page fills the screen and `contentInsetAdjustmentBehavior` is `.never`, as the page already leaves room for the notch; the page’s `alert`, `confirm` and `prompt` are shown; the camera and microphone are allowed only for the site’s own host, and iOS still asks; the page is loaded again if iOS ends its process; Safari’s inspector works in staging only.

**Choosing a file.** `<input type="file">` has a menu of WebKit’s own, which it puts where the web view was last touched. Under a page of the app’s own that’s nowhere near what they pressed, so there the app answers (`runOpenPanel`, `App/Chooser.swift`, iOS 18.4 on): Photos, Camera, Scan (a PDF) and Files, in a small list at the finger, or at once where only one will do. WebKit says no more than whether it’s several or a folder, so a script in a world of its own reads the field’s `accept`, `capture` and `data-wants` (what it was asked for by name, which a phone isn’t told) as it’s pressed. Once the page itself is touched, WebKit’s menu is back: which it is changes with each press, as WebKit looks at what its delegate answers only when it’s given one. Before 18.4 there’s no way to say where that menu goes, and it’s left. What’s chosen is copied to `tmp/chosen` for the page to read, since it reads a file only as it’s sent. The copies go when that page does, at the next opening and on signing out; and one that’s two days old goes as another’s chosen.

**Storage.** iOS clears a website’s storage after seven days without a visit only in Safari and its like. In the app the page’s database, its cache and its sealed keys live in the app’s own container, and go only when the app is deleted. They’re left out of copies to iCloud or a computer (`Web.keepHere`), as the app’s own files are: a phone set up from a copy signs in again, and anything the old one hadn’t sent yet isn’t on it. The page still asks for persistent storage, and works if refused. iOS can remove caches when a phone is very full, so the server stays the true copy.

**Offline.** The page’s service worker does what it does in Safari: it opens without a connection, and changes wait. Over a page that was kept there’s one line, “No connection. This is from 8:40.” The whole screen is only for when there’s nothing kept, as at a first opening: “No connection”, “InFlite needs a connection to open here. It’ll open by itself when there is one.”, and “Try again”. It’s tried again when the phone says the connection’s back, and after 5, 10, 20 and then every 60 seconds.

**Links.** A universal link, a widget’s link, or a notification gives an address. `AppLink.page(for:)` turns it into a page of the site, or nothing. When the page is up it’s sent `go`; otherwise the address is what’s loaded. Never opened this way: `/v2`, `/oauth`, `/mcp`, `/apps`, `/api`, `/frame`, `/assets`, `/.well-known`, and anything that names a file. The older InFlite’s are offered in Safari.

**Where they were.** Put away and opened again within fifteen minutes, the app opens where they were, with the last six pages behind it (`Sums/KeptRule.swift`, `Frame/KeptPages.swift`). A link always wins. It’s taken once, so a page that stops the app isn’t opened on twice. Never a ride being recorded or not sent yet, Astra, or anything half written.

**A page that ends.** What’s pressed before a page has spoken, or as one ends, is told to the next: where to go, back, and an ordinary press. What can’t be undone, what was asked about first, and anything over a minute old is never repeated: “That didn’t reach InFlite. Do it again.” Nor is anything told a third time, as it may be what ends the page (`Untold` in `App/WebRules.swift`). A link, a widget or a notification is opened there instead.

**Connecting another service** (Google, Strava and others). Some of them refuse to sign people in inside an app’s web view. So the page sends the address over the bridge (`connect.open`), the app shows it in `ASWebAuthenticationSession`, and Safari’s own sign-ins are there. It returns to `https://<site>/v2/connections/{id}/back`, which the app hears through `.https(host:path:)` and loads in its own web view, where the person is signed in. The app opens only `https` addresses, and only accepts a return to that exact path.

## 6. The bridge

One handler, `webkit.messageHandlers.inflite`, made with `addScriptMessageHandler(_:contentWorld:name:)` in the page’s world. `postMessage` returns a promise: the answer, or an `Error` whose message is one of the codes below.

**Who’s heard.** All of these must be true, or the answer is `refused` and nothing happens:

- it’s from our own web view, and from its main frame (`frameInfo.isMainFrame`);
- `frameInfo.securityOrigin` is `https`, the exact site host, and port 0 or 443. No other subdomain, and not the older apps in frames under `/frame`.

**What’s heard.** An object with `v: 1` and a known `do`, with exactly the shape for it, under 64 KB as JSON (`ride.start` 256 KB, as it may bring a long route’s line). Unknown fields are ignored; missing, mistyped or over-long ones are `wrong`. The page can’t name a file, a host to call, a header, or a key to read back. Nothing the app answers contains the pass or the Health key.

Codes: `refused`, `unknown` (no such `do`: an older app), `wrong`, `off` (not on this iPhone, or not set up), `blocked` (the person said no; it can be changed in iOS Settings), `busy`, `stopped`, `failed`.

### From the page to the app

```ts
// app/src/native.ts (C). BridgeWords.swift (A) says the same.
export type Theme = 'light' | 'dark' | 'auto';
export type AppleModel = 'ready' | 'getting' | 'off' | 'cannot';
export type NoticeState = 'on' | 'off' | 'ask' | 'blocked';
export interface Hello {
  v: 1; app: { version: string; build: string }; ios: string;
  /** `ride`: it records, and takes training files. An app from before that doesn’t say */
  can: { health: boolean; model: AppleModel; ride?: boolean;
    /** Apple’s model can look things up here: which it is, and the tokens it has room for. Left out while it isn’t ready */ mind?: { size: 'small' | 'large'; room: number; name: string };
    /** they can talk to it, and it’s turned into words on the phone */ hears?: boolean;
    /** no, or left out, in an app that doesn’t: `native.keep`, `notices.read`, `notices.show` and `watch.keep` */ keeps?: boolean; reads?: boolean; shows?: boolean; watch?: boolean;
    /** a file that’s asked for is chosen in the app, from where they pressed. Left out before iOS 18.4 */ picks?: boolean;
           /** Ask’s pages have a line at the foot to say more in, and figures in their words that can be held to see where they’re from (Native/NATIVE.md) */ talk?: boolean; held?: boolean;
           /** a message in a chat can be held there to react to it or answer it (Native/NATIVE.md) */ marks?: boolean;
           /** it records a ride indoors, and holds a trainer to its session: `ride.start` with `inside` */ inside?: boolean;
    /** Money, Mail and Chats can be locked with Face ID here: `locks.set` */ locks?: boolean };
  /** whose pass is held, and until when; never the pass */
  pass: { account: string; id: string; expires: string } | null;
  health: 'on' | 'off'; notices: NoticeState;
  /** shared things not sent yet */ waiting: number; /** those InFlite wouldn’t take, left out when there are none */ refused?: number;
  /** there’s a widget of their training on the phone, so it wants the week. Left out when there isn’t */ training?: true;
  /** what’s locked here, and what’s shut now. Left out in an app that can’t, and with nobody signed in */ locks?: LocksNow;
}
/** `n`: which turn this is, one more each time any of it changes. `again`: when what’s on shuts itself. `how`: what the phone asks for */
export interface LocksNow { n: number; on: Area[]; shut: Area[]; again: 'now' | 'minute' | 'quarter' | 'closed'; how: 'face' | 'touch' | 'code' }
export type Area = 'money' | 'mail' | 'chats';
/** Something shared as words or a link, for the page to seal and keep. */
export interface ToSeal { id: string; at: string; title: string; text?: string; link?: string }
export interface NoticePlace { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Asks {
  'hello': [{ account: string | null; /** this page knows what to do when something’s locked */ locks?: 1 }, Hello];
  'token.set': [{ account: string; id: string; token: string; expires: string }, Hello];
  'out': [{}, null];
  'health.ask': [{}, null];
  'health.on': [{ key: string }, Hello];
  'health.off': [{}, Hello];
  'health.now': [{}, { sent: number }];
  'model.run': [{ id: string; instructions: string; text: string }, { text: string }];
  'model.stop': [{ id: string }, null];
  'mind.run': [{ id: string; instructions: string; text: string; looks?: { name: string; about: string; takes: Field[] }[]; shape?: Field[]; pic?: string; loose?: boolean; most?: number; live?: boolean }, { text: string; json?: string }];
  'mind.found': [{ id: string; call: string; text: string }, null];
  'mind.stop': [{ id: string }, null];
  'eye.take': [{ from: 'camera' | 'photos' }, { pic: string; words: string; wide: number; high: number } | null];
  'notices.ask': [{}, NoticePlace];
  'notices.off': [{}, { endpoint: string | null }];
  'notices.read': [{ chats: string[]; at: string }, null];
  'notices.show': [{ show: 'names' | 'none' }, null];
  'watch.keep': [{ account: string; plans: WatchPlan[] }, null];
  'watch.off': [{}, null];
  'shares.take': [{}, { shares: ToSeal[] }];
  'shares.done': [{ ids: string[] }, null];
  'connect.open': [{ url: string; back: string }, { back: string }];
  'look': [{ theme: Theme }, null];
  'settings': [{}, null];
  'files.take': [{}, { files: { id: string; n: number; name: string; size: number }[] }];
  'files.read': [{ id: string; n: number; from: number }, { bytes: string; next: number; whole: boolean }];
  'files.done': [{ ids: string[] }, null];
  'ride.start': [{ id: string; account: string; sport: string; steps?: RideStep[]; line?: string; lap?: number; inside?: { easier: boolean }; words: Record<string, string> }, RideNow];
  'ride.look': [{}, RideNow | null];
  'ride.mark': [{ id: string; is: 'pause' | 'resume' | 'lap' | 'end' }, RideNow];
  'ride.turn': [{ id: string; to: 'easier' | 'harder' | 'take' }, RideNow];
  'ride.rows': [{ id: string; from: number }, { rows: string; next: number; whole: boolean; marks?: Mark[]; sha256?: string }];
  'ride.done': [{ id: string }, null];
  'ride.sensors': [{ how: 'find' | 'near' | 'use' | 'forget'; id?: string }, { sensors: RideSensor[]; bluetooth?: 'on' | 'off' | 'ask' | 'blocked'; looking?: boolean }];
  'locks.known': [{ n: number }, null];
  'locks.open': [{ area: Area }, Hello];
  'locks.set': [{ area: Area; on: boolean } | { again: LocksNow['again'] }, Hello];
}
export interface RideStep { name: string; seconds: number; watts?: [number, number]; cue?: string; /** indoors: how hard, and how high it’s drawn, 0 to 1 */ tone?: 'easy' | 'rest' | 'mid' | 'hard'; high?: number }
export interface RideNow {
  id: string; account: string; sport: string; state: 'on' | 'paused' | 'finished';
  /** milliseconds less pauses, and of those moving */ ms: number; moving: number;
  metres: number; climb: number; spd: number | null; acc: number | null;
  hr?: number; pwr?: number; cad?: number; /** 0 to 1 */ battery: number | null;
  /** which of steps */ step?: number; /** readings so far */ rows: number;
  /** when the phone stopped the app, which is why it’s paused */ cut?: number;
  /** readings there’s no room for: held, and tried again */ unkept?: number;
  /** paused, and nothing’s listened for until it’s carried on: it has been hours, or the app has been closed since */ rests?: true;
  /** ms the phone had stopped the app for, once the ride’s carried on by itself */ missed?: number;
  /** it’s indoors. `percent`: of what the session asks. `aim`: the watts to hold. `waits`: paused because they stopped pedalling */
  inside?: { percent: number; trainer: 'none' | 'on' | 'away' | 'taken' | 'cannot'; aim?: number; waits?: true };
}
export interface Mark { at: number; is: 'start' | 'pause' | 'resume' | 'lap' | 'gap' | 'low' | 'end' }
export interface RideSensor { id: string; name: string; gives: ('hr' | 'pwr' | 'cad')[]; state: 'found' | 'on' | 'away' }
/** One of the next week’s sessions. `starts`, or only its `day`: one of the two. `speed` is metres a second, and both targets are lowest first */
export interface WatchPlan { id: string; title: string; sport: 'ride' | 'run'; starts?: string; day?: string; steps: (WatchPart | { repeat: number; steps: WatchPart[] })[] }
export interface WatchPart { kind: 'warmup' | 'work' | 'steady' | 'rest' | 'cooldown' | 'free'; name: string; secs?: number; metres?: number; watts?: [number, number]; speed?: [number, number] }
/** One part of what the model’s to say, or of what a look-up’s asked with. `may`: it can be left out */
export type Field = { name: string; about: string; may?: boolean } & (
  | { is: 'text' | 'number' | 'yes' }
  | { is: 'choice'; of: string[] }
  | { is: 'list'; of?: Field[]; most?: number }  // of words, or of things with these parts
  | { is: 'thing'; of: Field[] });
export type Ask = keyof Asks;
```

On the wire: `{ "v": 1, "do": "health.on", "key": "ifk_…" }`.

| `do` | Notes |
| --- | --- |
| `hello` | Sent once the page knows whether anyone’s signed in, never while it’s still finding out or only offline. `account: null` erases what’s held, as `out` does. An account that isn’t the pass’s erases it too |
| `token.set` | `token` must look like `if2_…`, at most 400 characters. The answer is a new `hello` |
| `health.ask` | iOS’s own sheet. Apple never says whether reading was allowed, so this only means it was asked. `off` where there’s no Health |
| `health.on` | `key` must look like `ifk_…`. Sends the last 30 days, then keeps going |
| `model.run` | `instructions` at most 2,000 characters, `text` at most 6,000. One at a time: `busy` |
| `mind.run` | Section 7, “Ask’s mind”. `instructions` at most 12,000 characters, `text` 24,000. A look-up’s `name` is small letters, digits and `_`. Fields go four deep, 24 to a level and 120 in all; `most` in a list is 50 at most and 12 if it’s left out. `pic` is a key `eye.take` gave. `most` is of tokens. `wrong`: not a shape it can have, or **too long for the room there is, so ask again with less**. `stopped`: by `mind.stop`, or something newer was asked. `off`: the model isn’t ready. `failed`: it took over 90 seconds, or what it said wasn’t the shape |
| `mind.found` | The answer to a `look`, at most 8,000 characters. `''` is nothing found. For a run or a call that’s over, nothing |
| `mind.stop` | Said again, or for one that’s over, nothing |
| `eye.take` | Null: they thought better of it. `blocked`: they’ve said no to the camera. `off`: there isn’t one. `busy`: it’s open already. `words` at most 6,000 characters, and `''` when there are none |
| `notices.ask` | iOS’s own question if it hasn’t been asked; `blocked` if it was refused |
| `notices.read` | Only when `can.reads` says so. `chats`, one to 500, had been read by `at`, here or on another device: notices from them that came before then go, and later ones stay |
| `notices.show` | Only when `can.shows` says so, as the page opens and when it’s changed. `names`: a chat’s notice says who it’s from. `none`: only that there’s one. What was said is never in one |
| `shares.take` | At most 20, oldest first. They stay until `shares.done` |
| `connect.open` | `back` is the path to return to, `/v2/connections/<id>/back`. The app loads the return itself, so the page usually goes before it hears the answer. Closed by the person: `stopped` |
| `look` | The colour behind the page and the status bar’s |
| `icon` | `name` is `porcelain`, `daybreak` or `petal`. iOS says it’s changed. The answer is a new `hello`, whose `icon` is the one it has now. An app whose `hello` has none can’t change it |
| `settings` | Opens InFlite’s page in iOS Settings |
| `out` | Also deletes that person’s rides the page hasn’t taken. The page says how many first. `hello` with nobody, or with someone else, never does: a sign-in may only have run out |
| `files.take` | Training files shared to Fitness, oldest first, ten things at most and always every file of each. They stay until `files.done` |
| `files.read` | 700,000 bytes at a time, as base64. Then ask from `next` |
| `ride.start` | `id` is `itm_ride-<ms>-<12 hex digits>`, and the same one again answers with how it is. `account` must be whoever `hello` last named, or `refused`. iOS asks about location here. `blocked`: they said no, or only roughly where they are. `busy`: that person has one on. Anyone else’s is finished first, and kept for them. `steps` at most 500, each with a name; `line` an encoded polyline of at most 200,000 characters; `lap` 100 to 100,000 metres; `words` as below. With `inside` (only where `can.inside` says so, and only a `ride`) it’s indoors: no location is asked for or used, so it’s never `blocked`, and a `line` or a `lap` with it is `wrong`. `easier`: never more than the session asks. Its steps have `tone` and `high` too |
| `ride.look` | The one that’s on, or else the oldest that’s finished and not taken. Null for none, or only somebody else’s |
| `ride.mark` | Something that can’t follow, such as pausing twice, changes nothing and answers with how it is. `resume` after the phone stopped the app asks about location again if it has to. Ending one that was cut off ends it when it was |
| `ride.turn` | One indoors. `easier` and `harder` are 3% of the session at a time, from 70% to 110%, for everything after; at either end nothing’s changed, nor by `harder` past 100% for one begun with `easier: true`. `take` holds the trainer again, once another app has had it or it was stopped by hand: it’s never taken again by itself. `off`: it isn’t indoors, or it’s over |
| `ride.rows` | 8,000 readings at a time from the `from`th, 88 bytes each, as base64: eleven little-endian 64-bit numbers, `ms lat lon acc ele eleAcc spd head hr pwr cad`, NaN for what isn’t there. The last piece has the marks and, once it’s finished, the SHA-256 of every byte |
| `ride.done` | Only once the page has it all and the sum agrees. `busy` while it’s still on. Said again, nothing |
| `ride.sensors` | `find` answers when there’s something new or after four seconds, and looks for twenty: ask again while the list is open. `near` is for the ride page (`can.native` 6), each second it’s open: it answers at once, looks for and joins what they’ve used before with nothing pressed, looks again for one that’s dropped out, and never brings up iOS’s question (`bluetooth: 'ask'`). What’s near and isn’t theirs is only offered. `use` joins one and remembers it, `forget` doesn’t. iOS asks about Bluetooth the first time. `blocked`: they said no. `off`: Bluetooth’s off |
| `widgets.keep` | `{ account, training }`: the week for the widget of it (`app/src/native/training.ts`), or null for none. `account` must be whoever `hello` last named, or `refused`. `start` and `page` must be InFlite’s own pages. Only when `hello.training` says there’s such a widget, as the page opens or is come back to, and every ten minutes at most |
| `finds.keep` | `{ account, finds: [{ path, kind, title, says? }] }`: what the iPhone’s own search can find (`app/src/native/finds.ts`), in place of all it had. `account` as above. `kind` is `note`, `list`, `plan`, `trip`, `route` or `person`; `path` one of InFlite’s own pages; 1,500 at most. **Names only: nothing sealed, nothing of money or mail, and never what’s written in a thing.** Only when `can.finds` says so, a few seconds after the page opens or is come back to, every ten minutes at most, and again once something has been removed |
| `watch.keep` | Only when `can.watch` says so. `{ account, plans }`: the next seven days’ sessions for Apple’s Workout app on their Watch, in place of all InFlite had put there; none is fine. `account` as above. 15 at most, rides and runs only. Each part has `secs` or `metres`, or neither to go on until they say, and `watts` or `speed` or neither; its name, at most 100 characters, says them too. No repeat in a repeat. `blocked`: they’ve told iOS not to |
| `watch.off` | They’ve turned it off, so all of them go. Said again, nothing. So they do when they sign out, or somebody else signs in |
| `locks.known` | The page has heard of turn `n`, and nothing it says from here on has anything in it that was shut then. Until it’s said so, the app draws nothing it says (Locked with Face ID, in section 7). It waits its turn behind every `native.…` said before it, as one of those may have been made before anything was shut. An `n` from before, or one that hasn’t been, changes nothing |
| `locks.open` | The phone asks for their face, a finger or the passcode. `stopped` when they thought better of it, and `failed` when it wasn’t them: nothing’s opened. The answer is a new `hello` |
| `locks.set` | One lock on or off, or when what’s on shuts again: one of the two. Turning one on or off asks for their face first, and `stopped` or `failed` leaves it as it was. `off` with no passcode on the phone, as for opening |
| `acts.take` | `{ acts: [{ id, is: 'read' \| 'yes' \| 'no', of, at }] }`: what was pressed on a notification that only the page can do. `of` is the chat, or the account that asked. They stay until `acts.done` |
| `acts.done` | `{ ids }`, one to twenty: done, or no longer there to do |

The `words` of a ride are all the page’s, so that they’re written in one place. What’s left out has something plain in its place, and what’s said aloud isn’t said.

| Key | For | Without it |
| --- | --- | --- |
| `name` | what it’s called on the lock screen | Ride, Run or Walk |
| `unit`, `height`, `shows` | `km` or `mi`; `m` or `ft`; `speed`, `pace` or `climb` | km; m; by the sport |
| `time`, `distance`, `third` | over the three figures | Time; Distance; Speed, Pace or Climb |
| `pause`, `resume`, `finish` | the buttons | Pause; Carry on; Finish |
| `paused`, `quiet`, `cut`, `ended` | how it is | Paused; No signal; Recording stopped. Open InFlite to carry on.; Finished. Open InFlite to save it. |
| `far` | aloud, each whole kilometre or mile. `{n}` | silence |
| `step` | aloud, as each part of a workout begins. `{name}`, `{target}`. With no target the comma before it goes too | silence |
| `off`, `on` | aloud, leaving the route and coming back to it. `{far}` | silence |
| `lost`, `low` | aloud, no signal, and a battery at a fifth | silence |
| `togo`, `watts`, `indoors`, `pedal` | the lock screen, indoors: after the time a part has left, after the watts, in place of a part where there’s no session, and why it’s paused | to go; watts; Indoors; Pedal to carry on |

At most 40, of 200 characters each.

### From the app to the page

`callAsyncJavaScript`, with the value passed as an argument and never pasted into code, runs `window.dispatchEvent(new CustomEvent('inflite:native', { detail }))`, only when the page showing is the site’s own.

```ts
export type FromApp =
  | { t: 'go'; url: string }        // a path within InFlite, starting with /
  | { t: 'shares' }                 // there’s something to seal
  | { t: 'acts' }                   // something was pressed on a notification
  | { t: 'state'; hello: Hello }    // something in hello changed: signed out, allowed, gone
  | { t: 'ride'; now: RideNow }     // once a second in front, and whenever something’s pressed
  | { t: 'look'; id: string; call: string; name: string; args: string }  // the model wants something looked up; `args` is JSON
  | { t: 'wrote'; id: string; text: string }   // all it’s written so far, eight times a second at most
  | { t: 'asked'; text: string; on: string }   // they held the orb and said this, on the page at `on`
  | { t: 'heat'; level: 0 | 1 | 2 | 3; low: boolean };  // how warm the phone is, as iOS has it, and whether it’s saving power
  | { t: 'locks'; locks: LocksNow };  // something was opened, shut, or turned on or off
```

What the pages it draws itself say and hear (`native.…`, `make.pick`, `trainer`, `tv`, and `press`, `back`, `trainer` and `tv` the other way) is in `Native/NATIVE.md`, section 1, with `native.keep`, `pace` and `heat`. The rules here hold for those too.

### Kept in step

`Fixtures/bridge.json` is read by both ends’ tests:

```json
{ "good": [ { "say": "what it is", "message": { "v": 1, "do": "hello", "account": "acc_ada" } } ],
  "bad":  [ { "say": "what’s wrong", "message": { "v": 1, "do": "health.on" }, "code": "wrong" } ],
  "hello": { }, "toSeal": { }, "events": [ ] }
```

It has at least one good and one bad message for every `do`. `hello` is one whole answer, `toSeal` one shared thing, and `events` one of each from the app.

## 7. The parts

### Health

Asked for only from Connections, Apple Health, “Use this iPhone”. In order: `health.ask`; then the page calls `connections.start` for `apple-health` (it confirms first), gets the connection’s own key, and sends `health.on`. A new key takes the place of an old one, so the page says first: “If a Shortcut sends your Health data now, this takes its place.”

Read only, never written: `sleepAnalysis`, `restingHeartRate`, `heartRateVariabilitySDNN` and workouts, with their average heart rate and distance.

Sent as `POST /v2/in/{connection}` with the connection’s key, in the shape the existing connector reads, one request a day of data:

```json
{ "day": "2026-12-21", "sleep": "25920 s", "rhr": 52, "hrv": 61,
  "workouts": [ { "name": "Outdoor Cycling", "start": "2026-12-21T08:00:00Z", "end": "2026-12-21T09:30:00Z",
                  "distance": { "qty": 41200, "units": "m" }, "heart": 138 } ] }
```

- `connection` is `apple-health`. No `Idempotency-Key`: the connector knows a night by its day and a workout by its start and sport, so sending one again changes nothing.
- A night belongs to the day it ends on, from noon to noon. Overlapping sleep from a watch and a phone is counted once. Only the asleep stages count, not `inBed` or `awake`.
- Workout names must hold a word the connector knows (cycling, running, swimming, walking, hiking, strength, HIIT). `HKMetadataKeyIndoorWorkout` puts “Indoor” first.
- A day with nothing in it isn’t sent. Times are sent in UTC, to the second, and the same each time.
- Turning it on sends 30 days. After that, an observer query for each type with hourly background delivery sends the last three days again, with anything changed.
- Before each send in the background, `GET /v2/me` with the pass. Signed out means Health stops too. With no pass (a guest, or not made yet) Health can’t be turned on.
- 401 to the key: forget it, say `state`. 422 (paused in Connections): keep it, try again later. 429, 5xx or no connection: later.

Turning it off: `health.off` forgets the key and stops waking. The page then ends the connection the usual way, which asks whether to keep what’s been brought in.

### Widgets

One lake is behind all of them: Weather has its sky, Today its peaks and To-dos its water, in the hour’s own colours. A widget is a still picture, so the light changes from entry to entry.

| Kind | Name | Sizes | Shows |
| --- | --- | --- | --- |
| `day` | Today | small, medium, large, rectangular, inline | What’s next on the way the sun goes, and one thing worth knowing: when to set off, a coat, free until then. In the evening, tomorrow’s first. Large has the next three too, and to-dos in it can be ticked |
| `weather` | Weather | small, medium, large, circular, rectangular, inline | How warm it is and whether it’ll be dry, with the hours to come. Medium draws the rain when it’s here or within two hours |
| `todos` | To-dos | small, medium, circular | Three to tick |
| `training` | Training | small, medium, circular | The week’s sessions, and what’s next with the shape of it. Start is only there on the day |
| `ask` | Ask and add | small, medium | Opens Ask, a new event, to-do or note, or recording. It asks for nothing |

- **A `kind` is never changed**: it’s how a widget that’s already on somebody’s phone is known.
- **One timeline** (`LakeProvider`). There’s an entry as each plan begins and ends, when it’s time to set off and an hour before, on the hour, at sunrise, sunset and midnight, as the light changes, and once a tick’s been seen: 48 at most, a day ahead.
- **Asking.** `GET /v2/day` for a week, or `GET /v2/weather`. Whichever widget’s first asks for them all: the answer’s used by the rest for half an hour, unless something’s been changed on this phone (`Shelf.stir`, as the app goes to the background and as what’s shared is sent). iOS decides when.
- **Being told** (iOS 26, Today and To-dos). Where Apple takes word for this iPhone’s widgets goes to InFlite with the pass (`PUT /v2/push/glance`), from the widgets as iOS says it (`LakePush`) and from the app as it opens (`Glance`), once with each pass and again after a day (`GlanceGiven`). When the last of them’s taken away InFlite’s told to stop, and if that doesn’t get there it goes as the app’s next opened. A minute after the last of what changes, live looks at what they’d show, and has Apple tell them only if that’s different: one ask in five minutes at most and 40 a day, whatever Apple says to it, and the last change always goes. Apple’s told nothing but that. While it’s given, an answer does for 45 seconds, which has to stay under live’s minute (`WAIT` in `services/live/src/glance.ts`).
- **In a Smart Stack** each entry says how much it matters (`LakeHeld.weight`): Today in the hour before they’ve to go, Weather with rain on its way, To-dos in the evening, Training on a day with a session still to do.
- **Temperatures** are as they’ve chosen in InFlite, which says so with each answer (`temp`). The phone’s own setting is only used if it doesn’t.
- **Training** isn’t asked for: the pass can’t read it, and a stolen one shouldn’t. The page gives the app the week (`widgets.keep`).
- **Ticking.** `TickIntent` sends `done` with the version the day gave, and once more with the newest if it’s been changed since. iOS shows it at once. What went stays crossed off for fifteen minutes; what didn’t is unticked, and says “Didn’t go” for a minute. The phone has to be unlocked.
- The last answer is kept in the App Group and shown when there’s no connection, with “From 9:40” once it’s over three hours old. No home set: “Choose a place in Weather”. No pass: “Open InFlite to finish setting up”.
- Titles, places and times are `.privacySensitive()`, so a locked phone can hide them. **Money is left out altogether**, whatever the answer has. A sealed item’s title comes already neutral from the service: show it as it comes.
- On a tinted or clear Home Screen, and in StandBy, iOS takes the lake away. Nothing that has words on it is solid then, as it would be one colour with them (`LakeInk`). The orb keeps its colours.
- **Siri and Shortcuts** (`App/SiriActs.swift`): What’s on, Next ride, Add a to-do, Start a ride, Pause my ride, Carry on with my ride, Ask. The first three need no app open and use the widgets’ pass, once the phone’s unlocked; what they say is `App/SiriWords.swift`. Pausing and carrying on need no app open either, and work locked, as the lock screen’s buttons do; how far it’s been isn’t said, and there’s none to finish one. Any of them can go on the Action button. Money’s left out, as it is on a widget.
- **The iPhone’s own search** (`App/Finds.swift`): what `finds.keep` gave, kept so that it can’t be read while the phone’s locked. It all goes when the pass does, or when somebody else signs in.
- **Controls** (iOS 18): Ask, Start ride, New event, New to-do, New note. Each only opens the app at its page: nothing’s begun or added until they’re there.
- **To look at them**: `WidgetPictures` draws each at its real size, and `Send/look.sh` collects them as `widget-<name>-<light|dark>`: light is by day, dark by night.

### Their Watch

The next seven days’ rides and runs in Apple’s own Workout app, through `WorkoutScheduler`: off until they turn on “Sessions on Apple Watch” in This iPhone, when iOS asks. The page makes each (`app/src/native/watch-plan.ts`): a ride by power, a run by pace, what each part asks in its name too, and no swims or strength. It gives them as InFlite opens or is come back to, every ten minutes at most, and as their training changes while it’s open. `WatchGiven.mark` is made of the session and its parts, so only what’s changed is touched. They all go as it’s turned off, as they sign out, and when the pass ends. What they did there isn’t matched to the session: it comes with Health’s workouts, as any other does.

### Sharing

The extension takes text, one web link, pictures and files: up to 10 at once. It asks one thing, **Library or Task**, with a title that can be changed. A task may be due today or tomorrow.

- **A task** goes at once: `POST /v2/items` with `{ id, type: "task", title, space: "me", links, data: { notes?, due? } }`. Files go up first, and the task links to them.
- **Pictures and files to Library** go at once too, by the three file routes, in the parts `file.start` asks for. Anything over 20 MB, or that the extension runs out of time for, waits for the app, whole.
- **Text and links to Library** become a sealed note, and only the page can seal. They wait on the phone and the page keeps them the next time InFlite opens. The sheet says so: “Saved on this iPhone. It’ll be in Library when you next open InFlite.”
- Everything goes to the person’s own space.
- With no connection it waits, and goes when the app next opens or wakes. It says so.
- **What InFlite won’t take** (no room left, a file the phone can’t read any more) is kept and not sent again by itself. The app says which it was and why, with Try again and Remove (`App/RefusedShares.swift`), and tries it once more each time it’s opened afresh. “This iPhone” in Settings counts them apart from those waiting.
- Not signed in: “Sign in to InFlite first.” Nothing is kept.
- **A FIT, GPX or TCX of something they’ve done** goes to **Fitness**, which is offered first when every file shared is one, each at most 25 MB. Its first bytes say what it is (`Training.of`). It waits on the phone, and the page takes it when InFlite next opens (`files.take`) and hands it on as it does any ride, since only the page knows what’s there already. The pass can’t write training, so nothing here sends it. A route goes to Library, and the sheet says it can be kept as a route from there.

One shared thing is one folder in the App Group, `shares/<uuid>/`, with `shared.json` and its files. Its id is a UUID, and all else follows from it, so that trying again never makes two: the item’s id is `itm_<uuid without dashes>`; the keys are `<uuid>:task`, `<uuid>:f0:start`, `<uuid>:f0:p1`, `<uuid>:f0:finish`. Files are protected until the phone’s first unlocked after starting.

The page keeps a `ToSeal` as Add does a new note (sealed when this device can, unsealed only where Add would be): `items.make` with id `itm_<id without dashes>`, then `shares.done` once it’s safely in the page’s own store.

### Recording

Fitness’s recorder is a screen of the page’s, and works in any browser with the screen on. In the app (`can.ride`) the page only draws it and the app records, so it goes on with the phone locked in a pocket. The app’s own page keeps the screen on while there’s a route or a session to follow, or it’s been locked by its own button; otherwise it goes off as the phone’s set to.

- **Kept first.** A ride is two files in the app’s own Application Support, `Rides/<id>.rows` and `Rides/<id>.json`, protected until the phone’s first unlocked and left out of backups. Each reading is written as it comes, and pushed to the disk every five, at every mark, and at once with a battery under a tenth. Whatever can’t be written is held and tried again (`unkept`). The app deletes nothing until `ride.done`, or `out`.
- **What it comes to** is worked out from those readings by the page’s own rules (`gpsStep`), so live, read back, and in the page are the same. `Fixtures/ride.json` holds both ends to it. A run faster than 12 metres a second, or a walk faster than 4, is a mistake of the satellites’. Climbing counts from 3 metres by the barometer and 10 without, and never between the two. When a mark and a reading are at the same millisecond, `start` and `resume` come before it and the rest after.
- **Where it is.** Best accuracy, never paused by iOS, with the blue mark that says location’s in use. Less exact while they’re paused, but not off: iOS would put the app to sleep, and nobody could carry on from the lock screen. After three hours paused all of it is let go of, location, sensors and barometer: the ride stays paused just as it is, the lock screen says to open InFlite, the page says that they’re off (`rests`), and one notification says so too where they have InFlite’s on. Carrying on turns it all back on. It’s never finished or thrown away by itself. The barometer says how far up or down, from the height the satellites first gave.
- **No signal** for twelve seconds is a `gap`: time goes on, sensors go on being kept, and nothing joins the two sides of it.
- **If iOS stops the app**, or the battery goes, the ride is found the next time the app’s started, cut off where its readings end (`cut`). While it records, the app holds what has iOS start it again by itself (`CLServiceSession`, `CLBackgroundActivitySession` and `liveUpdates`), and listens again before anything that waits. Started by iOS within ten minutes, or opened within one, the ride carries on by itself; the gap stays a gap, and the page says how long that one was (`missed`), until they’ve read it. Otherwise they choose: carry on or finish. One that was paused by hand stays paused.
- **How often that happens** is kept on the phone, the last ten, with how long and no word of where (`RideCuts`).
- **The lock screen** is a Live Activity: time (which counts by itself), distance, one more, the part of a workout that’s on, and Pause. Carry on and Finish show once it’s paused, so that it’s never finished by one touch in a pocket, and a late one after they’ve carried on does nothing. If nothing’s been heard for two and a half minutes it says that recording stopped. iOS ends one after eight hours; the ride goes on, and it’s shown again when the app is next opened.
- **Aloud** the app says what the page gave it words for, over whatever’s playing, which is quieter meanwhile. The page doesn’t speak as well.
- **Following a route**: the page’s own rules, in `RideFollow`, held to `Fixtures/follow.json`. Only leaving it and coming back are said: turns are the page’s.
- **Sensors**: heart rate, power and cadence, chosen once and joined whenever a ride begins. Only ever listened to. A reading more than five seconds old isn’t used. They’re kept by whose they are, so nobody sees or rides with someone else’s, and signing out on purpose forgets them. A run or a walk indoors is recorded by the page and not the app, and so is a ride where `can.inside` isn’t said: it asks `near` each second for what they say (`parts/ride/app-sensors.ts`).

### A ride indoors

The same recorder with no place in it (`ride.start` with `inside`), and one thing more that decides what a trainer’s told. `InsideRide.isOn` (`Native/Sums/InsideSums.swift`) turns the whole of it off: the page then isn’t told of it (`can.inside`) and asks for nothing new.

- **No location.** None’s asked for and none’s used: none of what keeps a ride outdoors going (`CLServiceSession` and the rest) is made, and there’s no blue mark. Time goes on without a place, there’s never a `gap`, and a row is kept each second there’s a sensor and each five with none.
- **It goes on with the phone locked** for as long as something’s joined by Bluetooth. iOS promises no timer then, so each reading moves the ride on too. With only the clock the phone has to stay open, and the page says so.
- **The trainer’s held to the middle of what the part asks**, or along its slope where it goes up or down, times what − and + have made it. `InsideBrain` has every rule of it. **Nothing’s held unless their legs are turning, and that’s been heard.** Five seconds without and the ride’s paused by itself (`waits`), and carried on when they pedal. One they paused themselves only carries on by being pressed. Slower than 35 turns a minute for three seconds and the trainer’s let go of until they’re over 50, as one that holds watts gets heavier the slower they turn.
- **It comes on slowly**: 10 watts a second from what they’re giving, the first time and after each time it’s been let go of, and 30 after that. Less is at once.
- **Whose it is.** Astra’s or the ride’s, never both (`Trainer.Owner`). While a ride has it, the page’s own `aim`, `use` and `forget` are `busy`, and leaving the page, locking the phone and a page that iOS has put away do nothing to it. It’s made loose as it’s joined, and let go of on a pause, at the end, after the last part, signed out, and when it’s lost.
- **Something else has it, or it was stopped by hand**: `taken`, and it’s only taken again when they press for it. Gone quiet: looked for again, twice, and the ride goes on with whatever else there is. Past that it isn’t trusted to hold anything, but it’s still asked each second to let go until it says that it has. Finished with while it’s out of reach, it’s tried for a minute more.
- **Left for somebody else**: after ten minutes paused it’s let go of and left, and the page’s asking doesn’t join it again until they carry on. Nor is it kept for a ride outdoors, or once the page before a start has stopped asking for it.
- **A power meter of theirs wins** over what the trainer says of their watts and turns, in the figures and in what’s kept.
- **The lock screen and the camera’s surround** say the part, how long it has left, the watts and heart, and the session as blocks (`InsideLock.swift`). What’s said at the start and as it goes may only be 4 KB between them, so a session’s forty blocks at the most (`InsideBit.few`) and its words are cut. With only the clock nobody’s awake to change any of it, so it’s only the time, which counts by itself.
- **If iOS ends the app** it’s asked to start it again for a sensor or a trainer that’s still sending (`inflite.sensors`, `inflite.trainer`), and a trainer nobody’s riding is made loose and left. It isn’t promised: one swiped away by hand isn’t started again. So as the app’s ended the trainer’s told to let go with no wait for an answer, and that it was holding something is kept (`trainer.left`) until it’s said that it isn’t: the next time the app’s opened it’s joined, made loose and left, whatever becomes of the ride.
- **Nobody’s asked where they are.** A session opened with no `indoor=1` may still be one for indoors, so the page before a start doesn’t look for them, or let them start, until it knows (or has waited four seconds, as with no connection it may never); and the web’s page under the app’s leaves that to the app’s.

### An indoor trainer, and a TV

- **The trainer** is one that speaks the Bluetooth standard for them (FTMS). `Native/Trainer/Trainer.swift` finds it, listens, and tells it a power or a slope, only while a ride’s on in Astra or one’s being recorded indoors (above), and only within what the trainer says it can do. In Astra, its own rules decide what it’s told. `near` is for the page a ride indoors starts from, each second it’s open: it answers at once, joins the last one of theirs, and never brings up iOS’s question.
- **Astra’s is let go of** when the ride ends, and when Astra’s left, the page goes, they sign out or the app closes: nobody’s left pedalling against a hill that isn’t there.
- **The TV**: over AirPlay or a cable, the page itself moves to the other screen and the phone keeps the ride’s controls. When the TV goes, or the page does, it comes back to the phone. Nothing’s recorded or sent anywhere else.

### Apple’s model

Ask uses it unless it’s been turned off in “On this device”, and in place of any model that’s downloaded: where a phone can have Apple’s, no other is offered. The page shows it only when `can.model` isn’t `cannot`. `off` says to turn on Apple Intelligence in iOS Settings; `getting` says the iPhone is still fetching it.

The app only passes words to and fro (`model.run`, `model.stop`). What’s asked is the page’s business, so it can get better without a new version of the app:

- **Hearing.** Ask’s own rules come first. What they aren’t sure of, the model puts another way, in one line, and the rules read that. A name, number or thing nobody mentioned means it isn’t used. Ask says what it heard.
- **Talking.** It’s given the next week, the weather, their training and the last few things said. A time, day, name or number that isn’t there, or a claim to have done something, means it’s asked once more, and then not shown. A change is only ever a plan that waits for a yes, and only of something they spoke of.
- **Reading.** One note or email they named, summed up from what it says. A sentence with a number or name that isn’t in it is left out (a name that starts a sentence can’t be told from any other word).
- **Writing.** A message they’ve asked for is put as they’d write it. Their own words stay if it would say more, or less.
- **Finding**, as before: a sentence from what a search found, through Hive’s own check (`checkedInsight`).

Whenever it can’t answer, Ask does what it does without one. Nothing in InFlite ever needs it.

### Ask’s mind

`Mind.swift` runs the same model with look-ups. It knows nothing of what any of it’s about: the look-ups, the shape and the instructions are the page’s, and so is checking what it says (`app/src/screens/ask/mind`). Everything happens on the phone. There’s no Private Cloud Compute and no other service.

- **A look-up.** The model asks for one, the page gets `look`, finds it and answers with `mind.found`. Several can be asked for at once. Each has 25 seconds, and then the model’s told it couldn’t be looked up. The same thing asked twice in one run isn’t sent again, and there are twelve at most.
- **One at a time.** A newer `mind.run` stops the older, and `model.run` and `make.pick` too, which are `busy` while it’s going. The one exception is a run with no `looks` that comes while another’s waiting for a look-up: that’s something being written for that look-up, so it’s done inside it, and the look-up’s own 25 seconds stand still meanwhile.
- **A shape.** With `shape` the answer’s JSON in those fields, in that order, and is only given whole. A field with `may` that was left out isn’t there.
- **As it’s written.** With `live`, `wrote` has all of it so far. With a shape that’s always JSON that can be read, of what’s certain: words come as they’re written, but a number, a yes or a choice only once something’s come after it, as `6` may be about to be `62`. A thing in a list isn’t there until it has something in it. So nothing that’s been shown is taken back, only added to.
- **How it chooses its words.** The likeliest each time, so the same question has the same answer. `loose` is freer, for writing something new.
- **A picture** goes to the model where it can see one (iOS 27, on the phones whose model does). Anywhere else the words that were read from it, which the page puts in `text`, are all there is. It’s the same where it won’t take the picture: too long with it, or it won’t look at what’s in it. It’s asked again without, and what it had looked up by then isn’t looked up twice.
- **`can.mind`** is the model on this phone. `large` is iOS 27’s advanced one; anything else is `small`. `room` is in tokens, for the instructions, the look-ups, what they found, the question and the answer together, and is 4,096 where iOS doesn’t say.
- **`can.marks`** is the chats’ own: a message there can be held, reacted to and answered in the app’s box, so the page tells it of each (`marks`, `re`, `over` and `can` on a message, `hold` beside them: `Native/NATIVE.md`, under A chat). `TalkHold.isOn` is its switch.
- **`can.purse`** is Money’s own: a colour, a cost and the year can be gone into there, and Files says how much room they take, so the page tells it of each (`more` and `space`: `Native/NATIVE.md`, under Library’s seven). `ShelfPurse.isOn` is its switch.
- **Woken early.** As a page under `/ask` opens, and as the orb’s touched, the model’s fetched with the last run’s instructions and look-ups, so it’s quickest when those stay the same from one question to the next. Before there’s been one, `mind.ready` says what most will be told and given.
- **One conversation.** With `talk` the app keeps the session after it answers (`held`). The next question goes on in it (`on`) where the page says `more`, it’s the same conversation, and it’s told and given exactly the same: what’s been looked up needn’t be read again. The page is the one that says whether it still holds: the same day, nothing changed, nothing about their body in it, and room left (`going-on.ts`). If the app hasn’t got it any more, or it turns out too long, it begins afresh with `text`, which says what was said. Only one is kept, for ten minutes at most, and it goes with the page and on signing out.

### Locked with Face ID

Money, Mail and Chats, each with its own switch in Settings, and off until somebody turns it on. It’s this iPhone’s, and nothing of it goes to InFlite. There are two doors, and each holds by itself:

- **The page** takes what’s shut out of everything it reads, for every page at once (`app/src/native/locks.ts`, by the one hook in `packages/client/src/sift.ts`): a bill isn’t in Today, a letter isn’t in search, a chat isn’t in People. What’s on disk, what’s waiting to be sent and what arrives are left whole, so an email half written is there when it’s opened again. A sheet that’s open as something’s shut, and has it in, is covered where it stands, over whatever page it is (`app/src/native/locks-over.tsx`): it’s as it was left once that’s open, and can be closed without. Ask says that something’s locked, or where it didn’t look, by what’s asked and not by what it found (`screens/ask/mind/locked.ts`).
- **The app** (`App/Locks.swift`) draws nothing of a path that’s shut but `LockFace`, and nothing at all that the page says until it has said `locks.known` for the last turn in which something shut: a paper made a moment before may have it in. Those that come sooner are let go of with null, and not refused, or the page would show itself instead. Until then there’s the lake over the web view.

In doubt, it’s shut: the keychain can’t be read, the page hasn’t said. What’s kept is `LockSet` in the keychain (`Vault`, `lock`), and it goes when they sign out or somebody else signs in. Everything that’s on is shut as the app starts. What’s opened stays open while they’re in the app, and for as long after as they’ve said (`LockRule.away`). Which paths are whose is in `LockArea.of` and in `areasOf`, both tested on `Fixtures/lock-paths.json`.

A page from before this (its `hello` has no `locks`) can’t be believed, so with anything on, the whole app is under one cover that opens all three. With any of it open, or a sheet over a page, a shield goes over everything as they leave (`LockShield`, in `Native/Frame/LockFace.swift`), which is what the app switcher has its picture of. It isn’t put up for the phone’s own question, but for going home from that it is. Where a sheet’s open over a page that’s been shut, it stays as the cover of both, so that what was being written isn’t lost; its way back puts the sheet away and goes to Today, with no face asked for.

`-IFLocks money,chats` in a Debug build has those on and shut with nothing kept, `-IFFace yes`, `no`, `cancel` or `code` (there’s no passcode) is what comes of asking, and `-IFAgain now` is when they shut again. What only a phone can show: the app switcher’s picture with Money open, straight after Face ID, and on swiping home while it’s asking; a passkey after the shield’s been up; five wrong faces; Control Centre pulled down.

### Talking to it

`Hearing.swift`: they hold the orb, talk and let go. `can.hears` says whether this phone can.

- **Only on the phone.** From iOS 26 it’s Apple’s `SpeechAnalyzer`, which has no other way. Before that, or for a language it hasn’t got, it’s `SFSpeechRecognizer` told to stay on the phone, and not at all where it can’t. The sound’s never kept.
- **Their language**, or else British English. iOS fetches what it needs the first time Ask’s opened.
- **What it’s told to listen for** is the names of their people, routes and trips, as `finds.keep` gave them: in memory only, and gone when they sign out. The better of iOS 26’s two ways takes no notice of that, so what it heard is looked at once it won’t change (`HearSums.chosen`, `mended`): another way it may have been heard that has one of their names, and then a name that’s nearly one of theirs, put as it’s spelt in InFlite. An ordinary word never is, nor what could be either of two.
- **The microphone** is on only while they hold it. Music stops for it and goes on after. A call, another app or a locked phone stops it, and nothing’s asked. Two minutes at most.
- **`asked`** goes to the page once they’ve let go, with everything they said, 2,000 characters at most. If the page was loading again meanwhile it waits for it, a minute at most, and then they’re told. Nothing heard is nothing sent, and they’re told so. Words can be seconds behind, so letting go always waits for them, four seconds at most; only sliding away, pressing elsewhere or the phone taking the finger forgets them.
- **A ride that’s being recorded** says its kilometres aloud, and holds them until they’ve finished talking (`RideHeld`).

### Showing it something

`Eye.swift`: the camera, or one from their photos, which iOS lets them choose without InFlite seeing the rest.

- **The page is found** as it’s held (Vision, ten times a second) and marked at its corners. The picture’s straightened to it, or cut to what was on the screen if there wasn’t one, and is 1,600 pixels at the longest.
- **The words** on it are read in the order somebody would: a column and then the next, but a price beside what it’s for. From iOS 26 (`RecognizeDocumentsRequest`) a table has a row to a line with bars between, a list has one thing to a line, and what a square code says comes last. It’s only ever shown: nothing’s opened.
- **It’s held in memory only**, the last twelve, under the key the page is given (`eye:…`), and the app’s own pages can draw it by that key. Nothing’s written to the phone or sent anywhere, and all of them go on signing out.

### Notifications

Web notifications don’t work in an app’s web view, so without this the app would do less than the Home Screen does. The existing `push.on` is used as it is:

- The app asks iOS for permission and an address, and makes a P-256 key and a 16-byte secret of its own.
- The page calls `push.on` with `{ endpoint: "https://api.push.apple.com/3/device/<token>", keys, device: "iPhone, InFlite app" }` (`api.sandbox.push.apple.com` for a Debug build). It ends with the session, as any device’s does.
- For those two hosts the live service signs with the owner’s Apple key instead of its own, and sends `{ "aps": { "alert": { "title": "InFlite", "body": "Something new for you" }, "sound": "default", "mutable-content": 1 }, "box": "<base64url>" }`. `box` is what a browser would have been sent, locked the same way (RFC 8291, `aes128gcm`).
- `InFliteNotices` opens the box: `{ title, body?, url?, tag?, chat?, place?, k? }`, `k` being which sort it is. If it can’t, the general words stay. A to-do that’s due and when to leave come through a Focus (`timeSensitive`).
- **Who it’s from.** With `notices.show` as `none`, a chat’s says “InFlite” and that there’s something new, as the web’s does (`NoticeShow`). The choice is in the keychain with the notices’ keys, so it outlasts the pass and goes at sign-out.
- **While it’s locked** (`NoticeHush`): with Money, Mail or Chats behind Face ID, open or not, one about it says “InFlite” and that there’s something new there, with no buttons, and the morning’s says only that the day is ready while Money is. Pressing it still opens the right page, at its cover. `k` says what it’s about; one without it, from an older service, says only that there’s something new. What’s said of their account is never hushed.
- **What’s over goes** as the app comes to the front and is left: a to-do that’s been done, and what’s been said of a plan that’s gone, moved or past (`NoticesRead`). Anything the day can’t be sure of stays.
- **Buttons.** `InFliteNotices` says which a notification has, from its `url` and `tag` (`NoticeKind`), so Apple isn’t told what it’s about. What changes something needs the phone unlocked.

| What it’s about | Its buttons | How |
| --- | --- | --- |
| A to-do that’s due | Done, In an hour, Tomorrow | With the pass, as a widget’s tick; “In an hour” is this phone’s own, and all there is without a pass. It isn’t said again if it’s been done by then, as far as the app knew when it was last open. If it didn’t go, the notification comes back and says so |
| When to leave | Directions, In 5 minutes | Directions opens Maps, when the note says where (`place`); without that the button’s See it, which opens the plan. In 5 minutes is this phone’s own |
| A chat | Reply, Mark as read | Only the page has the keys to chat. So Reply opens the chat with the cursor in its box (`?write=1`), and nothing’s ever sent from the notification. Read waits for the page (`acts.take`) |
| Someone who asks to chat | Yes, Not now | The page’s, signed in as it is. Yes opens the app |
| A weather warning | See it | Opens it |

- An invitation made in a chat is sealed with the rest of it, so no notification can say that it’s one: it’s answered in the chat.
- `push.key` also answers `apple: true` when the service can do this. Without it, the page says notifications in the app aren’t set up yet.

## 8. Swift between the parts

```swift
// Kit/Settings.swift
enum Settings {
  static let host: String          // "inflite.ai"
  static let site: URL             // https://inflite.ai
  static let scheme: String
  static let group: String
  static let appBundle: String
  static let apnsHost: String      // api.push.apple.com or api.sandbox.push.apple.com
  static let staging: Bool
  static let version: String
  static let build: String
}

// Kit/Vault.swift
enum VaultName: String, CaseIterable { case pass, health, notices, show, lock }
protocol Vault {
  func read(_ name: VaultName) -> Data?
  @discardableResult func write(_ name: VaultName, _ data: Data) -> Bool
  func remove(_ name: VaultName)
}
struct Keychain: Vault { init() }          // kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
final class MemoryVault: Vault { init() }

// Kit/Pass.swift
struct Pass: Codable, Equatable { let account: String; let id: String; let token: String; let expires: Date }
struct HealthKey: Codable, Equatable { let account: String; let key: String }
struct NoticeKeys: Codable, Equatable { let privateKey: Data; let publicKey: Data; let auth: Data }  // raw 32, x963 65, 16
extension Vault {
  var pass: Pass? { get }
  var healthKey: HealthKey? { get }
  var noticeKeys: NoticeKeys? { get }
  @discardableResult func keep(_ pass: Pass) -> Bool
  @discardableResult func keep(_ key: HealthKey) -> Bool
  @discardableResult func keep(_ keys: NoticeKeys) -> Bool
}

// Kit/Api.swift
enum ApiFault: Error, Equatable {
  case noPass                             // nothing held
  case signedOut                          // 401: Here.passEnded() has already run
  case offline
  case later(seconds: Int)                // 429, 5xx, or being done already
  case refused(status: Int, code: String, message: String)
  case moved(to: Int)                     // 409: changed since, and its version now
}
struct Api {
  init(vault: Vault = Keychain(), shelf: Shelf = Shelf(), session: URLSession = Api.quiet, site: URL = Settings.site)
  static let quiet: URLSession            // ephemeral, no cookies, no cache, no redirects to another host
  func get<Out: Decodable>(_ path: String, _ query: [String: String] = [:], as: Out.Type) async throws -> Out
  func post<In: Encodable, Out: Decodable>(_ path: String, _ body: In, key: String, as: Out.Type) async throws -> Out
  func put<Out: Decodable>(_ path: String, bytes: Data, key: String, as: Out.Type) async throws -> Out
  /// To a connection, with its own key and not the pass. A 401 is .refused(401, …): the caller forgets the key.
  func give<In: Encodable>(_ body: In, to connection: String, key: String) async throws
}
extension JSONDecoder { static let inflite: JSONDecoder }   // dates with or without fractions of a second
extension JSONEncoder { static let inflite: JSONEncoder }

// Kit/Shelf.swift
struct Kept<Value: Codable>: Codable { let value: Value; let at: Date; let account: String }
struct Shelf {
  init(folder: URL? = nil)                // nil: the App Group’s
  var folder: URL? { get }                // nil when there’s no App Group (an unsigned build)
  func read<V: Codable>(_ name: String, as: V.Type) -> Kept<V>?
  /// Kept only if that account’s pass is still held.
  func keep<V: Codable>(_ value: V, as name: String, account: String, vault: Vault)
  func clear()                            // everything, shares too
}

// Kit/AppLink.swift
enum AppLink {
  static func url(_ path: String) -> URL          // inflite://open/item/itm_1, for widgets
  static func page(for url: URL) -> URL?          // https://<site>/item/itm_1, or nil if it isn’t InFlite’s to open
  static func path(_ s: String) -> String?        // "/item/itm_1" if it’s a page of ours
}

// Kit/Here.swift
enum Here {
  static func firstOpening(vault: Vault = Keychain())   // clears what an earlier install left
  static func signIn(_ pass: Pass, vault: Vault = Keychain(), shelf: Shelf = Shelf())  // another account’s things go first
  static func signOut(vault: Vault = Keychain(), shelf: Shelf = Shelf())
  static func passEnded(vault: Vault = Keychain(), shelf: Shelf = Shelf())   // all but notifications
  /// Who the page says is signed in, or nil. Anyone else’s things go.
  static func match(_ account: String?, vault: Vault = Keychain(), shelf: Shelf = Shelf(), notes: UserDefaults = .standard)
  static let changed: Notification.Name           // posted in this process after any of these
}

// Kit/Look.swift (written by tools/ios-look.mjs)
enum Look {
  static let ground, surface, sunk, ink, mut, line, navy, onNavy, lime, onLime, link, rain, bad, warn: Color
  static let space1, space2, space3, space4, space5, space6, space7: CGFloat   // 4 8 12 16 20 28 40
  static let corner: CGFloat; static let tap: CGFloat
  static func text(_ size: Int) -> Font           // 1…7, following the phone’s text size
}

// Health/HealthHands.swift (B; A calls it)
enum HealthFault: Error { case notHere, noPass, failed }
@MainActor final class HealthHands {
  static let shared: HealthHands
  var isHere: Bool { get }
  var isOn: Bool { get }
  func begin()                            // at every launch, before it’s finished: observers, if on
  func ask() async throws
  func turnOn(key: String) async throws   // keeps the key, sends 30 days in the background
  func turnOff()
  func sendNow() async throws -> Int      // days sent
}

// Health/HealthDays.swift (B)
struct HealthWorkout: Encodable, Equatable {
  struct Distance: Encodable, Equatable { let qty: Double; let units: String }   // "m"
  let name: String; let start: String; let end: String; let distance: Distance?; let heart: Double?
}
struct HealthDay: Encodable, Equatable { let day: String; let sleep: String?; let rhr: Double?; let hrv: Double?; let workouts: [HealthWorkout] }
enum HealthDays {
  static func asleep(_ parts: [DateInterval]) -> TimeInterval       // overlaps once
  static func night(endingAt: Date, calendar: Calendar) -> String   // "2026-12-21"
}

// Sharing/Shared.swift (B; A calls the three marked)
struct SharedThing: Codable, Identifiable { let id: UUID; let account: String; let at: Date; /* … */ }
enum Sharing {
  static func waiting(shelf: Shelf = Shelf()) -> Int                // A: hello.waiting
  static func refused(shelf: Shelf = Shelf()) -> Int                // A: hello.refused
  static func toSeal(shelf: Shelf = Shelf()) -> [ToSeal]            // A: shares.take
  static func sealed(_ ids: [UUID], shelf: Shelf = Shelf())         // A: shares.done
  static func sendWaiting(again: Bool = false, api: Api = Api(), shelf: Shelf = Shelf()) async -> [SharedThing]   // A: on opening and on waking. Those it’s just been refused
}
struct ToSeal: Codable, Equatable { let id: UUID; let at: Date; let title: String; let text: String?; let link: String? }

// Notices/OpenNotice.swift (B)
struct Notice: Codable, Equatable { let title: String; let body: String?; let url: String?; let tag: String? }
enum OpenNotice { static func open(_ box: Data, keys: NoticeKeys) throws -> Notice }

// App/RideRecorder.swift (A)
@MainActor final class RideRecorder {
  static let shared: RideRecorder
  var who: String?                        // whoever the page last said is signed in: the bridge sets it
  func begin()                            // at every launch, before it’s finished: a button may be what woke it
  func front()                            // the app has come to the front
  func settle()                           // it’s leaving, or being ended: everything to the disk
  func forget(_ account: String)          // signed out on purpose
}

// App/BridgeWords.swift (A)
enum BridgeCode: String, Error { case refused, unknown, wrong, off, blocked, busy, stopped, failed }
enum PageAsk: Equatable { /* one case for each `do` */ static func read(_ body: Any) throws -> PageAsk }   // throws BridgeCode
struct HelloAnswer: Codable, Equatable { /* as Hello above */ }
enum BridgeOrigin { static func allows(mainFrame: Bool, scheme: String, host: String, port: Int, site: String) -> Bool }
```

`ToSeal.id` goes to the page as lower-case text. Dates cross the bridge as ISO 8601 in UTC. After a widget-worthy change, A calls `WidgetCenter.shared.reloadAllTimelines()`: `Here` and `Sharing.sendWaiting` do so themselves.

Who calls whom at launch: `InFliteApp`’s delegate runs `Here.firstOpening()`, then `HealthHands.shared.begin()` and `RideRecorder.shared.begin()`, then shows the page. On `Here.changed` with no pass it calls `HealthHands.shared.turnOff()`, takes away delivered notifications and downloaded files, and tells the page `state`. With no keys for notifications it stops them. On coming to the front it runs `Sharing.sendWaiting()`, then sends `shares` if there’s anything for the page to take.

## 9. What changes in the services

Three additions. Nothing that works today changes.

1. **identity.** `token.make` takes `here?: boolean`. Migration `0005_token_session.sql`: `ALTER TABLE tokens ADD COLUMN session TEXT REFERENCES sessions (id) ON DELETE CASCADE`, and an index on it. A token whose session is over is refused, even before the session’s row is cleared away.
2. **live.** `push.key` answers `apple?: boolean`, and Apple’s two hosts are sent to as in section 7.
3. **web.** The association file on `inflite.ai`, and `APPLE_APP` named in both environments.

Health, sharing and the widgets need nothing new.

## 10. The page’s own part

`main.tsx` loads `native.ts` only when the bridge is there, so other browsers never fetch it and the first load grows by a line. Anything the page asks goes through `ask()`, and anything the app can’t do falls back to what the page does today. In the app the page doesn’t suggest adding InFlite to the Home Screen.

## 11. Looks

The share sheet uses `Look` and nothing else: no colour, size or space written by hand. Widgets use its text sizes and spaces, with the lake’s own colours over it. Text follows the phone’s size setting. Weather uses SF Symbols, one for each `sky`. Everything that can be tapped is at least 44 points and says what it is to VoiceOver. Light and dark both.

## 12. Not in this app

iPad, Mac and Watch layouts; writing to Health; sharing into a shared space, a folder or a conversation; sending a chat message from a notification; Siri and Shortcuts; any sensor but a trainer being told what to do; recording that begins with the app closed; background refresh of the page; and pages of the app’s own for anything not named in `Native/NATIVE.md`.

## 13. Making it

```
brew install xcodegen
cd gen2/ios
cp Config/Team.example.xcconfig Config/Team.xcconfig   # then fill in the team id
xcodegen generate
open InFlite.xcodeproj
```

The automatic checks make it for the simulator with `CODE_SIGNING_ALLOWED=NO`, and open it on an iPhone with one screen (a picture of the one that folds has to be told which). There, the keychain and the App Group aren’t available, so tests use `MemoryVault` and a temporary folder, and the app must open and show the page or its offline screen without them.

Needs a real, signed iPhone to be sure of: passkeys, sealed notes, Health, the shared keychain, notifications, the share sheet’s memory, Apple’s model, and recording: with the phone locked, through a tunnel, with a strap and a power meter, over music, and after iOS has stopped the app.
