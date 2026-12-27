// The shared parts (app/src/parts) laid out as a screen would lay them out, so that they can be tried and photographed on their
// own. It's hands.ts with two things more: bench('item', { id }), and gallery('view/pictures') for any view of any part in packages/ui/gallery, as the
// app's own page would have it. It never ships.
import './hands.ts';
import { render, type ComponentType } from 'preact'; import { useState } from 'preact/hooks';
import { Button, Detail, Facts, FileButton, Frame, Label, Rows, Stack, Text, Title, say } from '@inflite/ui';
import { CallFailed, useItem, useRoute, type Read } from '../../app/src/data.ts';
import { act } from '../../app/src/parts/acts.tsx'; import { DoneBy } from '../../app/src/parts/done-by.tsx'; import { AddButton, AddSheet, type AddProps } from '../../app/src/parts/add.tsx';
import { ItemRow, ItemRows, MomentLine } from '../../app/src/parts/item.tsx'; import { detailOf } from '../../app/src/parts/kinds.ts'; import { useNow } from '../../app/src/parts/now.ts';
import { FilePick, PeoplePick, PlacePick, TickRow, Uploads, useUploads } from '../../app/src/parts/pick.tsx';
import { Failed, Gone, MissingSources, More, NeedsConnection, Older, Ready } from '../../app/src/parts/state.tsx';
import { Kept, LookOnly, MoveSheet, SpacePick, useWhyNot } from '../../app/src/parts/where.tsx'; import { Because, History } from '../../app/src/parts/why.tsx'; import { dayName } from '../../app/src/parts/words.ts';
import { Show, views as shown } from '../../packages/ui/gallery/show.tsx';

interface Props { id?: string; day?: string; space?: string; on?: string; kind?: AddProps['kind'] }
const views = {
  day({ day }: Props) {
    const { today } = useNow(), on = day ?? today, r = useRoute('day.get', { query: { from: on } });
    return <Stack><Title title={dayName(on, today)} end={<AddButton over={{ day: on }} />} /><Ready of={r} what="Your day">{(d) => <><MissingSources all={d.missing} /><Stack gap={2}>{d.days[0]!.moments.map((m) => <MomentLine key={m.id} of={m} zone={d.days[0]!.zone} />)}</Stack></>}</Ready></Stack>;
  },
  library(_: Props) {
    const r = useRoute('library.get', { query: {} }), up = useUploads();
    return <Stack><Title title="Library" end={<AddButton kinds={['note', 'list', 'trip', 'place']} />} /><FileButton multiple onPick={up.put}>Add a file</FileButton><Uploads all={up.all} /><NeedsConnection /><Ready of={r} what="Your library" empty={(d) => !d.items.length} none={<Text>Nothing’s here yet.</Text>}>{(d) => <><ItemRows all={d.items} /><More next={d.next} onMore={() => {}} /></>}</Ready></Stack>;
  },
  item({ id, on }: Props) {
    const { item } = useItem(id!), r = useRoute('items.get', { params: { id: id! } }), { zone, now } = useNow(), [open, set] = useState(''), fixed = useWhyNot(item);
    if (!item) return item === null ? <Gone what="This item" /> : null;
    return <Detail title={item.title || 'Sealed'} lead={detailOf(item, zone, now)} actions={!fixed && <><Button onClick={() => set('change')}>Change</Button><Button onClick={() => set('move')}>Who can see it</Button></>} from={<Kept item={item} />}>
      <LookOnly item={item} /><Because item={item} /><Rows>{(r.data?.linked ?? []).map((x) => <ItemRow key={x.id} of={x} />)}</Rows>{r.data && <History entries={r.data.history} />}
      {open === 'change' && <AddSheet item={item} on={on} onClose={() => set('')} />}{open === 'move' && <MoveSheet item={item} onClose={() => set('')} />}</Detail>;
  },
  done: ({ id }: Props) => <Stack><Title title="Claude" /><DoneBy id={id!} name="Claude" /></Stack>,
  add: ({ kind, day, space }: Props) => { const [open, set] = useState(true); return <Stack><Title title="Day" /><Button onClick={() => set(true)}>Open it</Button>{open && <AddSheet kind={kind} over={{ ...(day ? { day } : {}), ...(space ? { space } : {}) }} onClose={() => set(false)} />}</Stack>; },
  pick() {
    const [who, setWho] = useState<string[]>([]), [space, setSpace] = useState('me'), [place, setPlace] = useState(''), [file, setFile] = useState(''), [open, set] = useState(false), [ticks, tick] = useState<string[]>(['Tickets']);
    return <Stack><Title title="Choosing" /><PeoplePick value={who} onChange={setWho} /><SpacePick value={space} onChange={setSpace} /><PlacePick chosen={place || undefined} onPick={(p) => setPlace(p.label)} /><Button onClick={() => set(true)}>Choose a file</Button><Facts items={[['File', file || 'None yet'], ['People', String(who.length)]]} />
      <Rows>{['Tickets', 'Passports'].map((t) => <TickRow key={t} label={t} on={ticks.includes(t)} onChange={(on) => tick(on ? [...ticks, t] : ticks.filter((x) => x !== t))} />)}</Rows>{open && <FilePick onPick={(f) => { setFile(f.title); set(false); }} onClose={() => set(false)} />}</Stack>;
  },
  states() {
    const said = new CallFailed('source_down', 'The weather couldn’t be reached. Try again in a minute.'), read = (x: Partial<Read<number>>): Read<number> => ({ data: undefined, error: null, waiting: false, stale: false, at: Date.now() - 3 * 36e5, refresh: async () => {}, ...x });
    return <Stack><Title title="States" /><MissingSources all={[{ source: 'google', label: 'Google Calendar', message: 'Google Calendar has signed out. Sign in again to see it.' }, { source: 'weather', label: 'Weather', message: 'Couldn’t be reached.' }]} /><Older of={read({ data: 1, error: said })} /><Label>Failed</Label><Failed error={said} what="The weather" onRetry={() => {}} /><Label>Gone</Label><Gone what="This note" href="/library" back="Go to Library" /><Label>Empty</Label><Ready of={read({ data: 0 })} empty={(n) => !n} none={<Text>Nothing’s due this week.</Text>}>{() => null}</Ready></Stack>;
  },
};
export type View = keyof typeof views;
function bench(view: View, props: Props = {}) { const V: ComponentType<Props> = views[view]; const it = <V key={JSON.stringify([view, props])} {...props} />, open = view === 'item'; render(<Frame place={view === 'library' ? 'library' : 'day'} pane={open && it} paneOpen={open} onClosePane={() => bench('day')} paneTitle="Details">{open ? <views.day /> : it}</Frame>, document.querySelector('#app')!); }
/** Draws one view of the gallery. `gallery.views` is every one there is. */
const gallery = Object.assign((at: string) => { render(<Show key={at} at={at} />, document.querySelector('#app')!); }, { views: shown });
declare global { var bench: (view: View, props?: Props) => void; var gallery: ((at: string) => void) & { views: string[] }; var act: typeof import('../../app/src/parts/acts.tsx').act; var say: typeof import('@inflite/ui').say }
globalThis.bench = bench; globalThis.gallery = gallery; globalThis.act = act; globalThis.say = say;
