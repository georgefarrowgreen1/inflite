// What InFlite may do by itself: do it, suggest it, or keep quiet. What those mean is said once, over them all.
import { Card, Choice, Stack, Text } from '@inflite/ui';
import { call, me, refresh, useRoute } from '../../data.ts';
import { Trouble, useLatest } from '../../parts/doing.tsx';
import { MODES, modeSaid, modesSaid, twinSaid, type Rule } from '../../parts/getting-in.ts';
import { useNow } from '../../parts/now.ts';
import { whenSaid } from '../../parts/said.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';

export function Rules() {
  const gen1 = !!me.value?.has.gen1, all = useRoute('rules.list', {}), moves = useRoute('moves.list', gen1 ? {} : null).data?.moves;
  // (once their calendar lives here the older one's rule is off already, whatever ours is set to. Not known yet, nothing's said of it)
  const known = gen1 && (me.value!.has.older === 'here' || !!moves?.length), theirs = known && !!moves && !moves.some((m) => m.id === 'diary' && m.parts.some((p) => p.id === 'gen1-calendar' && p.state === 'moved'));
  return <Stack><NeedsConnection>Changing a rule needs a connection.</NeedsConnection><Ready of={all} what="Your rules">{({ rules }) => <Stack gap={3}><Text size={2} tone="mut">{modesSaid.map(([name, does], i) => <span key={name}>{i ? ' ' : ''}<b>{name}</b>{`: ${does}`}</span>)}</Text>{rules.map((r) => <One key={r.id} of={r} known={known} theirs={theirs} />)}</Stack>}</Ready></Stack>;
}
function One({ of, known, theirs }: { of: Rule; /** they've had the older InFlite, or have something in it: one that was only made for them is never spoken of */ known: boolean; /** the older InFlite may still be going by a rule of its own */ theirs: boolean }) {
  const { now, zone } = useNow(), mode = useLatest(async (to: Rule['mode']) => { await call('rules.set', { params: { id: of.id }, body: { mode: to } }); await refresh((n) => n === 'rules.list' || n === 'day.get'); }), r = { ...of, mode: mode.shown ?? of.mode }, said = [modeSaid(r), of.last && `It last did something ${whenSaid(of.last, zone, now)}.`, twinSaid(r, theirs || r.mode !== 'quiet' && known)].filter(Boolean).join(' ');
  return <Card title={of.label}><Stack gap={3}><Text size={2}>{of.detail}</Text><Choice label={of.label} value={r.mode} onChange={mode.put} options={MODES} />{said && <Text size={2} live>{said}</Text>}<Trouble of={mode.error} /></Stack></Card>;
}
