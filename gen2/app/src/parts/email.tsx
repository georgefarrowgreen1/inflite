// The email address InFlite writes to about the account itself, and changing it with a code.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Line, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import { call, confirmThen, failed, kept, me, online } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { NeedsConnection } from './state.tsx';
import { stillYou, staying } from './still-you.ts';

/** A code that's been sent and not used. It's kept, because reading the letter may mean leaving InFlite, and a phone may not have it when they're back. */
interface Sent { to: string; expires: string }
const NAME = 'email.sent', keepSent = (s: Sent | null) => kept.set(NAME, s).catch(() => {}), LOOKS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** One that's been sent and still works. */
export const sentBefore = async (): Promise<Sent | null> => { const s = await kept.get<Sent | null>(NAME).catch(() => null); return s && Date.parse(s.expires) > Date.now() ? s : null; };
export const emailSaid = (who: { email?: string | null; emailProved?: boolean }): string => !who.email ? 'None' : who.emailProved ? who.email : `${who.email}. Not checked yet`;
/** One row on the page about you, which opens the rest. */
export function Email() {
  const who = me.value, [open, set] = useState(false), [sent, was] = useState<Sent | null>(null); if (!who) return null;
  // (looked for before it opens, so that it opens on the step they left)
  const begin = async () => { was(await sentBefore()); set(true); };
  return <><Rows><Row wrap title="Email" detail={emailSaid(who)} onOpen={() => { void begin(); }} /></Rows>{open && <Change from={sent} onClose={() => set(false)} />}</>;
}
export function Change({ from, onClose }: { from: Sent | null; onClose: () => void }) {
  const [had] = useState(() => me.peek()), [sent, set] = useState(from), [to, type] = useState(had?.email && !had.emailProved ? had.email : ''), [code, digits] = useState(''), [done, end] = useState(''), [again, once] = useState(0), [no, say] = useState(''), doing = useDoing(), dropped = useRef<Promise<unknown>>(undefined), away = !online.value, field = doing.error?.field;
  // (each step's own field has the cursor, and at the end its button. The first is the sheet's to give)
  const step = done ? 'done' : sent ? 'code' : 'address'; useLayoutEffect(() => { document.querySelector<HTMLElement>(step === 'done' ? 'dialog[open] footer button' : 'dialog[open] input')?.focus(); }, [step]);
  const send = async (email: string, more = false) => {
    if (!LOOKS.test(email)) return say('That isn’t an email address. Check it, and try again.'); say('');
    // (letting go of the last one mustn't get there after this)
    const still = staying(), r = await doing.run(async () => { await dropped.current; return confirmThen(() => call('email.change', { body: { email } })); }, 'send'); if (!r.ok || !still()) return;
    const now = { to: r.got.to, expires: r.got.expires }; void keepSent(now); digits(''); set(now); once(more ? again + 1 : 0);
  };
  /** (one that's refused may have been taken before, when only the answer was lost) */
  const taken = async (e: unknown) => { if (failed(e).field !== 'code') throw e; digits(''); const now = await call('me.get').catch(() => null); if (now?.emailProved && now.email === sent!.to) return now; throw e; };
  const confirm = async () => { if (code.length !== 6) return; const still = staying(), r = await doing.run(() => call('email.confirm', { body: { code } }).catch(taken), 'confirm'); if (!r.ok || !still()) return; await keepSent(null); await stillYou(r.got); end(r.got.email ?? sent!.to); };
  const other = () => { doing.clear(); void keepSent(null); dropped.current = call('email.cancel').catch(() => {}); type(sent!.to); set(null); digits(''); once(0); };
  if (step === 'done') return <Sheet of="" title="Your email" onClose={onClose} footer={<Button kind="go" onClick={onClose}>Done</Button>}><Text live>{`Your email is ${done}.`}</Text>{had?.email && had.emailProved && had.email !== done && <Text tone="mut">If someone else did this, there’s a way back in an email to your old address.</Text>}</Sheet>;
  if (step === 'code') return <Sheet of="" title="Check your email" onClose={onClose} footer={<Button kind="go" disabled={code.length !== 6 || !!doing.busy || away} onClick={() => { void confirm(); }}>{doing.busy === 'confirm' ? 'Checking' : 'Confirm'}</Button>}>
    <Stack><Field key="code" autoFocus label={`Type the code sent to ${sent!.to}`} value={code} onInput={(v) => digits(v.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" hint="Six digits. It works for half an hour. If it hasn’t come, look in spam." error={field === 'code' ? doing.error!.message : undefined} onEnter={() => { void confirm(); }} />
      <Text live size={2}>{!again ? '' : again > 1 ? 'Another one’s on its way. Only the newest works.' : 'Another code is on its way. The one before won’t work now.'}</Text><Line><Button kind="plain" disabled={!!doing.busy || away} onClick={() => { void send(sent!.to, true); }}>{doing.busy === 'send' ? 'Sending it' : 'Send another'}</Button><Button kind="plain" disabled={!!doing.busy} onClick={other}>Use a different address</Button></Line>
      <Trouble of={doing.error} but={['code']} /><NeedsConnection>Checking the code needs a connection.</NeedsConnection></Stack></Sheet>;
  return <Sheet of="" title="Your email" onClose={onClose} footer={<Button kind="go" disabled={!to.trim() || !!doing.busy || away} onClick={() => { void send(to.trim()); }}>{doing.busy ? 'Sending it' : 'Send a code'}</Button>}>
    <Stack>{had?.email && had.emailProved && <Text>{`It’s ${had.email} now.`}</Text>}<Field key="address" autoFocus label={had?.email && had.emailProved ? 'New email address' : 'Email address'} type="email" autoComplete="email" maxLength={320} value={to} onInput={type} hint="InFlite writes only about your account’s safety, or if your account is being deleted." error={no || (field === 'email' ? doing.error!.message : undefined)} onEnter={() => { if (to.trim()) void send(to.trim()); }} />
      <Trouble of={doing.error} but={['email']} /><NeedsConnection>Sending a code needs a connection.</NeedsConnection></Stack></Sheet>;
}
