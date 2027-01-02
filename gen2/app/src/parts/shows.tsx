// Choosing what Day shows: a sheet, from Day's own menu and from Settings. It goes with them to every device.
import type { DayKind, DayShows } from '@inflite/contract';
import { Button, Line, Ordered, Row, Rows, Sheet, Stack, Switch, Text } from '@inflite/ui';
import { me, useRoute } from '../data.ts';
import { ahead } from './days.ts';
import { useDays } from './days.tsx';
import { Trouble, useLatest } from './doing.tsx';
import { useNow } from './now.ts';
import { NAME, NONE, SAID, moved, placed, turned } from './shows.ts';
import { NeedsConnection } from './state.tsx';
import { changeYou } from './you.tsx';

export default function ShowsSheet({ onClose }: { onClose: () => void }) {
  const who = me.value, { today } = useNow(), saves = useLatest((day: DayShows) => changeYou({ day })), c = saves.shown ?? who?.day ?? NONE, rules = useRoute('rules.list', {}, { fresh: 60e3 }).data?.rules, week = useDays(ahead(today, 0)[0]!).data?.days ?? [];
  // (the rule that puts them there may be off, and then there are none to show or hide from here. Pigeons are only for whoever has any)
  const none = (k: DayKind) => k === 'birthdays' && rules?.find((r) => r.id === 'birthdays')?.mode === 'quiet', on = (k: DayKind) => !(c.off as DayKind[]).includes(k), birds = !on('pigeons') || week.some((d) => d.moments.some((m) => m.type === 'message'));
  const row = (k: DayKind) => <Row key={k} wrap title={NAME[k]} detail={none(k) ? '“Remember birthdays” is off, in Rules' : SAID[k]} end={k === 'whole' ? undefined : none(k) ? <Button kind="plain" href="/settings/rules" onClick={onClose}>Change that</Button> : <Switch label={NAME[k]} on={on(k)} onChange={(x) => saves.put(turned(c, k, x))} />} />;
  return <Sheet of="" title="What Today shows" onClose={onClose}><Stack gap={3}><Text size={2} tone="mut">What has no time of its own comes in this order. The weather and birthdays stay together.</Text>
    <Ordered all={placed(c).map((k) => ({ id: k, name: NAME[k], row: row(k) }))} onMove={(k, to) => saves.put(moved(c, k as DayKind, to))} /><span hidden data-order onInput={(e) => { const [k, to] = (e.currentTarget.dataset.to ?? '').split(':'); saves.put(moved(c, k as DayKind, Number(to))); }}></span>{birds && <Rows>{row('pigeons')}</Rows>}
    <Text size={2} tone="mut">What has a time stays at its time, and what you have to do always shows. Anything hidden is still in its own place, in Week, Month and search, and still tells you when it would have.</Text>
    {(c.off.length > 0 || c.order.length > 0) && <Line><Button onClick={() => saves.put(NONE)}>Put it back as it was</Button></Line>}<Trouble of={saves.error} /><NeedsConnection>Changing this needs a connection.</NeedsConnection></Stack></Sheet>;
}
