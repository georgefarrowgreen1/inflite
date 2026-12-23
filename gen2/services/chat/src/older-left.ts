// Whose chats are here and counted. A chat has two ends, so everyone's moved at once (`facts.home`); but each person's was
// counted by itself (`moved`), and it's only here for those whose two counts agreed. Anyone not in the answer is still there.
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** Answered wherever chats live, so it isn't one that waits for them to be here. */
export const olderViews: Pick<Handlers<'chat', Env>, 'chat.stands'> = {
  'chat.stands': async (c) => {
    const { results } = await c.env.DB.prepare("SELECT account FROM moved WHERE state = 'checked' AND account IN (SELECT value FROM json_each(?1)) AND EXISTS (SELECT 1 FROM facts WHERE k = 'home' AND v = 'here') ORDER BY account").bind(JSON.stringify(c.body.accounts)).all<{ account: string }>();
    return { rows: results.map(({ account }) => ({ account, part: 'chat', is: 'here', chose: false })) };
  },
};
