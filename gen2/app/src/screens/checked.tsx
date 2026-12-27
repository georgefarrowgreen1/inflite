// What was checked: a plan whose times InFlite chose, with what an assistant had first and why that was moved, what was looked at, and what couldn't be.
import { Button, Detail, Heed, Label, Rows, Stack, Text, Thing, type GlyphName } from '@inflite/ui';
import { useRoute } from '../data.ts';
import type { ScreenProps } from '../router.ts';
import { NONE, UNSURE, clashSaid, hadSaid, lookedAt, nowSaid, type Checked } from '../parts/checked-said.ts';
import { useNow } from '../parts/now.ts';
import { Gone, Ready } from '../parts/state.tsx';

const glyphOf = (t: Checked['things'][number]): GlyphName => t.type === 'task' ? 'check' : t.type === 'event' ? 'day' : t.sport === 'ride' ? 'bike' : t.sport === 'run' || t.sport === 'walk' ? 'shoes' : 'fitness';
export default function WasChecked({ params }: ScreenProps) {
  const r = useRoute('plans.checked', { params: { id: params.id! } }); if (r.error?.code === 'not_found' && !r.data) return <Gone what="That plan" href="/ask" back="Go to Ask" />;
  return <Ready of={r} what="What was checked" lines={5}>{(w) => <Looked id={params.id!} of={w} />}</Ready>;
}
function Looked({ id, of: w }: { id: string; of: Checked }) {
  // (what it runs into that the app can't see: asked for by the person's own screens alone)
  const c = useNow(), hit = useRoute('plans.hidden', w.waiting ? { params: { id } } : null), into = hit.data?.clashes ?? [], better = w.things.filter((t) => t.had && t.times.length), none = w.things.filter((t) => t.none), n = w.things.length;
  const steps = w.things.map((t) => ({ id: t.key, item: { type: t.type, title: t.title, data: { sport: t.sport }, starts: t.times[0]?.start } }));
  return <Detail title="What was checked" lead={w.by ? `${w.title}, planned by ${w.by}` : w.title}><Stack>
    {into.map((x) => <Heed key={x.step}>{clashSaid(x, steps, w.by ?? 'The app', c)}</Heed>)}
    {w.waiting && !hit.data && hit.error && <Heed>{UNSURE}</Heed>}
    {better.length > 0 && <div><Label>{`InFlite found ${better.length === 1 ? 'a better time' : 'better times'} for ${better.length}`}</Label><Rows>{better.map((t) => <Thing key={t.key} wrap glyph={glyphOf(t)} title={t.title} detail={<>{hadSaid(t, w.by, c)}<br /><Text as="span" size={2} strong>{nowSaid(t, c)}</Text></>} />)}</Rows></div>}
    {none.length > 0 && <div><Label>{none.length === 1 ? 'One has no time that works' : `${none.length} have no time that works`}</Label><Rows>{none.map((t) => <Thing key={t.key} wrap glyph={glyphOf(t)} title={t.title} detail={NONE[t.none!]} />)}</Rows></div>}
    <div><Label>{n > 1 ? `Looked at for all ${n}` : 'Looked at'}</Label><Rows>{lookedAt(w).map((x) => <Thing key={x.title} wrap glyph={x.glyph} title={x.title} detail={x.not} />)}</Rows></div>
    {w.waiting && <Button wide href={`/ask/plan/${id}`}>See the plan</Button>}</Stack></Detail>;
}
