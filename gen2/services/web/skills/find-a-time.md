---
name: find-a-time
description: Find a time that suits several people, with a vote in InFlite. Use when somebody wants to arrange something with family, friends or a group, and settle when it is.
---

# Finding a time with others

InFlite asks people with a vote. The person you’re helping chooses who’s asked, and says yes before anyone sees it.

## Write the vote

1. Find out what it is, how long it takes, and which days could work.
2. Call `plan_times` with it, and use times that suit the person you’re helping. Two to four is plenty. Eight is the most.
3. Show them the times. Change any they don’t like.
4. Call `ask_people` with a title, the times, and the names they gave you, if any.

It always waits for them in InFlite. Give them the link. They choose there who’s asked, so don’t say who will be: you aren’t told, and a name you give may match nobody.

Write a title that everyone who’s asked may read. Leave out anything they told only you.

## While it’s open

`check_change` says how many can come to each time. That’s all there is. You’re never told who, so don’t guess, and don’t ask the others about it some other way.

- **Open:** say how many have answered so far. Look again when they ask you, and not over and over.
- **Changed:** somebody has altered the vote since you wrote it. They should look at it in InFlite.
- **Gone:** it’s been taken away. Ask before you write another.

You can follow only a vote you wrote, for 30 days.

## Settle it

When they’ve chosen, call `settle_vote` with the change you were given and the option they want. If two times are level, let them choose. Don’t settle for them because one has the most.

It goes in everyone’s day, so it waits for their yes in InFlite as well. It’s settled when `check_change` says `done`, and not before.
