// Heart rate, power and cadence: joined before a ride or during one, in a browser that has Bluetooth or in the iPhone app, which looks
// after its own. The last thing each says is beside it, since that's how anyone knows it's theirs.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Label, Row, Rows, Text } from '@inflite/ui';
import type { RideSensor } from '../../native.ts';
import { load } from '../../data.ts';
import { deviceName } from '../browser.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { cap } from '../words.ts'; import { recorder } from './here.ts';
import type { Kind } from './sensors.ts';

const KINDS: [Kind, string, (n: number) => string][] = [['hr', 'Heart rate', (n) => `${n} beats a minute`], ['pwr', 'Power', (n) => `${n} watts`], ['cad', 'Cadence', (n) => `${n} a minute`]], GIVES: Record<Kind, string> = { hr: 'heart rate', pwr: 'power', cad: 'cadence' };
/** `app`: the iPhone app does the listening, and lists what's near it. */
export function Sensing({ app }: { app: boolean }) { return <div><Label>Sensors</Label>{app ? <InApp /> : recorder.sensors.can ? <Here /> : <Text size={2} tone="mut">{/iPhone|iPad/.test(deviceName()) ? 'Browsers here can’t use a heart strap or a power meter. The InFlite app for iPhone can.' : 'This browser can’t use a heart strap or a power meter. Chrome and Edge can, on a computer or an Android phone.'}</Text>}</div>; }
function Here() {
  const doing = useDoing(), all = recorder.sensors.all.value, [, tick] = useState(0), some = all.length > 0; useEffect(() => { if (!some) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [some]); const v = recorder.sensors.values();
  return <><Rows>{KINDS.map(([kind, name, said]) => { const on = all.find((s) => s.kind === kind), called = on && on.name !== name ? `${on.name}, ` : '', now = v[kind];
    return <Row key={kind} wrap title={name} detail={!on ? 'Not connected' : on.state === 'joining' ? `${called}joining it` : on.state === 'away' ? `${called}not heard. It’s joined again by itself` : `${called}${now === undefined ? 'connected' : said(now)}`}
      end={on ? <Button kind="plain" label={`Disconnect ${GIVES[kind]}`} onClick={() => recorder.sensors.leave(kind)}>Disconnect</Button> : <Button label={`Connect ${GIVES[kind]}`} disabled={!!doing.busy} onClick={() => { void doing.run(() => recorder.sensors.join(kind), kind); }}>{doing.busy === kind ? 'Connecting' : 'Connect'}</Button>} />; })}</Rows><Trouble of={doing.error} /></>;
}
/** The app answers when it has found something new, or in a few seconds, so it's asked again for as long as they're looking. */
function InApp() {
  const doing = useDoing(), act = useDoing(), [found, set] = useState<RideSensor[] | null>(null), [looking, look] = useState(false), here = useRef(true), ask = async (how: 'find' | 'use' | 'forget', id?: string) => { const n = await load(() => import('../../native.ts')); return (await n.plainly(n.ask('ride.sensors', { how, ...(id ? { id } : {}) }))).sensors; };
  useEffect(() => () => { here.current = false; }, []); useEffect(() => { if (!looking) return; let on = true; void (async () => { while (on) { const r = await doing.run(() => ask('find'), 'find'); if (!on) return; if (!r.ok) return look(false); set(r.got); await new Promise((ok) => setTimeout(ok, 500)); } })(); return () => { on = false; }; }, [looking]);
  const does = (how: 'use' | 'forget', id: string) => { void act.run(() => ask(how, id), id).then((r) => { if (r.ok && here.current) set(r.got); }); };
  return <><Rows>{(found ?? []).map((s) => ({ ...s, name: s.name || 'A sensor' })).map((s) => <Row key={s.id} wrap title={s.name} detail={`${cap(s.gives.map((k) => GIVES[k]).join(' and '))}${s.state === 'on' ? ', connected' : s.state === 'away' ? ', not heard just now' : ''}`} end={s.state === 'found' ? <Button label={`Connect ${s.name}`} disabled={!!act.busy} onClick={() => does('use', s.id)}>{act.busy === s.id ? 'Connecting' : 'Connect'}</Button> : <Button kind="plain" label={`Forget ${s.name}`} disabled={!!act.busy} onClick={() => does('forget', s.id)}>Forget</Button>} />)}
    <Row wrap title={looking ? 'Looking' : found?.length ? 'Another one' : 'None yet'} detail={looking ? 'Wear it, or turn the pedals, so that it wakes' : 'Heart rate, power or cadence'} end={<Button onClick={() => look(!looking)}>{looking ? 'Stop' : 'Find sensors'}</Button>} /></Rows><Trouble of={act.error ?? doing.error} /></>;
}
