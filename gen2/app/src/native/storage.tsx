// Storage, for the app to draw. It asks for what the web's own page does (../screens/settings/storage.tsx), and its sheets are the web's: connecting their Drive, moving files to it, and what can't be undone.
import { useEffect, useState } from 'preact/hooks';
import { call, load, me, online, refresh, useRoute } from '../data.ts';
import { DRIVE, folderAt, standsOf } from '../parts/drive.ts';
import { useDoing } from '../parts/doing.tsx';
import { NO_KEEPING, canKeep, onDevice, takeAllOff, takeOff } from '../parts/kept-files.ts';
import { useNow } from '../parts/now.ts';
import { dayAt } from '../parts/words.ts';
import { Ask, End, Move, again, useGoogle } from '../screens/settings/drive.tsx';
import { ClearEarlier, acrossSaid, hereSaid, keptSaid, nearlySaid } from '../screens/settings/storage.tsx';
import { older } from './bits.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { plainly, storagePaper, type StorageIn } from './storage-paper.ts';
import { wrong } from './settled-bits.ts';
import { UP } from './tune-bits.ts';
import { openOut } from './out.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

type Maps = Pick<typeof import('../screens/fitness/routes/keep.tsx'), 'MAPS_SAID' | 'mapSaid' | 'mapsHere' | 'takeOff'> & Pick<typeof import('../parts/map/here.ts'), 'maps'>;
/** The maps of routes that are kept here, fetched as the web's own page fetches them. */
function useMaps(): Maps | null { const [got, set] = useState<Maps | null>(null); useEffect(() => { let on = true; void Promise.all([load.quietly(() => import('../screens/fitness/routes/keep.tsx')), load.quietly(() => import('../parts/map/here.ts'))]).then(([a, b]) => { if (on) set({ ...a, ...b }); }, () => {}); return () => { on = false; }; }, []); return got; }

// (on the way back from Google the web's own page says how that went, in a sheet of its own over this one)
const Page: Maker = (p) => !me.value ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, say }: MakerProps) {
  const guest = me.value?.role === 'guest', room = useRoute('files.room', {}), links = useRoute('connections.list', guest ? null : {}).data, files = useRoute('moves.list', guest ? null : {}, { fresh: 60e3 }).data?.moves.find((m) => m.id === 'files'), clock = useNow(), shell = useShellSaid(at), m = useMaps(), r = room.data, on = online.value;
  const c = links ? links.connections.find((x) => x.id === DRIVE) ?? null : undefined, is = r && standsOf(c, r.drive, me.value), known = guest || !!links || !!room.error, device = onDevice(), kept = m?.mapsHere() ?? [];
  const here: StorageIn['here'] = !canKeep.value ? NO_KEEPING : device ? { files: device.files, size: device.size, says: hereSaid(device.files > 0 || device.asked.length > 0), rows: device.asked.map((x) => ({ id: x.id, title: x.title || 'Untitled', says: keptSaid(x, on), href: x.folder ? `/library/folder/${x.id}` : `/file/${x.id}`, ...(x.folder ? { folder: true } : {}) })) } : null;
  const whole = r && is && (deep14() || plainly(is, r)), d = r?.drive, google = useGoogle(), doing = useDoing(), moving = !!d?.moving, open = (f: (shut: () => void) => ReturnType<typeof Ask>) => () => sheet(f);
  // (it's told of each file as it goes. This is for when a word of it's lost)
  useEffect(() => { if (!moving) return; const t = setInterval(() => { void refresh((n) => n === 'files.room'); }, 10e3); return () => clearInterval(t); }, [moving]);
  const bad = doing.error ?? google.error, put = (f: () => Promise<unknown>) => () => { void doing.run(f).then((x) => { if (x.ok) void again(); }); };
  usePaper(say, !r ? room.error && !room.waiting ? lost('Your storage', room.error, on, { up: UP }) : undefined : !known ? undefined : !whole ? null : storagePaper({ r, is, now: clock.now, zone: clock.zone, off: !on, busy: google.busy || !!doing.busy, near: nearlySaid(r), here, across: files && acrossSaid(files), notes: [...shell, ...older(room, on, clock), ...wrong(deep14() ? bad : null)],
    maps: m && kept.length ? { size: m.maps.size.value, says: m.MAPS_SAID, rows: kept.map((x) => ({ id: x.id, title: x.title, says: m.mapSaid(x, clock.zone, dayAt(clock.zone, clock.now)), href: `/fitness/routes/${encodeURIComponent(x.id)}` })) } : null }),
  { [AGAIN]: () => room.refresh(), clear: () => r && sheet((shut) => <ClearEarlier r={r} of={room} onClose={shut} />), off: () => takeAllOff(), ...Object.fromEntries((device?.asked ?? []).map((x) => [`off:${x.id}`, () => takeOff(x)])), ...Object.fromEntries(kept.map((x) => [`off:${x.id}`, () => m?.takeOff(x.id, x.title)])),
    'drive:again': () => google.start(), 'drive:on': put(() => call('connections.set', { params: { id: DRIVE }, body: { paused: false } })), 'drive:stop': put(() => call('drive.set', { body: { do: 'stop' } })),
    'drive:ask': open((shut) => <Ask onClose={shut} />), 'drive:folder': () => { if (d?.folder) openOut(folderAt(d.folder)); }, ...(r && d && is ? { 'drive:move': open((shut) => <Move r={r} d={d} onClose={shut} />), 'drive:end': open((shut) => <End r={r} d={d} is={is} onClose={shut} />) } : {}) });
  return null;
}
