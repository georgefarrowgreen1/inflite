# Assistants

Someone can let the assistant they already use (Claude, or any other that speaks MCP) look at their InFlite and put changes forward. It connects to `https://inflite.ai/mcp` and signs in as they do, with their passkey. Why it’s like this: [the first design](../../docs/superpowers/specs/2026-12-26-assistants-design.md) and [the second](../../docs/superpowers/specs/2026-12-26-assistants-second-design.md).

## What it may do is theirs to say

- **What it sees, and whose.** They choose when it connects, and can change it in Settings, Assistants, at any time. Less is at once. More takes their passkey, and can be for an hour only. An assistant never gets files, folders or routes.
- **How it makes changes.** *Asks you first*: every change waits in InFlite. *Asks in the chat*: something new may be said yes to there, on a card or a form, and a change to anything that’s already there still waits in InFlite. *Does your own at once*: what’s theirs alone is done, can be undone, and is written down.
- **Always waits:** anything in a shared space or that reaches somebody else, anything whose words didn’t fit where it was shown, and everything while it can read Mail, or while it’s doing a job by itself.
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

Going back past 3.17.1 is safe, and assistants lose what they were given: what one may do is kept in `apps.reach`, which an older version doesn’t know, and the older column is left empty. So nothing is let see more than it was. Each has to be connected again there. Sent forward once more, they’re as they were set.
