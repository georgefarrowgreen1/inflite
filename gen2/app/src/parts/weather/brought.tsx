// The places someone kept in the first generation's Weather without signing in, for Weather to offer above its forecast. Nothing for nearly everyone.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, Glyph, Label, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { early } from '../../left/names.ts';
import type { Spot } from '../../left/places.ts';
import { notes } from '../../left/state.ts';
import { items, load, me, state, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { spotHref } from '../sky.ts';
import { count } from '../words.ts';
import { newTo, placesSaid } from './brought.ts';

type Places = typeof import('../../left/places.ts');
/** Whether there may be any, without making a store to look in: handed over in the address, kept here by the older Weather, or handed over before and not yet answered. */
async function some(): Promise<boolean> {
  if (early()) return false; if (location.hash.startsWith('#places=')) return true; try { if (localStorage.getItem('wx:places')) return true; } catch { /* storage is off */ } return !indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-left');
}
export function Brought() {
  const [of, got] = useState<Places | null>(null); useEffect(() => { void some().then(async (yes) => { if (!yes) return; const p = await load.quietly(() => import('../../left/places.ts')); await p.offer(); got(p); }).catch(() => {}); }, []);
  const spots = of?.spots.value; return !of || !spots?.length || state.value === 'opening' ? null : me.value ? <Offer of={of} spots={spots} who={me.value.account} /> : <Here spots={spots} />;
}
/** Signed in: once, whether or not they're theirs. */
function Offer({ of, spots, who }: { of: Places; spots: Spot[]; who: string }) {
  const doing = useDoing(), { data, error } = useRoute('items.list', { query: { type: 'place', limit: 100 } }, { fresh: 60e3 }), home = me.value?.home, news = useMemo(() => newTo(spots, [...home ? [home] : [], ...(data?.items ?? []).flatMap((i) => i.type === 'place' && i.data.saved ? [i.data] : [])]), [spots, data, home]);
  // (they have all of them, so there's nothing to ask)
  useEffect(() => { if (data && !news.length) void of.notMine().catch(() => {}); }, [data, news.length]); if (!data && !error || !news.length) return null;
  // (undone, they're offered as they were. One taken off their places again is still an item of theirs, with the same id)
  const again = () => void notes.set('places', spots).then(() => { of.spots.value = spots; });
  const add = () => void doing.run(async () => { of.spots.value = news; const all = await of.add(who, (p) => (data?.items.some((i) => i.id === p.id) ? items.change(p.id, { data: { saved: true } }) : items.make(p)).kept); say(all.length === 1 ? `${news[0]!.name} is one of your places` : `${count(all.length, 'place')} are yours now`, () => { for (const id of all) items.change(id, { data: { saved: false } }); again(); }); }, 'add');
  const no = () => void doing.run(async () => { await of.notMine(); say(news.length === 1 ? 'It won’t be offered again' : 'They won’t be offered again', again); }, 'no');
  return <Card title={`This device had ${count(news.length, 'place')} saved`} actions={<><Button disabled={!!doing.busy} onClick={add}>{news.length === 1 ? 'Add it' : 'Add them'}</Button><Button kind="plain" disabled={!!doing.busy} onClick={no}>Not mine</Button></>}>{placesSaid(news.map((s) => s.name))}<Trouble of={doing.error} /></Card>;
}
/** Nobody's signed in, so there's nowhere to keep them but here: each opens its own weather, and they're offered again to whoever comes in. */
const Here = ({ spots }: { spots: Spot[] }) => <div><Label>Saved on this device</Label><Stack gap={2}><Rows>{spots.map((s) => <Row key={`${s.lat},${s.lon}`} lead={<Glyph name="pin" />} title={s.name} href={spotHref({ lat: s.lat, lon: s.lon, label: s.name })} end={<Glyph name="next" />} />)}</Rows><Text size={2} tone="mut">Sign in to add them to your places.</Text></Stack></div>;
