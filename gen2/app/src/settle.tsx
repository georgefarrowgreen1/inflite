// Two devices changed the same words, or a change couldn't be saved: only the person can say what should happen.
import { useState } from 'preact/hooks';
import { Button, Card, Empty, Label, Line, Sheet, Stack, Text } from '@inflite/ui';
import { problems, type Problem } from './data.ts';

/** Someone's words, without their markup: enough to tell two versions apart. A list is its lines. */
export function wordsOf(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => typeof x === 'object' && x && 'text' in x ? `${(x as { done?: boolean }).done ? '✓ ' : ''}${String((x as { text: unknown }).text)}` : String(x)).join('\n');
  if (typeof v !== 'string') return ''; const d = new DOMParser().parseFromString(v.replace(/<(br|\/p|\/li|\/h\d|\/div)\b[^>]*>/gi, '$&\n'), 'text/html'); return (d.body.textContent ?? '').trim();
}
function One({ p }: { p: Problem }) {
  const [busy, set] = useState(false), pick = (how: Parameters<Problem['answer']>[0]) => () => { set(true); void p.answer(how).catch(() => {}).finally(() => set(false)); };
  if (p.kind === 'refused') return <Card title={p.title || 'Something without a title'} actions={<><Button onClick={pick('again')} disabled={busy}>Try again</Button><Button kind="bad" onClick={pick('drop')} disabled={busy}>Let it go</Button></>}>{p.message}</Card>;
  if (p.kind === 'gone') return <Card title={p.title || 'Something without a title'} actions={<><Button onClick={pick('again')} disabled={busy}>Keep it as a new one</Button><Button kind="bad" onClick={pick('drop')} disabled={busy}>Let it go</Button></>}>{p.message}</Card>;
  const sealed = p.clashes.some((c) => c.field === 'sealed') || p.theirs?.sealed;
  return <Stack><Text strong>{p.message}</Text>
    {sealed ? <Text tone="mut">It’s sealed, so its words aren’t shown here. Keep both if you aren’t sure.</Text> : p.clashes.map((c) => <Stack key={c.field}><Label>On this device</Label><Card>{wordsOf(c.mine).slice(0, 1200) || 'Nothing'}</Card><Label>On the other one</Label><Card>{wordsOf(c.theirs).slice(0, 1200) || 'Nothing'}</Card></Stack>)}
    <Line><Button kind="go" onClick={pick('both')} disabled={busy}>Keep both</Button><Button onClick={pick('mine')} disabled={busy}>Keep this device’s</Button><Button onClick={pick('theirs')} disabled={busy}>Keep the other</Button></Line></Stack>;
}
export default function Settle({ onClose }: { onClose: () => void }) {
  const all = problems.value;
  return <Sheet title={all.length === 1 ? 'One thing to decide' : 'To decide'} onClose={onClose}>{all.length ? <Stack>{all.map((p) => <One key={p.n} p={p} />)}</Stack> : <Empty title="All settled" action={<Button onClick={onClose}>Close</Button>}>Everything’s saved.</Empty>}</Sheet>;
}
