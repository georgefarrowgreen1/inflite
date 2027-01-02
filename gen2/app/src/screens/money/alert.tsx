// Being told when a price moves, or goes past one that's been set. It's only ever for whoever sets it.
import { useState } from 'preact/hooks';
import { AmountField, Banner, Button, Line, Row, Rows, Sheet, Stack, Stepper, Switch, Text, type Amount } from '@inflite/ui';
import { did, failed, items, me, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNotifying } from '../../parts/you.tsx'; import { LookOnly, useWhyNot } from '../../parts/where.tsx';
import { percent } from './held.ts'; import { priceSaid } from './trades.ts'; import type { Cash } from './sums.ts';

type Alert = NonNullable<Cash['data']['alerts']>[number];
export const ownAlert = (i: Cash | undefined): Alert | undefined => i?.data.alerts?.find((a) => a.id === me.value?.account);
/** "If it moves by 3% in a day, or goes above £10" */
export function alertSaid(a: Alert | undefined, quoted: string): string | null {
  const all = a ? [a.pct !== undefined && `moves by ${percent(a.pct)} in a day`, a.above !== undefined && `goes above ${priceSaid(a.above, quoted)}`, a.below !== undefined && `goes below ${priceSaid(a.below, quoted)}`].filter(Boolean) : []; return all.length ? `You’ll be told if it ${all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0]}.` : null;
}
export function AlertSheet({ item, now, quoted, sells, onClose }: { item: Cash; /** what one sells for */ now: number | null; quoted: string; /** what it's known to be sold in, and not only taken to be */ sells?: string | null; onClose: () => void }) {
  const was = ownAlert(item), fixed = useWhyNot(item), id = me.value?.account ?? '', [move, setMove] = useState(was?.pct !== undefined), [pct, setPct] = useState(was?.pct ?? 3), [over, setOver] = useState(was?.above !== undefined), [above, setAbove] = useState<Amount>(was?.above ?? null), [under, setUnder] = useState(was?.below !== undefined), [below, setBelow] = useState<Amount>(was?.below ?? null), [tried, tryIt] = useState(false), [error, no] = useState('');
  const real = (on: boolean, v: Amount) => !on || (typeof v === 'number' && v > 0), okay = real(over, above) && real(under, below), next: Alert = { id, ...(move ? { pct } : {}), ...(over && typeof above === 'number' ? { above } : {}), ...(under && typeof below === 'number' ? { below } : {}) }, any = move || over || under;
  const save = () => { if (!okay) return tryIt(true); try { did(any ? 'You’ll be told when it does' : `You won’t be told of “${item.title}” any more`, items.change(item.id, { data: { alerts: any ? [next] : null, ...(any && sells && !item.data.quoted && item.data.kind === 'watch' ? { quoted: sells } : {}) } })); onClose(); } catch (e) { no(failed(e).message); } };
  const past = (v: Amount, way: 'above' | 'below') => now !== null && typeof v === 'number' && v > 0 && (way === 'above' ? now > v : now < v) ? `It’s ${way} ${priceSaid(v, quoted)} already.` : undefined, missing = 'Write a price, like 9.50.';
  if (fixed) return <Sheet of="money" title="Price alert" onClose={onClose}><Stack><LookOnly item={item} /><Text>Only people who can change this can have an alert on it.</Text></Stack></Sheet>;
  return <Sheet of="money" title="Price alert" onClose={onClose} footer={<Button kind="go" disabled={(!any && !was) || (tried && !okay)} onClick={save}>{any || !was ? 'Save' : 'Stop telling me'}</Button>}><Stack>
    {error && <Text tone="bad" live>{error}</Text>}
    <Text>{`Be told about “${item.title}”${now === null ? '' : `, which is ${priceSaid(now, quoted)} now`}.`}</Text>
    <div data-shape="f"><Rows><Row wrap title="Moves by" detail={move ? `${percent(pct)} or more in a day, either way` : 'So much in a day, either way'} end={<Switch label="Moves by" on={move} onChange={setMove} />} /><Row wrap title="Goes above" detail="When it passes a price, once a day at most" end={<Switch label="Goes above" on={over} onChange={setOver} />} /><Row wrap title="Goes below" detail="When it drops under a price, once a day at most" end={<Switch label="Goes below" on={under} onChange={setUnder} />} /></Rows></div>
    {move && <Line gap={3}><Text as="span" strong>Moves by</Text><Stepper label="How much it moves in a day" value={pct} onChange={setPct} step={.5} min={.5} max={50} unit="%" /></Line>}
    {over && <AmountField label="Above" value={above} onChange={setAbove} currency={quoted} price hint={past(above, 'above')} error={tried && !real(over, above) ? missing : undefined} onEnter={save} autoFocus={was?.above === undefined} />}
    {under && <AmountField label="Below" value={below} onChange={setBelow} currency={quoted} price hint={past(below, 'below')} error={tried && !real(under, below) ? missing : undefined} onEnter={save} autoFocus={was?.below === undefined} />}
    {any && <Heard />}
    {item.space !== 'me' && <Text size={2} tone="mut">Only you see this alert, and only you’re told.</Text>}</Stack></Sheet>;
}
/** Whether anything would reach them, and putting that right from here. Where nobody can say how their other devices are, this one's is what's said. */
function Heard() {
  const { data, error } = useRoute('push.list', {}, { fresh: 60e3 }), notifying = useNotifying(), doing = useDoing(), off = me.value?.off.includes('money'), can = notifying.state === 'off' || notifying.state === 'on';
  if (off) return <Banner action={<Button href="/settings/notifications">Change it</Button>}>Money notifications are off, so you wouldn’t be told.</Banner>; const none = data ? !data.devices.some((d) => !d.only && d.state !== 'lost') : error ? notifying.state !== null && notifying.state !== 'on' : false; if (!none) return null;
  return <Stack gap={2}><Banner action={can ? <Button disabled={!!doing.busy || !online.value} onClick={() => { void doing.run(async () => { await notifying.turn(true); refresh((n) => n === 'push.list'); }); }}>Turn them on</Button> : <Button href="/settings/notifications">See how</Button>}>{data ? 'Notifications are off on all your devices.' : 'Notifications are off on this device.'}</Banner><Trouble of={doing.error} /></Stack>;
}
