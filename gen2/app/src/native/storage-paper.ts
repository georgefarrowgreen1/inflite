// How much room there is, what takes it and where new files go, for the app to draw. The words are the web's own (../screens/settings/storage.tsx, drive.tsx, ../parts/drive.ts). Pure.
import type { AnswerOf } from '@inflite/contract';
import { staysSaid, type Stands } from '../parts/drive.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { count, dateName, dayAt, sizeName } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';
import type { TuneHue, TuneRow } from './parts-tune.ts';
import { UP, set } from './tune-bits.ts';

export type Room = AnswerOf<'files.room'>;
/** Something kept on this device: how much of it's here is in words. */
export interface KeptHere { id: string; title: string; says: string; href: string; folder?: boolean }
export interface StorageIn {
  r: Room; is: Stands; now: number; zone: string; off: boolean; notes: Part[]; /** (can.native 14) what's out of the usual with their Drive is on it too, and what's being done about it */ busy?: boolean; /** there's hardly any left, and what makes some */ near: string | null;
  /** null while this device is still looking; a word where it can't keep any */ here: { files: number; size: number; says: string; rows: KeptHere[] } | string | null; maps: { size: number; says: string; rows: KeptHere[] } | null; /** how files are coming across from the older InFlite */ across?: string | undefined;
}
/** Whether the app's own page can say it whole. Signed out of, moving, full, or not answering, it's the web's own that's read. */
export const plainly = (is: Stands, r: Room): boolean => ['none', 'keys', 'off', 'left', 'on'].includes(is) && !r.drive?.moving && !(is === 'on' && r.drive?.full);

function roomOf(r: Room): Extract<Part, { k: 'room' }> {
  const left = Math.max(0, r.limit - r.used), [n, unit] = left ? sizeName(left).split(' ') as [string, string] : ['0', ''], files = Math.max(0, r.used - r.versions - r.bin), share = (x: number) => r.limit > 0 ? Math.min(1, Math.round(x / r.limit * 1000) / 1000) : 0, whole = `of ${sizeName(r.limit)}`;
  const items = ([['files', 'Files', files, 'orange'], ['versions', 'Earlier versions', r.versions, 'blue'], ['bin', 'In the Bin', r.bin, 'violet']] as [string, string, number, TuneHue][]).filter(([, , x]) => x > 0).map(([id, name, x, hue]) => ({ id, name, value: sizeName(x), hue, part: share(x) }));
  return { id: 'room', k: 'room', name: 'Room left', value: n, unit: [unit, whole].filter(Boolean).join(' '), says: `${left ? sizeName(left) : 'None'} left ${whole}`, items };
}
/** Where new files go: InFlite, or their own Google Drive. */
function places(o: StorageIn): Part[] {
  const { r, is, off } = o;
  const d = r.drive, stop = off ? { off: true } : {}; if (is === 'none') return []; if (is === 'keys') return quietly('keys', 'Files can be kept in Google Drive too, once InFlite has its two keys from Google.');
  if (is === 'off' || is === 'left') return set('places', [{ id: 'inflite', title: 'InFlite', on: true }, { id: 'drive', title: 'Google Drive', detail: is === 'left' && d ? `${count(d.count, 'file')} of yours ${d.count === 1 ? 'is' : 'are'} in ${d.who}’s Drive. ${d.count === 1 ? 'It opens' : 'They open'} here again once it’s connected.` : 'Keep your files in your own Google Drive, and still open them here.', act: { id: 'drive:ask', label: 'Connect', ...stop } }], { title: 'Where new files go' });
  // (what's wrong with it, or on its way, is over the rest. An app from before 14 is never told these)
  const moving = d!.moving, back = d!.state === 'back', held = off || o.busy ? { off: true as const } : {}, much = d!.count, amiss: Part[] = is === 'out' ? [{ id: 'drive:out', k: 'note', bad: true, text: much ? `Google has signed InFlite out. ${much === 1 ? 'Your file there doesn’t' : `Your ${much.toLocaleString('en-GB')} files there don’t`} open until you sign in again, and new ones wait here.` : 'Google has signed InFlite out. New files wait here until you sign in again.', acts: [{ id: 'drive:again', label: o.busy ? 'Opening Google' : 'Sign in again', ...held }] }]
    : is === 'down' ? [{ id: 'drive:down', k: 'note', text: 'Google Drive isn’t answering. InFlite keeps trying, and new files wait here.' }] : is === 'paused' ? [{ id: 'drive:paused', k: 'note', text: 'It’s paused, so new files wait here.', acts: [{ id: 'drive:on', label: 'Start it again', ...held }] }] : is === 'on' && d!.full ? [{ id: 'drive:full', k: 'note', text: 'Your Drive is full, so what doesn’t fit waits here. It goes once there’s room.' }] : [];
  if (moving && is !== 'out') amiss.push({ id: 'drive:going', k: 'going', label: back ? 'Coming back from your Drive' : 'Moving to your Drive', part: moving.of ? moving.done / moving.of : 0, said: `${moving.done.toLocaleString('en-GB')} of ${moving.of.toLocaleString('en-GB')}` }, ...quietly('drive:goes', back ? 'You can close InFlite. Once they’re all here, your Drive’s disconnected. The copies there stay.' : 'You can close InFlite. Each one is checked there before it leaves here.'), { id: 'drive:halt', k: 'acts', acts: [{ id: 'drive:stop', label: back ? 'Keep it connected' : 'Stop moving', ...held }] });
  const free = d!.limit !== undefined && d!.used !== undefined ? `${sizeName(Math.max(0, d!.limit - d!.used))} free there` : '', n = d!.here.count, more: TuneRow[] = [...(d!.folder ? [{ id: 'folder', title: 'Your InFlite folder', detail: 'Opens in Google Drive', press: 'drive:folder' }] : []), ...(n && is === 'on' && !moving && !d!.full ? [{ id: 'move', title: n === 1 ? 'Move the one that’s here' : `Move the ${n.toLocaleString('en-GB')} that are here`, detail: sizeName(d!.here.size), press: 'drive:move', ...stop }] : [])];
  return [...amiss, ...set('places', [{ id: 'inflite', title: 'InFlite', on: back }, { id: 'drive', title: 'Google Drive', detail: [d!.who, count(d!.count, 'file'), free].filter(Boolean).join('. '), on: !back }, ...more], { title: 'Where new files go', ...(back ? {} : { ends: [{ id: 'drive:end', label: 'Disconnect Google Drive', kind: 'danger', ...stop }] }), ...(n || back || moving || is !== 'on' ? {} : { says: `Kept in InFlite: ${staysSaid(r, d!)}` }) })];
}
const off = (id: string): Act => ({ id: `off:${id}`, label: 'Take off' });
export function storagePaper(o: StorageIn): Page {
  const { r } = o, room = roomOf(r), today = dayAt(o.zone, o.now), kept = (all: KeptHere[], glyph: string): TuneRow[] => all.map((x) => ({ id: x.id, title: x.title, detail: x.says, tile: { hue: glyph === 'route' ? 'green' : 'amber', glyph: x.folder ? 'folder' : glyph }, href: x.href, act: off(x.id) }));
  const clear: TuneRow[] = [...(r.bin > 0 ? [{ id: 'empty', title: 'Empty the Bin', detail: `Gets ${sizeName(r.bin)} back`, href: '/bin' }] : []), ...(r.versions > 0 ? [{ id: 'clear', title: 'Clear earlier versions', detail: `Gets ${sizeName(r.versions)} back`, press: 'clear', ...(o.off ? { off: true } : {}) }] : [])];
  return { title: 'Storage', look: 'plain', up: UP, parts: [...o.notes, room, ...(o.near ? [{ id: 'near', k: 'note', text: o.near, bad: true } satisfies Part] : []),
    ...(r.used > 0 ? set('takes', room.items.map((x) => ({ id: x.id, title: x.name, end: x.value, tile: { hue: x.hue }, ...(x.id === 'files' ? { href: '/library' } : {}) }))) : r.count || r.drive ? [] : quietly('empty', 'Files you add, and pictures in your notes, are counted here.')), ...set('clear', clear),
    ...places(o), ...(r.drive?.count ? [] : list('largest', r.largest.map((x) => ({ id: x.id, title: x.title || 'Untitled', detail: dateName(dayAt(o.zone, Date.parse(x.updated)), today), end: sizeName(x.size), glyph: glyphOf(x), href: hrefOf(x) })), { title: 'Largest' })),
    ...(typeof o.here === 'string' ? set('here', [{ id: 'here', title: 'Nothing can be kept here', detail: o.here }], { title: 'On this iPhone' }) : o.here ? set('here', [...(o.here.files || o.here.rows.length ? [{ id: 'here', title: count(o.here.files, 'file'), end: sizeName(o.here.size) }] : [{ id: 'here', title: 'Nothing yet' }]), ...kept(o.here.rows, 'file')], { title: 'On this iPhone', says: o.here.says, ...(o.here.files || o.here.rows.length ? { ends: [{ id: 'off', label: 'Take them all off', sure: { title: 'Take them all off this iPhone?', detail: 'They stay in your Library.', label: 'Take them off' } }] } : {}) }) : []),
    ...(o.maps?.rows.length ? set('maps', kept(o.maps.rows, 'route'), { title: 'Maps on this iPhone', says: `${sizeName(o.maps.size)}. ${o.maps.says}` }) : []), ...(o.across ? set('across', [{ id: 'across', title: 'From the older InFlite', detail: o.across, href: '/settings/moved' }]) : [])] };
}
