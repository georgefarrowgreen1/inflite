// "Is it Tom?": the sixty digits both of them see if nobody's in between.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { check, keywarn, safety } from '../../chat/index.ts';
import { failed, type CallFailed } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { dateName, dayAt } from '../../parts/words.ts';
import { firstName, known } from './who.tsx';

export function Safety({ account, onClose }: { account: string; onClose(): void }) {
  const [is, set] = useState<Awaited<ReturnType<typeof safety>> | null>(null), [lost, lose] = useState<CallFailed | null>(null), does = useDoing(), clock = useNow(), name = firstName(known(account)?.name), warned = keywarn.value.friends.includes(account), asked = useRef(0);
  // (what they agree to is the last that was asked for, so that's what's shown)
  const look = () => { const n = ++asked.current, last = () => n === asked.current; return safety(account).then((s) => { if (last()) { set(s); lose(null); } }, (e) => { if (last()) lose(failed(e)); }); };
  // (another key may come while the numbers are being read out: then they're other numbers)
  useEffect(() => { void look(); }, [account, warned]);
  const same = async () => { if ((await does.run(() => check(account, true))).ok) { onClose(); say(`Checked. It’s ${name}`); } else void look(); }, forget = async () => { if ((await does.run(() => check(account, false))).ok) { onClose(); say(`You haven’t checked that it’s ${name} now`); } };
  const sure = is?.checked !== undefined && !is.changed, first = `Call ${name}, or meet, and compare these numbers. If they’re the same, nobody’s in between.`;
  return <Sheet title={`Is it ${name}?`} onClose={onClose} footer={<><Trouble of={does.error ?? lost} />{!is ? lost && <Button onClick={() => { lose(null); void look(); }}>Try again</Button> : sure ? <Button disabled={!!does.busy} onClick={() => { void forget(); }}>Forget I checked</Button> : <><Button onClick={onClose}>Not yet</Button><Button kind="go" disabled={!!does.busy} onClick={() => { void same(); }}>They match</Button></>}</>}>
    {is ? <Stack>{is.changed && <Text strong>{`${name}’s key isn’t the one you’ve been talking to. That happens with a new account key, or if someone’s pretending. Check before you go on.`}</Text>}
      <Text>{sure ? `${is.checked ? `You checked on ${dateName(dayAt(clock.zone, is.checked), clock.today)}.` : 'You’ve checked.'} If ${name}’s key ever changes, you’ll be told.` : first}</Text>
      {/* (three groups to a line, as they're read out) */}
      <Stack gap={1}>{[0, 3, 6, 9].map((i) => <Text key={i} size={5} num strong>{is.digits.slice(i, i + 3).join(' ')}</Text>)}</Stack></Stack> : !lost && <Waiting lines={3} label="Opening the numbers" />}</Sheet>;
}
