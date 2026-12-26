// "Notifications aren't reaching any device", on Day, when something was missed because of it.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Stack, Text, say } from '@inflite/ui';
import { load, refresh, useRoute } from '../data.ts';
import { go } from '../router.ts';
import { Trouble, useDoing } from './doing.tsx';
import { unreached, type Shut } from './notified.ts';
import { useNow } from './now.ts';
import { NeedsConnection } from './state.tsx';
import { notifyingSaid, useKept, useNotifying } from './you.tsx';

const PAGE = '/settings/notifications';
/** Its card, or what it's given when there's nothing to say, so that Day never has two at once: <Reaching><Setup on="day" /></Reaching>. Nothing at all until that's known. `only`: never its card, for what goes further down. */
export function Reaching({ children, only }: { children?: ComponentChildren; only?: boolean }) {
  const { data, waiting } = useRoute('push.list', {}, { fresh: 60e3 }), { now } = useNow(), [shut, put] = useKept<Shut>('notices.shut'), [tried, set] = useState(false), it = data && shut !== undefined ? unreached(data, shut, now) : null, bad = !!it;
  // (this browser may have only just been given another sign-in, and puts itself right: that comes first, so that the card doesn't come and go)
  useEffect(() => { if (!bad || tried || only) return; let on = true; void load.quietly(() => import('../notices.ts')).then((n) => n.stayOn()).catch(() => {}).then(() => refresh((n) => n === 'push.list')).then(() => { if (on) set(true); }); return () => { on = false; }; }, [bad]);
  if (waiting || shut === undefined || (bad && !tried)) return null; return it ? only ? null : <Unreached said={it.said} many={it.many} onShut={() => put(it.shut)} /> : <>{children}</>;
}
function Unreached({ said, many, onShut }: { said: string; many: boolean; onShut: () => void }) {
  const { state, turn } = useNotifying(), doing = useDoing(), can = state === 'on' || state === 'off' || state === 'lost';
  const on = () => { void doing.run(() => turn(true)).then((r) => { if (r.ok && r.got === 'on') say('Notifications are on here.', () => go(PAGE), 'See what you missed'); }); };
  return <Card title="Notifications aren’t reaching any device" actions={<>{can && <Button disabled={!!doing.busy} onClick={on}>{doing.busy ? 'Turning on' : 'Turn on here'}</Button>}<Button kind={can ? 'plain' : undefined} href={PAGE}>{many ? 'See them' : 'See it'}</Button><Button kind="plain" onClick={onShut}>Not now</Button></>}>
    <Stack gap={2}><Text size={2}>{said}</Text>{state && !can && <Text size={2} live>{notifyingSaid(state)}</Text>}<Trouble of={doing.error} /><NeedsConnection>Turning them on needs a connection.</NeedsConnection></Stack></Card>;
}
