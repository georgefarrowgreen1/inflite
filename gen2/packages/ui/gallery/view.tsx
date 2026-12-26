// The parts in ../src/more/view.tsx, in every state. Each viewer is open as it's drawn, with a way to open it again under it. What a test wants to know
// that can't be seen is left on the page's body: which were asked for, and what a crop would keep.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Crop, Detail, Facts, Frame, Label, Line, Say, Stack, Text, Title, Viewer, say, type MenuItem, type ViewItem } from '../src/index.ts';
import type { Views } from './all.ts';

const nothing = () => {}, drawing = (w: number, h: number, inside: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`)}`;
const GARDEN = drawing(1200, 900, '<path fill="#d6c0a4" d="M0 0h1200v900H0z"/><circle cx="750" cy="190" r="110" fill="#f7f4ef"/><path fill="#7dad8a" d="M0 660q340-270 640-60t560-70v370H0z"/><path fill="#1a7447" d="M0 850q380-160 720-20t480-60v130H0z"/>');
const HARBOUR = drawing(1500, 1000, '<path fill="#bcd6e2" d="M0 0h1500v1000H0z"/><path fill="#3d6f8a" d="M0 620h1500v380H0z"/><circle cx="1180" cy="220" r="90" fill="#fff3d0"/><path fill="#f4efe6" d="M420 590V210l240 380zM390 590V300L230 590z"/><path fill="#7a3f2c" d="M190 620h560l-90 110H270z"/><path fill="#5d8ea6" d="M0 780q190-40 380 0t380 0 380 0 360 0v30q-180 40-360 0t-380 0-380 0-380 0z"/>');
const TREE = drawing(700, 1400, '<path fill="#dfe8ec" d="M0 0h700v1400H0z"/><path fill="#6b4b34" d="M310 700h80v560h-80z"/><path fill="#2f6b4a" d="M350 120l230 420H120zM350 330l280 490H70z"/><path fill="#8fae7d" d="M0 1240h700v160H0z"/>');
// (one that lasts two seconds. It's made into a file here, since the app's own page plays nothing else)
const DUCKS = 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAL7EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEeTbuMU6uEHFO7a1OsggLl7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAwV0GNTGF2ZjYwLjE2LjEwMESJiECfQAAAAAAAFlSua8GuAQAAAAAAADjXgQFzxYiExbGjBEyTX5yBACK1nIN1bmSIgQCGhVZfVlA5g4EBI+ODhAvrwgDgibCBoLqBWpqBAhJUw2dAgHNzoGPAgGfImkWjh0VOQ09ERVJEh41MYXZmNjAuMTYuMTAwc3PaY8CLY8WIhMWxowRMk19nyKVFo4dFTkNPREVSRIeYTGF2YzYwLjMxLjEwMiBsaWJ2cHgtdnA5Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMi4wMDAwMDAwMDAAH0O2dUE754EAo9+BAACAgkmDQgAJ8AWWADgkHBhCAACwfLE5CDv1e0DnAAB8iq6wDedNUQEa9GJKAREugl0kkHjDMbEbW6L76HPyNHM4COHWROtCr7EOp9Z7x/l6/+gsBxP5DVsGXhgoAKOXgQDIAIYAQJIcEFkAAAMgAABZ9gSLa0Cjl4EBkACGAECSHBBZAAADIAAAWfRlP6gAo5iBAlgAhgBAkhwQWQAAAyAAAFn2COMcwACjloEDIACGAECSHBBZAAADIAAAYORhE0yjlYED6ACGAECSHBBZAAADIAAAWe6uQKOVgQSwAIYAQJIcEFkAAAMgAABZ7q5Ao5WBBXgAhgBAkhwQWQAAAyAAAFnurkCjlYEGQACGAECSHBBZAAADIAAAWe6uQKOVgQcIAIYAQJIcEFkAAAMgAABZ7q5AHFO7a5G7j7OBALeK94EB8YIBpPCBAw==';
let ducks = ''; const film = () => ducks ||= URL.createObjectURL(new Blob([Uint8Array.from(atob(DUCKS), (c) => c.charCodeAt(0))], { type: 'video/webm' }));
const garden: ViewItem = { id: 'garden', kind: 'picture', name: 'The garden in June.jpg', src: GARDEN, detail: '2.4 MB' }, harbour: ViewItem = { id: 'harbour', kind: 'picture', name: 'Harbour.jpg', src: HARBOUR, detail: '3.1 MB' }, tree: ViewItem = { id: 'tree', kind: 'picture', name: 'Tall tree.jpg', src: TREE }, small: ViewItem = { id: 'small', kind: 'picture', name: 'Stamp.png', src: drawing(64, 64, '<path fill="#f3c969" d="M0 0h64v64H0z"/><circle cx="32" cy="32" r="18" fill="#8a5a00"/>') };
const MENU: MenuItem[] = [{ label: 'Download', glyph: 'fell', onPick: () => say('Downloading') }, { label: 'Replace it', glyph: 'repeat', onPick: nothing }, { label: 'Earlier versions', glyph: 'clock', onPick: nothing }, { label: 'Send it by mail', glyph: 'mail', onPick: nothing }, { label: 'Keep on this device', glyph: 'pin', onPick: nothing }], TWO: MenuItem[] = [{ label: 'Save it', glyph: 'fell', onPick: () => say('Saved') }, { label: 'Forward it', glyph: 'forward', onPick: nothing }];
const LONG = 'The one of everybody by the harbour wall on the last evening, before the rain, with Ada’s thumb in the corner (edited, copy 2).jpeg';

function Looking({ items, at: first = 0, actions, reply, onNear }: { items: ViewItem[]; at?: number; actions?: MenuItem[]; reply?: boolean; onNear?: (i: number) => void }) {
  const [at, set] = useState<number | null>(first), [words, write] = useState(''), [sent, send] = useState(''), box = reply && <Stack gap={2}>{sent && <Text size={2} live>Sent</Text>}<Say quiet label="Reply to Tom" placeholder="Reply to Tom" value={words} onInput={write} onSend={() => { send(words); write(''); }} /></Stack>;
  return <Stack><Line>{items.map((x, i) => <Button key={x.id} label={`Open ${x.name}`} onClick={() => set(i)}>Open {i + 1}</Button>)}</Line>{at !== null && <Viewer items={items} at={at} onAt={set} onClose={() => set(null)} actions={actions} say={box} onNear={onNear} />}</Stack>;
}
function Coming({ state, items }: { state?: 'away'; items: ViewItem[] }) {
  const [here, come] = useState(() => { delete document.body.dataset.asked; return false; }), [now, stands] = useState(state); useEffect(() => { const on = () => come(true), reached = () => stands(undefined); addEventListener('arrive', on); addEventListener('reached', reached); return () => { removeEventListener('arrive', on); removeEventListener('reached', reached); }; }, []);
  return <Looking at={items.length > 1 ? 1 : 0} items={items.map((x) => here ? x : { ...x, src: undefined, state: now, shape: x.id === 'tree' ? .5 : 1.5 })} onNear={(i) => { const b = document.body.dataset; b.asked = [b.asked, i].filter((y) => y !== undefined).join(' '); }} />;
}
function Lost() { const [asked, ask] = useState(''); return <><Text>{asked}</Text><Looking at={1} items={[garden, { ...harbour, src: undefined, state: 'lost' }, tree]} onNear={(i) => ask(`Asked for ${i + 1} again`)} /></>; }
function Over() {
  const [open, set] = useState(true), [look, looking] = useState(true), [at, go] = useState(1), all = [garden, harbour, tree];
  return <Frame place="library" pane={open && <Detail title="Harbour.jpg" lead="Photo, 3.1 MB" main={<Button kind="go" onClick={() => looking(true)}>Open it</Button>}><Facts items={[['Folder', 'House'], ['Added', 'Maya, on Sunday']]} />{look && <Viewer items={all} at={at} onAt={go} onClose={() => looking(false)} actions={MENU} />}</Detail>} paneOpen={open} onClosePane={() => set(false)}><Title title="Library" /><Text>What’s under it stays as it was.</Text></Frame>;
}
const Cropping = ({ src }: { src: string }) => { useState(() => { delete document.body.dataset.kept; }); return <Stack><Label>Your photo</Label><Card><Crop src={src} label="Your photo" onChange={(to) => { document.body.dataset.kept = JSON.stringify(to); }} /></Card></Stack>; };

export const views: Views = {
  pictures: () => <Looking items={[garden, harbour, tree, small]} actions={MENU} />,
  tall: () => <Looking items={[garden, tree]} at={1} actions={TWO} />,
  one: () => <Looking items={[small]} />,
  long: () => <Looking items={[garden, { ...harbour, name: LONG, detail: 'in Everything from the summer, 3.1 MB' }]} at={1} actions={TWO} />,
  coming: () => <Coming items={[garden, harbour, tree]} />,
  away: () => <Coming state="away" items={[harbour]} />,
  lost: Lost,
  address: () => <Looking items={[garden, { ...harbour, src: 'not-there.svg' }]} at={1} />,
  film: () => <Looking items={[{ id: 'ducks', kind: 'film', name: 'Ducks.webm', src: film(), detail: '2 seconds' }, harbour]} actions={TWO} />,
  reply: () => <Looking items={[garden, harbour, tree]} at={1} actions={TWO} reply />,
  'screen-over': Over,
  crop: () => <Cropping src={HARBOUR} />, 'crop-tall': () => <Cropping src={TREE} />, 'crop-lost': () => <Cropping src="data:image/png;base64,not-a-picture" />,
};
