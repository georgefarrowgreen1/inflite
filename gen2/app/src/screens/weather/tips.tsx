// What's worth knowing in the next two days, and when someone travels.
import { useMemo, useState } from 'preact/hooks';
import { Button, Field, Glyph, Grid, Label, Row, Rows, Sheet, Stack, Switch, Text } from '@inflite/ui';
import { me, online, type Read } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import type { Fcast } from '../../parts/sky.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { tipsOf, type Commute } from '../../parts/weather/tips.ts';
import { keep } from './keep.ts';
import { units } from './units.tsx';

export function Tips({ f, now, commute }: { f: Fcast; now: number; commute: Commute | null }) {
  const u = units.value, all = useMemo(() => tipsOf(f, now, u, commute), [f, now, u, commute]); if (!all.length) return null;
  return <div><Label>Worth knowing</Label><Rows>{all.map((t) => <Row key={t.id} wrap lead={<Glyph name={t.glyph} />} title={t.title} detail={t.text} />)}</Rows>{all[0]!.level === 'warn' && <Text size={1} tone="mut">InFlite works these out from the forecast. They aren’t official warnings.</Text>}</div>;
}
/** `read`: what the account has, which is waited for, so that nothing they chose is saved over by what's usual. None with nobody signed in. */
export function CommuteSheet({ of, read, onClose }: { of: Commute | null; read?: Read<unknown>; onClose: () => void }) {
  const doing = useDoing(), [own, set] = useState<Commute | null>(null), c = own ?? of ?? { on: true, am: '08:00', pm: '17:30' }, waits = !!read && read.data === undefined, wrong = c.on && (!c.am || !c.pm), save = () => void doing.run(async () => { await keep({ commute: c }); onClose(); }, 'save');
  return <Sheet title="Your commute" onClose={onClose} footer={<Button kind="go" disabled={waits || wrong || !!doing.busy || !!me.value && !online.value} onClick={save}>Save</Button>}>{waits ? <Ready of={read} what="Your commute" lines={3}>{() => null}</Ready> : <Stack><Text>On weekdays, Weather says what it’ll be like when you next set off.</Text><Rows><Row title="Tell me about my commute" end={<Switch label="Tell me about my commute" on={c.on} onChange={(on) => set({ ...c, on })} />} /></Rows>
    {c.on && <Grid min="small"><Field label="Going" type="time" value={c.am} onInput={(am) => set({ ...c, am })} /><Field label="Coming back" type="time" value={c.pm} onInput={(pm) => set({ ...c, pm })} /></Grid>}<Trouble of={doing.error} /><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack>}</Sheet>;
}
