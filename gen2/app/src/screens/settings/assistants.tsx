// Which assistants people may connect here, for whoever runs InFlite. It says how many people have one, and never who. (Someone's own are in ./assistants-mine.tsx)
import { Detail, Label, ReachPick, Rows, Stack, Text, Thing } from '@inflite/ui';
import type { Allows } from '@inflite/contract';
import { call, refresh, useRoute } from '../../data.ts';
import { useTitle } from '../../router.ts';
import { Trouble, useLatest } from '../../parts/doing.tsx';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { connectedSaid } from '../../parts/paused-said.ts';
import { NeedsConnection } from '../../parts/state.tsx';

const WHO: { id: Allows; label: string; detail: string }[] = [{ id: 'anyone', label: 'Any assistant', detail: 'If the person lets it in' }, { id: 'checked', label: 'Only checked ones', detail: 'InFlite has to know who made it' }, { id: 'off', label: 'None', detail: 'Nothing can be connected, or carry on' }];
export function Everyone() {
  const all = useRoute('assistants.get', {}), put = useLatest<Allows>(async (who) => { await call('assistants.set', { body: { who } }); await refresh((n) => n === 'assistants.get' || n === 'access.list'); }); useTitle('Which assistants are allowed');
  return <Detail title="Which assistants are allowed" lead={all.data ? connectedSaid(all.data.connected) : undefined}><Stack><LiveOnly of={all} what="Who may connect one" lines={3}>{(d) => <>
    <div><Label>Who may connect one</Label><ReachPick label="Who may connect one" value={put.shown ?? d.who} options={WHO} onChange={(id) => { const to = WHO.find((x) => x.id === id); if (to) put.put(to.id); }} /></div><Trouble of={put.error} /><NeedsConnection>Changing this needs a connection.</NeedsConnection>
    <Text size={2} tone="mut">This works at once. Nobody’s connection is lost, so if you change it back, theirs carries on.</Text>
    <div><Label>Always, for everyone</Label><Rows><Thing glyph="mail" wrap title="Mail, Money and shared things start off" /><Thing glyph="people" wrap title="Shared things need a yes" /><Thing glyph="pause" wrap title="Reading far too much is paused" /></Rows></div>
    <Text size={2} tone="mut">This doesn’t say who has one, and only they can see what it has done.</Text></>}</LiveOnly></Stack></Detail>;
}
