// Sharing something they've done with a space: which one, a word about it, and exactly what everyone there will see (shownOf, as core makes it).
// The activity stays theirs, where it is. Never sent later: whoever's in the space may have changed by then.
import { useState } from 'preact/hooks';
import { Button, Field, Label, Line, RouteLine, Row, Rows, Select, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import type { FitActivity, Item } from '@inflite/contract';
import { shownOf } from '@inflite/fit/shown.ts';
import { call, me, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { useNow } from '../now.ts';
import { whoSees } from '../rights.ts';
import { homeOf } from '../home.ts'; import { useLooked } from '../looked.ts';
import { NeedsConnection, Ready } from '../state.tsx';
import { MoveSheet, useSpaces } from '../where.tsx';
import { cap, dayAt, dayShort, distance, height, lengthName } from '../words.ts';
import { SheetIs } from '../sheet-is.tsx';

/** (someone whose training is still in the older InFlite has nothing to share it with yet: theirs moves to a space, as anything else does, and that can be asked for with no connection too) */
export function ShareSheet({ item, space, onClose }: { item: Item; /** the one it's most likely for: the one they're in */ space?: string; onClose: () => void }) {
  const of = useRoute('fitness.activity', { params: { id: item.id } }), home = homeOf(useLooked(true, 60e3)); if (of.error?.code === 'cannot' || !of.data && !online.value && home === 'older') return <MoveSheet item={item} onClose={onClose} />; return of.data ? <Asked of={of.data} again={of.refresh} first={space} onClose={onClose} /> : <Sheet of="" title="Share this" onClose={onClose}><SheetIs a="p" /><Ready of={of} what="This">{() => null}</Ready></Sheet>;
}
function Asked({ of: a, again, first, onClose }: { of: FitActivity; again: () => Promise<void>; first?: string; onClose: () => void }) {
  const { spaces } = useSpaces(), all = spaces.filter((s) => s.kind !== 'private'), [picked, pick] = useState(first ?? ''), space = all.find((s) => s.id === picked) ?? all[0], there = a.shares.find((x) => x.space === space?.id), /* (null until they've said: it goes by what's shared there now, which may still be on its way) */ [typed, put] = useState<string | null>(null), [asked, draw] = useState<boolean | null>(null), words = typed ?? there?.said ?? '', drawn = asked ?? there?.drawn ?? false, doing = useDoing(), { zone, now } = useNow();
  const has = shownOf(a, true).shape, s = shownOf(a, drawn), said = [cap(dayShort(s.day, dayAt(zone, now))), lengthName(s.minutes), s.distance && distance(s.distance), s.climb && `${height(s.climb)} up`].filter(Boolean).join(', ');
  const told = async () => { await Promise.all([again(), refresh((n) => n.startsWith('share.'))]); };
  const share = async () => { if (space && (await doing.run(() => call('share.set', { params: { id: a.id, space: space.id }, body: { ...(typed === null ? {} : { words: typed.trim() }), ...(asked === null ? {} : { shape: asked }) } }))).ok) { say(`Shared with ${space.name}`); void told(); onClose(); } };
  const stop = async (id: string, name: string) => { if ((await doing.run(() => call('share.remove', { params: { id: a.id, space: id } }))).ok) { say(`${name} can’t see it now`); await told(); } };
  if (a.alone) return <Sheet of="" title="Share this" onClose={onClose}><SheetIs a="p" /><Text>Strava lets only you see this one. Add its file to share it.</Text></Sheet>;
  return <Sheet of="" title="Share this" onClose={onClose} footer={space && <Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void share(); }}>{there ? 'Share it again' : 'Share it'}</Button>}><SheetIs a="p" /><Stack>
    {a.shares.length > 0 && <div><Label>Shared already</Label><Rows>{a.shares.map((x) => <Row key={x.space} title={x.name} end={<Button label={`Stop sharing with ${x.name}`} disabled={!!doing.busy || !online.value} onClick={() => { void stop(x.space, x.name); }}>Stop</Button>} />)}</Rows></div>}
    {space ? <><Select label="Share it with" value={space.id} onChange={pick} hint={`${whoSees(space.id, spaces, me.value?.account ?? '')} can see it.`} options={all.map((x) => ({ value: x.id, label: x.name }))} /><Field label="Say something" rows={2} value={words} onInput={put} maxLength={500} />
      {has && <Rows><Row wrap title="Show the shape of the route" detail="Without its ends, or where it is." end={<Switch label="Show the shape of the route" on={drawn} onChange={draw} />} /></Rows>}
      <div><Label>What they’ll see</Label><Rows><Row wrap lead={s.shape ? <RouteLine d={s.shape} w={100} h={100} from={[0, 0]} size="mark" /> : undefined} title={s.name} detail={said} /></Rows><Line><Text size={2} tone="mut">Never when you set off or where, or your heart rate.</Text></Line></div></> : <Text>Make a space in Settings for the people you’d share it with.</Text>}
    <NeedsConnection>Sharing needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
