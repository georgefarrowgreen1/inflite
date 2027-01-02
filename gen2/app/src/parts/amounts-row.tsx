// Whether a notice may say how much, as one row on the Notifications page: off until they turn it on, as anyone can read a
// notice on a locked phone. Price alerts say what one share sells for, and never what's held, so this isn't about those.
import { Row, Switch, say } from '@inflite/ui';
import { call, failed, refresh, useRoute } from '../data.ts';
import { sifted } from '@inflite/client'; import { useLatest } from './doing.tsx';

export const amountsSaid = (on: boolean, evening: boolean, older = false) => `${on ? 'On. The evening summary says how much your investments went up or down, even on a locked phone.' : 'Off. The evening summary doesn’t say how your investments did, as anyone can read it on a locked phone.'}${older ? ' It comes from here once all your investments have moved. Until then the older InFlite has them, and tells you of them itself.' : evening ? '' : ' You don’t get one yet: choose “Tell me each evening” in the menu of Investments.'}`;
export function AmountsRow() {
  const read = useRoute('money.get', {}, { fresh: 60e3 }), plan = read.data?.plan;
  const put = useLatest(async (amounts: boolean) => {
    try { await call('money.plan', { body: { amounts } }); await refresh((n) => n === 'money.get'); }
    catch (e) { const f = failed(e); say(f.code === 'offline' ? 'This needs a connection. Try again when you’re online.' : f.message); }
  }), on = put.shown ?? !!plan?.amounts, title = 'Amounts in notifications';
  // (with Money locked on this iPhone there's nothing to go by till it's open)
  if (sifted('money.get', true) === undefined) return null;
  // (what they've chosen isn't guessed at while it isn't known)
  return <Row wrap title={title} detail={plan ? amountsSaid(on, plan.evening, read.data?.older) : read.error && !read.waiting ? read.error.code === 'offline' ? 'What you’ve chosen comes when you’re online.' : read.error.message : 'One moment'} end={plan && <Switch label={title} on={on} onChange={put.put} />} />;
}
