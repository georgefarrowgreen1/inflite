// Arranging a ride or a race in Astra: what sort, then where, when, who with, and its name, which is filled in.
import type { ComponentType } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Grid, Label, Option, Options, RouteLine, Row, Rows, Select, Sheet, Stack, Text, WholeTick, say } from '@inflite/ui';
import { call, me, newId, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { whoSees, writable } from '../../parts/rights.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { addDays, count, instantOn } from '../../parts/words.ts';
import { CHOICES, KINDS, coursesFor, firstWhen, lengthSaid, nameFor, whenWrong, type Made } from './event-words.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

const PEOPLE = 'people', CHAMPIONSHIP = 'Qualifying, a criterium, a climb of Cairn Mòr, then a race round Lake Alba.';
interface Props { onMade: (id: string) => void; onClose: () => void }
export const MakeEvent: ComponentType<Props> = ({ onMade, onClose }) => {
  const { now, zone, today } = useNow(), [kind, choose] = useState<Made | null>(null), [when, setWhen] = useState(() => firstWhen(now, zone)), [picked, pick] = useState(''), [named, name] = useState<string | null>(null), [withWho, setWith] = useState(''), [ticked, tick] = useState<string[]>([]), [was, setWas] = useState<Made | null>(null), doing = useDoing();
  // (an answer can be lost on its way back: the same one, sent again, goes by the same key, so there's only ever one of it)
  const sent = useRef({ of: '', key: '' });
  const { spaces, ready } = useSpaces(), account = me.value?.account ?? '', mine = writable(spaces), known = useRoute('people.list', {}, { fresh: 60e3 }).data?.people.filter((p) => p.account && p.account !== account) ?? [];
  // (the button that was pressed has gone, so the cursor goes to what took its place)
  const box = useRef<HTMLDivElement>(null), step = useRef(kind); useLayoutEffect(() => { if (step.current === kind) return; step.current = kind; const all = [...box.current?.querySelectorAll<HTMLElement>('button') ?? []]; (kind ? all[0] : all[Math.max(0, CHOICES.indexOf(was!))])?.focus(); }, [kind]);
  if (!kind) return <Sheet title="New event" onClose={onClose}><SheetIs a="f" /><div ref={box}><Options>{CHOICES.map((k) => <Option key={k} title={KINDS[k].name} detail={KINDS[k].say} onOpen={() => choose(k)} />)}</Options></div></Sheet>;
  const courses = coursesFor(kind), course = courses.find((c) => c.id === picked) ?? courses[0], wrong = whenWrong(when.day, when.time, now, zone), title = named ?? (when.day ? nameFor(kind, when.day) : KINDS[kind].name), first = mine[0]?.id ?? (known.length ? PEOPLE : ''), who = withWho === PEOPLE || mine.some((s) => s.id === withWho) ? withWho : first, space = mine.find((s) => s.id === who), asked = who === PEOPLE ? ticked : [], field = doing.error?.field;
  const make = async () => {
    if (wrong || !title.trim()) return; const body = { title: title.trim(), kind, course: course?.id ?? 'lake', starts: instantOn(zone, when.day, when.time), ...(space ? { space: space.id } : {}), ...(asked.length ? { people: asked } : {}) }, of = JSON.stringify(body); if (sent.current.of !== of) sent.current = { of, key: newId('key') };
    const r = await doing.run(() => call('astra.event.make', { body, key: sent.current.key }));
    if (r.ok) { say(`${title.trim()} is arranged, and you’re in it`); void refresh((n) => n.startsWith('astra.') || n.startsWith('day.')); onMade(r.got.id); }
  };
  return <Sheet title="New event" onClose={onClose} footer={<Button kind="go" disabled={!!wrong || !title.trim() || !!doing.busy || !online.value || !ready} onClick={() => { void make(); }}>{doing.busy ? 'Making it' : 'Make event'}</Button>}><SheetIs a="f" /><div ref={box}><Stack>
    <Rows><Row wrap title={KINDS[kind].name} detail={kind === 'series' ? CHAMPIONSHIP : KINDS[kind].say} end={<Button label="Change what it is" onClick={() => { setWas(kind); choose(null); }}>Change</Button>} /></Rows>
    {course && <Stack gap={2}><Select label="Where" value={course.id} onChange={pick} error={field === 'course' ? doing.error!.message : undefined} options={courses.map((c) => ({ value: c.id, label: c.name }))} /><Rows><Row wrap lead={<RouteLine {...course.line} size="mark" />} title={lengthSaid(kind, course)} detail={course.kind} /></Rows></Stack>}
    <Grid min="small"><Field label={kind === 'series' ? 'First day' : 'Day'} type="date" value={when.day} min={today} max={addDays(today, 60)} onInput={(day) => setWhen({ ...when, day })} /><Field label="Starts" type="time" value={when.time} onInput={(time) => setWhen({ ...when, time })} /></Grid>
    {(wrong || field === 'starts') && <Text size={2} tone="bad" live>{wrong || doing.error!.message}</Text>}
    {first ? <Stack gap={2}><Select label="Who with" value={who} onChange={setWith} error={field === 'space' ? doing.error!.message : undefined} hint={space ? `${whoSees(space.id, spaces, account)} can see it and join.` : ticked.length ? 'They can see it and join.' : 'Tick who can see it and join. With nobody ticked, it’s only for you.'} options={[...mine.map((s) => ({ value: s.id, label: s.name })), ...(known.length ? [{ value: PEOPLE, label: 'People you choose' }] : [])]} />
      {who === PEOPLE && <div><Label>{ticked.length ? count(ticked.length, 'person', 'people') : 'Who?'}</Label><Rows>{known.map((p) => <WholeTick key={p.id} label={p.name} on={ticked.includes(p.account!)} onChange={(on) => tick(on ? [...ticked, p.account!] : ticked.filter((a) => a !== p.account))} />)}</Rows></div>}</Stack>
      : ready && <Text tone="mut" size={2}>This one’s only for you. To ride with others, make a space for them in Settings, or add people who use InFlite.</Text>}
    <Field label="Name" value={title} onInput={name} maxLength={80} required error={title.trim() ? undefined : 'Give it a name.'} />
    <NeedsConnection>Making an event needs a connection.</NeedsConnection><Trouble of={doing.error} but={['course', 'starts', 'space']} />
  </Stack></div></Sheet>;
};
