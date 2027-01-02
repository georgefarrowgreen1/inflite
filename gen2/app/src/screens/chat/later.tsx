// Sending later: choosing when, and what's waiting to go.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Field, Grid, Line, Option, Options, Sheet, Stack, Text, say } from '@inflite/ui';
import { changeLater, dropLater, retry, type Later } from '../../chat/index.ts';
import { inShort } from '../../chat/body.ts';
import { online } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { nowHere, useNow } from '../../parts/now.ts';
import { DAY, HOUR, MIN, addDays, count, dayAt, dayName, instantOn, isDay, timeAt } from '../../parts/words.ts';
import { Sure } from './sure.tsx';

type Clock = { now: number; zone: string; today: string };
const at = (c: Clock, day: string, time: string) => Date.parse(instantOn(c.zone, day, time)), whenSaid = (due: number, c: Clock) => `${dayName(dayAt(c.zone, due), c.today)} at ${timeAt(c.zone, due)}`;
/** The times most often wanted, as they are now: this evening's only until it's nearly here, and before it's light "tomorrow" would be the wrong morning. */
function usual(c: Clock): { title: string; detail?: string; due: number }[] {
  const hour = Math.ceil((c.now + HOUR) / MIN) * MIN, evening = at(c, c.today, '19:00'), early = timeAt(c.zone, c.now) < '06:00';
  return [{ title: 'In an hour', detail: whenSaid(hour, c), due: hour }, ...(evening > c.now + 15 * MIN ? [{ title: 'This evening at 19:00', due: evening }] : []), early ? { title: 'This morning at 08:00', due: at(c, c.today, '08:00') } : { title: 'Tomorrow at 08:00', due: at(c, addDays(c.today, 1), '08:00') }];
}
export function PickWhen({ was, onPick, onWords, onClose }: { /** when it's being changed */ was?: number; onPick(due: number): void; /** changing what it says is offered here too */ onWords?(): void; onClose(): void }) {
  const c = useNow(), [own, choose] = useState(false), [first] = useState(() => was && was > c.now ? was : Math.ceil((c.now + HOUR) / HOUR) * HOUR), [day, setDay] = useState(dayAt(c.zone, first)), [time, setTime] = useState(timeAt(c.zone, first)), [wrong, say_] = useState<{ day?: string; time?: string }>({});
  const pick = (due: number) => { onPick(due); onClose(); }, whole = isDay(day) && /^\d\d:\d\d$/.test(time), due = whole ? at(c, day, time) : NaN;
  const go = () => { const { now } = nowHere(); if (!whole) return say_({ ...(isDay(day) ? {} : { day: 'Choose a day.' }), ...(/^\d\d:\d\d$/.test(time) ? {} : { time: 'Choose a time.' }) }); if (day < c.today) return say_({ day: 'That day’s gone by. Choose one still to come.' }); if (due < now + MIN) return say_({ time: 'That time’s gone by. Choose one still to come.' }); if (due > now + 365 * DAY) return say_({ day: 'Choose a day within a year.' }); pick(due); };
  return <Sheet shape="w" title={was ? 'Change it' : 'Send it later'} onClose={onClose} footer={own && <Button kind="go" onClick={go}>{was ? 'Send it then instead' : 'Send it then'}</Button>}><Stack>{was && <Text tone="mut">{was > c.now ? `It’s to be sent ${whenSaid(was, c).replace(/^To/, 'to')}.` : 'When it was to be sent has gone by.'}</Text>}
    <Options>{onWords && <Option title="Change what it says" glyph="edit" onOpen={() => { onWords(); onClose(); }} />}{usual(c).map((x) => <Option key={x.title} title={x.title} detail={x.detail} glyph="clock" onOpen={() => pick(x.due)} />)}<Option title="Pick a time" glyph="day" expanded={own} onOpen={() => choose(!own)} /></Options>
    {own && <><Grid min="small"><Field label="Day" type="date" value={day} min={c.today} max={addDays(c.today, 365)} onInput={(v) => { setDay(v); say_({}); }} error={wrong.day} /><Field label="Time" type="time" value={time} onInput={(v) => { setTime(v); say_({}); }} onEnter={go} error={wrong.time} /></Grid>{whole && !wrong.day && !wrong.time && <Text size={2} tone="mut" live>{`It’ll go ${whenSaid(due, c).replace(/^To/, 'to')}.`}</Text>}</>}</Stack></Sheet>;
}

const STUCK: Record<NonNullable<Later['stuck']>, string> = {
  keys: 'It didn’t go, because someone’s key had changed. Send it now, or choose another time.', people: 'It didn’t go, because there was nobody left in the chat who could open it.', ended: 'It didn’t go, because the chat had ended.',
  back: 'It didn’t go, because chats were back in the older InFlite then. Send it now, or choose another time.', missed: 'It didn’t go, because its time went by before it could. Send it now, or choose another time.',
};
/** Why it isn't going by itself, or '' when it is. */
const heldBy = (l: Later): string => l.stuck ? STUCK[l.stuck] : l.going?.state !== 'stopped' ? '' : l.going.why === 'key' ? 'It isn’t set yet: check who it’s to first, as someone’s key has changed.' : l.going.why === 'who' ? 'It isn’t set yet: who’s here has to be put right first.' : l.going.said ?? 'It couldn’t be set. Try again.';
/** Over the box: "1 to be sent later", and then each one. Nothing when there are none. */
export function Waiting({ all, onChange }: { all: Later[]; onChange(of: Later): void }) {
  const [open, set] = useState(false), held = all.filter(heldBy).length, none = !all.length;
  // (once they've all gone it's shut, and the next one doesn't open it)
  useEffect(() => { if (none) set(false); }, [none]); if (none) return null;
  return <>{held ? <Banner tone="bad" action={<Button onClick={() => set(true)}>{held === 1 ? 'Look at it' : 'Look at them'}</Button>}>{`${count(held, 'message')} to be sent later ${held === 1 ? 'needs' : 'need'} you`}</Banner> : <Line><Button kind="plain" glyph="clock" popup="dialog" onClick={() => set(true)}>{`${all.length} to be sent later`}</Button></Line>}
    {open && <ToGo all={all} onChange={onChange} onClose={() => set(false)} />}</>;
}
/** Each of them, in a sheet, which goes before one's words are changed. */
export function ToGo({ all, onChange, onClose }: { all: Later[]; onChange(of: Later): void; onClose(): void }) { return <Sheet title="To be sent later" onClose={onClose}><Waits all={all} onChange={(l) => { onClose(); onChange(l); }} /></Sheet>; }
/** Each of them, soonest first, with what can be done about it. The iPhone app has them in a sheet of its own as well (../../native/chat-more.tsx). */
export const Waits = ({ all, onChange }: { all: Later[]; onChange(of: Later): void }) => <Stack>{[...all].sort((a, b) => a.due - b.due).map((l) => <One key={l.id} of={l} onWords={() => onChange(l)} />)}</Stack>;
function One({ of, onWords }: { of: Later; onWords(): void }) {
  const c = useNow(), does = useDoing(), [sheet, open] = useState<'' | 'when' | 'drop'>(''), said = of.body ? inShort(of.body) : 'This can’t be opened on this device', why = heldBy(of), dead = of.stuck === 'ended' || of.stuck === 'people' || !of.body, busy = !!does.busy, now = async () => { if ((await does.run(() => changeLater(of.id, { due: 'now' }))).ok) say(online.value ? 'It’s on its way' : 'It’ll be sent when you’re back online'); };
  // (what's only on this device so far can't be sent by the clock)
  const waits = !why && of.going?.state === 'waiting' && !online.value;
  return <><Card title={said} actions={<>{!dead && <Button disabled={busy} label={`Send now: ${said}`} onClick={() => { void now(); }}>Send now</Button>}{!dead && of.going?.state === 'stopped' && <Button disabled={busy} label={`Try again: ${said}`} onClick={() => { void does.run(() => retry(of.id)); }}>Try again</Button>}{!dead && <Button disabled={busy} label={`Change: ${said}`} onClick={() => open('when')}>Change</Button>}<Button disabled={busy} label={`Delete: ${said}`} onClick={() => open('drop')}>Delete</Button></>}>
    <Text size={2} tone={why ? 'bad' : 'mut'}>{why || whenSaid(of.due, c)}{of.body?.t && of.files.length > 0 ? `, with ${count(of.files.length, 'file')}` : ''}</Text>{waits && <Text size={2}>You’re offline, so it isn’t set yet. It will be once you’re back, if that’s before then.</Text>}<Trouble of={does.error} /></Card>
    {sheet === 'when' && <PickWhen was={of.due} onPick={(due) => { void does.run(() => changeLater(of.id, { due })).then((r) => { if (r.ok) say(`It’ll go ${whenSaid(due, nowHere()).replace(/^To/, 'to')}`); }); }} onWords={onWords} onClose={() => open('')} />}
    {sheet === 'drop' && <Sure here title="Delete this?" yes="Delete" keep="Keep it" onYes={() => dropLater(of.id)} onDone={() => say('Deleted. It won’t be sent')} onClose={() => open('')}>It won’t be sent, and what you wrote goes from here.</Sure>}</>;
}
