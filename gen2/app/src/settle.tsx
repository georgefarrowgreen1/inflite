// Two devices changed the same words, or a change couldn't be saved: only the person can say what should happen.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Empty, Label, Line, Sheet, Stack, Text } from '@inflite/ui';
import { problems, type Problem } from './data.ts';
import { gistOf, plainOf, type Doc, type Words } from './parts/note.ts';
import { openHere } from './parts/sealed.ts';

/** Someone's words, without their markup: enough to tell two versions apart. A list is its lines. */
export function wordsOf(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => typeof x === 'object' && x && 'text' in x ? `${(x as { done?: boolean }).done ? '✓ ' : ''}${String((x as { text: unknown }).text)}` : String(x)).join('\n');
  if (typeof v !== 'string') return ''; const d = new DOMParser().parseFromString(v.replace(/<(br|\/p|\/li|\/h\d|\/div)\b[^>]*>/gi, '$&\n'), 'text/html'); return (d.body.textContent ?? '').trim();
}
/** Both versions of a sealed note, when this device can open them. They're only shown, never kept. */
function useBoth(p: Problem, sealed: boolean): [Words, Words] | null { const [both, set] = useState<[Words, Words] | null>(null); useEffect(() => { let on = true; if (sealed && p.mine && p.theirs) void Promise.all([openHere(p.mine as Doc), openHere(p.theirs as Doc)]).then(([a, b]) => { if (on && a && b) set([a, b]); }, () => {}); return () => { on = false; }; }, [p.n, sealed]); return both; }
const Version = ({ w }: { w: Words }) => <Card title={w.title || 'Untitled'}>{(w.body ? plainOf(w.body) : gistOf(w)).slice(0, 1200) || 'Nothing'}</Card>;
function One({ p }: { p: Problem }) {
  const sealed = p.kind === 'both-edited' && (p.clashes.some((c) => c.field === 'sealed') || !!p.theirs?.sealed), both = useBoth(p, sealed);
  const [busy, set] = useState(false), pick = (how: Parameters<Problem['answer']>[0]) => () => { set(true); void p.answer(how).catch(() => {}).finally(() => set(false)); };
  if (p.kind === 'refused') return <Card title={p.title || 'Something without a title'} actions={<><Button onClick={pick('again')} disabled={busy}>Try again</Button><Button kind="bad" onClick={pick('drop')} disabled={busy}>Let it go</Button></>}>{p.message}</Card>;
  if (p.kind === 'gone') return <Card title={p.title || 'Something without a title'} actions={<><Button onClick={pick('again')} disabled={busy}>Keep it as a new one</Button><Button kind="bad" onClick={pick('drop')} disabled={busy}>Let it go</Button></>}>{p.message}</Card>;
  return <Stack><Text strong>{p.message}</Text>
    {both ? <><Label>On this device</Label><Version w={both[0]} /><Label>On the other one</Label><Version w={both[1]} /></> : sealed ? <Text tone="mut">It’s sealed, so its words aren’t shown here. Keep both if you aren’t sure.</Text> : p.clashes.map((c) => <Stack key={c.field}><Label>On this device</Label><Card>{wordsOf(c.mine).slice(0, 1200) || 'Nothing'}</Card><Label>On the other one</Label><Card>{wordsOf(c.theirs).slice(0, 1200) || 'Nothing'}</Card></Stack>)}
    <Line><Button kind="go" onClick={pick('both')} disabled={busy}>Keep both</Button><Button onClick={pick('mine')} disabled={busy}>Keep this device’s</Button><Button onClick={pick('theirs')} disabled={busy}>Keep the other</Button></Line></Stack>;
}
export default function Settle({ onClose }: { onClose: () => void }) {
  const all = problems.value;
  return <Sheet title={all.length === 1 ? 'One thing to decide' : 'To decide'} onClose={onClose}>{all.length ? <Stack>{all.map((p) => <One key={p.n} p={p} />)}</Stack> : <Empty title="All settled" action={<Button onClick={onClose}>Close</Button>}>Everything’s saved.</Empty>}</Sheet>;
}
