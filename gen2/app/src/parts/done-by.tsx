// What an app has done: a visit at a time, with Undo on each thing it changed and one for all of a visit. It goes on the
// app's own page. What it opened is named as it's called now; what it searched for isn't kept, so it isn't here.
import { useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Banner, Button, Label, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { useRoute } from '../data.ts';
import { undoPlan, undoing } from './acts.tsx';
import { useNow } from './now.ts';
import { whenSaid } from './said.ts';
import { Failed } from './state.tsx';
import { undoVisit, visits } from './visits.ts';
import { cap, listOf, timeAt } from './words.ts';
type Did = AnswerOf<'access.did'>['did'][number];

const FEW = 3, SOME = 5; export const named = (d: Did) => d.titles.length > SOME ? `${d.titles.slice(0, SOME).join(', ')} and ${d.titles.length - SOME} more` : listOf(d.titles);
/** `id`: its access, as it is in `access.list`. */
export function DoneBy({ id, name }: { id: string; name: string }) {
  const r = useRoute('access.did', { params: { id } }), { zone, now } = useNow(), [every, show] = useState(false), [busy, set] = useState(''), [not, left] = useState<string[]>([]);
  if (!r.data) return r.error ? <Failed error={r.error} what={`What ${name} has done`} onRetry={() => { void r.refresh(); }} /> : null; const all = visits(r.data.did, zone), seen = every ? all : all.slice(0, FEW);
  const doing = async (key: string, f: () => Promise<unknown>) => { if (busy) return; set(key); left([]); try { await f(); await r.refresh(); } finally { set(''); } }, back = (v: Did[]) => doing(v[0]!.at, async () => { const x = await undoVisit(v, undoing); left(x.not); if (x.done) say(x.not.length ? 'The rest was put back' : 'Put back'); });
  return <Stack gap={3}><Label>What it’s done</Label>{!all.length && <Text tone="mut">Nothing in the last thirty days.</Text>}
    {not.length > 0 && <Banner tone="bad">{`This couldn’t all be put back, as it’s been changed since: ${listOf(not)}.`}</Banner>}
    {seen.map((v) => { const from = v.at(-1)!, key = v[0]!.at; return <section key={key} aria-label={cap(whenSaid(from.at, zone, now))}><Label end={v.filter((d) => d.undo).length > 1 && <Button kind="plain" disabled={!!busy} onClick={() => { void back(v); }}>Undo all</Button>}>{cap(whenSaid(from.at, zone, now))}</Label>
      <Rows>{v.map((d, i) => <Row key={`${d.at}${i}`} wrap title={d.say} detail={[timeAt(zone, d.at), named(d)].filter(Boolean).join('. ')} end={d.undo ? <Button disabled={!!busy} label={`Undo: ${d.titles[0] ?? d.say}`} onClick={() => { void doing(key, () => undoPlan(d.undo!)); }}>Undo</Button> : undefined} />)}</Rows></section>; })}
    {all.length > seen.length && <Button kind="plain" onClick={() => show(true)}>{`Show all ${all.length} visits`}</Button>}
    <Text size={2} tone="mut">Kept for thirty days. What it searched for, and what it read, never is.</Text></Stack>;
}
