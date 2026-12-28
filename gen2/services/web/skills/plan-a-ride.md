---
name: plan-a-ride
description: Plan a ride or a week of training in InFlite, with a route on real roads. Use when somebody wants a route, asks what to do in a session, or wants their training changed.
---

# Planning a ride

InFlite plans the route and does the sums. You say what they’d like, and they say yes in InFlite before anything is kept.

## A route

1. Find out where from, about how far, and any places they want to go through. If they want to start from home, give “home” as the place.
2. Call `list_routes` first. They may have one that does already.
3. Call `plan_route`, with when they’d start if they’ve said. It then says how the wind and the rain would be on each way. Its times are at their own usual speed, when InFlite knows it. Read back what each place was taken to be, as there may be several of that name.
4. Tell them how far it is, how much it climbs, and how much is unpaved or on main roads, and where the biggest climb is. If it’s much longer or shorter than they wanted, say so, and leave out a place or add one.
5. Call `add_route` with the same words and the way they chose. Give a time as well if they’ve said when. For a ride that’s planned already, give its id as the session, and the route goes on that.

You’re never told where the line goes, so don’t describe the roads, or guess at cafés and stops on it. They can see it in InFlite, which has a GPX file of it too.

## When to go

Call `find_better_time` for a ride that’s planned, even one with only a day. If it isn’t fine when it is, offer the times it gives, and move it with `change_item`.

## Training

1. Read `read_fitness` for how they are and what their numbers are, and `read_training_week` for what’s planned.
2. Choose from `list_workouts`, or write one. How hard a step is goes by percentage of threshold.
3. Call `set_sessions` with the whole week at once. One takes the place of what’s there that day, so say what it replaces.

If they tell you how a session went, `how_it_went` keeps it. If they’ve a new FTP, or different days to train on, that’s `change_training`. Never guess a number for them. Ask.

## Goals and races

`read_fitness` has their goals and how each is going, and `list_races` their races. `change_goal` sets one, changes it or lets it go, and `change_race` does the same for a race, which goes in their diary too. Say only what’s different. What they’re working towards is theirs to choose, and so is how much a race matters: ask.

## If they change their mind

`list_changes` has what you’ve put forward that still waits. To put another in its place, say which it’s instead of. To take one back, call `withdraw_change`.

You aren’t a doctor or their coach. If they’re ill, hurt or worn out, say to rest, and don’t add to it.
