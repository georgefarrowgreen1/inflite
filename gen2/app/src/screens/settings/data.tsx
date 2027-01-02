// What's yours: every change and the way back, a copy of it all, and leaving. And the keys that work on a keyboard.
import { useEffect, useState } from 'preact/hooks';
import { sifted } from '@inflite/client';
import { Banner, Button, Empty, Field, KeyNames, Label, Row, Rows, Select, Stack, Text } from '@inflite/ui';
import { call, confirmThen, load, me, useRoute, waiting } from '../../data.ts';
import { home } from '../../chat/home.ts';
import { go } from '../../router.ts';
import { useCopy } from '../../parts/copy.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { unfinished, type Lost } from '../../parts/half.ts';
import type { Entry } from '../../parts/kinds.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { More, NeedsConnection, Ready } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { History } from '../../parts/why.tsx';
import { MAC } from '../../parts/find-key.ts';
import { stillYou } from '../../parts/still-you.ts';
import { count } from '../../parts/words.ts';

export function Changes() {
  const { spaces } = useSpaces(), shared = spaces.filter((s) => s.kind !== 'private'), [space, set] = useState(''), first = useRoute('journal.list', { query: { limit: 50, space: space || undefined } }), [rest, add] = useState<{ entries: Entry[]; next: string | null } | null>(null), /* (what's been read on to is in this page's own hands: what's locked since isn't in it) */ more = sifted('journal.list', rest), doing = useDoing();
  const next = more ? more.next : first.data?.next, load = async () => { const r = await doing.run(() => call('journal.list', { query: { limit: 50, space: space || undefined, cursor: next! } })); if (r.ok) add({ entries: [...rest?.entries ?? [], ...r.got.entries], next: r.got.next }); };
  return <Stack>{shared.length > 0 && <Select label="Show" value={space} onChange={(v) => { set(v); add(null); }} options={[{ value: '', label: 'Everything' }, { value: 'me', label: 'Only yours' }, ...shared.map((s) => ({ value: s.id, label: s.name }))]} />}
    <Ready of={first} what="Your changes" lines={6} empty={(d) => !d.entries.length} none={<Empty title="Nothing’s changed yet">When you, someone you share with, a rule or Ask changes something, it’s written down here.</Empty>}>{(d) => { const seen = new Set<string>(), all = [...d.entries, ...more?.entries ?? []].filter((e) => !seen.has(e.id) && seen.add(e.id)); return <Stack gap={2}><History label={null} entries={all} few={all.length} onUndone={() => add(null)} /><Trouble of={doing.error} /><More next={next} busy={!!doing.busy} onMore={() => { void load(); }} /></Stack>; }}</Ready></Stack>;
}

export function Export() {
  const copy = useCopy();
  return <Stack><Text tone="mut">Sealed notes stay sealed in it, because InFlite can’t read them. What’s in your Bin is there too, kept apart. Files in your Library are listed, and you can save each one from there.</Text>
    <Button kind="go" wide disabled={copy.busy} onClick={copy.get}>{copy.label}</Button><Trouble of={copy.error} /><Text live>{copy.said}</Text><NeedsConnection>Making a copy needs a connection.</NeedsConnection></Stack>;
}

export const SURE = 'delete my account'; const session = () => load(() => import('../../session.ts')), leaving = async () => (await session()).leaving();
/** What Settings says about it, here because it has to be as true as what the button does. `detail` is for its row. */
export const deleting: { lead: string; detail?: string } = { lead: 'Your account and everything in it will be deleted in fourteen days. Until then you can change your mind.', detail: 'You have fourteen days to change your mind' };
/** Asking for it, and what has to be said first. The iPhone app's own page asks just the same (../../native/data-page.tsx). */
export function useDeleting() {
  const [text, set] = useState(''), doing = useDoing(), sure = text.trim().toLowerCase() === SURE, [left, setLeft] = useState<Lost>({ n: 0, half: [] }), changes = waiting.value; useEffect(() => { void session().then((s) => s.stillHere()).then(setLeft, () => {}); }, [changes]);
  const others = useRoute('access.list', {}, { keep: false }).data?.access.some((a) => a.kind === 'device' && !a.here);
  const end = async () => {
    if (!sure) return; const who = me.peek(), r = await doing.run(async () => { const here = await leaving(); return { here, ...await confirmThen(() => call('me.delete', { body: { sure: SURE } })) }; }); if (!r.ok) return;
    // (from here it's the page about that, in place of everything, on this device and in its other tabs)
    if (r.got.leaves && who) await stillYou({ ...who, leaves: r.got.leaves }); else await r.got.here.empty(); go(r.got.leaves ? '/' : '/welcome', { replace: true });
  };
  return { text, set, sure, left, others: !!others, doing, end };
}
/** What goes, and when. */
export const GOES = [['What stops today', 'Reminders, rules and connections. Everything else that can get in, such as another device or an app, is signed out.'], ['What’s deleted in fourteen days', 'Your days, notes, files, people and mail kept here, your connections, and everything that can get in.'], ['What stays', 'What’s been added to spaces you share, by you or by anyone else. A space you run passes to someone else in it, or closes if there’s nobody.'], ['The older InFlite', 'If you had an account there before this one, that account stays. Delete it there too if you want it gone.']] as const;
/** What hasn't gone from here, and what's only on another device. */
export const warnings = (left: Lost, others: boolean): string[] => [...(left.n > 0 ? [`${count(left.n, 'thing')} from this device ${left.n === 1 ? 'hasn’t' : 'haven’t'} been sent. ${left.n === 1 ? 'It waits' : 'They wait'} here, and ${left.n === 1 ? 'is' : 'are'} sent only if you keep your account.`] : []), ...(left.half.length > 0 ? [`${unfinished(left.half)}. ${left.half.length === 1 ? 'It stays' : 'They stay'} on this device, and can be finished only if you keep your account.`] : []), ...(others ? ['You’re signed in on another device too. Anything on it that hasn’t been sent is lost, unless you keep your account and sign in there again.'] : [])];
export function Delete() {
  const { text, set, sure, left, others, doing, end } = useDeleting();
  return <Stack><Rows>{GOES.slice(0, me.value?.has.older === 'here' ? 4 : 3).map(([title, detail]) => <Row key={title} wrap title={title} detail={detail} />)}</Rows>
    <Button wide href="/settings/export">Take a copy first</Button>
    {warnings(left, others).map((x) => <Banner key={x}>{x}</Banner>)}
    <Field label={`Type “${SURE}”`} value={text} onInput={set} autoComplete="off" onEnter={() => { void end(); }} /><Trouble of={doing.error} /><NeedsConnection>Deleting your account needs a connection.</NeedsConnection><Button kind="bad" wide disabled={!sure || !!doing.busy} onClick={() => { void end(); }}>{doing.busy ? 'Asking for it' : 'Delete my account'}</Button></Stack>;
}

/* (only what works: a key that's listed and does nothing is worse than one that's not listed) */
const HOLD = MAC ? '⌘' : 'Ctrl';
export const KEYS: { label: string; /** only for who has Mail */ mail?: true; /** only while chats live here: the older Chat hasn’t these */ here?: true; keys: [string, string[], string?][] }[] = [
  { label: 'Anywhere', keys: [['Find or do anything', [HOLD, 'K'], 'Something of yours, a place, a page of Settings, or something to add'], ['Go to the next thing', ['Tab']], ['Go back one', ['Shift', 'Tab']], ['Open it, or press it', ['Enter']], ['Close what’s open', ['Esc'], 'A sheet, a menu, or the item beside the list']] },
  { label: 'In a menu or a few choices', keys: [['Move along', ['↑', '↓']]] },
  { label: 'Writing to Ask or in a chat', keys: [['Send it', ['Enter']], ['Start a new line', ['Shift', 'Enter']]] },
  { label: 'In a chat', here: true, keys: [['Search it', ['/'], 'Or ' + HOLD + ' and F, from what’s been said'], ['Go to the next chat', ['Alt', '↓']], ['Go to the one before', ['Alt', '↑']], ['Change the last thing you said', ['↑'], 'When the box is empty'], ['Send it, whatever Enter does', [HOLD, 'Enter']], ['Leave what you’re doing', ['Esc'], 'Answering, changing, picking or searching']] },
  { label: 'On a message', here: true, keys: [['Move through them', ['↑', '↓']], ['See what you can do', ['Enter']], ['Answer it', ['R']], ['Change it', ['E'], 'Yours, for a day'], ['Forward it', ['F']], ['Copy it', ['C']], ['Take it back, or delete it for you', ['Del']]] },
  { label: 'Writing mail', mail: true, keys: [['Send it', [HOLD, 'Enter']], ['Add a link', [HOLD, 'K']]] },
];
export const Shortcuts = () => { const mail = useMayMail(); return <Stack>{KEYS.filter((g) => (mail || !g.mail) && (!g.here || home.value === 'here')).map((g) => <div key={g.label}><Label>{g.label}</Label><Rows>{g.keys.map(([what, keys, more]) => <Row key={what} wrap title={what} detail={more} end={<KeyNames keys={keys} />} />)}</Rows></div>)}
  {mail && <div><Label>In Mail</Label><Rows><Row wrap title="See Mail’s own keys" detail="Moving through your mail, and dealing with it. Press this in Mail." href="/mail" end={<KeyNames keys={['?']} />} /></Rows></div>}</Stack>; };
