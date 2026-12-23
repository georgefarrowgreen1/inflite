// Where someone's told of rain and warnings: a sheet, opened from Weather's menu and from the Notifications page, which has when,
// and whether at all. And the offer to be told from here, for someone the older InFlite still tells.
import { useState } from 'preact/hooks';
import type { BodyOf } from '@inflite/contract';
import { Banner, Button, Glyph, Label, Line, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { call, me, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { ThisDevice, changeYou, useNotifying } from '../../parts/you.tsx';
import { MOST, calledAt, headed, olderSays, olderToo, quietSays, turned, type Chosen, type Older } from './telling.ts';

type Off = NonNullable<BodyOf<'me.change'>['off']>;
const again = () => refresh((n) => n === 'weather.choices'), offNow = () => (me.peek()?.off ?? []) as Off, without = (off: Off) => off.filter((k) => k !== 'weather');
export function NoticesSheet({ onClose }: { onClose: () => void }) {
  const of = useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 });
  return <Sheet title="Rain and warnings" onClose={onClose}><Stack gap={5}><NeedsConnection>Changing these needs a connection.</NeedsConnection><Ready of={of} what="What you’re told about" lines={5}>{(c) => <Told c={c} onClose={onClose} />}</Ready></Stack></Sheet>;
}
type On = Pick<Chosen['choices'], 'rain' | 'warn'>; type Kind = keyof On;
const KINDS: { kind: Kind; title: string; detail: string }[] = [{ kind: 'rain', title: 'Rain on its way', detail: 'Up to an hour before' }, { kind: 'warn', title: 'Official warnings', detail: 'New ones, and ones made worse' }];
function Told({ c, onClose }: { c: Chosen; onClose: () => void }) {
  const notifying = useNotifying(), devices = useDevices(), put = useLatest(async (body: On) => { await call('weather.choose', { body }); await again(); }), on = put.shown ?? c.choices, doing = useDoing(), [full, set] = useState<Kind | null>(null), off = !!me.value?.off?.includes('weather'), older = c.older;
  const turn = (kind: Kind, key: Chosen['places'][number]['key'], to: boolean) => {
    const next = turned(on[kind], key, to, c.places); set(next.length > MOST ? kind : null); if (next.length > MOST) return;
    // (asked from the same tap, or a browser won't show its question)
    if (to && !on.rain.length && !on.warn.length && (notifying.state === 'off' || notifying.state === 'lost')) void notifying.turn(true).catch(() => {}); put.put({ rain: on.rain, warn: on.warn, [kind]: next });
  };
  return <>{off && <Stack gap={2}><Banner action={<Button disabled={!!doing.busy} onClick={() => { void doing.run(() => changeYou({ off: without(offNow()) })); }}>Turn on</Button>}>Weather notices are turned off</Banner><Trouble of={doing.error} /></Stack>}
    {older && (older.ready ? <Move older={older} /> : <Text size={2} tone="mut">{olderToo(older)}</Text>)}
    {notifying.state && notifying.state !== 'on' && <ThisDevice of={notifying} />}{notifying.state && notifying.state !== 'on' && devices === 0 && <Text size={2} tone="mut">These come as notifications, so at least one of your devices needs them on.</Text>}
    <Trouble of={put.error} />{c.places.length ? c.places.map((p) => <div key={p.key}><Label>{headed(p)}</Label><Rows>{KINDS.map(({ kind, title, detail }) => <Row key={kind} wrap title={title} detail={detail} end={<Switch label={`${title} at ${calledAt(p)}`} on={on[kind].includes(p.key)} onChange={(to) => turn(kind, p.key, to)} />} />)}</Rows></div>) : <Text>Save a place, or set your home, and it will be here.</Text>}
    {full && <Banner>{`That’s ${MOST} places already for ${full === 'rain' ? 'rain' : 'warnings'}, which is the most there can be. Turn one off first.`}</Banner>}
    <Rows><Row wrap lead={<Glyph name="moon" />} title="Quiet hours" detail={`${quietSays(me.value?.quiet)}. Amber and red warnings come whatever the hour.`} onOpen={() => { onClose(); go('/settings/notifications'); }} end={<Glyph name="next" />} /></Rows></>;
}
/** How many of their devices can be reached; undefined until it's known. */
function useDevices(): number | undefined { return useRoute('push.list', {}, { fresh: 60e3 }).data?.devices.filter((d) => d.state !== 'lost').length; }

/* ---- from the older InFlite ---- */
/** Moving it, or leaving it be. The older one's only stopped once something here can be reached, so that nobody ends up told by neither. */
function useMove() {
  const notifying = useNotifying(), doing = useDoing(), [need, set] = useState(false);
  const move = () => { set(false); void doing.run(async () => {
    // (asked from the same tap, or a browser won't show its question)
    const here = notifying.state === 'off' || notifying.state === 'lost' ? await notifying.turn(true).catch(() => null) : notifying.state;
    if (here !== 'on' && !(await call('push.list')).devices.some((d) => d.state !== 'lost')) return set(true);
    // (turned off here, none of it would come: it's turned on before the older one stops, and off again if that couldn't be done)
    const off = offNow(); if (off.includes('weather')) await changeYou({ off: without(off) });
    // (with no answer, the older one may have stopped all the same: it's only off again here if that one's known to go on, as being told by both is better than by neither)
    try { await call('weather.bring', { body: { yes: true } }); } catch (e) { if (off.includes('weather') && await call('weather.choices').then((c) => !!c.older, () => false)) await changeYou({ off }).catch(() => {}); void again(); throw e; }
    await again(); say('InFlite tells you about the weather from here now');
  }, 'move'); };
  return { notifying, doing, need, move };
}
const Need = ({ of }: { of: ReturnType<typeof useMove> }) => <>{of.need && <Stack gap={2}><Text size={2} live>None of your devices can be notified yet, so the older InFlite carries on until one can.</Text><ThisDevice of={of.notifying} /></Stack>}<Trouble of={of.doing.error} /></>;
const Go = ({ of }: { of: ReturnType<typeof useMove> }) => <Button disabled={!!of.doing.busy} onClick={of.move}>{of.doing.busy === 'move' ? 'Moving it' : 'Tell me here instead'}</Button>;
/** In the sheet, for as long as the older one still does it. */
function Move({ older }: { older: Older }) { const of = useMove(); return <Stack gap={2}><Rows><Row wrap title="From the older InFlite" detail={olderSays(older)} end={<Go of={of} />} /></Rows><Need of={of} /></Stack>; }
/** At the top of Weather, once, for someone the older InFlite still tells and whose places are here. */
export function Offer() {
  const older = useRoute('weather.choices', me.value ? {} : null, { fresh: 60e3 }).data?.older, of = useMove(); if (!older?.ready || older.left) return null;
  const leave = () => void of.doing.run(async () => { await call('weather.bring', { body: { yes: false } }); await again(); say('Left as it is. It’s in “Rain and warnings” if you change your mind.'); }, 'leave');
  return <Stack gap={2}><Banner action={<Line gap={2}><Go of={of} /><Button kind="plain" disabled={!!of.doing.busy} onClick={leave}>Leave it</Button></Line>}>{olderSays(older)}</Banner><Need of={of} /></Stack>;
}
