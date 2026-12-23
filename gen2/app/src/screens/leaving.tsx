// Your account will be deleted on a day, and until then you can keep it: or, when whoever runs InFlite removed it, only they can. The shell shows this in place of everything when `me.leaves` says so.
import { useEffect, useState } from 'preact/hooks';
import { Button, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, load, me, online, signedIn, waiting } from '../data.ts';
import { useCopy } from '../parts/copy.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { lostBy } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { Page } from '../parts/page.tsx';
import { count, dateName, dayAt } from '../parts/words.ts';
import { go, useTitle } from '../router.ts';

const here = async () => (await load(() => import('../session.ts'))).leaving();
export default function Leaving() {
  const who = me.value, { now, zone, today } = useNow(), doing = useDoing(), copy = useCopy('Take a copy'), [left, setLeft] = useState(0), [sheet, set] = useState<'' | 'out' | 'now'>(''), changes = waiting.value; useTitle('Your account'); useEffect(() => { void here().then((a) => a.left()).then(setLeft, () => {}); }, [changes]);
  if (!who?.leaves) return null; const day = dayAt(zone, who.leaves), on = dateName(day, today).replaceAll(' ', '\u00a0'), over = Date.parse(who.leaves) <= now, busy = !!doing.busy || copy.busy, theirs = !!who.removed, shut = () => { set(''); doing.clear(); };
  // (what was waiting on this device goes by itself from here, Mail's own with it)
  const keep = () => doing.run(async () => { await signedIn(await call('me.keep')); go('/', { replace: true }); say('Your account’s staying'); }, 'keep');
  const out = (anyway = false) => doing.run(async () => { const n = await (await load(() => import('../session.ts'))).signOut(anyway); if (n) { setLeft(n); set('out'); } }, 'out');
  const end = () => doing.run(async () => { const all = await here(); await confirmThen(() => call('me.delete', { body: { sure: 'delete my account', now: true } })); await all.empty(); go('/welcome', { replace: true }); }, 'now');
  return <><Page title={over ? 'Your account is about to be deleted' : `Your account will be deleted ${day === today ? 'today' : `on ${on}`}`} lead={`${theirs ? 'Whoever runs InFlite has removed it, and only they can keep it. Ask them if you think it’s a mistake. ' : ''}Nothing’s been deleted yet. Reminders, rules and connections have stopped.`}
    actions={<>{!theirs && <Button kind="go" wide disabled={busy || !online.value} onClick={() => { void keep(); }}>{doing.busy === 'keep' ? 'Keeping it' : 'Keep my account'}</Button>}<Button kind={theirs ? 'go' : undefined} wide disabled={busy || !online.value} onClick={copy.get}>{copy.label}</Button><Button wide disabled={busy} onClick={() => { void out(); }}>{doing.busy === 'out' ? 'Signing out' : 'Sign out'}</Button><Button kind="plain" disabled={busy || !online.value} onClick={() => set('now')}>Delete it now</Button></>}>
    <Stack gap={3}>{!online.value && <Text live>{theirs ? 'Taking a copy needs a connection.' : over || day === today ? 'Keeping it needs a connection. Connect as soon as you can.' : `Keeping it needs a connection. You have until ${on}.`}</Text>}
      {left > 0 && !sheet && <Text tone="mut">{`${count(left, 'thing')} from this device ${left === 1 ? 'hasn’t' : 'haven’t'} been sent. ${left === 1 ? 'It’s' : 'They’re'} sent if ${theirs ? 'your account’s kept' : 'you keep your account'}.`}</Text>}{!sheet && <Trouble of={doing.error} />}<Trouble of={copy.error} /><Text live>{copy.said}</Text></Stack></Page>
    {sheet === 'out' && <Sheet title="Some changes haven’t been sent" onClose={shut} footer={<><Button onClick={shut}>Stay signed in</Button><Button kind="bad" disabled={busy} onClick={() => { void out(true); }}>{doing.busy === 'out' ? 'Signing out' : 'Sign out anyway'}</Button></>}><Text>{lostBy(left)}</Text><Trouble of={doing.error} /></Sheet>}
    {sheet === 'now' && <Sheet title="Delete it now?" onClose={shut} footer={<><Button onClick={shut}>Not now</Button><Button kind="bad" disabled={busy || !online.value} onClick={() => { void end(); }}>{doing.busy === 'now' ? 'Deleting it' : 'Delete it now'}</Button></>}><Text>Your account and everything in it goes straight away. This can’t be undone.</Text>{left > 0 && <Text tone="mut">{`So ${left === 1 ? 'does the change' : `do the ${count(left, 'change')}`} waiting on this device.`}</Text>}<Trouble of={doing.error} /></Sheet>}</>;
}
