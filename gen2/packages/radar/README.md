# The rain map

The first generation's Weather radar, moved here as it was: `weather/*.js` and `weather/vendor/` from its repository, and
`weather/roof/radar.css` for its styles. The files find each other by address, so they moved together and are served
together, unbundled and unminified, from one folder: `/assets/radar-XXXXXXXX/`. The eight letters come from what's in
the folder (`radarFiles` in `tools/build.mjs`), so a change to any file gives them all a new address, and each address is
kept for good. The app fetches them when the map's opened, and the service worker leaves them alone: they come to over a
megabyte, and a map needs a connection anyway.

- `src/radar.js` is the way in, and `src/radar.d.ts` is everything that may be asked of it.
- `src/point.ts` is what's read from the radar without a map, for a service. Only `core` uses it, and by that name.
- `src/vendor/` is MapLibre, and Leaflet for a browser that can't run it, each with its licence.

## What may be changed

A fault, or what a warning, a place or the time bar needs. Not how it's written: until the first generation is gone it has
the same files, and a fix made in one should go straight into the other, so that comparing the two folders shows nothing.
The files in `src/vendor/` are never edited, only replaced with a newer release.

The app never imports from here, by name or for its types: it says for itself what it uses (`app/src/parts/rain-map.ts`), and
a test holds that up against `radar.d.ts`. The colours and the room the map has come from this system's tokens, in
`packages/ui/src/more/weather.css`. `radar.css` is outside `lint-design`, since its colours are the radar's own.

## How it's tested

- `test/rainmap.test.ts` and `test/mapstyle.test.ts` came with it. They're plain JavaScript, so they aren't type-checked.
- `test/point.test.ts`: what a service reads, and that no file asks for one that isn't here.
- `services/web/test/radar.test.ts`: where it's served, for how long, and what each file may do.
- `tests/e2e/rain-map.test.ts` and `tests/e2e/weather.test.ts`: the map in a real browser, on a pretend radar.
