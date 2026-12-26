// Two devices changed the same words, or a change couldn't be saved: only the person can say what should happen.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Empty, Label, Line, RouteLine, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { failed, problems, type Problem } from './data.ts';
import { wayOf } from '@inflite/fit/route/route.ts';
import { drawn, lineSaid } from './screens/fitness/route.ts';
import { count, distance, height, listOf } from './parts/words.ts';
import { gistOf, plainOf, type Doc, type Words } from './parts/note.ts';
import { useUnlock } from './parts/locked.tsx';
import { key, openHere, useOpened } from './parts/sealed.ts';

/** Someone's words, without their markup: enough to tell two versions apart. A list is its lines. */
export function wordsOf(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => typeof x === 'object' && x && 'text' in x ? `${(x as { done?: boolean }).done ? '✓ ' : ''}${String((x as { text: unknown }).text)}` : String(x)).join('\n');
  if (typeof v !== 'string') return ''; const d = new DOMParser().parseFromString(v.replace(/<(br|\/p|\/li|\/h\d|\/div)\b[^>]*>/gi, '$&\n'), 'text/html'); return (d.body.textContent ?? '').trim();
}
/** Both versions of a sealed note, when this device can open them. They're only shown, never kept. */
function useBoth(p: Problem, sealed: boolean): [Words, Words] | null { const [both, set] = useState<[Words, Words] | null>(null), open = key.value === 'open'; useOpened(p.n, sealed); useEffect(() => { let on = true; if (sealed && open && p.mine && p.theirs) void Promise.all([openHere(p.mine as Doc), openHere(p.theirs as Doc)]).then(([a, b]) => { if (on && a && b) set([a, b]); }, () => {}); return () => { on = false; }; }, [p.n, sealed, open]); return both; }
const Version = ({ w }: { w: Words }) => <Card title={w.title || 'Untitled'}>{(w.body ? plainOf(w.body) : gistOf(w)).slice(0, 1200) || 'Nothing'}</Card>;
/** A way that went two ways: its shape, and what tells it from the other. The parts of it say nothing one by one. */
function Way({ i }: { i: Item }) { const w = wayOf(i), box = w && drawn(w.line), names = (w?.stops ?? []).flatMap((s) => s.label ?? []), n = w?.stops?.length ?? 0; return !w ? <Card>Nothing</Card> : <Card title={[distance(w.distance), w.climb !== null && `${height(w.climb)} up`].filter(Boolean).join(', ')}><Stack gap={2}>{box && <RouteLine {...box} label={lineSaid(w.line, w.distance, w.climb)} />}<Text>{!n ? 'No stops' : names.length === n && n < 6 ? `Stops at ${listOf(names)}` : count(n, 'stop')}</Text></Stack></Card>; }
function One({ p }: { p: Problem }) {
  const sealed = p.kind === 'both-edited' && (p.clashes.some((c) => c.field === 'sealed') || !!p.theirs?.sealed), both = useBoth(p, sealed), shut = sealed && !both && key.value !== null && key.value !== 'open', opening = useUnlock(() => {});
  const [busy, set] = useState(false), pick = (how: Parameters<Problem['answer']>[0]) => () => { set(true); void p.answer(how).catch((e) => say(failed(e).message)).finally(() => set(false)); };
  const own = <Button onClick={pick('own')} disabled={busy}>Keep it in your own space</Button>;
  // (nothing let go is in the Bin, so it's said before it's pressed)
  const said = <Stack gap={2}><span>{p.message}</span>{p.loses && <Text size={2} tone="mut">{p.loses === 'it' ? 'If you let it go, it’s lost for good. It doesn’t go in the Bin.' : 'If you let it go, what you changed here is lost for good.'}</Text>}</Stack>;
  if (p.kind === 'refused') return <Card title={p.title || 'Something without a title'} actions={<>{p.own && own}<Button onClick={pick('again')} disabled={busy}>Try again</Button><Button kind="bad" onClick={pick('drop')} disabled={busy}>Let it go</Button></>}>{said}</Card>;
  if (p.kind === 'gone') return <Card title={p.title || 'Something without a title'} actions={<>{p.own ? own : p.again && <Button onClick={pick('again')} disabled={busy}>Keep it as a new one</Button>}<Button kind="bad" onClick={pick('drop')} disabled={busy}>{p.again ? 'Let it go' : 'Let the change go'}</Button></>}>{said}</Card>;
  return <Stack><Text strong>{p.message}</Text>
    {p.theirs && p.mine?.type === 'document' && p.mine.data.kind === 'route' ? <><Label>On this device</Label><Way i={p.mine} /><Label>On the other one</Label><Way i={p.theirs} /></> : both ? <><Label>On this device</Label><Version w={both[0]} /><Label>On the other one</Label><Version w={both[1]} /></> : sealed ? <><Text tone="mut">{shut ? 'It’s sealed. Open your sealed notes here to see both.' : 'It’s sealed, so its words aren’t shown here. Keep both if you aren’t sure.'}</Text>{opening.trouble}{opening.sheet}</> : p.clashes.map((c) => <Stack key={c.field}><Label>On this device</Label><Card>{wordsOf(c.mine).slice(0, 1200) || 'Nothing'}</Card><Label>On the other one</Label><Card>{wordsOf(c.theirs).slice(0, 1200) || 'Nothing'}</Card></Stack>)}
    <Line>{shut ? <Button kind="go" onClick={opening.open} disabled={opening.busy}>{opening.busy ? 'Opening' : 'Open them'}</Button> : <Button kind="go" onClick={pick('both')} disabled={busy}>Keep both</Button>}{!shut && <Button onClick={pick('mine')} disabled={busy}>Keep this device’s</Button>}<Button onClick={pick('theirs')} disabled={busy}>Keep the other</Button></Line></Stack>;
}
export default function Settle({ onClose }: { onClose: () => void }) {
  const all = problems.value;
  return <Sheet title={all.length === 1 ? 'One thing to decide' : 'To decide'} onClose={onClose}>{all.length ? <Stack>{all.map((p) => <One key={p.n} p={p} />)}</Stack> : <Empty title="All settled" action={<Button onClick={onClose}>Close</Button>}>Everything’s saved.</Empty>}</Sheet>;
}
