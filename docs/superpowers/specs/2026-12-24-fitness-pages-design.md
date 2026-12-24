# Fitness in InFlite 2: the six pages, all there

Approved on 24 December 2026, from a picture of the older pages beside the new ones.

## Why

Someone who rides opens Fitness as six pages: Today, Train, Lab, Ride, Club and You. InFlite 2 has its own pages already, and most of what those six do, but a few things people use were left behind, and on a phone the parts are out of sight in a menu. Once their training has moved, nobody should miss anything or have to look for it.

## Goals

- **Tabs.** On a phone, a row at the top of Fitness: Today, Plan, Progress, Ride, Friends, You. Everything else stays in the menu.
- **Today** says the readiness score beside the word.
- **Progress, Power** has critical power, W′ and how long an hour's power has been held, with the change on the same time before.
- **Progress, Explore** is a new page: any figure by week or month, and how two go together.
- **Ride** is a new page: Record, Astra, Plan a route, and the routes that are kept.
- **You** is a new page: photo, name, totals for this week, this month and this year, and days in a row, above what they've done and their numbers.

## Not goals

Clubs and posts (docs/moving-across.md says why). Changing the older pages, or whose training has moved. Releasing any of it: it's a branch until the owner says otherwise.

It would be a failure if an address that works today stopped working, if someone still in the older Fitness saw the new row, or if a page showed a nought where nothing is known.

## Approaches

1. **Keep InFlite 2's pages and add what's missing.** Little is thrown away, and each part can be judged by itself. *Chosen.*
2. **Six new pages, one for each older tab, drawn again.** Closer to what people had, but it replaces finished, tested pages, and is several times the work.
3. **Restyle the older pages in their frame.** Quickest to look at, and it keeps two sets of code and none of what InFlite 2's pages do with no connection.

## Settled while writing it (the builder's calls)

- **The same six at every width.** The row that's under the title on a computer has them too. Activities and Routes go in the menu, keep their addresses, and are reached from You and Ride. Two different rows would be two things to learn.
- On a narrow screen, or with large text, the row scrolls sideways and the open part is brought into view. It never wraps into two.
- "Overview" is called Today. Its address is still `/fitness`.
- **Change on the time before** goes by the length that's chosen on that page (3 months is the first), because the curve above it does. It's worked out by core, which has the model already.
- Critical power and W′ keep their names, as people look them up by them, with "What these are" under them in plain words.
- **Explore asks core once** for a year of figures, one line for each activity, and does the sums on the device, so changing a figure is instant and works with no connection. Its choices are in the address.
- A figure nobody has recorded isn't offered. Fewer than eight activities with both figures is too few to say how two go together.
- **Totals are of rides**, as they were; someone with no rides this year gets the sport they did most. Days in a row count everything they've done, up to today, or yesterday if there's nothing yet today.
- You shows the newest five activities, with the way to all of them. The search and the years stay in Activities.
- A kept answer from another week or month is called by that week's or month's name, never "This week".
- Older addresses: `ride` leads to Ride and `you` to You. For someone still in the older Fitness, the two new addresses lead to those same pages there.

## What must hold

Words are plain British English. A screen is drawn with `packages/ui` alone and asks through `app/src/data.ts`. A route is added to the contract first. Nothing changes in the database. Every page is looked at on a phone, a tablet and a computer, light and dark, with text doubled, and at 320 px.
