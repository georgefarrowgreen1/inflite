// What the people in a space have done: the month so far, for those who've said yes to it, and what they've shared. On Friends, and on the space's own page.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { FitBrief } from '@inflite/contract';
import { Button, Label, ReadTable, Row, Rows, Sheet, Stack, Switch, Text, Waiting } from '@inflite/ui';
import { call, me, online, refresh, useItem, useRoute } from '../../data.ts';
import { Trouble, useLatest } from '../doing.tsx'; import { useNow } from '../now.ts'; import { More, NeedsConnection, Ready } from '../state.tsx';
import { cap, dayShort, distance, lengthName, monthName } from '../words.ts';
import { Outing } from './outing.tsx'; import { HEADS, boardRows, boardSaid } from './outings.ts'; import { ShareSheet } from './share.tsx';
import { SheetIs } from '../sheet-is.tsx';

/** This month's table, and whether they're in it. `quiet`: with nobody in it yet, only the way in is shown. */
export function ThisMonth({ space, name, quiet }: { space: string; name: string; quiet?: boolean }) {
  const { today } = useNow(), month = today.slice(0, 7), r = useRoute('share.board', { params: { id: space }, query: { month } }, { hold: true });
  const save = useLatest(async (x: { on: boolean; every: boolean }) => { await call('share.board.set', { params: { id: space }, body: x }); await refresh((n) => n === 'share.board'); }), who = me.value?.account ?? '';
  return <section><Label>{cap(monthName(today))}</Label><Ready of={r} what="This month">{(b) => {
    const now = save.shown ?? b, away = !online.value;
    return <Stack gap={3}>{b.rows.length > 0 ? <><Text>{boardSaid(b.rows, who)}</Text><ReadTable caption={`${name}, this month`} head={HEADS} rows={boardRows(b.rows, who)} /></> : !quiet && <Text tone="mut">Nobody’s in this month’s table yet.</Text>}
      <Rows><Row wrap title="Put me in this month’s table" detail={`Everyone in ${name} sees how far you’ve been, for how long, and how high.`} end={<Switch label="Put me in this month’s table" on={now.on} disabled={away} onChange={(on) => save.put({ on, every: now.every })} />} />
        <Row wrap title="Share each new one here" detail={`Everyone in ${name} sees the distance, time and climb. Never where you started, or your heart rate.`} end={<Switch label="Share each new one here" on={now.every} disabled={away} onChange={(every) => save.put({ on: now.on, every })} />} /></Rows>
      <Trouble of={save.error} /><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack>;
  }}</Ready></section>;
}

const PAGE = 20;
/** How many the space's own page asks for (screens/space.tsx asks the same, to know whether there are any). */
export const FEW = 3;
/** What's been shared, newest first, a page at a time. `space`: only there. `few`: only the first of them. */
export function Shares({ space, few, none }: { space?: string; few?: number; none: ComponentChildren }) {
  const [pages, more] = useState(1); return <Stack gap={3}><Page space={space} few={few} none={none} left={pages} onMore={() => more(pages + 1)} /></Stack>;
}
const askFor = (space?: string, cursor?: string, limit = PAGE) => ({ query: { ...(space ? { space } : {}), ...(cursor ? { cursor } : {}), limit } });
/** (each goes on from where the one before it ends now, so that one shared or stopped since is neither left out nor there twice) */
function Page({ space, cursor, few, none, left, onMore }: { space?: string; cursor?: string; few?: number; none: ComponentChildren; /** how many pages, with this one */ left: number; onMore: () => void }) {
  const r = useRoute('share.list', askFor(space, cursor, few), { hold: true });
  return <Ready of={r} what="What’s been shared" lines={5} empty={(d) => !cursor && !d.outings.length} none={none}>{(d) => <>{d.outings.map((o) => <Outing key={`${o.space} ${o.id}`} of={o} within={space} />)}{few ? null : left > 1 && d.next ? <Page space={space} cursor={d.next} none={none} left={left - 1} onMore={onMore} /> : <More next={d.next} onMore={onMore} />}</>}</Ready>;
}

/** Only from Strava, which lets nobody else see it. */
const alone = (a: Pick<FitBrief, 'from'>) => a.from.length > 0 && a.from.every((f) => f === 'Strava');
/** A button for sharing one of their own, when there is one: which of them, then with whom and what they'll see. */
export function ShareYours({ kind, space }: { kind?: 'go'; /** the one they're in */ space?: string }) {
  const r = useRoute('fitness.activities', { query: { limit: 10 } }, { fresh: 60e3 }), [open, set] = useState(false), all = r.data?.activities ?? []; if (!all.length) return null;
  return <><Button kind={kind} wide glyph="share" popup="dialog" disabled={!online.value} onClick={() => set(true)}>Share one of yours</Button>{open && <PickYours all={all} space={space} onClose={() => set(false)} />}</>;
}
/** The sheets of it, for whatever else has a button for them. */
export function PickYours({ all, space, onClose }: { all: FitBrief[]; space?: string; onClose: () => void }) {
  const [id, pick] = useState<string | null>(null), { today } = useNow(), { item } = useItem(id), said = (a: FitBrief) => [cap(dayShort(a.day, today)), a.distance ? distance(a.distance) : '', lengthName(a.minutes)].filter(Boolean).join(', ');
  if (!id) return <Sheet of="" title="Which one?" onClose={onClose}><SheetIs a="c" /><Stack><Rows>{all.map((a) => <Row key={a.id} wrap title={a.title} detail={alone(a) ? `${said(a)}. Strava lets only you see this one. Add its file to share it.` : said(a)} onOpen={alone(a) ? undefined : () => pick(a.id)} />)}</Rows><Text size={2} tone="mut">For an older one, open it in Activities and share it from its menu.</Text></Stack></Sheet>;
  return item ? <ShareSheet item={item} space={space} onClose={onClose} /> : <Sheet of="" key="opening" title="Share this" onClose={onClose}><SheetIs a="p" />{item === null ? <Text>That one isn’t here any more.</Text> : <Waiting lines={3} label="Opening it" />}</Sheet>;
}

/** On the space's own page: the last few, and the month once somebody's in it. */
export function InSpace({ space, name, some }: { space: string; name: string; /** any have been shared */ some: boolean }) {
  return <section><Label end={some && <Button kind="plain" href={`/fitness/friends/${encodeURIComponent(space)}`}>See all of them</Button>}>Outings</Label>
    <Stack gap={4}><Shares space={space} few={FEW} none={<Stack gap={3}><Text tone="mut">Nobody has shared an outing yet.</Text><ShareYours space={space} /></Stack>} />{some && <ThisMonth space={space} name={name} quiet />}</Stack></section>;
}
