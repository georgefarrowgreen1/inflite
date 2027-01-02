// Chats on "From the older InFlite", and how that went in Settings, Chats. They're copied by themselves and everyone's move at one moment, so the
// button is only ever the owner's. Also what couldn't go back, once everyone has. The words are in ../../parts/moved.ts.
import { useEffect, useState } from 'preact/hooks';
import type { BodyOf } from '@inflite/contract';
import { Banner, Button, Fold, Label, Line, Progress, Row, Rows, Sheet, Stack, Text, Written, say } from '@inflite/ui';
import { home } from '../../chat/home.ts';
import { call, confirmThen, kept, load, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { chatOf, wordsFor, wordsOf, type Move } from '../../parts/moved.ts';
import { useNow } from '../../parts/now.ts';
import { whenSaid } from '../../parts/said.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { count } from '../../parts/words.ts';
import type { NotSent as One } from '../../chat/back.ts';

const look = () => refresh((n) => n === 'moves.list'), read = () => load.quietly(() => import('../../chat/bring.ts'));
/** A part of Chat that's fetched once it's wanted. Null until it's here, or when it can't be had. */
function useLater<T>(on: boolean, get: () => Promise<T>): T | null { const [it, set] = useState<{ it: T } | null>(null); useEffect(() => { let here = true; if (on && !it) get().then((x) => { if (here) set({ it: x }); }, () => {}); return () => { here = false; }; }, [on, online.value]); return it && it.it; }
/** What this device found when it opened what came. Only where chats are: before that it hasn't looked. */
const useBrought = () => useLater(home.value === 'here', read);
const list = (all: string[]) => <Rows>{all.map((s) => <Row key={s} wrap title={s} />)}</Rows>;

/** `said`: what's over all that moves, so it isn't said again here. */
export function ChatsMove({ of: m, main, must = false, said = '' }: { of: Move; main: boolean; must?: boolean; said?: string }) {
  const { now, zone } = useNow(), doing = useDoing(), opened = useBrought()?.brought.value, [asking, ask] = useState<'' | 'switch' | 'back'>(''), s = chatOf(m, { now, zone, opened }), off = !!doing.busy || !online.value, kind = main ? 'go' as const : undefined, p = m.parts[0];
  const start = (body: BodyOf<'moves.start'>, name: string, said: string) => doing.run(async () => { await confirmThen(() => call('moves.start', { params: { id: 'chat' }, body })); await look(); }, name).then((r) => { if (r.ok) { ask(''); say(said); } });
  const back = () => void doing.run(async () => { await confirmThen(() => call('moves.back', { params: { id: 'chat' } })); await look(); }, 'back').then((r) => { if (r.ok) { ask(''); say('Everyone’s chats are in the older InFlite again'); } }), shut = () => { doing.clear(); ask(''); }, open = (what: 'switch' | 'back') => { doing.clear(); ask(what); };
  // (somebody isn't here yet: InFlite says who, and it's theirs to say again)
  const missing = doing.error?.code === 'cannot';
  return <Stack gap={4}><Stack gap={2}><Text size={4} strong as="h2">{s.title}</Text>{s.going && <Progress {...s.going} />}{s.lines.filter((x) => !said.includes(x)).map((x) => <Text key={x} tone="mut">{x}</Text>)}</Stack>
    {m.state === 'offered' && list(wordsFor('chat', must).happens)}
    {s.act === 'notify' && <Stack gap={3}><Banner>{p?.note ?? 'Nothing here can tell you about new messages yet. Turn on notifications, and InFlite will.'}</Banner><Line><Button kind={kind} href="/settings/notifications">Turn on notifications</Button></Line></Stack>}
    {s.act === 'switch' && <Line><Button kind={kind} disabled={!!doing.busy} onClick={() => open('switch')}>Move everyone’s chats here</Button></Line>}
    {s.act === 'go' && <Line><Button kind={kind} disabled={off} onClick={() => { void start({}, 'go', 'Bringing your chats'); }}>{doing.busy === 'go' ? 'Starting' : wordsOf('chat').go}</Button></Line>}
    {s.act === 'again' && <Line><Button kind={kind} disabled={off} onClick={() => { void start({}, 'again', 'Trying again'); }}>{doing.busy === 'again' ? 'Trying' : 'Try now'}</Button></Line>}
    {!asking && <Trouble of={doing.error} />}{!!opened?.why && <Apart all={[opened.why]} label={SHUT} />}<Apart all={s.apart} />
    {s.back && <Line><Button kind="plain" disabled={!!doing.busy} onClick={() => open('back')}>Go back to the older Chat</Button></Line>}
    {asking === 'switch' && <Sheet of="chats" title="Move everyone’s chats here?" onClose={shut} footer={<><Button onClick={shut}>Not yet</Button>{missing ? <Button kind="bad" disabled={off} onClick={() => { void start({ step: 'switch', anyway: true }, 'anyway', MOVED); }}>{doing.busy ? 'Moving them' : 'Move them anyway'}</Button> : <Button kind="go" disabled={off} onClick={() => { void start({ step: 'switch' }, 'switch', MOVED); }}>{doing.busy ? 'Moving them' : 'Move them'}</Button>}</>}>
      <Text>Everyone’s chats move at once. {must ? 'Nothing in the older Chat is deleted.' : 'The older Chat keeps working, and you can go back.'}</Text>{p?.note && !missing && <Text tone="mut">{p.note}</Text>}<NeedsConnection /><Trouble of={doing.error} /></Sheet>}
    {asking === 'back' && <Sheet of="chats" title="Go back to the older Chat?" onClose={shut} footer={<><Button onClick={shut}>Stay</Button><Button kind="bad" disabled={off} onClick={back}>{doing.busy === 'back' ? 'Going back' : 'Go back'}</Button></>}>{wordsOf('chat').back.map((x) => <Text key={x}>{x}</Text>)}<NeedsConnection /><Trouble of={doing.error} /></Sheet>}</Stack>;
}
const MOVED = 'Everyone’s chats are here now';
const SHUT = 'Why some can’t be opened';
function Apart({ all, label = 'Why the numbers may differ' }: { all: string[]; label?: string }) { const [open, set] = useState(false); return all.length > 0 && <Fold label={label} open={open} onToggle={set}>{list(all)}</Fold>; }

/** What couldn't go back. Only a device that's had chats here has any (../../chat.ts). */
const useBack = () => useLater(home.value === 'gen1', async () => await kept.get('chat.been') ? load.quietly(() => import('../../chat/back.ts')) : null);
/** Whether there's any of it, for the row in Settings. */
export const useNotSent = (): boolean => !!useBack()?.notSent.value.length;
/** What was said here and couldn't be put in the older Chat, after everyone's gone back. It's on this device alone, so it's kept until they say. */
export function NotSent() {
  const back = useBack(), { now, zone } = useNow(), [open, set] = useState<One | null>(null), [sure, ask] = useState(false), doing = useDoing(), all = back?.notSent.value ?? []; if (!all.length && !open) return null; const shut = () => { doing.clear(); set(null); ask(false); };
  const copy = async (x: One) => { try { await navigator.clipboard.writeText(x.words); say('Copied'); } catch { say('This browser won’t copy it. Choose the words here, and copy them'); } }, drop = (x: One) => void doing.run(() => back!.letGo(x.id)).then((r) => { if (r.ok) { shut(); say('Deleted'); } });
  return <section aria-label="Not sent"><Stack gap={2}><div><Label>Not sent</Label><Rows>{all.map((x) => <Row key={x.id} title={x.words.replace(/\s+/g, ' ') || 'Something with no words'} detail={`To ${x.to}, ${whenSaid(new Date(x.at).toISOString(), zone, now)}`} onOpen={() => set(x)} />)}</Rows></div><Text size={2} tone="mut">These were written while chats were here, and couldn’t go back to the older Chat. They’re only on this device: copy what you want, and send it there.</Text></Stack>
    {open && <Sheet of="chats" title={`To ${open.to}`} onClose={shut} footer={sure ? <><Button onClick={() => ask(false)}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => drop(open)}>Yes, delete it</Button></> : <><Button onClick={() => ask(true)}>Delete</Button>{open.words && <Button kind="go" onClick={() => { void copy(open); }}>Copy</Button>}</>}>{open.words && <Written>{open.words}</Written>}<Text size={2} tone="mut">{sure ? 'It was never sent, and this is the only copy of it.' : `Written ${whenSaid(new Date(open.at).toISOString(), zone, now)}. ${open.why}`}</Text><Trouble of={doing.error} /></Sheet>}</section>;
}

/** How bringing the old ones went, and looking again. Null for someone who had none. The iPhone app's own page says it too (../../native/chats-page.tsx). */
export function useOldMessages() {
  const bring = useBrought(), b = bring?.brought.value, { now, zone } = useNow(), m = useRoute('moves.list', {}, { fresh: 60e3 }).data?.moves.find((x) => x.id === 'chat'), doing = useDoing(), [looked, done] = useState(false); if (!m && !(b && (b.all || b.left))) return null;
  const s = m && chatOf(m, { now, zone, opened: b }), looking = b?.state === 'looking', lines = [...s ? s.going && m.state !== 'stuck' ? ['Your messages are being brought across.', `${s.going.label}.`] : s.lines : [`${b!.open === b!.all ? 'All ' : ''}${b!.open.toLocaleString('en-GB')} of ${count(b!.all, 'message')} from the older Chat open here.`]], told = !!b?.said && b.state === 'done'; if (b?.said && !lines.includes(b.said)) lines.push(b.said);
  // (what was found is in the line above these, so nothing's put over them to say so)
  const go = (what: 'look' | 'add') => void doing.run(() => what === 'look' ? bring!.lookAgain() : bring!.addLeft(), what).then((r) => { if (r.ok) what === 'look' ? done(true) : say('They’re in your chats now'); });
  return { m, b, looking, lines, told, go, doing, looked, done };
}
/** In Settings, Chats. */
export function OldMessages() {
  const o = useOldMessages(); if (!o) return null; const { m, b, looking, lines, told, go, doing, looked, done } = o;
  return <div><Label end={m && <Button kind="plain" href="/settings/moved" label="More about bringing your messages across">More</Button>}>Old messages</Label><Stack gap={2}>{lines.map((x) => <Text key={x} tone="mut">{x}</Text>)}
    {!!b?.why && <Apart all={[b.why]} label={SHUT} />}{!!b?.left && !told && <Text>{`This browser still has ${count(b.left, 'thing')} you were writing or sending in the older Chat.`}</Text>}
    {b && <Line gap={2}><Button disabled={!!doing.busy || looking} onClick={() => { done(false); go('look'); }}>{looking || doing.busy === 'look' ? 'Looking' : 'Look again'}</Button>{b.left > 0 && <Button disabled={!!doing.busy || !online.value} onClick={() => go('add')}>{doing.busy === 'add' ? 'Adding' : 'Add what this browser still has'}</Button>}</Line>}<Text size={2} tone="mut" live>{looked && !looking ? 'Looked just now.' : ''}</Text><Trouble of={doing.error} /></Stack></div>;
}
