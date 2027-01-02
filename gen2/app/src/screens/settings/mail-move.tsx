// Bringing their mail across from the older InFlite: how far it's got, the numbers on both sides, and whatever's theirs to
// do next. One block on the page every move shares. Its words are in ../../parts/crossing.ts.
import type { FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Checklist, CopyBox, Facts, Label, Line, Progress, Row, Rows, Sheet, Stack, Steps, Text, WholeTick, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../../data.ts';
import { asideSaid, finished, loudSaid, numbersOf, oldSaid, sinceSaid, stageOf, stepsOf, troubleOf, underWay, unread, wordsOf, type Crossing, type Move, type Press, type Stage } from '../../parts/crossing.ts';
import { Trouble, useDoing, type Doing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { whenSaid } from '../../parts/said.ts';
import { timeAt } from '../../parts/words.ts';

const look = () => refresh((n) => n === 'mail.crossing' || n === 'moves.list'), SLOW = 10 * 60_000;
/** `main`: its button may be the page's lime one. */
export const MailMove: FunctionComponent<{ main?: boolean }> | null = ({ main = true }) => {
  const mine = me.value?.role === 'owner', moves = useRoute('moves.list', mine ? {} : null).data?.moves, move = moves?.find((m) => m.id === 'mail'), none = !mine || !!moves && !move, route = useRoute('mail.crossing', none ? null : {});
  return none ? null : <Ready of={route} what="Your mail’s move" lines={4}>{(crossing) => <Block c={crossing} m={move} at={route.at} main={main} />}</Ready>;
};

function Block({ c, m, at, main }: { c: Crossing; m?: Move; at: number; main: boolean }) {
  const { now, zone } = useNow(), [pressed, press] = useState<Press | null>(null), [leaving, leave] = useState(false), doing = useDoing(), stage = stageOf(c, m, pressed), words = wordsOf(stage, c, zone, now), steps = stepsOf(stage, c, m), trouble = troubleOf(c, m), done = finished(c), all = c.counts[0];
  // (soon while something's happening, and now and then while it waits for them or for a letter: never while nobody's looking)
  const waits = unread(c), every = underWay(stage, c, m, pressed) ? 3000 : stage === 'here' && !done || stage === 'returned' && !!all && all.there < all.here ? 60_000 : 0; useEffect(() => { if (!every) return; const t = setInterval(() => { if (document.visibilityState === 'visible' && online.peek()) void look(); }, every); return () => clearInterval(t); }, [every]);
  const go = async (step: Exclude<Press, 'back'>, said?: string) => { const r = await doing.run(() => confirmThen(() => call('moves.start', { params: { id: 'mail' }, body: { step } })), step); if (!r.ok) return; press(step); await look(); if (said) say(said); }, back = async () => { const r = await doing.run(() => confirmThen(() => call('moves.back', { params: { id: 'mail' } })), 'back'); if (!r.ok) return; press('back'); leave(false); await look(); };
  const of = stage === 'copying' && all && all.there > 0 ? all : null, by = busyWith(stage);
  // (before it's begun it's a block like any other, with the steps as what will happen; and once it's going they're how far it's got)
  const offered = stage === 'offered'; return <section aria-label={words.title}><Stack gap={4}>{(offered || !steps.length) && <Stack gap={2}><Text size={4} strong as="h2">{words.title}</Text>{words.says.map((s) => <Text key={s} tone="mut">{s}</Text>)}</Stack>}
    {steps.length > 0 && <Checklist title={offered ? 'What happens' : words.title} detail={offered ? undefined : words.says.join(' ')} items={steps} />}
    {of && <Progress label={`Copied ${of.here.toLocaleString('en-GB')} of ${of.there.toLocaleString('en-GB')}`} value={Math.min(1, of.here / of.there)} />}
    {stage === 'returning' && all && all.here > 0 && <Progress label="Taken back" value={Math.min(1, all.there / all.here)} />}
    {trouble && <Banner tone="bad">{trouble}</Banner>}
    {(stage === 'ready' || stage === 'differs' || stage === 'stopped') && <Numbers of={c} />}
    {stage === 'here' && m?.parts[0]?.needs === 'notify' && <Stack gap={3}><Banner>{m.parts[0].note ?? 'Nothing here can tell you about new mail yet.'}</Banner><Line><Button kind={main ? 'go' : undefined} href="/settings/notifications">Turn on notifications</Button></Line></Stack>}
    {stage === 'here' && <Here c={c} now={now} zone={zone} doing={doing} go={(step, said) => { void go(step, said); }} />}
    {stage === 'here' && c.stuck.length > 0 && <div><Label>Not here yet</Label><Text tone="mut">{asideSaid(c)}</Text><Stuck of={c} /></div>}
    {stage === 'returned' && <>{waits.length > 0 && <div><Label>It hasn’t read these, so they’re kept here</Label><Rows>{waits.map((x, i) => <Row key={`${x.what}${i}`} wrap title={x.what} detail={x.why} />)}</Rows></div>}{c.left.map((s) => <Text key={s} tone="mut">{s}</Text>)}</>}
    {!by && <Acts stage={stage} m={m} lime={main ? 'go' : undefined} doing={doing} go={(step) => { void go(step); }} onBack={() => { doing.clear(); leave(true); }} />}
    {!leaving && <Trouble of={doing.error} />}
    {at > 0 && !done && <Text size={2} tone="mut">{`Looked at ${timeAt(zone, new Date(at).toISOString())}.`}</Text>}
    {leaving && <GoBack left={c.left.length ? c.left : m?.left ?? []} doing={doing} onGo={() => { void back(); }} onClose={() => leave(false)} />}</Stack></section>;
}
/** It's going by itself, with nothing of theirs to press. */
const busyWith = (s: Stage) => s === 'copying' || s === 'looking' || s === 'switching' || s === 'returning';

function Acts({ stage, m, lime, doing, go, onBack }: { stage: Stage; m?: Move; lime?: 'go'; doing: Doing; go: (step: 'copy' | 'switch' | 'again') => void; onBack: () => void }) {
  const off = !!doing.busy || !online.value, trying = m?.state === 'moving', copy = (label: string, kind?: 'go') => <Button kind={kind} disabled={off} onClick={() => go('copy')}>{doing.busy === 'copy' ? 'Starting' : label}</Button>;
  return <Line gap={2}>{stage === 'offered' && copy('Copy my mail', lime)}{stage === 'stopped' && copy('Try again', lime)}{/* (what it had given up on is only tried afresh when it's asked for again) */}{stage === 'differs' && !trying && <Button kind={lime} disabled={off} onClick={() => go('again')}>{doing.busy === 'again' ? 'Starting' : 'Try again'}</Button>}{stage === 'ready' && <><Button kind={lime} disabled={off} onClick={() => go('switch')}>{doing.busy === 'switch' ? 'Switching' : 'Switch to this InFlite'}</Button>{copy('Copy again')}</>}{stage === 'returned' && copy('Copy again')}{stage === 'here' && m?.canGoBack !== false && <Button kind="plain" disabled={!!doing.busy} label="Go back to the older InFlite with your mail" onClick={onBack}>Go back to the older InFlite</Button>}</Line>;
}
const Stuck = ({ of: c }: { of: Crossing }) => <Rows>{c.stuck.map((x, i) => <Row key={`${x.what}${i}`} wrap title={x.what} detail={x.why} />)}</Rows>;
/** Both sides, counted. Those that differ first, with what couldn't be brought and why. */
function Numbers({ of: c }: { of: Crossing }) {
  const { differ, alike } = numbersOf(c); return <>{differ.length > 0 && <div><Label>These differ</Label><Facts items={differ} /></div>}{c.stuck.length > 0 && <div><Label>What’s stuck</Label><Stuck of={c} /></div>}{alike.length > 0 && <div><Label>{differ.length ? 'These match' : 'There and here'}</Label><Facts items={alike} /></div>}</>;
}
/** After the switch: new mail's way here, the device that's told twice, and Day. */
function Here({ c, now, zone, doing, go }: { c: Crossing; now: number; zone: string; doing: Doing; go: (step: 'again' | 'spare', said?: string) => void }) {
  // (whichever comes first is the block's own title, so it isn't said again)
  const off = !!doing.busy || !online.value, one = c.loud === 1, slow = !!c.switched && now - Date.parse(c.switched) > SLOW, titled = !!c.direct && !c.loud; return <>
    {!c.direct && <Stack gap={3}><Text>To have it come straight here, in Cloudflare:</Text><Steps>{['Open Email, then Email Routing, then Routing rules.', 'By Catch-all address, press Edit.', 'Choose Send to a Worker, then this one, and save.']}</Steps><CopyBox label="The Worker’s name" value="inflite2-mail" /><Text size={2} tone="mut">Done that? Send yourself a message from another address: this changes when it comes.</Text>{c.old && <Text size={2} tone="mut">{`The last to come there was ${whenSaid(c.old, zone, now)}.`}</Text>}</Stack>}
    {c.direct && <Stack gap={1}><Text>{`Mail has come straight here since ${sinceSaid(c.direct, zone, now)}.`}</Text><Text tone="mut">{oldSaid(c, zone, now)}</Text></Stack>}
    {c.loud > 0 && <Stack gap={2}><Text>{c.direct ? `${one ? 'That one' : 'Those'} may tell you twice.` : `${loudSaid(c.loud)}, so ${one ? 'that one' : 'those'} may tell you twice.`}</Text><Text tone="mut">{`On ${one ? 'it' : 'each'}, open email.inflite.ai and sign out. This changes by itself.`}</Text><Line><Button disabled={off} onClick={() => go('spare', 'That’s noted')}>{doing.busy === 'spare' ? 'Noting that' : `I don’t have ${one ? 'it' : 'them'} any more`}</Button></Line></Stack>}
    {!c.told && (slow || !titled) && <Stack gap={2}>{!titled && <Text>Your calendar is still catching up.</Text>}{slow && <Line><Button disabled={off} onClick={() => go('again', 'Trying again')}>{doing.busy === 'again' ? 'Starting' : 'Try again'}</Button></Line>}</Stack>}</>;
}
function GoBack({ left, doing, onGo, onClose }: { left: string[]; doing: Doing; onGo: () => void; onClose: () => void }) {
  const [ready, set] = useState(false); return <Sheet of="mail" title="Go back to the older InFlite?" onClose={onClose} footer={<><Button onClick={onClose}>Stay</Button><Button kind="bad" disabled={!ready || !!doing.busy || !online.value} onClick={onGo}>{doing.busy === 'back' ? 'Going back' : 'Go back'}</Button></>}>
    <Steps>{['In Cloudflare, send the catch-all back to inflite-email.', 'Press Go back.']}</Steps><Text>Everything that’s come or been sent since goes there too. Half-written drafts stay here.</Text>{left.map((s) => <Text key={s} tone="mut">{s}</Text>)}
    <WholeTick label="The catch-all is back" detail="Or you never changed it" on={ready} onChange={set} /><NeedsConnection /><Trouble of={doing.error} /></Sheet>;
}
