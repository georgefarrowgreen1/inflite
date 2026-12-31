# Where Astra’s engine is from

The first generation’s Astra, brought over whole by `tools/bring-astra.mjs` from its commit `52eb42298449`. This file is written by it too. Everything in `engine/` has the name it had there, and nothing in it has been changed but what’s said here: each change is a patch in `patches/`, so that a newer engine can be brought over while there’s still one there. To change something in `engine/`, change it, then run `node tools/bring-astra.mjs --keep`. To change how it looks, change `css/bridge.css`.

| Here | From | Its last change there | What was changed |
| --- | --- | --- | --- |
| `rules/identity.js` | `fitness/astra-identity.js` | `41da251c` | Nothing. |
| `rules/race-rules.js` | `fitness/astra-race-rules.js` | `9fa942a8` | Nothing. |
| `rules/courses.js` | `functions/_fit-social.js` | `3d7fe74b` | Only `cafeRoads`, `summitRoads`, `summitPrefix`, `validRegroup`, `astraCourses`, `lakeGates`. Each name is given to others, as it was only the server’s own. Nothing else. |
| `rules/road.js` | `functions/_astra-road.js` | `0f4592ef` | Only `maxRoadBytes`, `valid`. Each name is given to others, as it was only the server’s own. Nothing else. |
| `engine/alpine.js` | `fitness/alpine.js` | `a99ab4a2` | Without `styles`. Everything from outside comes by `net`: presence, times, races, voice, the second screen and the weather. A route of theirs is picked from a list. The garage keeps itself: only what’s changed is written, over what was there, and nothing is written over a garage or a career that couldn’t be read. A new device starts with the garage’s display and favourites. Sharing with a phone is on from the start, and doesn’t stop a quick start. An event or a friend to watch can be opened at once. No accounts of its own, and no dialogs for a phone or for handing a route over: those are pages. InFlite 2’s words. The host says how warm the phone is, and hears what size the picture is. |
| `engine/alpine-course.js` | `fitness/alpine-course.js` | `4a41d413` | Says InFlite, where it said Fitness. |
| `engine/alpine-desktop.js` | `fitness/alpine-desktop.js` | `287ddb94` | Nothing. |
| `engine/alpine-land.js` | `fitness/alpine-land.js` | `6ca0762c` | Nothing. |
| `engine/alpine-light.js` | `fitness/alpine-light.js` | `0c2f7975` | Nothing. |
| `engine/alpine-mesh.js` | `fitness/alpine-mesh.js` | `57f33593` | Nothing. |
| `engine/alpine-post.js` | `fitness/alpine-post.js` | `0c2f7975` | Nothing. |
| `engine/alpine-rider.js` | `fitness/alpine-rider.js` | `6ca0762c` | Nothing. |
| `engine/alpine-scene.js` | `fitness/alpine-scene.js` | `97b973b7` | Its worker is found at the address the host gives (`files.js`). It eases off as the phone warms or saves power (`st.heat`), and says what size it’s drawn at. |
| `engine/alpine-scenery.js` | `fitness/alpine-scenery.js` | `6ca0762c` | Nothing. |
| `engine/alpine-wgsl.js` | `fitness/alpine-wgsl.js` | `ccd741b4` | Nothing. |
| `engine/astra-club.js` | `fitness/astra-club.js` | `abf84365` | Without `teamName`, `num`, `astraAPI`, `rideTransport`, `eventBrowser`, `shareScreen`, `defaultTiles`, `defaultBar`, `tileTypes`, `phonePreferences`, `metricIcons`, `companionStandby`, `openCompanion`, `openPhone`, `canLockAlerts`, `lockAlerts`, `handoffStyles`, `openHandoff`. A ride’s socket is handed to it; it no longer works out where one is. The best times are only read: sharing one is on the times page. The second screen’s own parts can be had by name (`phone.js`). |
| `engine/astra-continent.js` | `fitness/astra-continent.js` | `62fc5661` | Nothing. |
| `engine/astra-contract.js` | `fitness/astra-contract.js` | `7c95fc1a` | Nothing. |
| `engine/astra-deck.js` | `fitness/astra-deck.js` | `75f8963d` | Events are found and joined on a page of their own, so they aren’t a part of the deck. The line of speed is blue, so that it’s seen on white too. |
| `engine/astra-earth.js` | `fitness/astra-earth.js` | `19fc1fba` | Nothing. |
| `engine/astra-earth-data.js` | `fitness/astra-earth-data.js` | `19fc1fba` | Nothing. |
| `engine/astra-expeditions.js` | `fitness/astra-expeditions.js` | `67f676e2` | Nothing. |
| `engine/astra-garage.js` | `fitness/astra-garage.js` | `cee74641` | Without `fitnessSetup`, `setupRequest`, `setupWords`, `sameSetup`, `cloudGarage`, `roadRequest`, `cloudRoad`. No copy to ask a server for: what’s in the host’s store is kept in step for it. A rider and bike that couldn’t be drawn at first are tried once more, a second later. |
| `engine/astra-journeys.js` | `fitness/astra-journeys.js` | `5fae6edc` | Nothing. |
| `engine/astra-peloton.js` | `fitness/astra-peloton.js` | `67f676e2` | Nothing. |
| `engine/astra-planner.js` | `fitness/astra-planner.js` | `cef05aa6` | Nothing. |
| `engine/astra-portrait.js` | `fitness/astra-portrait.js` | `1dc44381` | Nothing. |
| `engine/astra-racing.js` | `fitness/astra-racing.js` | `cee74641` | Without `captainPanel`, `championshipView`. Results only show. Ruling on a finish, captains, plans and championships are the events page’s. A relay’s teams are Blue and Orange, as they are on the page of the race. |
| `engine/astra-regulars.js` | `fitness/astra-regulars.js` | `67f676e2` | Nothing. |
| `engine/astra-return.js` | `fitness/astra-return.js` | `67f676e2` | Nothing. |
| `engine/astra-review.js` | `fitness/astra-review.js` | `787bf49d` | Nothing. |
| `engine/astra-ride-core.js` | `fitness/astra-ride-core.js` | `7c95fc1a` | Nothing. |
| `engine/astra-timing.js` | `fitness/astra-timing.js` | `e3e8b67a` | Nothing. |
| `engine/astra-tv.js` | `fitness/astra-tv.js` | `eba098f7` | Nothing. |
| `engine/astra-twin.js` | `fitness/astra-twin.js` | `19fc1fba` | Nothing. |
| `engine/ride-recorder.js` | `fitness/ride-recorder.js` | `66e67951` | Without `checkCompanion`, `recordWithLibrary`. Always Astra, for one person: no accounts or licences of its own, no other kinds of ride, and no server asked by name (the check before a ride asks the host’s `pair.ready`). A ride that’s open elsewhere is an error with a code. It says which phase it’s in, and can be opened at an event or to watch a friend. Suspended, nothing of it starts by itself, and a copy that failed is tried again. If it can’t open, nothing’s left of it. Its logo is in it. The host may do the pairing where there’s no Web Bluetooth, and say what it can join; and a paused ride can be carried on or finished from another screen. InFlite 2’s words. Both of those about the heat and the size go through it. |
| `engine/ride-hud.js` | `fitness/ride-hud.js` | `287ddb94` | The lime InFlite’s Ride button is, where it was mint. |
| `engine/routes-geometry.js` | `fitness/routes-geometry.js` | `e50d6d51` | Nothing. |
| `engine/reader.js` | `fitness/reader.js` | `7da6aa56` | Nothing. |
| `engine/roof/route-files.js` | `fitness/roof/route-files.js` | `8bf02cc9` | Its reader is found at the address the host gives (`files.js`). |
| `engine/ui.js` | `fitness/ui.js` | `82067c0c` | Only `h`, `svg`, `ICONS`, `icon`. |
| `engine/astra-identity.js` |  |  | Not here: `rules/` has it. |
| `engine/astra-race-rules.js` |  |  | Not here: `rules/` has it. |
| `engine/files.js` |  |  | New: what the host says its files’ addresses are. |
| `engine/logo.js` | `fitness/astra.svg` | `0d0d11cd` | Nothing. |
| `engine/fit.js` |  |  | Not here: `packages/fit` has it. |
| `engine/formats.js` |  |  | Not here: `packages/fit` has it. |
| `engine/load.js` |  |  | Not here: `packages/fit` has it. |
| `engine/rhythm.js` |  |  | Not here: `packages/fit` has it. |
| `engine/workouts.js` |  |  | Not here: `packages/fit` has it. |
| `css/astra.css` | `fitness/alpine.css`, `fitness/interface.css` | `a99ab4a2`, `287ddb94` | Only the rules for what the engine draws, and a change of view is only its own in a ride. How it differs here is `css/bridge.css`, which is ours. |
| `img/astra-coast.webp` | `fitness/astra-coast.webp` | `0403862e` | Nothing. |
| `img/astra-pass.webp` | `fitness/astra-pass.webp` | `045a0015` | Nothing. |

## Its tests

In `test/engine/`, from `.tools/tests/unit/`. Where they look for a file is all that’s changed in them. If one fails, it’s the engine that’s wrong.

`astra-adaptive8`, `astra-approach`, `astra-aprons`, `astra-audio`, `astra-audio8`, `astra-auto-gears`, `astra-bend-preview`, `astra-bike-frame`, `astra-bikes`, `astra-biomechanics`, `astra-climb`, `astra-climb-pacing`, `astra-club-map`, `astra-club-turnaround`, `astra-companion-lap`, `astra-companion-suggest`, `astra-controller-buttons`, `astra-descent-motion`, `astra-earth`, `astra-echelon`, `astra-encounter`, `astra-encounter-motion`, `astra-equipment10`, `astra-fork-group`, `astra-fork-weather`, `astra-gfx-core`, `astra-guardrail`, `astra-immersion`, `astra-instancing`, `astra-journeys10`, `astra-junctions`, `astra-land10`, `astra-limb-palette`, `astra-link`, `astra-living`, `astra-mac-metal`, `astra-mac-notifications`, `astra-map-relief`, `astra-markings`, `astra-motion8`, `astra-open-roads`, `astra-pack8`, `astra-pause-settle`, `astra-peloton`, `astra-peloton-audio`, `astra-physics8`, `astra-plan-fit`, `astra-plan-routes`, `astra-portrait`, `astra-prediction8`, `astra-race-screens`, `astra-regulars`, `astra-rejoin8`, `astra-render10`, `astra-return`, `astra-ride-core`, `astra-ride-dynamics`, `astra-ride-screen`, `astra-rider-frame`, `astra-road-arrows`, `astra-road-geometry`, `astra-road-riders`, `astra-route-choices`, `astra-saddle`, `astra-scree`, `astra-setup-layout`, `astra-steering`, `astra-tactics8`, `astra-terrain-control`, `astra-terrain8`, `astra-tile-stones`, `astra-tile-stream`, `astra-timing`, `astra-trainer`, `astra-trainer-compat`, `astra-trainer-feel`, `astra-trainer8`, `astra-tv10`, `astra-twin`, `astra-volcano`, `astra-volcano-audio`, `astra-volcano-navigation`, `astra-volcano-scenery`, `astra-volcano-terrain`, `astra-wayfinding`, `astra-weather`, `astra-wheel`, `astra-wheel8`, `astra-wind`, `fitness-bluetooth`, `fitness-recorder`, `ride-hud-roll`, `zwift-shifter`.

These came in part, the rest being about something that isn’t the engine’s now:

| Test | Left behind | What it’s about |
| --- | --- | --- |
| `astra-650` | “A fourth exit reaches Companion and live friends without exposing unknown edges to previous clients” | what a server passes on |
| `astra-analysis8` | “Only the rider's active group display can receive gap warnings or send a hand signal” | what a server passes to a phone |
| `astra-audit` | “An expired Companion command is never reported as received, and a new pause can replace it”; “Closing Companion during a late session open also closes the returned session”; “A rider change during outbox lookup cannot write an old ride or send it as the new rider” | a phone’s session, and the Mac’s waiting rides |
| `astra-community10` | “Continental shifts scale with density while imported routes keep a common server clock”; “Only matching continental routes see the same broadcast and fork through the live presence service” | the old server’s check and roster |
| `astra-companion-7` | “Close wheels are anonymous and ignore ghosts, other roads and riders coming the other way”; “Companion distinguishes laps from turnarounds in both directions without sending the route”; “Earth fork choices are bound to their public junction and expire when the recorder passes it”; “Companion relays only bounded environmental and virtual gear readings”; “Companion sends only the current climb gap and ramp and clears them past the crest” | what the old server passes to a phone |
| `astra-companion820` | “A full virtual world arrives as compact public markers, separate from friends, commands and accounts”; “Invalid markers cannot leak strings, private geometry or event positions” | what the old server passes to a phone |
| `astra-continent10` | “Every catalogue entry follows connected roads and fits the live imported-course protocol”; “Both choices at every continental hub steer through one shared point in either direction” | the old server’s own check of a position |
| `astra-contract` | “The Mac host's Swift contract is generated from the engine's” | the Mac app’s own copy |
| `astra-drafting` | “Companion forwards the rounded saving only to the current rider and clears it next frame” | what the old server passes to a phone |
| `astra-garage` | “Astra never broadcasts custom kit names, actual measurements or past efforts”; “Club meeting places are on the map, club-managed and expire with membership” | what the old server shows of a garage |
| `astra-live-clock` | “relative age is validated and never updates stored distance or enters a presence list” | what the old server checks |
| `astra-phone10` | “Companion gear changes expire on stale data, lost consent or manual shifts”; “A shift cannot outlive its queue deadline or retry when the trainer becomes available again” | what the old server passes to a phone |
| `astra-preferences` | “Only public road identifiers, visual settings and non-identifying sensor preferences enter the shared setup”; “Astra-only readiness measures the account cloud without using social or Companion endpoints”; “Private road backup preserves projected geometry and course identity without origin, labels or account leakage” | the garage kept on a server, and the account it was for |
| `astra-racing` | “Four events share one enrolment, club standings, qualifying order and revocable rulings”; “Clock interpolates close finishes and separates simulated rides even after reconnect”; “Course restrictions and tied points respect classifications and team scoring”; “Captaincy is scoped to the championship and plans stay within the appointed team”; “Series route checks agree with summit turnarounds and every Lake junction” | the old server’s events and rulings |
| `astra-ready8` | “Astra-only pre-ride checks do not report unavailable group services as connection faults”; “A Companion service check cannot publish, reveal telemetry, alter a command or inspect another account”; “Network check sends only the owner-scoped read-only operation and rejects stale replies” | the account Astra had alone, and a phone’s session |
| `astra-regroup` | “A regroup pin exists only for current riding friends, never spectators, private routes or lists” | the old server’s roster |
| `astra-ridden-map` | “only an explicitly marked indoor Astra ride with a valid outline retains the map flag”; “saved finish map keeps each ridden section, without adding a connecting road” | what the old server keeps |
| `astra-ride-alerts` | “the server takes an alert's words only, capped, and refuses anything else”; “pushed to the phone only while it's away, once each, at most one every 30 s, and words only” | pushing to a phone |
| `astra-signals8` | “Hand signals are short-lived social metadata and never steer the bike” | what the old server passes on |
| `astra-stream` | “relay membership comes from the signed ride roster, including removals and opt-out”; “only the exact socket upgrade reaches the object and it gets no account headers” | the old relay |
| `astra-wgsl` | “alpine-wgsl.js is generated from the current GLSL (else run node .tools/wgsl.mjs)” | the shaders’ generator, which is still there |
| `astra` | “Events isolate public, private, withdrawn and blocked riders”; “Relay handoff waits for the first leg and team results use second finisher”; “Only consented virtual times and distance splits are available to the chosen audience”; “Only opted-in, mutually approved active friends may exchange call setup”; “A relay reserves exactly two legs per team and reopens a vacated place”; “Relay riders joining on one clock tick score in handoff order”; “A private relay start follows the handoff even when the first rider is hidden” | the old server’s events |
| `astra61` | “Companion works without social membership, scopes data and commands to one authenticated ride”; “Reactions travel with current live friends and disappear on leaving”; “FIT outbox survives disconnection, checks duplicates byte for byte, serialises and observes sign-in” | the old server, and the Mac’s waiting rides |
| `astra62` | “Companion keeps only one interval ahead and never accepts private text or trainer commands”; “Companion expires turns after a junction, U-turn or loss of free steering”; “Astra confirms a turn immediately, but never confirms a turn the rider already passed” | what the old server passes to a phone |
| `fitness-alpine` | “Live positions require mutual approval and exclude private details, muted and blocked friends”; “Watching requires mutual approval, explicit broadcast, matching course and an active session” | who the old server lets see whom |

And these stayed: `astra-api`, `astra-cloud-client`, `astra-handoff`, `astra-presence-lapse`, `astra-return-companion`, `astra-road-api`, `astra-setup-api`, `astra-volcano-protocol`, `astra-world-feed`, `astra-access`, `astra-host`, `astra-licence-api`, `astra-only-setup`, `astra-outbox`, `astra-outbox-recovery`, `astra-passkeys`, `astra-qr`, `astra-motion-tokens`, `astra-types`, `astra-mac-bluetooth`, `astra-mac-bridge`, `astra-mac-glance`, `astra-mac-numbers`, `astra-mac-world-sigstore`. `mac/` is what Astra for Mac puts between the engine and its own Bluetooth and screen, for the tests that ride through it.
