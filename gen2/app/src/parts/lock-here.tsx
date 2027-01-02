// Lock with Face ID, on the web's own Settings: for whoever has the app's pages turned off. Only in the app, so it's fetched with what else is (./this-iphone.tsx).
import { Row, Rows, Select, Stack, Switch, Text } from '@inflite/ui';
import { hello, setAgain, setLock } from '../native.ts';
import { againOf, AGAINS, lockable, lockEnd, lockTitle, ONLY, STAYS } from '../native/lock-paper.ts';
import { locks, namesOf } from '../native/locks.ts';
import { Trouble, useDoing } from './doing.tsx';
import { useMailAccess } from './mail-access.ts';

/** Its row in Settings. Null where there's no such thing: an app from before it. */
export const lockRow = (): { title: string; end: string } | null => hello.value?.can.locks && locks.value ? { title: lockTitle(locks.value.how), end: lockEnd(locks.value.on) } : null;
export function LockHere() {
  const doing = useDoing(), mail = useMailAccess().may === true, now = locks.value; if (!hello.value?.can.locks || !now) return <Text>This needs a newer InFlite app. Update it in the App Store.</Text>;
  const does = (what: () => Promise<unknown>) => { if (!doing.busy) void doing.run(what); };
  return <Stack gap={4}><Rows>{lockable({ on: now.on, mail }).map((a) => <Row key={a} title={namesOf([a])} end={<Switch label={namesOf([a])} on={now.on.includes(a)} disabled={!!doing.busy} onChange={(on) => does(() => setLock(a, on))} />} />)}</Rows>
    {now.on.length > 0 && <Select label="Lock again" value={now.again} onChange={(v) => { const to = againOf(v); if (to && to !== now.again) does(() => setAgain(to)); }} options={AGAINS.map((a) => ({ value: a.id, label: a.label }))} />}
    <Trouble of={doing.error} /><Text tone="mut" size={2}>{STAYS}</Text><Text tone="mut" size={2}>{ONLY}</Text></Stack>;
}
