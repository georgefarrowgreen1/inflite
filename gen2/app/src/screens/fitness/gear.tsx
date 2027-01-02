// Bikes and shoes, at /fitness/gear, and with `id` one of them, beside the list.
import type { ComponentChildren, ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import type { Gear as Its, Sport } from '@inflite/contract';
import { Button, Card, Choice, Detail, Empty, Facts, Field, Figure, Figures, Label, Line, Meter, Row, Rows, Sheet, Stack, Text, Tile, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, failed, newId, online, refresh, useRoute } from '../../data.ts';
import { GLYPH, KINDS, away, everyMetres, farther, firstFor, ideasFor, lookMoved, lookSaid, lookShare, onIt, sportsFor, sportsSaid, wholeOf, type Kind, type Look } from '../../parts/fit/gear.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import { nowHere, useNow } from '../../parts/now.ts'; import { Failed, Gone, NeedsConnection, Older, Ready } from '../../parts/state.tsx'; import { cap, dateName, dayShort, distance, lengthName, listOf, longWay } from '../../parts/words.ts';
import { at, go, useTitle, type ScreenProps } from '../../router.ts';
import { Top } from './top.tsx';
import { SheetIs } from '../../parts/sheet-is.tsx';

const LIST = '/fitness/gear', hrefOf = (g: Pick<Its, 'id'>) => `${LIST}/${encodeURIComponent(g.id)}`, useGear = () => useRoute('gear.list', {});
export const again = () => refresh((n) => n === 'gear.list' || n === 'fitness.activity' || n === 'fitness.activities');
const Gear: ComponentType<ScreenProps> | null = ({ params }) => params.id ? <One id={params.id} /> : <All />;
export default Gear;

/* ---- all of them ---- */
function All() {
  useTitle('Bikes and shoes'); const r = useGear(), { today } = useNow(), [adding, add] = useState(false), here = at.value.path.split('?')[0], all = r.data?.gear, used = all?.filter((g) => !g.retired) ?? [], old = all?.filter((g) => g.retired) ?? [];
  const line = (g: Its) => <Row key={g.id} wrap lead={<Tile glyph={GLYPH[g.kind]} />} title={g.name} detail={g.retired ? `Retired ${dayShort(g.retired, today)}` : g.due.length ? <Text as="span" size={2} strong>{dueSaid(g)}</Text> : [sportsSaid(g.usual), g.last ? `last out ${dayShort(g.last, today)}` : 'not used yet'].filter(Boolean).map((s, i) => i ? s : cap(s)).join(', ')} end={distance(g.distance)} href={hrefOf(g)} on={here === hrefOf(g)} />;
  return <Stack gap={4}><Top />{all && r.error && r.error.code !== 'offline' && <Older of={r} />}
    {!all ? r.error && !r.waiting ? <Failed error={r.error} what="Your bikes and shoes" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Loading your bikes and shoes" />
      : !all.length ? <Empty title="Nothing here yet" action={<Button kind="go" disabled={!online.value} onClick={() => add(true)}>Add one</Button>}>Add a bike or a pair of shoes and InFlite counts the distance.</Empty>
      : <><section><Label end={<Button kind="plain" glyph="plus" disabled={!online.value} onClick={() => add(true)}>Add one</Button>}>In use</Label>{used.length ? <Rows>{used.map(line)}</Rows> : <Text tone="mut">Everything here is retired.</Text>}</section>{old.length > 0 && <section><Label>Retired</Label><Rows>{old.map(line)}</Rows></section>}</>}
    <NeedsConnection>Adding or changing one needs a connection.</NeedsConnection>{adding && all && <Edit all={all} onClose={() => add(false)} onDone={(g) => { add(false); say(`${g.name} is added`); go(hrefOf(g)); }} />}</Stack>;
}
const dueSaid = (g: Its) => `${cap(listOf(g.due.map((d) => d.toLowerCase())))} ${g.due.length > 1 ? 'want' : 'wants'} seeing to`;

/* ---- one of them ---- */
function One({ id }: { id: string }) {
  const r = useGear(), all = r.data?.gear, g = all?.find((x) => x.id === id); useTitle(g?.name ?? 'Bikes and shoes');
  if (!all) return r.error && !r.waiting ? <Failed error={r.error} what="This" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={5} label="Opening it" />;
  return g ? <>{r.error && r.error.code !== 'offline' && <Older of={r} />}<Whole key={g.id} g={g} all={all} /></> : <Gone what="That bike or pair of shoes" href={LIST} back="Your bikes and shoes" />;
}
type Change = Partial<Pick<Its, 'kind' | 'name' | 'weight' | 'usual' | 'began' | 'look' | 'retired'>>;
/** Everything about it goes each time, and Undo puts back all that was there. A sport it takes over is given back to whatever had it. */
export async function put(g: Its, x: Change, all: Its[], said?: string): Promise<void> {
  const next = { ...g, ...x }, took = all.filter((o) => o.id !== g.id && !o.retired && !next.retired && o.usual.some((s) => next.usual.includes(s)));
  await call('gear.set', { params: { id: g.id }, body: wholeOf(next) }); await again();
  if (said) say(said, () => { void (async () => { for (const o of [g, ...took]) await call('gear.set', { params: { id: o.id }, body: wholeOf(o) }); })().catch((e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`)).then(again); });
}
function Whole({ g, all }: { g: Its; all: Its[] }) {
  const { today } = useNow(), doing = useDoing(), off = !online.value || !!doing.busy, [open, set] = useState<'' | 'change' | 'look' | Look>(''), shut = () => set(''), does = (x: Change, said: string, what?: string) => { void doing.run(() => put(g, x, all, said), what); };
  const remove = () => void doing.run(async () => { await call('gear.remove', { params: { id: g.id } }); await again(); }).then((r) => { if (!r.ok) return; go(LIST, { replace: true }); say(`${g.name} is removed`, () => { void call('gear.set', { params: { id: g.id }, body: wholeOf(g) }).then(again, (e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`)); }); });
  const menu: MenuItem[] = off ? [] : [{ label: 'Change it', glyph: 'edit', onPick: () => set('change') }, g.retired ? { label: 'Use it again', glyph: 'undo', onPick: () => does({ retired: null }, `${g.name} is back in use`) } : { label: 'Retire it', glyph: 'archive', onPick: () => does({ retired: nowHere().today }, `${g.name} is retired. Its distance is kept.`) },
    // (with rides on it, it's retired: they'd forget what they were done on)
    ...(g.count ? [] : [{ label: 'Remove', glyph: 'bin' as const, onPick: remove }])];
  const use = (s: Sport) => { const on = !g.usual.includes(s), from = on ? all.find((o) => o.id !== g.id && !o.retired && o.usual.includes(s)) : undefined, name = sportsSaid([s]).slice(4); does({ usual: on ? [...g.usual, s] : g.usual.filter((x) => x !== s) }, on ? `${cap(name)} use ${g.name} now${from ? `, and not ${from.name}` : ''}` : `${cap(name)} don’t use ${g.name} by themselves now`, `use ${s}`); };
  const facts: [string, ComponentChildren][] = [...(g.last ? [['Last out', cap(dayShort(g.last, today))] as [string, string]] : []), ...(g.began ? [['Before InFlite', distance(g.began)] as [string, string]] : []), ...(g.weight ? [['Weight', `${g.weight} kg`] as [string, string]] : [])];
  return <><Detail title={g.name} lead={g.retired ? `Retired ${dayShort(g.retired, today)}` : g.kind === 'other' ? sportsSaid(g.usual) || undefined : `${g.kind === 'bike' ? 'A bike' : 'Shoes'}${g.usual.length ? `, ${sportsSaid(g.usual).toLowerCase()}` : ''}`} more={menu}><Stack gap={5}>
    <Figures><Figure main value={farther(g.distance)}>{longWay().many}</Figure></Figures><Facts items={[['Used', onIt(g)], ...facts]} /><Trouble of={doing.error} />
    {g.retired ? <Line><Button disabled={off} onClick={() => does({ retired: null }, `${g.name} is back in use`)}>Use it again</Button></Line> : <>
      <section><Label end={g.look.length > 0 && g.look.length < 20 && <Button kind="plain" glyph="plus" disabled={off} onClick={() => set('look')}>Add</Button>}>Look after it</Label><After g={g} off={off} busy={doing.busy} onDone={(l) => does({ look: g.look.map((x) => x.id === l.id ? { ...x, done: g.distance } : x) }, `${l.name}: done today`, `done ${l.id}`)} onAdd={(x) => x ? does({ look: [...g.look, { id: newId('key'), done: 0, ...x }] }, `${x.name} is added`, x.name) : set('look')} onOpen={set} /></section>
      <section><Label>Use it for</Label><Stack gap={2}><Line gap={2}>{sportsFor(g).map((s) => <Button key={s.value} pressed={g.usual.includes(s.value)} disabled={off} onClick={() => use(s.value)}>{s.label}</Button>)}</Line><Text size={2} tone="mut">New ones of these are put down to it by themselves.</Text></Stack></section></>}
    <NeedsConnection>Changing it needs a connection.</NeedsConnection>{g.count > 0 && <OnIt g={g} />}</Stack></Detail>
    {open === 'change' && <Edit was={g} all={all} onClose={shut} onDone={(n) => { shut(); say(`${n.name} is changed`, () => { void put(n, wholeBack(g), all).catch((e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`)); }); }} />}
    {open === 'look' && <EditLook g={g} onClose={shut} onSave={(l) => put(g, { look: [...g.look, l] }, all, `${l.name} is added`)} />}
    {typeof open === 'object' && <EditLook key={open.id} g={g} was={open} onClose={shut} onSave={(l) => put(g, { look: g.look.map((x) => x.id === l.id ? l : x) }, all, `${l.name} is changed`)} onRemove={() => put(g, { look: g.look.filter((x) => x.id !== open.id) }, all, `${open.name} is gone from here`)} />}</>;
}
export const wholeBack = (g: Its): Change => ({ kind: g.kind, name: g.name, weight: g.weight, usual: g.usual, began: g.began, look: g.look, retired: g.retired });
/** What wears out on it, and how long each has been going. */
function After({ g, off, busy, onDone, onAdd, onOpen }: { g: Its; off: boolean; busy: string; onDone: (l: Look) => void; onAdd: (x?: { name: string; every: number }) => void; onOpen: (l: Look) => void }) {
  if (!g.look.length) return <Stack gap={3}><Text tone="mut">{g.kind === 'shoes' ? 'Say how far a pair lasts you, and InFlite says when it’s time.' : 'Say what wears out and how often you see to it, and InFlite says when it’s time.'}</Text><Line gap={2}>{ideasFor(g.kind).map((i) => <Button key={i.name} glyph="plus" disabled={off} onClick={() => onAdd(i)}>{`${i.name}, every ${distance(i.every)}`}</Button>)}<Button glyph="plus" disabled={off} onClick={() => onAdd()}>Something else</Button></Line></Stack>;
  const first = g.look.find((l) => lookShare(l, g.distance) >= 1);
  return <Stack gap={2}>{g.look.map((l) => { const [since, every] = lookSaid(l, g.distance), due = lookShare(l, g.distance) >= 1; return <Card key={l.id} title={due ? `${l.name}: time to see to it` : l.name} actions={<><Button label={`Change: ${l.name}`} disabled={off} onClick={() => onOpen(l)}>Change</Button><Button label={`Done today: ${l.name}`} kind={l === first ? 'go' : undefined} disabled={off} onClick={() => onDone(l)}>{busy === `done ${l.id}` ? 'Saving' : 'Done today'}</Button></>}><Meter label={since} said={every} parts={[{ share: lookShare(l, g.distance), name: l.name }]} /></Card>; })}</Stack>;
}
/** The last few done on it. */
function OnIt({ g }: { g: Its }) {
  const r = useRoute('fitness.activities', { query: { gear: g.id, limit: 5 } }), { today } = useNow();
  return <section><Label>Lately on it</Label><Ready of={r} what="What’s been done on it" lines={3} empty={(d) => !d.activities.length} none={<Text tone="mut">Nothing lately.</Text>}>{(d) => <Rows>{d.activities.map((a) => <Row key={a.id} title={a.title} detail={`${cap(dayShort(a.day, today))}, ${lengthName(a.minutes)}`} end={a.distance ? distance(a.distance) : undefined} href={`/fitness/activities/${encodeURIComponent(a.id)}`} />)}</Rows>}</Ready></section>;
}

/* ---- the sheets ---- */
export function Edit({ was, all, onClose, onDone }: { was?: Its; all: Its[]; onClose: () => void; onDone: (g: Its) => void }) {
  const [id] = useState(() => was?.id ?? `ger_${newId('key')}`), [kind, be] = useState<Kind>(was?.kind ?? 'bike'), [name, call_] = useState(was?.name ?? ''), [far, went] = useState(was?.began ? away(was.began) : ''), [weight, weigh] = useState(was?.weight ? String(was.weight) : ''), [tried, tryIt] = useState(false), doing = useDoing(), one = longWay().many;
  // (nothing's lost to rounding by a number that wasn't touched)
  const began = was && far === (was.began ? away(was.began) : '') ? was.began : everyMetres(far, true), kilos = weight.trim() ? Number(weight.trim().replace(',', '.')) : undefined, bad = { name: !name.trim() ? 'Give it a name.' : '', far: began === null || began > 1e9 ? 'That needs to be a number.' : '', weight: kilos !== undefined && !(kilos > 0 && kilos <= 200) ? 'That needs to be between 0 and 200 kg.' : '' }, wrong = !!(bad.name || bad.far || kind === 'bike' && bad.weight), told = (k: keyof typeof bad) => tried && bad[k] || undefined;
  const save = () => { if (wrong) return tryIt(true); void doing.run(async () => { const base = was ?? { usual: firstFor(kind, all), look: [], retired: null }, { gear } = await call('gear.set', { params: { id }, body: wholeOf({ ...base, look: lookMoved(base.look, was?.began ?? 0, began!), kind, name: name.trim(), weight: kind === 'bike' ? kilos : undefined, began: began! }) }); await again(); return gear; }).then((r) => { if (r.ok) onDone(r.got); }); };
  return <Sheet title={was ? 'Change it' : 'Add a bike or shoes'} onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy || !online.value} onClick={save}>{doing.busy ? 'Saving' : was ? 'Save' : 'Add it'}</Button>}><SheetIs a="f" /><Stack><Trouble of={doing.error} but={['name']} />
    <Choice label="What it is" value={kind} onChange={be} options={KINDS} /><Field label="What you call it" value={name} maxLength={60} autoFocus={!was} placeholder={kind === 'bike' ? 'Blue bike' : kind === 'shoes' ? 'Red shoes' : ''} onInput={call_} error={told('name') ?? (doing.error?.field === 'name' ? doing.error.message : undefined)} onEnter={save} />
    <Field label={`${cap(one)} on it already`} hint="Leave it empty if it’s new, or if InFlite has every ride." value={far} inputMode="decimal" onInput={went} error={told('far')} onEnter={save} />{kind === 'bike' && <Field label="Weight in kilos" hint="It’s used for pacing a race. Leave it empty if you don’t know." value={weight} inputMode="decimal" onInput={weigh} error={told('weight')} onEnter={save} />}
    <NeedsConnection>This needs a connection.</NeedsConnection></Stack></Sheet>;
}
export function EditLook({ g, was, onSave, onRemove, onClose }: { g: Its; was?: Look; onSave: (l: Look) => Promise<void>; onRemove?: () => Promise<void>; onClose: () => void }) {
  const [id] = useState(() => was?.id ?? newId('key')), [name, call_] = useState(was?.name ?? ''), [every, often] = useState(was ? away(was.every) : ''), [tried, tryIt] = useState(false), doing = useDoing(), n = was && every === away(was.every) ? was.every : everyMetres(every), taken = g.look.some((l) => l.id !== id && l.name.toLowerCase() === name.trim().toLowerCase()), bad = !name.trim() ? 'Say what it is.' : taken ? 'That’s here already.' : '', far = n === null || n > 1e9 ? 'That needs to be a number, more than nothing.' : '';
  const save = () => { if (bad || far) return tryIt(true); void doing.run(() => onSave({ id, name: name.trim(), every: n!, done: was?.done ?? 0 })).then((r) => { if (r.ok) onClose(); }); }, off = !!doing.busy || !online.value;
  return <Sheet title={was ? was.name : 'Something to look after'} onClose={onClose} footer={<>{onRemove && <Button glyph="bin" disabled={off} onClick={() => { void doing.run(onRemove).then((r) => { if (r.ok) onClose(); }); }}>Take it off</Button>}<Button kind="go" disabled={off} onClick={save}>{doing.busy ? 'Saving' : was ? 'Save' : 'Add it'}</Button></>}><SheetIs a="f" /><Stack><Trouble of={doing.error} />
    <Field label="What it is" value={name} maxLength={60} autoFocus={!was} placeholder={g.kind === 'shoes' ? 'Insoles' : 'Chain'} onInput={call_} error={tried && bad || undefined} onEnter={save} /><Field label={`See to it every so many ${longWay().many}`} value={every} inputMode="decimal" onInput={often} error={tried && far || undefined} onEnter={save} />
    {!was && g.distance > 0 && <Text size={2} tone="mut">It counts from when it was new. If you’ve seen to it since, press Done today once it’s added.</Text>}<NeedsConnection>This needs a connection.</NeedsConnection></Stack></Sheet>;
}
