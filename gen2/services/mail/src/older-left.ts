// Whose mail is still only in the first generation's Mail, which is one mailbox, for one person: whoever's InFlite this is.
// Mail isn't told who that is, so it's asked as them; asked as anybody else, it can't say that a person had nothing there.
import type { Rest, Standing } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { DAY, type Env } from './env.ts';

const on = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
export const olderViews: Pick<Handlers<'mail', Env>, 'mail.stands'> = {
  'mail.stands': async (c) => {
    const { results } = await c.env.DB.prepare("SELECT account, state, direct, old FROM crossings WHERE area = 'mail' AND account IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(c.body.accounts)).all<{ account: string; state: string; direct: number | null; old: number | null }>();
    const by = new Map(results.map((r) => [r.account, r])), owner = c.actor.role === 'owner' ? c.actor.account : null, rows: Standing[] = [], rest: Rest[] = [];
    for (const account of new Set(c.body.accounts)) {
      const r = by.get(account); if (r?.state === 'on') rows.push({ account, part: 'mail', is: 'here', chose: false }); else if (!r && owner && account !== owner) rows.push({ account, part: 'mail', is: 'none', chose: false });
    }
    // (until its address is pointed here, which is done by hand, new mail goes there first. One that did a while ago may have been the last)
    const late = results.filter((r) => r.state === 'on' && (r.direct === null || (r.old ?? 0) > +c.now - 30 * DAY)), first = late[0];
    if (first) rest.push({ what: 'new-mail', n: late.length, stops: 'shut', say: first.direct === null ? 'New mail still arrives at the older InFlite.' : `New mail still arrived at the older InFlite on ${on(first.old!)}.` });
    // (a few that can't be read there are set aside as the rest comes, and are nowhere else)
    const aside = (await c.env.DB.prepare("SELECT count(*) AS n FROM carried c JOIN crossings x ON x.account = c.account AND x.area = 'mail' AND x.state = 'on' WHERE c.kind IN ('message', 'draft') AND c.state = 'stuck' AND c.account IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(c.body.accounts)).first<number>('n')) ?? 0;
    if (aside) rest.push({ what: 'mail-aside', n: aside, stops: 'shut', say: `${aside === 1 ? 'A message is' : `${aside} messages are`} only in the older InFlite, as ${aside === 1 ? 'it' : 'they'} couldn’t be brought across.` });
    return { rows, rest };
  },
};
