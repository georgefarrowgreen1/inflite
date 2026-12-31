// Getting in touch with whoever runs InFlite, at /contact. Anyone can, signed in or not, so there are no places round it.
import { useRef, useState } from 'preact/hooks';
import { Button, Field, Stack, Text } from '@inflite/ui';
import { call, me, newId, state } from '../data.ts';
import type { ScreenProps } from '../router.ts';
import { addressSaid, wholeAddress } from '../parts/coming-back.ts';
import { Trouble, cut, useDoing } from '../parts/doing.tsx';
import { Page } from '../parts/page.tsx';

const FIELDS = ['name', 'email', 'words'], MOST = 4000;
export default function Contact(_: ScreenProps) {
  const /* (nor is who they are said here, once nothing else kept is: ./connect.tsx) */ who = state.value === 'in' ? me.value : null, [name, setName] = useState<string | null>(null), [email, setEmail] = useState<string | null>(null), [words, setWords] = useState(''), [trap, set] = useState(''), [sent, done] = useState(false), [left, leave] = useState(false), doing = useDoing(), bad = doing.error, key = useRef(newId('key'));
  // (someone who's signed in is known already. What they've put in its place is theirs)
  const by = name ?? who?.name ?? '', at = email ?? who?.email ?? '', whole = !!by.trim() && wholeAddress(at) && !!words.trim(), about = (f: string) => bad?.field === f ? bad.message : undefined;
  // (nothing's cleared until it's gone, and one that may have gone already is sent again as the same one)
  const send = () => { if (whole && !cut()) void doing.run(async () => { await call('contact.send', { body: { name: by.trim(), email: at.trim(), words: words.trim(), sent: trap }, key: key.current }); done(true); }); };
  const home = <Button wide href="/">{state.value === 'in' ? 'Go to your day' : 'Open InFlite'}</Button>;
  if (sent) return <Page title="Sent" lead={`If it needs an answer, it’ll come to ${at.trim()}.`} actions={home} />;
  return <Page title="Get in touch" lead="This goes to whoever runs InFlite. Ask them anything, or tell them what isn’t right." actions={<><Button kind="go" wide disabled={!whole || cut() || !!doing.busy} onClick={send}>{doing.busy ? 'Sending it' : 'Send'}</Button>{home}</>}><Stack>
    <Field label="Your name" value={by} onInput={setName} autoComplete="name" maxLength={80} error={about('name')} />
    <Field label="Your email address" type="email" value={at} onInput={setEmail} autoComplete="email" maxLength={320} hint="Where an answer would go." onBlur={() => leave(true)} onEnter={() => { leave(true); send(); }} error={about('email') ?? addressSaid(at, left)} />
    <Field label="Your message" value={words} onInput={setWords} rows={6} maxLength={MOST} hint={words.length < MOST ? 'Don’t put a password or a recovery key in it. Nobody from InFlite will ask you for one.' : 'That’s as long as it can be, so check the end of it.'} error={about('words')} />
    {/* (nobody sees this one. Only a program that fills in everything it finds does) */}<div hidden><Field label="Leave this empty" name="sent" value={trap} onInput={set} autoComplete="off" maxLength={200} /></div>
    <Trouble of={bad} but={FIELDS} />{cut() && <Text tone="mut" live>You’re offline. What you’ve written stays here, so send it when you’re back.</Text>}</Stack></Page>;
}
