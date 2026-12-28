# Assistants

Someone can let the assistant they already use (Claude, or any other that speaks MCP) look at their InFlite and put changes forward. It connects to `https://inflite.ai/mcp` and signs in as they do, with their passkey. Why it’s like this: [the first design](../../docs/superpowers/specs/2026-12-26-assistants-design.md) and [the second](../../docs/superpowers/specs/2026-12-26-assistants-second-design.md).

## What it may do is theirs to say

- **What it sees, and whose.** They choose when it connects, and can change it in Settings, Assistants, at any time. Less is at once. More takes their passkey, and can be for an hour only. An assistant never gets files or folders. One that sees their training has their routes by name, with how far and how hilly, and never where they go.
- **How it makes changes.** *Asks you first*: every change waits in InFlite. *Asks in the chat*: something new may be said yes to there, on a card or a form, and a change to anything that’s already there still waits in InFlite. *Does your own at once*: what’s theirs alone is done, can be undone, and is written down.
- **Always waits:** anything in a shared space or that reaches somebody else, anything whose words didn’t fit where it was shown, and everything while it can read Mail, or while it’s doing a job by itself.
- **Asking other people.** It can write a vote on a few times: a title and those times, by itself, and nothing else. Its person reads all of it in InFlite, chooses who’s asked, and says yes there. It’s told how many can come, never who.
- **Training.** It can plan a route, with how the wind would be, and put it on a ride that’s planned; put sessions in, say how one went, and change what the plan goes by; and set, change and let go of goals and races. Every one of those waits in InFlite, whatever it was given.
- **Changing its mind.** It can see what of its own still waits, put something else in its place, or take it back. Never anything its person has changed.
- **Pausing** stops one, or all of them, and keeps how they were set. **Ending** one deletes its record.

`mayActNow` in `packages/contract/src/actor.ts` decides what may be done without them, and says no when it isn’t told enough. `services/core` checks again, and goes by what’s stored.

## Whose it is

| Where | What |
| --- | --- |
| `services/identity` | What each may reach, what it asked for, and whether it’s paused or shut out |
| `services/web` | `/mcp`, the tools, the cards (`npm run cards`), the forms and links, and the guides (`services/web/skills`) |
| `services/core` | Plans that wait, what was done and how to undo it, the times found, how someone likes things, and jobs |

## Shutting it off

The owner can shut out one app for everyone, or all of them, in Settings, Owner, Assistants. It’s at once, and needs no release.

## Going back a release

What one may do is kept in `apps.reach`, which a release from before 3.17.1 doesn’t know. It goes by the older column, `scopes`, alone.

- **One connected or changed since, or stopped,** has nothing there, so it’s let see nothing until it’s connected again. A pause holds.
- **One from before that nobody has touched** goes on as it did then, changes that wait and all.
- **Keys and iPhone passes made since** (Widgets and sharing) do nothing there. Make new ones.

A vote waiting to be settled can’t be there, nor (before 3.19.1) can a change to training that waits, nor (before 3.60.1) one to a goal or a race. So before going back: `UPDATE plans SET state = 'dismissed' WHERE state = 'proposed' AND (steps LIKE '%"do":"settle"%' OR steps LIKE '%"do":"training"%')`.

Sent forward once more, they’re all as they were set. Find what the older release left behind: anyone who deleted their account meanwhile has rows in `jobs`, `runs`, `likes`, `like_times` and `asks` that it didn’t know to take.
