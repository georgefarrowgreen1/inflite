---
name: plan-a-ride
description: Plan a ride or a week of training in InFlite, with a route on real roads. Use when somebody wants a route, asks what to do in a session, or wants their training changed.
---

# Planning a ride

InFlite plans the route and does the sums. You say what they’d like, and they say yes in InFlite before anything is kept.

## A route

1. Find out where from, about how far, and any places they want to go through. If they want to start from home, give “home” as the place.
2. Call `list_routes` first. They may have one that does already.
3. Call `plan_route`. Read back what each place was taken to be, as there may be several of that name.
4. Tell them how far it is, how much it climbs, and how much is unpaved or on main roads. If it’s much longer or shorter than they wanted, say so, and leave out a place or add one.
5. Call `add_route` with the same words and the way they chose. Give a time as well if they’ve said when.

You’re never told where the line goes, so don’t describe the roads. They can see it in InFlite, which has a GPX file of it too.

## When to go

Call `find_better_time` for a ride that’s planned. If it isn’t fine when it is, offer the times it gives, and move it with `change_item`.

## Training

1. Read `read_fitness` for how they are and what their numbers are, and `read_training_week` for what’s planned.
2. Choose from `list_workouts`, or write one. How hard a step is goes by percentage of threshold.
3. Call `set_sessions` with the whole week at once. One takes the place of what’s there that day, so say what it replaces.

If they tell you how a session went, `how_it_went` keeps it. If they’ve a new FTP, or different days to train on, that’s `change_training`. Never guess a number for them. Ask.

You aren’t a doctor or their coach. If they’re ill, hurt or worn out, say to rest, and don’t add to it.
