// Being ill, hurt or away, said in a press or two: each a sheet that says what it would do to the plan before it's done, and when it's somebody else's to look at.
import type { ComponentChildren } from 'preact'; import { useState } from 'preact/hooks';
import { Button, Card, Choice, Field, Line, Outcome, Picks, RoundButton, Season as Picture, Sheet, Stack, Text } from '@inflite/ui';
import type { FitSettings, Stretch } from '@inflite/contract';
import { online } from '../../data.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { addDays, dateName } from '../../parts/words.ts';
import { breakId, dropBreak, setBreak, useSeason, useTry } from './reads.ts';
import { HURTS, ILLS, badIn, betterOf, costSaid, heightsIn, hurtOf, illOf, monthsIn, nowIn, offSaid, stillOf, weeksIn, wrongDays, type Bad, type Ill, type Off, type Part } from './season-words.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

const NEEDS = <NeedsConnection>Changing your plan needs a connection.</NeedsConnection>;
/** What it would do, and the one button that does it. `was`: it's one they've said already, that's got worse. */
function useOff(of: Off | null, onClose: () => void, had?: Stretch) {
  const off = of && had ? { ...of, stretch: { ...of.stretch, from: had.from } } : of, [id] = useState(breakId);
  const was = useSeason(), tried = useTry(off && { do: 'break', ...off.stretch }), d = useDoing(), cost = tried.ready && !off?.open ? costSaid(was.data?.season, tried.of?.season) : null;
  const go = async () => { if (off && (await d.run(() => setBreak(off.stretch, had ?? null, undefined, id))).ok) onClose(); };
  return { was: was.data?.season, then: tried.of?.season, d, said: off && <Outcome title={off.title} detail={[off.detail, cost].filter(Boolean).join(' ')} care={off.care} />,
    foot: <><Button kind="sun" disabled={!off || !!d.busy || !online.value} onClick={() => { void go(); }}>{d.busy ? 'Changing it' : off?.press ?? 'Change my plan'}</Button><Button onClick={onClose}>Not now</Button></> };
}
export function HurtSheet({ settings, was, onClose }: { settings: Pick<FitSettings, 'run' | 'swim'>; was?: Stretch; onClose: () => void }) {
  const { today } = useNow(), [part, set] = useState<Part | ''>(was ? HURTS.find((x) => x.label === was.name)?.value ?? 'other' : ''), [bad, how] = useState<Bad | ''>(''), { d, said, foot } = useOff(part && bad ? hurtOf(part, bad, today, settings) : null, onClose, was);
  return <Sheet title="What hurts?" onClose={onClose} footer={foot}><SheetIs a="f" /><Stack gap={3}><Picks label="What hurts?" value={part} onChange={set} options={HURTS} />{part && <Picks named label="How bad is it?" as="list" value={bad} onChange={how} options={badIn(part)} />}{said}<Trouble of={d.error} />{NEEDS}</Stack></Sheet>;
}
export function IllSheet({ had, onClose }: { had?: Stretch; onClose: () => void }) {
  const { today } = useNow(), [since, set] = useState<'0' | '1' | 'more'>('0'), [day, on] = useState(addDays(today, -2)), [is, be] = useState<Ill | ''>(''), from = had ? had.from : since === 'more' ? day <= today && day >= addDays(today, -60) ? day : null : addDays(today, -Number(since)), { was, then, d, said, foot } = useOff(is && from ? illOf(is, from, today) : null, onClose, had);
  return <Sheet title="Sorry you’re ill" onClose={onClose} footer={foot}><SheetIs a="f" /><Stack gap={3}>{!had && <Picks named label="Since when?" value={since} onChange={set} options={[{ value: '0', label: 'Today' }, { value: '1', label: 'Yesterday' }, { value: 'more', label: 'Longer' }]} />}{!had && since === 'more' && <Field label="Which day did it start?" type="date" value={day} onInput={on} error={from ? undefined : 'Choose a day in the last two months.'} />}
    <Picks named label="What is it?" value={is} onChange={be} options={ILLS} />{was && then && is && <Picture small light="dawn" title="" label="Your season with this in it, beside your season as it was" weeks={weeksIn(then)} was={heightsIn(was)} now={nowIn(then)} months={monthsIn(then)} />}{said}<Trouble of={d.error} />{NEEDS}</Stack></Sheet>;
}

/** On the front page: a way to say so, and once it's said, a way to say it's over. They're asked how it is when it's time, until they say. */
export function HowItIs({ off, settings, first }: { off: Stretch | null; settings: Pick<FitSettings, 'run' | 'swim'>; /** what else there is to press, before these in their row */ first?: ComponentChildren }) {
  const { today } = useNow(), [sheet, open] = useState<'ill' | 'hurt' | null>(null), d = useDoing(), said = off && offSaid(off, today), sheets = sheet === 'ill' ? <IllSheet had={said && off ? off : undefined} onClose={() => open(null)} /> : sheet === 'hurt' && <HurtSheet was={said && off ? off : undefined} settings={settings} onClose={() => open(null)} />;
  if (off && said) { const over = betterOf(off, today); return <>{first && <Line gap={2}>{first}</Line>}<Card title={said.title} actions={<><Button kind={said.asks ? 'sun' : undefined} disabled={!!d.busy || !online.value} onClick={() => { void d.run(() => over ? setBreak(over, off, 'Good. Easy days first') : dropBreak(off, 'Good')); }}>{said.better}</Button>{said.still && <Button disabled={!!d.busy || !online.value} onClick={() => { void d.run(() => setBreak(stillOf(off, today), off, 'A few days more, then')); }}>{said.still}</Button>}{said.worse && <Button disabled={!!d.busy || !online.value} onClick={() => open(off.kind === 'ill' ? 'ill' : 'hurt')}>It’s got worse</Button>}</>}>{(said.detail || d.error) && <Stack gap={2}>{said.detail && <Text>{said.detail}</Text>}<Trouble of={d.error} /></Stack>}</Card>{sheets}</>; }
  return <><Line gap={2}>{first}<RoundButton glyph="ill" label="I’m ill" popup="dialog" onClick={() => open('ill')} /><RoundButton glyph="plaster" label="Something hurts" popup="dialog" onClick={() => open('hurt')} /></Line>{sheets}</>;
}

/** Time away, or a busy stretch: a new one, or one that's changed. */
export function AwaySheet({ of, onClose }: { of?: Stretch; onClose: () => void }) {
  const { today } = useNow(), [kind, be] = useState<'away' | 'busy'>(of?.kind === 'busy' ? 'busy' : 'away'), [name, call] = useState(of?.name ?? ''), [from, on] = useState(of?.from ?? addDays(today, 7)), [to, until] = useState(of?.to ?? addDays(today, 13)), [some, train] = useState(of?.kind === 'away' && of.share ? '.4' : '0'), [tried, tries] = useState(false), d = useDoing(), [id] = useState(breakId), wrong = wrongDays(from, to, today), bad = tried ? wrong : {}, says = (f: string) => d.error?.field === f ? d.error.message : undefined;
  const save = async () => { tries(true); if (wrong.from || wrong.to) return; if ((await d.run(() => setBreak({ kind, from, to, ...(name.trim() ? { name: name.trim() } : {}), share: kind === 'busy' ? .5 : Number(some) }, of ?? null, undefined, id))).ok) onClose(); }, remove = async () => { if ((await d.run(() => dropBreak(of!, 'Taken out'))).ok) onClose(); };
  return <Sheet title={of ? of.name ?? (kind === 'away' ? 'Away' : 'Busy') : 'Away, or busy'} onClose={onClose} footer={<>{of && <Button disabled={!!d.busy || !online.value} onClick={() => { void remove(); }}>Take it out</Button>}<Button kind="sun" disabled={!!d.busy || !online.value} onClick={() => { void save(); }}>{d.busy ? 'Saving it' : of ? 'Save' : 'Add it'}</Button></>}><SheetIs a="f" /><Stack gap={3}>
    <Choice label="What is it?" value={kind} onChange={be} options={[{ value: 'away', label: 'Away' }, { value: 'busy', label: 'Busy' }]} /><Field label={kind === 'away' ? 'Where to?' : 'What with?'} value={name} onInput={call} maxLength={60} hint="If you’d like it on the picture." /><Field label="From" type="date" value={from} onInput={on} error={bad.from ?? says('from')} /><Field label="Until" type="date" value={to} onInput={until} error={bad.to ?? says('to')} />
    {kind === 'away' ? <Picks named label="Will you train?" as="even" value={some} onChange={train} options={[{ value: '0', label: 'No' }, { value: '.4', label: 'A little' }]} /> : <Text size={2} tone="mut">Your sessions are about half as long while it lasts.</Text>}<Trouble of={d.error} but={['from', 'to']} />{NEEDS}</Stack></Sheet>;
}
/** One that's in the way already, opened: being ill or hurt is ended, and anything else is changed. */
export function StretchSheet({ of, onClose }: { of: Stretch; onClose: () => void }) {
  const { today } = useNow(), d = useDoing(); if (of.kind === 'away' || of.kind === 'busy') return <AwaySheet of={of} onClose={onClose} />; const said = offSaid(of, today)!, over = betterOf(of, today);
  return <Sheet title={of.kind === 'ill' ? 'You’re ill' : of.name ?? 'Something hurts'} onClose={onClose} footer={<><Button kind="sun" disabled={!!d.busy || !online.value} onClick={() => { void d.run(() => over ? setBreak(over, of, 'Good. Easy days first') : dropBreak(of, 'Good')).then((r) => { if (r.ok) onClose(); }); }}>{said.better}</Button><Button onClick={onClose}>Not yet</Button></>}><SheetIs a="f" /><Stack gap={2}><Text>{`Since ${dateName(of.from, today)}. ${said.detail ?? 'Your plan goes round it until you’re better.'}`}</Text><Trouble of={d.error} />{NEEDS}</Stack></Sheet>;
}
