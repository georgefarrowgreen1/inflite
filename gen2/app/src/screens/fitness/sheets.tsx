// What's done to one activity in a sheet of its own, from its menu.
import { useState } from 'preact/hooks';
import { Button, Field, Out, Row, Rows, Select, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import type { FitActivity, Sport } from '@inflite/contract'; import { decode } from '@inflite/fit/route/line.ts';
import { addressOf, call, failed, load, online } from '../../data.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { monthName, weekdayName } from '../../parts/words.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { copyOf } from '../../parts/rides.ts';
import { again } from './asked.ts'; import { figuresOf, filesOf, hrefTo, sportChoices, whenSaid } from './done.ts';

type P = { of: FitActivity; onClose: () => void };
/** Its name, its sport, and whether it was indoors. */
export function Rename({ of: a, onSave, onClose }: P & { onSave: (x: { title?: string; sport?: Sport; indoor?: boolean }) => Promise<unknown> }) {
  const [title, name] = useState(a.title), [sport, set] = useState(a.sport), [indoor, inside] = useState(a.indoor), doing = useDoing(), save = async () => { const x = { ...(title.trim() && title.trim() !== a.title ? { title: title.trim() } : {}), ...(sport === a.sport ? {} : { sport }), ...(indoor === a.indoor ? {} : { indoor }) }; if (!Object.keys(x).length || (await doing.run(() => onSave(x))).ok) onClose(); };
  return <Sheet title="Change its name or sport" onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy || !title.trim()} onClick={() => { void save(); }}>Save</Button>}><Stack><Field label="Name" value={title} maxLength={500} autoFocus onInput={name} onEnter={() => { void save(); }} /><Select label="Sport" value={sport} options={sportChoices} onChange={set} hint={sport === a.sport ? undefined : 'Its figures and its load are worked out again.'} /><Rows><Row title="Indoors" detail="On a trainer, a treadmill or in a gym" wrap end={<Switch label="Indoors" on={indoor} onChange={inside} />} /></Rows><Trouble of={doing.error} /></Stack></Sheet>;
}
/** Its recording, as any of four kinds of file. */
export function Download({ of: a, here, onClose }: P & { /** what's still on this device goes by, in the queue */ here?: string }) {
  const own = async () => { try { const f = await copyOf(here!), { giveAway } = await load(() => import('../../parts/fit/picture.ts')); if (f) await giveAway(f, a.title); } catch (e) { say(failed(e).message); } };
  return <Sheet title="Download it" onClose={onClose}><Stack><Rows>{here ? <Row title="FIT" detail="For Garmin, Strava and most others" end={<Button label="Download as FIT" onClick={() => { void own(); }}>Download</Button>} /> : filesOf(a).map((f) => <Row key={f.as} wrap title={f.name} detail={f.says} end={<Out href={addressOf('fitness.file', { params: { id: a.id }, query: { as: f.as } })} save="" label={`Download ${f.as === 'original' ? 'as it was' : `as ${f.name}`}`}>Download</Out>} />)}</Rows>{!here && <NeedsConnection>Downloading needs a connection.</NeedsConnection>}</Stack></Sheet>;
}
/** Two services' recordings that were taken for one, and aren't. */
export function Apart({ of: a, onClose }: P) {
  const doing = useDoing(), part = async (s: FitActivity['sources'][number]) => { const r = await doing.run(() => call('fitness.part', { params: { id: a.id }, body: { source: s.source, ref: s.ref } }), s.ref); if (r.ok) { say(`The one from ${s.said} is by itself now`); void again(); onClose(); } };
  return <Sheet title="These aren’t the same one" onClose={onClose}><Stack><Text>InFlite took these for one, because they began at much the same time. Which of them is another?</Text><Rows>{a.sources.map((s) => <Row key={`${s.source} ${s.ref}`} wrap title={s.said} detail={s.used ? 'Its figures are the ones shown' : undefined} end={<Button label={`This is another: the one from ${s.said}`} disabled={!!doing.busy || !online.value} onClick={() => { void part(s); }}>This is another</Button>} />)}</Rows><NeedsConnection>This needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
/** …and two that weren't, and are. */
export function Same({ of: a, twin, onClose }: P & { twin: FitActivity['same'][number] }) {
  const { today } = useNow(), doing = useDoing(), join = async () => { const r = await doing.run(() => call('fitness.join', { params: { id: a.id }, body: { other: twin.id } })); if (r.ok) { say('They’re one now'); void again(); onClose(); } };
  return <Sheet title="Are these the same one?" onClose={onClose} footer={<><Button onClick={onClose}>Leave them</Button><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void join(); }}>Make them one</Button></>}><Stack><Rows><Row wrap title={a.title} detail={`${whenSaid(a.day, today)}, ${a.minutes} min`} /><Row wrap title={twin.title} detail={`${whenSaid(twin.day, today)}, ${twin.minutes} min`} href={hrefTo(twin.id)} /></Rows><Text size={2} tone="mut">The better recording of the two is kept, and it counts once. You can take them apart again from its menu.</Text><NeedsConnection>This needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
/** Something to show for it: its line with both ends cut off, unless they say otherwise. */
export function Picture({ of: a, onClose }: P) {
  const [whole, set] = useState(false), doing = useDoing(), line = a.line && !a.indoor ? decode(a.line).map(([lat, lon]): [number, number] => [lon, lat]) : null;
  const make = async () => { const r = await doing.run(async () => { const { giveAway, ridePicture } = await load(() => import('../../parts/fit/picture.ts')), file = await ridePicture({ title: a.title, when: `${weekdayName(a.day)} ${Number(a.day.slice(8))} ${monthName(a.day)} ${a.day.slice(0, 4)}`, line, stats: figuresOf(a).first.map(([v, n]) => [n, v]), zones: a.sums.zones ?? null, whole }); return giveAway(file, a.title); }); if (r.ok && r.got !== 'stopped') { if (r.got === 'saved') say('The picture is downloaded'); onClose(); } };
  return <Sheet title="Share a picture" onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Drawing it' : 'Make the picture'}</Button>}><Stack><Text>Its name, the day and its main figures{line ? ', with the line of where it went' : ''}. Anyone you send it to can see all of that.</Text>{line && <Rows><Row wrap title="From start to finish" detail={whole ? 'The line shows where you set off, which may be your home.' : 'Off: the line leaves out where you set off and where you ended.'} end={<Switch label="From start to finish" on={whole} onChange={set} />} /></Rows>}<Trouble of={doing.error} /></Stack></Sheet>;
}
