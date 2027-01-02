// On a connection's own page, for one that brings training in: its recordings still to come, those that couldn't be read, and for Strava whether
// what's recorded here goes there. Nothing for someone whose Fitness isn't here yet.
import { useState } from 'preact/hooks';
import { Button, Label, Line, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { online } from '../../data.ts';
import { askAgain, choose, useTold } from '../../screens/fitness/source-reads.ts'; import { missedSaid, stillOf, stillSaid, type Connection, type Told } from '../../screens/fitness/sources-said.ts';
import { Connect } from '../connect.tsx'; import { useLooked } from '../looked.ts'; import { Trouble, useDoing, useLatest } from '../doing.tsx'; import { useNow } from '../now.ts'; import { NeedsConnection } from '../state.tsx'; import { cap, dayShort } from '../words.ts';
import { SheetIs } from '../sheet-is.tsx';

export function FromHere({ of: c, all }: { of: Connection; all: Connection[] }) {
  const fit = useLooked(true, 60e3).data, here = fit?.home === 'here', told = useTold(here)?.find((t) => t.source === c.id), [open, set] = useState(false); if (!fit || !here) return null; const still = stillOf(c, told, all, fit.waiting);
  return <>{(still !== null || !!told?.missed) && <div><Label>Recordings</Label><Rows>{still !== null && <Row wrap title="Recordings" detail={stillSaid(still, c)} />}{!!told?.missed && <Row wrap title="Couldn’t be read" detail={missedSaid(told.missed)} onOpen={() => set(true)} />}</Rows></div>}
    {c.id === 'strava' && <Sends of={c} on={fit.settings.strava} notes={fit.settings.stravaNotes} />}{open && told && <Missed of={c} told={told} onClose={() => set(false)} />}</>;
}
export function Missed({ of: c, told, onClose }: { of: Connection; told: Told; onClose: () => void }) {
  const { today } = useNow(), doing = useDoing(), more = told.missed - told.unread.length, go = async () => { if (askAgain && (await doing.run(() => askAgain!(c.id))).ok) { const it = told.missed === 1 ? 'it' : 'them'; say(c.state === 'on' || c.state === 'failing' ? `InFlite is asking ${c.name} for ${it} again` : `InFlite asks ${c.name} for ${it} again once it’s going`); onClose(); } };
  return <Sheet of="" title="Couldn’t be read" onClose={onClose} footer={askAgain && <Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void go(); }}>{doing.busy ? 'Asking' : 'Try again'}</Button>}><SheetIs a="c" /><Stack><Text>{told.missed === 1 ? `${c.name} didn’t give a recording of this one that InFlite could read. Its figures are here, without a map or a chart.` : `${c.name} didn’t give recordings of these that InFlite could read. Their figures are here, without a map or a chart.`}</Text>
    <Rows>{told.unread.map((x) => <Row key={x.id} wrap title={x.title} detail={cap(dayShort(x.day, today))} href={`/fitness/activities/${encodeURIComponent(x.id)}`} />)}</Rows>{more > 0 && <Text size={2} tone="mut">{`And ${more.toLocaleString('en-GB')} from before these.`}</Text>}<NeedsConnection /><Trouble of={doing.error} /></Stack></Sheet>;
}
function Sends({ of: c, on, notes }: { of: Connection; on: boolean; notes: boolean }) {
  const it = useLatest((strava: boolean) => choose({ strava })), now = it.shown ?? on, too = useLatest((stravaNotes: boolean) => choose({ stravaNotes })), noted = too.shown ?? notes, [asking, ask] = useState(false);
  return <div><Label>What goes there</Label><Stack gap={2}><Rows><Row wrap title="Send what I record here to Strava" detail={now ? 'Each one goes once it’s saved, with its name. What comes from anywhere else doesn’t.' : 'Only what’s recorded or added in InFlite would go, with its name.'} end={<Switch label="Send what I record here to Strava" on={now} disabled={!online.value} onChange={it.put} />} />
    {now && <Row wrap title="Send my notes too" detail={noted ? 'What you write about one goes with it.' : 'What you write about one stays in InFlite.'} end={<Switch label="Send my notes too" on={noted} disabled={!online.value} onChange={too.put} />} />}</Rows><Trouble of={it.error ?? too.error} />
    {/* (someone who connected it before this was there hasn't agreed to it, and only Strava knows) */}
    {now && c.state !== 'signed-out' && <><Text size={2} tone="mut">Strava has to have agreed. If one doesn’t arrive, sign in to Strava again and leave “Upload your activities” ticked.</Text><Line><Button disabled={!online.value} onClick={() => ask(true)}>Sign in to Strava again</Button></Line></>}
    {asking && <Sheet of="" title="Sign in to Strava again" onClose={() => ask(false)}><SheetIs a="f" /><Connect of={c} again onDone={() => ask(false)} /></Sheet>}</Stack></div>;
}
