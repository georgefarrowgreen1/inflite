// Connecting a service, by whichever way it signs in. For joining and settings.
import { useState } from 'preact/hooks';
import { Button, CopyBox, Field, Fold, Label, Stack, Steps, Text } from '@inflite/ui';
import { callIt } from '@inflite/contract/whence.ts';
import { call, confirmThen, load, refresh } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { Connection } from './getting-in.ts';
import { inApp, usePhone } from './in-app.ts';
import { healthPrompt } from './health-prompt.ts'; import { NeedsConnection } from './state.tsx';

/** `onDone`: it's connected, and as which one, where there can be several of it. A service that's signed in to at its own address leaves here, and comes back to /settings/connections. */
export function Connect({ of: c, again, called, onDone, main = true }: { of: Connection; /** which one it's for, where there can be several: "School terms" */ called?: string; /** it's been connected before: "Sign in again" */ again?: boolean; onDone: (id?: string) => void; /** whether its button is this screen's lime one */ main?: boolean }) {
  const [given, set] = useState<Record<string, string>>({}), [short, tell] = useState<string[]>([]), [key, show] = useState(''), doing = useDoing(), bad = doing.error, fields = c.fields ?? [], phone = usePhone(), here = c.id === 'apple-health' && !again && phone;
  const start = async () => {
    const missing = fields.filter((f) => !f.optional && !given[f.id]?.trim()).map((f) => f.id); tell(missing); if (missing.length) return;
    const filled = Object.fromEntries(Object.entries(given).flatMap(([k, v]) => v.trim() ? [[k, v.trim()]] : []));
    const r = await doing.run(async () => {
      const got = await confirmThen(() => call('connections.start', { params: { id: c.id }, body: fields.length ? { fields: filled } : {} }));
      // (some services won't sign anyone in inside an app, so the app shows their page where Safari's sign-ins are. A new key stops this iPhone's own)
      if (inApp()) { const n = await load(() => import('../native.ts')); if (got.state === 'go' && got.url) await n.signInTo(got.url, c.id); else if (got.key) await n.healthOff(c.id); } return got;
    }); if (!r.ok) return;
    if (r.got.state === 'go' && r.got.url) { if (!inApp()) location.assign(r.got.url); return; } void refresh((n, s) => s === 'live' || n === 'access.list'); if (r.got.key) show(r.got.key); else onDone(r.got.id);
  };
  if (key) return <KeyShown id={c.id} name={c.name} value={key} onDone={() => onDone()} />;
  return <Stack>{here && <here.HealthHere of={c} onDone={onDone} />}{here && <Label>Or with a Shortcut</Label>}{c.signIn === 'oauth' && <Text tone="mut">{`You’ll go to ${c.name} to agree to it, then come back here.`}</Text>}{c.signIn === 'key' && <Text tone="mut">{`${c.name} sends things to InFlite itself, with a key that only works for that.${again ? ' A new key stops the old one working.' : ''}`}</Text>}
    {fields.map((f, i) => <Field key={f.id} label={f.optional ? `${f.label}, if it’s needed` : f.label} type={f.type} hint={f.hint} value={given[f.id] ?? ''} onInput={(v) => { set((x) => ({ ...x, [f.id]: v })); tell((x) => x.filter((y) => y !== f.id)); }} error={short.includes(f.id) ? `Put in the ${f.label.charAt(0).toLowerCase()}${f.label.slice(1)}.` : bad?.field === f.id ? bad.message : undefined} autoComplete="off" onEnter={i === fields.length - 1 ? () => { void start(); } : undefined} />)}
    <Trouble of={bad} but={fields.map((f) => f.id)} /><NeedsConnection>You need to be online to connect something.</NeedsConnection>
    <Button kind={main && !here ? 'go' : undefined} wide disabled={!!doing.busy} onClick={() => { void start(); }}>{doing.busy ? 'Connecting' : c.signIn === 'key' ? again ? 'Make a new key' : 'Make a key' : again ? 'Sign in again' : `Connect ${called ?? callIt(c.name)}`}</Button></Stack>;
}
/** The key a service sends with: shown once, with where it goes. */
function KeyShown({ id, name, value, onDone }: { id: string; name: string; value: string; onDone: () => void }) {
  const [words, open] = useState(false), [hand, byHand] = useState(false), [had, copied] = useState(false), health = id === 'apple-health', to = `${location.origin}/v2/in/${id}`, key = `Bearer ${value}`, all = healthPrompt(to, key);
  const itself = <><CopyBox label="Send to this address" value={to} /><CopyBox label="With this as the Authorization header" value={key} hint="Anyone who has it can add readings to your account, and nothing else." /></>;
  // (where a browser won't copy by itself, the words are opened, to be copied by hand)
  const copy = async () => { try { await navigator.clipboard.writeText(all); copied(true); } catch { open(true); } };
  return <Stack><Text>{health ? 'Shortcuts can make this for you. It’s only shown now, so do it before you go.' : `Your key for ${name} is ready. It’s only shown now, so copy it before you go.`}</Text>
    {!health ? itself : <><Button kind={had ? undefined : 'go'} wide onClick={() => { void copy(); }}>{had ? 'Copied' : 'Copy the set-up'}</Button>
      <Steps>{['On your iPhone, open Shortcuts and start a new one. Paste this where it asks you to describe it.', 'Run it once, and allow what it asks for.', 'To have it run by itself, go to Automation, App, pick one you open often, and choose Run Immediately. Your iPhone has to be unlocked for it to read Health.']}</Steps>
      <Fold label="See what it says" open={words} onToggle={open}><CopyBox label="The set-up" value={all} hint="It has your key in it, which can add readings to your account and nothing else." /></Fold>
      <Fold label="Make it by hand" open={hand} onToggle={byHand}><Stack gap={3}><Text size={2}>Making one from words takes iOS 27 on an iPhone 15 Pro or later. On any other, the steps are the ones in the set-up, one action at a time.</Text>{itself}</Stack></Fold></>}
    <Button kind={health && !had ? undefined : 'go'} wide onClick={onDone}>I’ve copied it</Button></Stack>;
}
