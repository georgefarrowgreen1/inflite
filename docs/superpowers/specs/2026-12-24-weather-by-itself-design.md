# Weather by itself, on InFlite 2

**Goal.** weather.inflite.ai becomes InFlite 2's Weather, alone: its own name, icon and offline copy, the whole forecast without an account, and nothing asked of the first InFlite. Every other standalone app closes later, each on the owner's word.

**Why.** Weather is the one app worth keeping by itself. Today it's a second codebase with its own design, its own data and its own bugs.

## What people get

- **The address opens the weather.** On a phone there's no dock. The page ends with “Open InFlite”. On a computer the side has Rain map and “Your places” with their temperatures, and “Open InFlite” at its foot. A day opens beside the forecast.
- **No account needed.** Places, units, the page's arrangement and the commute are kept on the device. After signing in they're offered to, or taken by, the account.
- **Links out.** Anything that isn't weather or signing in opens InFlite, at its own address.
- **From the older Weather:** warnings of our own from the forecast (ice, frost, fog, heat, cold, gales, heavy rain, snow, storms), umbrella, what to wear, the commute, how close the forecast has been here, and arranging the page.
- **One alert, not two.** Where Weather and InFlite are both on a device, rain and warnings come from Weather only.

## Rules

- Data comes from InFlite 2 only. At this address nobody carries on from a first-generation sign-in: everyone signs in once.
- Places, units and panels come across by the move that exists already. Alert choices follow by themselves the first time that person has notifications on at this address, so nobody is left without them and nobody has them twice.
- Alerts need an account. Those without one aren't brought.
- An address that can be given back never gets a lasting redirect, and its worker lets go of itself if the first generation is there again.
- Nothing goes live in this work. The address is given by `tools/switch.mjs`, on the owner's word, and goes back the same way.
- The first generation's `weather.inflite.ai/api/*` stays where it is: its other apps still use it.

## Approaches

1. **One codebase and one release, and the front door says which address it is (chosen).** The front door answers at Weather's address with Weather's page, manifest, icons and worker, under the usual names. The app is built twice in the same release, once as InFlite and once as Weather with what it has no use for left out, so that neither carries the other's weight: InFlite's first load is already at its limit.
2. *A project of its own.* Two releases to keep in step, and every shared screen tested twice.
3. *weather.inflite.ai only sends people to inflite.ai/weather.* Nothing to build, but it isn't a Weather app any more: no icon, no offline copy, and InFlite round it. The owner chose against it.

## How it works

- **`ALONE`**, a setting of web, names the addresses that are one app: `https://weather.inflite.ai=weather`. They're also in `ALSO`, and in identity's and live's `ORIGINS`.
- **The build** writes `/alone/weather/`: page, manifest, icons and worker. The page has `<meta name="inflite-alone" content="weather" data-home="…">`; the front door fills in the home.
- **What stays at the address** is one short list in the contract (`packages/contract/src/alone.ts`): weather, and signing in and getting back in. The front door and the app both use it. Everything else goes to the same path at InFlite.
- **Kept on the device:** `inflite:weather` in the browser's small store, `{ v: 1, places, home, page, commute }`. The older Weather's own `wx:places` are taken in once.
- **Tips** are worked out on the device from the forecast already there, in the reader's units.
- **How close it's been:** core reads the nearest airport's reports (aviationweather.gov, at most 40 km off) and what the forecast had said a day ahead (Open-Meteo), and judges the last fourteen days, each time afresh. From five days on it says the usual error. The forecast is then corrected by the part of it that's always the same way: temperature by time of day, at most 3°; wind and gusts ×0.75 to ×1.35, by the wind's own record; eased in over three hours. It is part of the forecast itself, so every screen tells one story, and the page says that it is done.
- **Alerts:** a device that's told from Weather is marked `only: 'weather'`. It gets notices about weather and nothing else. A weather notice goes to those first, then to the account's other devices, except one with the same name as a Weather device that was reached. If there are more of that name than were reached, all of them get it: twice is better than never. Two phones may share a name, so InFlite's Settings says which device leaves the weather to Weather, and it can be told too.

## Not in this

Closing the other apps, moving the address, alerts without an account, comparing the seven weather models with one another, and anything in the first generation's code.
