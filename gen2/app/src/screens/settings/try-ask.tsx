// Settings, This iPhone, Try Ask out: made-up questions about a made-up life, asked of the Ask that's on this phone and marked by InFlite.
// What it comes to is here to read, and to copy for whoever's putting Ask right. Only in the app, and only where the phone can think.
import { useEffect } from 'preact/hooks';
import { Button, Card, Empty, Label, Line, Progress, Row, Rows, Stack, Text, Waiting, say } from '@inflite/ui';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { dateName, dayAt, timeAt } from '../../parts/words.ts';
import { QUESTIONS } from '../ask/trial/questions.ts';
import { asText, bySort, pace, right, type Result, type Row as Asked } from '../ask/trial/run.ts';
import { before, going, look, start, stop } from '../ask/trial/start.ts';
import { hello } from '../../native.ts';

export default function TryAsk() {
  const doing = useDoing(), now = going.value, was = before.value; useEffect(look, []);
  if (!hello.value?.can.mind) return <Empty title="Not on this iPhone">Ask can only be tried out where it thinks for itself, and this iPhone hasn’t what it takes.</Empty>;
  if (now) return <Going at={now.result} asks={now.now?.asks ?? now.how?.now?.says} how={now.how} />; if (doing.busy) return <Waiting label="Getting Ask ready" />;
  const go = () => { void doing.run(start).then((r) => { if (r.ok && r.got) say(r.got); }); };
  return <Stack gap={4}><Text tone="mut">{`Asks it ${QUESTIONS.length} things about a made-up life, and marks each answer. Nothing of yours is read, changed or sent, and what comes of it stays on this iPhone until you copy it. Give it about ten minutes, with InFlite open.`}</Text>
    <Line><Button kind={was ? undefined : 'go'} onClick={go}>{was ? 'Try it again' : 'Try Ask out'}</Button></Line><Trouble of={doing.error} />{was && <Came of={was} />}</Stack>;
}
function Going({ at: r, asks, how }: { at: Result; asks?: string; how?: { read: number; of: number } }) {
  const n = Math.min(r.of, r.rows.length + 1), wrong = r.rows.length - right(r);
  return <Stack gap={4}><Progress label={how ? `Reading ${Math.min(how.of, how.read + 1)} of ${how.of}` : `Question ${n} of ${r.of}`} value={how ? how.read / how.of : r.rows.length / r.of} />{asks && <Text>{`“${asks}”`}</Text>}<Text tone="mut">{`${r.rows.length ? `${right(r)} right and ${wrong} wrong so far. ` : ''}You can look at something else in InFlite, but keep it open.`}</Text><Line><Button onClick={stop}>Stop</Button></Line></Stack>;
}
/** The day it was, the hour, and what answered. */
export const whenOf = (r: Result, zone: string, today: string) => `${dateName(dayAt(zone, r.at), today)} at ${timeAt(zone, new Date(r.at).toISOString())}`;
function Came({ of: r }: { of: Result }) {
  const { zone, today } = useNow(), when = whenOf(r, zone, today), bad = r.rows.filter((x) => x.wrong.length), copy = async () => { try { await navigator.clipboard.writeText(asText(r, when)); say('Copied'); } catch { say('It couldn’t be copied. Try once more.'); } };
  return <Stack gap={4}><Card title={`${right(r)} of ${r.rows.length} right`} actions={<Button onClick={() => { void copy(); }}>Copy</Button>}><Stack gap={2}><Text>{`${when}${r.stopped ? `. Stopped before the other ${r.of - r.rows.length}` : ''}. ${pace(r)}`}</Text><Text size={2}>{`${r.model}, iOS ${r.ios}`}</Text></Stack></Card>
    <div><Label>How it did</Label><Rows>{bySort(r).map((s) => <Row key={s.sort} title={s.name} end={`${s.right} of ${s.of}`} />)}</Rows></div>
    {bad.length > 0 && <div><Label>What went wrong</Label><Stack gap={3}>{bad.map((x) => <Wrong key={x.id} of={x} />)}</Stack></div>}</Stack>;
}
const Wrong = ({ of: x }: { of: Asked }) => <Card title={`“${x.asks}”`}><Stack gap={2}><Text>{x.wrong.map((w) => `${w}.`).join(' ')}</Text>{x.said && <Text size={2}>{`It said: ${x.said.replace(/\n+/g, '. ').replace(/([.?!])\.(?= )/g, '$1')}`}</Text>}</Stack></Card>;
