# The route planner and its map

InFlite plans rides by itself. Nobody outside is asked, so nobody outside is told where anyone sets off from. There are two parts: a map of the roads, and an engine that finds ways along it.

## The map

It covers the United Kingdom: every road, track and path that a bike may be on, which way each goes, the turns that aren’t allowed, what it’s made of, how high it is, and about how many vehicles a day use it. It’s 1,389 squares and a list of the kinds of road, 536 MB in all, and it’s made from:

| What | Whose | On what terms |
|---|---|---|
| Roads, tracks and paths | [OpenStreetMap](https://www.openstreetmap.org/copyright)’s contributors | Open Database Licence |
| How busy the roads are | [Department for Transport](https://roadtraffic.dft.gov.uk/), its counts | Open Government Licence v3.0 |
| How high the ground is | [Mapzen’s terrain tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Each source’s own, named there |

`© OpenStreetMap contributors` has to be on the map wherever a route is drawn. The rest is said in Settings, Fitness, “Where maps and routes come from”.

`services/routes/map` makes it (in Rust, about seven minutes), and the workflow “InFlite’s road map” runs that and keeps what’s made as a release of this repository, called `roads-` and the day. The terms on OpenStreetMap’s data ask that a map made from it can be had by anyone, and that’s where it can be. **Don’t delete the release that `services/routes/roads.json` names**: no other release of InFlite could be made without it.

### A newer map

Roads change slowly. Two or three times a year is plenty.

1. Run the workflow, from the Actions page. Its last step says what the release is called.
2. `node tools/roads.mjs --take roads-2026-12-25-ab9c062`, with that name. It gets it, looks at every file, and writes the address and the checksum in `services/routes/roads.json`.
3. `node tools/roads.mjs` puts it in `services/routes/.roads`, and `npm run dev` then plans on it. Try a few loops you know.
4. Commit `roads.json` and release as usual.

A release gets the map by itself, checks that it adds up to what `roads.json` says, and sends it with `services/routes`. Cloudflare keeps the squares that haven’t changed. Without the map here, `npm run dev` and the tests use made-up lanes (`services/routes/test/made.ts`).

## The engine

It’s in `services/routes/src/engine`, and runs in the service’s own Worker.

- `cells.ts` reads the squares, and joins those that are needed into one map.
- `costs.ts` says how much each kind of road costs each kind of rider, and which they’re never sent along. **This is the file to change when a ride goes somewhere it shouldn’t.**
- `search.ts` finds the best way. It goes by roads and not by junctions, so that banned turns, sharp ones, and crossing a busy road can each be told.
- `ways.ts` joins places in order. `loop.ts` makes loops: everywhere that can be reached from the start is found once, then everywhere that can be reached from each of nine good places a third of the way round, so that every loop through them is known at once.
- `drawn.ts` turns roads into a line, with its hills, what’s underfoot, and where to turn.

`choose.ts` then judges the loops as they’d be ridden, and offers up to three that are really different. A loop of more than 150 km goes by three places round a circle, as the roads in reach of a longer one don’t all fit in a Worker’s memory, which is 128 MB.

The older InFlite has its own planner, `inflite-routing`. Nothing here uses it.
