// Telling whoever runs InFlite that something went wrong, or about a person. Opened from a screen that broke, from Settings, and from someone's page.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Facts, Field, Fold, Line, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { call, me, online, refresh } from '../data.ts';
import { at, go } from '../router.ts';
import { deviceName } from './browser.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { Space } from './kinds.ts';
import { useSpaces } from './where.tsx';
import { listOf } from './words.ts';
declare const INFLITE_VERSION: string; // (put in by tools/build.mjs)

export type Reported = { kind: 'problem'; /** what broke, when a screen did */ broke?: string } | { kind: 'person'; account: string; name: string; /** where they know them from */ space?: string };
export type ReportSheet = ComponentType<{ of: Reported; onClose: () => void }>;
/** What's been written and not sent, by whose it is and what it's about, so that a sheet that's shut by accident has it when it's opened again. Never written down: it may be about somebody. */
const drafts = new Map<string, string>(); me.subscribe((who) => { if (!who) drafts.clear(); });
const firstOf = (name: string) => name.split(' ')[0] || name;

const Report: ReportSheet = ({ of, onClose }) => {
  const who = me.value, key = `${who?.account} ${JSON.stringify(of)}`, [words, type] = useState(drafts.get(key) ?? ''), [code, sent] = useState(''), doing = useDoing(), person = of.kind === 'person' ? of : null, broke = of.kind === 'problem' ? of.broke : undefined;
  const [open, fold] = useState(false), [more, also] = useState(true), [page] = useState(() => at.peek().path.split(/[?#]/)[0]!), write = (v: string) => { type(v); if (v) drafts.set(key, v); else drafts.delete(key); };
  // (opened from the list in Settings it says nothing of where the trouble was)
  const where = page === '/settings' && !broke ? undefined : page, can = online.value && !doing.busy && !!(words.trim() || broke && more);
  const send = async () => {
    if (!can) return; const with_ = more ? { page: where, version: INFLITE_VERSION, detail: broke } : {};
    const r = await doing.run(() => call('report.make', { body: person ? { kind: 'person', about: person.account, words: words.trim() } : { kind: broke && more ? 'crash' : 'problem', words: words.trim() || 'This screen stopped working.', ...with_ } })); if (r.ok) { drafts.delete(key); sent(r.got.code); }
  };
  if (code) return <Sheet of="" title="Thank you" onClose={onClose} footer={<Button kind="go" onClick={onClose}>Done</Button>}><Stack><Text live>{`It’s ${code}. ${who?.role === 'owner' ? 'It’s in Settings, with how InFlite is running.' : 'You’ll hear when it’s looked at.'}`}</Text>{person && <Apart of={person} onDone={onClose} />}</Stack></Sheet>;
  const foot = <Button kind="go" disabled={!can} onClick={() => { void send(); }}>{doing.busy ? 'Sending it' : 'Send'}</Button>, away = !online.value && <Text size={2} tone="mut" live>This will need a connection to send. What you write stays here until then.</Text>;
  if (person) { const first = firstOf(person.name); return <Sheet of="" title={`Report ${person.name}`} onClose={onClose} footer={foot}><Stack><Field label="What happened?" rows={5} maxLength={2000} autoFocus value={words} onInput={write} hint={who?.role === 'owner' ? 'You run InFlite, so this goes on your own list.' : `This goes to the person who runs InFlite, and nobody else is told. If that’s ${first}, it goes to ${first}.`} /><Text size={2} tone="mut">{`Your name goes with it, and the kind of device you’re on: ${deviceName()}.`}</Text>{away}<Trouble of={doing.error} /></Stack></Sheet>; }
  return <Sheet of="" title={broke ? 'Report what broke' : 'Report a problem'} onClose={onClose} footer={foot}><Stack>
    <Field label="What went wrong?" rows={5} maxLength={2000} autoFocus value={words} onInput={write} hint={broke ? `What were you doing?${more ? ' You can leave this empty.' : ''}` : 'What you were doing, and what happened instead. It goes to the person who runs InFlite, with your name.'} />
    <Fold label="What’s sent with it" open={open} onToggle={fold}><Stack gap={3}><Facts items={[...(where ? [['Page', where] as [string, string]] : []), ['Version', INFLITE_VERSION], ...(broke ? [['What broke', broke, 'long'] as [string, string, 'long']] : [])]} />
      <Rows><Row wrap title="Send these too" detail="They make it much easier to find." end={<Switch label="Send these too" on={more} onChange={also} />} /></Rows><Text size={2} tone="mut">{`The kind of device goes either way: ${deviceName()}. Email addresses, phone numbers and keys are taken out.`}</Text></Stack></Fold>{away}<Trouble of={doing.error} /></Stack></Sheet>;
};
export default Report;

/** Getting away from them, which a report by itself doesn't do: out of the spaces they're both in, or them out of it where that's this person's to say. */
function Apart({ of, onDone }: { of: Extract<Reported, { kind: 'person' }>; onDone: () => void }) {
  const { spaces } = useSpaces(), own = me.value?.account, [one, ask] = useState<Space | null>(null), doing = useDoing(), first = firstOf(of.name), both = spaces.filter((s) => s.kind !== 'private' && (!of.space || s.id === of.space) && s.members.some((m) => m.account === of.account)), runs = one?.role === 'owner';
  const part = async () => {
    const s = one!, r = await doing.run(() => call('spaces.leave', { params: { id: s.id, account: runs ? of.account : own! } })); if (!r.ok) return;
    if (!runs && at.peek().under.startsWith(`/space/${s.id}`)) go('/library', { replace: true }); say(runs ? `${of.name} isn’t in ${s.name} any more` : `You’ve left ${s.name}`); onDone(); await refresh((_, x) => x === 'core');
  };
  if (!both.length) return null;
  if (one) return <Stack gap={3}><Text>{runs ? `${first} won’t see what’s in ${one.name} any more. What they added for everyone stays.` : `You won’t see what’s in ${one.name} any more. What you added for everyone stays.`}</Text><Line><Button onClick={() => { ask(null); doing.clear(); }}>{runs ? 'Leave it as it is' : 'Stay'}</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void part(); }}>{runs ? `Remove ${first}` : 'Leave'}</Button></Line><Trouble of={doing.error} /></Stack>;
  return <Stack gap={3}><Text tone="mut">{`You’re both still in ${listOf(both.map((s) => s.name))}.`}</Text><Line>{both.map((s) => <Button key={s.id} onClick={() => ask(s)}>{s.role === 'owner' ? `Remove ${first} from ${s.name}` : `Leave ${s.name}`}</Button>)}</Line></Stack>;
}
