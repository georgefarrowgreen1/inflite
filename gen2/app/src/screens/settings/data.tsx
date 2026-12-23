// What's yours: every change and the way back, a copy of it all, and leaving. And the keys that work on a keyboard.
import { useEffect, useState } from 'preact/hooks';
import { Button, Empty, Field, KeyNames, Label, Row, Rows, Select, Stack, Text } from '@inflite/ui';
import { call, confirmThen, me, signedOut, unsent, useRoute, waiting } from '../../data.ts';
import { go } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import type { Entry } from '../../parts/kinds.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { More, NeedsConnection, Ready } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { History } from '../../parts/why.tsx';
import { count, dayAt, sizeName, zoneOr } from '../../parts/words.ts';

export function Changes() {
  const { spaces } = useSpaces(), shared = spaces.filter((s) => s.kind !== 'private'), [space, set] = useState(''), first = useRoute('journal.list', { query: { limit: 50, space: space || undefined } }), [more, add] = useState<{ entries: Entry[]; next: string | null } | null>(null), doing = useDoing();
  const next = more ? more.next : first.data?.next, load = async () => { const r = await doing.run(() => call('journal.list', { query: { limit: 50, space: space || undefined, cursor: next! } })); if (r.ok) add({ entries: [...more?.entries ?? [], ...r.got.entries], next: r.got.next }); };
  return <Stack>{shared.length > 0 && <Select label="Show" value={space} onChange={(v) => { set(v); add(null); }} options={[{ value: '', label: 'Everything' }, { value: 'me', label: 'Only yours' }, ...shared.map((s) => ({ value: s.id, label: s.name }))]} />}
    <Ready of={first} what="Your changes" lines={6} empty={(d) => !d.entries.length} none={<Empty title="Nothing’s changed yet">When you, someone you share with, a rule or Ask changes something, it’s written down here.</Empty>}>{(d) => { const seen = new Set<string>(), all = [...d.entries, ...more?.entries ?? []].filter((e) => !seen.has(e.id) && seen.add(e.id)); return <Stack gap={2}><History label={null} entries={all} few={all.length} onUndone={() => add(null)} /><Trouble of={doing.error} /><More next={next} busy={!!doing.busy} onMore={() => { void load(); }} /></Stack>; }}</Ready></Stack>;
}

/** Hands the browser a file it can save. */
function keep(file: Blob, name: string) { const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); }
export function Export() {
  const doing = useDoing(), [size, set] = useState(0);
  const get = async () => { const r = await doing.run(async () => { const file = await (await confirmThen(() => call('me.export'))).blob(); keep(file, `inflite-${dayAt(zoneOr(me.peek()?.zone), Date.now())}.json`); return file.size; }); if (r.ok) set(r.got); };
  return <Stack><Text tone="mut">Sealed notes stay sealed in it, because InFlite can’t read them. Files in your Library are listed, and you can save each one from there.</Text>
    <Button kind="go" wide disabled={!!doing.busy} onClick={() => { void get(); }}>{doing.busy ? 'Gathering it. This can take a minute' : 'Make a copy'}</Button><Trouble of={doing.error} /><Text live>{size ? `Your copy is saved with your downloads: ${sizeName(size)}.` : ''}</Text><NeedsConnection>Making a copy needs a connection.</NeedsConnection></Stack>;
}

const SURE = 'delete my account';
/** What Settings says about it, here because it has to be as true as what the button does. `detail` is for its row. */
export const deleting: { lead: string; detail?: string } = { lead: 'This deletes your account and everything in it, at once and for good. Nobody can bring it back.' };
export function Delete() {
  const [text, set] = useState(''), doing = useDoing(), sure = text.trim().toLowerCase() === SURE, [left, setLeft] = useState(0), changes = waiting.value; useEffect(() => { void unsent().then(setLeft, () => {}); }, [changes]);
  const end = async () => { if (!sure) return; const r = await doing.run(() => confirmThen(() => call('me.delete', { body: { sure: SURE, now: true } }))); if (r.ok) { await signedOut(); go('/welcome', { replace: true }); } };
  return <Stack><Rows><Row wrap title="What goes" detail="Your days, notes, files, people and mail kept here, your connections, and everything that can get in." /><Row wrap title="What stays" detail="What others have put in spaces you share. A space you run passes to someone else in it, or closes if there’s nobody." />{me.value?.has.gen1 && <Row wrap title="The older InFlite" detail="If you had an account there before this one, it stays. Delete it there too if you want it gone." />}</Rows>
    <Button wide href="/settings/export">Take a copy first</Button>{left > 0 && <Text size={2} tone="mut">{`${count(left, 'thing')} on this device ${left === 1 ? 'hasn’t' : 'haven’t'} been sent, and won’t be.`}</Text>}
    <Field label={`Type “${SURE}”`} value={text} onInput={set} autoComplete="off" /><Trouble of={doing.error} /><NeedsConnection>Deleting your account needs a connection.</NeedsConnection><Button kind="bad" wide disabled={!sure || !!doing.busy} onClick={() => { void end(); }}>{doing.busy ? 'Deleting it' : 'Delete everything'}</Button></Stack>;
}

/* (only what works: a key that's listed and does nothing is worse than one that's not listed) */
const HOLD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
const KEYS: { label: string; /** only for who has Mail */ mail?: true; keys: [string, string[], string?][] }[] = [
  { label: 'Anywhere', keys: [['Go to the next thing', ['Tab']], ['Go back one', ['Shift', 'Tab']], ['Open it, or press it', ['Enter']], ['Close what’s open', ['Esc'], 'A sheet, a menu, or the item beside the list']] },
  { label: 'In a menu or a few choices', keys: [['Move along', ['↑', '↓']]] },
  { label: 'Writing to Ask or in a chat', keys: [['Send it', ['Enter']], ['Start a new line', ['Shift', 'Enter']]] },
  { label: 'Writing mail', mail: true, keys: [['Send it', [HOLD, 'Enter']], ['Add a link', [HOLD, 'K']]] },
];
export const Shortcuts = () => { const mail = useMayMail(); return <Stack>{KEYS.filter((g) => mail || !g.mail).map((g) => <div key={g.label}><Label>{g.label}</Label><Rows>{g.keys.map(([what, keys, more]) => <Row key={what} wrap title={what} detail={more} end={<KeyNames keys={keys} />} />)}</Rows></div>)}
  {mail && <div><Label>In Mail</Label><Rows><Row wrap title="See Mail’s own keys" detail="Moving through your mail, and dealing with it. Press this in Mail." href="/mail" end={<KeyNames keys={['?']} />} /></Rows></div>}</Stack>; };
