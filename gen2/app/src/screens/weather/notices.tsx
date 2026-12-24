// Where someone's told of rain and warnings, and whether of the sun on their panels: a sheet, opened from Weather's menu and from the
// Notifications page, which has when, and whether at all. And the offer to be told from here, for someone the older InFlite still tells.
import { useRef, useState } from 'preact/hooks';
import type { BodyOf } from '@inflite/contract';
import { Banner, Button, Glyph, Label, Line, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { ALONE, NAME } from '../../alone.ts';
import { call, me, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { ThisDevice, changeYou, useNotifying } from '../../parts/you.tsx';
import { LEFT, MOST, calledAt, headed, olderComes, olderSays, olderToo, quietSays, sunToo, turned, type Chosen, type Older } from './telling.ts';

type Off = NonNullable<BodyOf<'me.change'>['off']>;
const again = () => refresh((n) => n === 'weather.choices'), offNow = () => (me.peek()?.off ?? []) as Off, without = (off: Off) => off.filter((k) => k !== 'weather');
export function NoticesSheet({ onClose }: { onClose: () => void }) {
  const of = useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 });
  return <Sheet title="Rain and warnings" onClose={onClose}><Stack gap={5}><NeedsConnection>Changing these needs a connection.</NeedsConnection><Ready of={of} what="What you’re told about" lines={5}>{(c) => <Told c={c} onClose={onClose} />}</Ready></Stack></Sheet>;
}
type Notify = ReturnType<typeof useNotifying>; /** The older Weather tells this device, or that isn't known yet */ const byOlder = (n: Notify) => !!ALONE && (!n.state || n.state === 'older'); type On = Pick<Chosen['choices'], 'rain' | 'warn'>; type Kind = keyof On;
const KINDS: { kind: Kind; title: string; detail: string }[] = [{ kind: 'rain', title: 'Rain on its way', detail: 'Up to an hour before' }, { kind: 'warn', title: 'Official warnings', detail: 'New ones, and ones made worse' }];
/** What keeps any of it from being heard: weather notices turned off, or no notifications here. */
function Unheard({ notifying }: { notifying: Notify }) {
  const devices = useDevices(), doing = useDoing(); return <>{!!me.value?.off?.includes('weather') && <Stack gap={2}><Banner action={<Button disabled={!!doing.busy} onClick={() => { void doing.run(() => changeYou({ off: without(offNow()) })); }}>Turn on</Button>}>Weather notices are turned off</Banner><Trouble of={doing.error} /></Stack>}
    {notifying.state && notifying.state !== 'on' && <ThisDevice of={notifying} />}{notifying.state && notifying.state !== 'on' && devices === 0 && <Text size={2} tone="mut">These come as notifications, so at least one of your devices needs them on.</Text>}</>;
}
/** Whether Weather has to be here, so that what the older one still tells them comes by itself; undefined until that's known. Asked only of somebody it still tells. */
function useMust(older: Older | null | undefined): boolean | undefined { const ask = !!older?.ready && !older.left && !ALONE, { data, error } = useRoute('moves.list', ask ? {} : null, { fresh: 60e3 }); return !ask ? false : data ? !!data.must?.areas.includes('weather') : error ? false : undefined; }
function Told({ c, onClose }: { c: Chosen; onClose: () => void }) {
  const must = useMust(c.older), notifying = useNotifying(), put = useLatest(async (body: On) => { await call('weather.choose', { body }); await again(); }), on = put.shown ?? c.choices, [full, set] = useState<Kind | null>(null), older = c.older;
  const turn = (kind: Kind, key: Chosen['places'][number]['key'], to: boolean) => {
    const next = turned(on[kind], key, to, c.places); set(next.length > MOST ? kind : null); if (next.length > MOST) return;
    // (asked from the same tap, or a browser won't show its question)
    if (to && !on.rain.length && !on.warn.length && (notifying.state === 'off' || notifying.state === 'lost')) void notifying.turn(true).catch(() => {}); put.put({ rain: on.rain, warn: on.warn, [kind]: next });
  };
  // (while the older Weather tells this very device, that's what's said, by ThisDevice)
  return <>{older && !byOlder(notifying) && (older.ready && !ALONE ? must && !older.stays ? <Text size={2} tone="mut">{olderComes(older, !!c.olderSun, notifying.state)}</Text> : must !== undefined && <Move older={older} sun={!!c.olderSun} /> : <Text size={2} tone="mut">{olderToo(older, !!ALONE, notifying.state)}</Text>)}<Unheard notifying={notifying} />
    <Trouble of={put.error} />{c.places.length ? c.places.map((p) => <div key={p.key}><Label>{headed(p)}</Label><Rows>{KINDS.map(({ kind, title, detail }) => <Row key={kind} wrap title={title} detail={detail} end={<Switch label={`${title} at ${calledAt(p)}`} on={on[kind].includes(p.key)} onChange={(to) => turn(kind, p.key, to)} />} />)}</Rows></div>) : <Text>Save a place, or set your home, and it will be here.</Text>}
    {full && <Banner>{`That’s ${MOST} places already for ${full === 'rain' ? 'rain' : 'warnings'}, which is the most there can be. Turn one off first.`}</Banner>}
    {(c.choices.roofs ?? []).length > 0 && <div><Label>Solar panels</Label><Sun c={c} notifying={notifying} /></div>}
    {ALONE && notifying.state === 'on' && <Text size={2} tone="mut">{LEFT} If you have another device of the same name with only InFlite on it, choose “Tell it too” for it in InFlite’s own notifications.</Text>}
    <Rows><Row wrap lead={<Glyph name="moon" />} title="Quiet hours" detail={`${quietSays(me.value?.quiet)}. Amber and red warnings come whatever the hour.`} onOpen={() => { onClose(); go('/settings/notifications'); }} end={<Glyph name="next" />} /></Rows></>;
}
/** The one switch for the sun on their panels: here, and where the panels are put in. Turned on it stops the older InFlite telling them, so its line says so first, and it isn't until something here can be reached. `alone`: nothing else here says how this device is. */
function Sun({ c, notifying, alone }: { c: Chosen; notifying: Notify; alone?: boolean }) {
  const asked = useRef<Promise<Notify['state']> | null>(null), [need, set] = useState(false), put = useLatest(async (sun: boolean) => { const here = await asked.current, go = () => call('weather.choose', { body: { sun } }); if (!sun || !c.olderSun?.ready) { await go(); await again(); } else if (!await instead(here ?? notifying.state, go, (c) => !!c.olderSun)) set(true); }), on = put.shown ?? !!c.choices.sun;
  // (asked from the same tap, or a browser won't show its question)
  const turn = (to: boolean) => { set(false); asked.current = to && (notifying.state === 'off' || notifying.state === 'lost') ? notifying.turn(true).catch(() => null) : null; put.put(to); };
  return <Stack gap={2}><Rows><Row wrap title="When the sun’s coming out on them" detail={`Up to an hour and a half before, twice a day at most, and never in quiet hours.${!c.olderSun || on ? '' : c.olderSun.ready ? ' The older InFlite tells you now. Turned on here, it stops there.' : ALONE ? ' The older InFlite is set to tell you too.' : ' The older InFlite tells you now, and would go on.'}`} end={<Switch label="When the sun’s coming out on your panels" on={on} onChange={turn} />} /></Rows>
    {c.olderSun && on && put.shown === null && (c.olderSun.ready ? <Banner action={<Button onClick={() => turn(true)}>Stop it there</Button>}>The older InFlite tells you as well.</Banner> : <Text size={2} tone="mut">{ALONE ? sunToo(c.older && !alone ? null : notifying.state) : 'The older InFlite tells you as well.'}</Text>)}{need && <><Text size={2} live>{NEED}</Text>{alone && <ThisDevice of={notifying} />}</>}<Trouble of={put.error} /></Stack>;
}
/** That, by itself, with what might keep it from being heard. */
export function TellSun({ c }: { c: Chosen }) { const notifying = useNotifying(); return <div><Label>Tell me</Label><Stack>{c.choices.sun && <Unheard notifying={notifying} />}<Sun c={c} notifying={notifying} alone /></Stack></div>; }
const NEED = 'None of your devices can be notified yet, so the older InFlite carries on until one can.';
/** Has them told from here in place of the older one, by `go`. `still`: whether the older one goes on telling them. It's only stopped once something here can be reached, so that nobody ends up told by neither. False: nothing can be yet. */
async function instead(here: Notify['state'], go: () => Promise<unknown>, still: (c: Chosen) => boolean): Promise<boolean> {
  if (here !== 'on' && !(await call('push.list')).devices.some((d) => d.state !== 'lost')) return false;
  // (turned off here, none of it would come: it's turned on before the older one stops, and off again if that couldn't be done)
  const off = offNow(); if (off.includes('weather')) await changeYou({ off: without(off) });
  // (with no answer, the older one may have stopped all the same: it's only off again here if that one's known to go on, as being told by both is better than by neither)
  try { await go(); } catch (e) { if (off.includes('weather') && await call('weather.choices').then(still, () => false)) await changeYou({ off }).catch(() => {}); void again(); throw e; } await again(); return true;
}
/** How many of their devices can be reached; undefined until it's known. */
function useDevices(): number | undefined { return useRoute('push.list', {}, { fresh: 60e3 }).data?.devices.filter((d) => d.state !== 'lost').length; }

/* ---- from the older InFlite ---- */
/** Moving it, or leaving it be. */
function useMove() {
  const notifying = useNotifying(), doing = useDoing(), [need, set] = useState(false);
  const move = () => { set(false); void doing.run(async () => {
    // (asked from the same tap, or a browser won't show its question)
    const here = notifying.state === 'off' || notifying.state === 'lost' ? await notifying.turn(true).catch(() => null) : notifying.state;
    if (!await instead(here, () => call('weather.bring', { body: { yes: true } }), (c) => !!c.older)) return set(true); say(`${NAME} tells you about the weather from here now`);
  }, 'move'); };
  return { notifying, doing, need, move };
}
const Need = ({ of }: { of: ReturnType<typeof useMove> }) => <>{of.need && <Stack gap={2}><Text size={2} live>{NEED}</Text><ThisDevice of={of.notifying} /></Stack>}<Trouble of={of.doing.error} /></>;
const Go = ({ of }: { of: ReturnType<typeof useMove> }) => <Button disabled={!!of.doing.busy} onClick={of.move}>{of.doing.busy === 'move' ? 'Moving it' : 'Tell me here instead'}</Button>;
/** In the sheet, for as long as the older one still does it. */
function Move({ older, sun }: { older: Older; sun: boolean }) { const of = useMove(); return <Stack gap={2}><Banner action={<Go of={of} />}>{olderSays(older, sun)}</Banner><Need of={of} /></Stack>; }
/** At the top of Weather, once, for someone the older InFlite still tells and whose places are here. Not where Weather has to be here, as that comes by itself. Not at Weather's own address: it would stop on their every device, and being told from there is about the one they're on. */
export function Offer() {
  const { data } = useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 }), older = data?.older, must = useMust(older), of = useMove();
  if (ALONE || !older?.ready || older.left || must !== false) return null;
  const leave = () => void of.doing.run(async () => { await call('weather.bring', { body: { yes: false } }); await again(); say('Left as it is. It’s in “Rain and warnings” if you change your mind.'); }, 'leave');
  return <Stack gap={2}><Banner action={<Line gap={2}><Go of={of} /><Button kind="plain" disabled={!!of.doing.busy} onClick={leave}>Leave it</Button></Line>}>{olderSays(older, !!data?.olderSun)}</Banner><Need of={of} /></Stack>;
}
