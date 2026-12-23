// Joining, signing in and getting back in. The shell shows this at any address when nobody's signed in, so where someone
// was going is kept until they're in. There are no receipts here (they belong to the frame): what goes wrong is said in place.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, CopyBox, Field, Loud, Option, Options, QrCode, Row, Rows, Sheet, Stack, Text, Waiting } from '@inflite/ui';
import { CallFailed, call, failed, me, state, useRoute } from '../data.ts';
import { go, type ScreenProps } from '../router.ts';
import { Connect } from '../parts/connect.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { Elsewhere } from '../parts/locked.tsx';
import { connected, inviteCode, inviteSaid, kindOfWay, left, whoseSaid, type Invite } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { fromSaid } from '../parts/help-asked.tsx';
import { PlacePick } from '../parts/pick.tsx';
import { Page } from '../parts/page.tsx';
import { NeedsConnection } from '../parts/state.tsx';
import { AnotherDevice, ChooseTrusted, MakeRecovery, WriteDown } from '../parts/ways-back.tsx';
import { Morning, ThisDevice, changeYou, useNotifying } from '../parts/you.tsx';
import * as session from '../session.ts';

type Step = 'signin' | 'phone' | 'recover' | 'recovery-key' | 'ask' | 'in-again' | 'invite' | 'already' | 'write' | 'passkey' | 'keys' | 'chats' | 'locked' | 'back' | 'back-device' | 'back-key' | 'back-trust' | 'day';
type Entered = Awaited<ReturnType<typeof session.signIn>>;
interface Way { to(step: Step): void; /** in, and on to wherever they were going */ leave(): void; entered(r: Entered): void }

export default function Join({ params }: ScreenProps) {
  const who = me.value, [step, set] = useState<Step | null>(null), [code, write] = useState(''), wanted = useRef(params.step || location.pathname === '/welcome' ? '/' : location.pathname + location.search + location.hash), mine = useRef(false), first = useRef(true);
  /** Moves the address without starting again. */
  const move = (to: string) => { if (location.pathname === to) return; mine.current = true; go(to, { replace: true }); };
  useEffect(() => { if (first.current) { first.current = false; return; } if (mine.current) mine.current = false; else set(null); }, [params.step]);
  const at: Step = step ?? (params.step === 'join' ? who ? 'already' : 'invite' : params.step === 'recover' ? 'recover' : who ? 'day' : 'signin');
  const leave = () => go(wanted.current, { replace: true });
  const way: Way = { to: set, leave, entered: (r) => { if (r.key === 'open') leave(); else set(r.key === 'none' ? 'keys' : 'locked'); } };
  /** Before anything that signs them in: away from an address that would show itself the moment they are. */
  const here = () => move('/signin');
  if (state.value === 'opening') return <Page title="InFlite"><Waiting lines={2} /></Page>;
  switch (at) {
    case 'invite': return <JoinWith onJoined={(recovery) => { move('/welcome'); if (recovery) { write(recovery); set('write'); } else set('back'); }} />;
    case 'already': return <Page title="You already have an account" lead={`You’re signed in as ${who?.name ?? 'someone'}. An invitation makes a new account, so you don’t need this one. To share a space, ask whoever invited you to add you to it.`} actions={<Button kind="go" wide href="/">Open Day</Button>} />;
    case 'write': return <Page title="Write this down" lead="This device’s passkey can sign you in, but it can’t open your sealed notes and messages anywhere else. This key can, so you need it before you go on."><WriteDown code={code} onDone={() => { write(''); set('back'); }} /></Page>;
    case 'phone': return <WithDevice way={way} onStart={here} />;
    case 'recover': return <GetBackIn way={way} />;
    case 'recovery-key': return <WithRecoveryKey way={way} onStart={here} />;
    case 'ask': return <WithHelp way={way} onStart={here} />;
    case 'in-again': return <Page title="You’re back in" lead="Your days, notes and messages are here. If a device was lost or stolen, end its access now." actions={<><Button kind="go" wide href="/settings/access">See what can get in</Button><Button wide href="/">Open Day</Button></>} />;
    case 'passkey': return <NewAddress way={way} onCode={(c) => { write(c); set('write'); }} />;
    case 'keys': return <SetUpKeys way={way} onCode={(c) => { write(c); set('write'); }} />;
    case 'chats': return <OldChats onDone={() => set('back')} />;
    case 'locked': return <OpenHere onDone={leave} />;
    case 'back': return <WaysBack to={set} />;
    case 'back-device': return <Page title="Another device"><AnotherDevice onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'back-key': return <Page title="A recovery key"><MakeRecovery onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'back-trust': return <Page title="Someone you trust"><ChooseTrusted onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'day': return <StartYourDay onOpen={leave} />;
    default: return <SignIn way={way} onStart={here} wanted={wanted.current} signedIn={!!who} />;
  }
}

/* ---- joining ---- */
function JoinWith({ onJoined }: { onJoined: (recovery?: string) => void }) {
  const [link, type] = useState(''), [invite, set] = useState(() => inviteCode(location.hash)), [found, show] = useState<Invite | null>(null), [bad, fail] = useState<CallFailed | null>(null), [named, name] = useState<string | null>(null), [tries, again] = useState(0), doing = useDoing(), { now } = useNow();
  useEffect(() => { if (!invite) return; let on = true; fail(null); call('invite.look', { params: { code: invite } }).then((r) => { if (on) show(r); }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [invite, tries]);
  const wrong = doing.error, h1 = useRef(false); useEffect(() => { if (named !== null && !h1.current) { h1.current = true; document.querySelector<HTMLElement>('#main input')?.focus(); } }, [named]);
  if (!invite) { const code = inviteCode(link), open = () => { if (code) set(code); }; return <Page title="Open your invitation" lead="InFlite is joined by invitation. Paste the link you were sent." actions={<><Button kind="go" wide disabled={!code} onClick={open}>Continue</Button><Button wide href="/signin">I have an account</Button></>}><Field label="Invitation link" type="url" value={link} onInput={type} onEnter={open} autoComplete="off" autoFocus error={link.trim().length > 7 && !code ? 'That doesn’t look like an invitation. Copy the whole link.' : undefined} /></Page>; }
  if (bad && !found) return bad.code === 'not_found' ? <Page title="This invitation can’t be used" lead={bad.message} actions={<><Button wide href="/signin">I have an account</Button><Button wide onClick={() => { set(null); fail(null); }}>Paste another link</Button></>} />
    : <Page title="Your invitation couldn’t be opened" lead={bad.message} actions={<Button kind="go" wide onClick={() => again(tries + 1)}>Try again</Button>} />;
  if (!found) return <Page title="Opening your invitation"><Waiting lines={2} label="Opening your invitation" /></Page>;
  if (named === null) return <Page orb title={`${found.from} invited you to InFlite`} lead={inviteSaid(found)} actions={<>{session.canPasskey() && <Button kind="go" wide onClick={() => name('')}>Join with a passkey</Button>}<Button wide href="/signin">I have an account</Button></>}>
    {session.canPasskey() ? <Text size={2}>{`The invitation lasts another ${left(found.expires, now)}.`}</Text> : <><Banner tone="bad">This browser can’t make passkeys. Open your invitation in Safari, Chrome, Edge or Firefox.</Banner><CopyBox label="Your invitation" value={`${location.origin}/join#${invite}`} /></>}</Page>;
  const join = () => { if (named.trim()) void doing.run(async () => { const r = await session.join({ invite, name: named.trim() }); onJoined(r.recovery); }); };
  return <Page title="What should people call you?" actions={<><Button kind="go" wide disabled={!named.trim() || !!doing.busy} onClick={join}>{doing.busy ? 'Creating your account' : 'Create account'}</Button></>}>
    <Field label="Your name" hideLabel value={named} onInput={name} autoComplete="name" maxLength={80} onEnter={join} error={wrong?.field === 'name' ? wrong.message : undefined} /><Text>Face ID, Touch ID or your device PIN signs you in. There’s no password to make.</Text><Trouble of={wrong} but={['name']} /></Page>;
}

/* ---- signing in ---- */
function SignIn({ way, onStart, wanted, signedIn }: { way: Way; onStart: () => void; wanted: string; signedIn: boolean }) {
  const doing = useDoing(), can = session.canPasskey(), older = doing.error?.code === 'signed_out';
  // (someone who's in already, or has just come in from another tab)
  useEffect(() => { if (signedIn && !doing.busy) way.leave(); }, [signedIn, doing.busy]);
  const enter = () => { onStart(); void doing.run(async () => { way.entered(await session.signIn()); }); };
  const carryOn = () => { onStart(); void doing.run(async () => { const r = await session.carryOn(); if (!r.me.has.passkeys) way.to('passkey'); else way.entered(r); }, 'older'); };
  return <Page orb title="Sign in to InFlite" lead={wanted.startsWith('/qr/') ? 'Sign in here first. Then you can let the other device in.' : wanted.startsWith('/apps/') ? 'Sign in first. Then you can choose what the app may do.' : 'Your face, your fingerprint or your device’s PIN signs you in.'}
    actions={<>{can && <Button kind="go" wide disabled={!!doing.busy} onClick={enter}>{doing.busy === 'yes' ? 'Signing in' : 'Sign in with a passkey'}</Button>}<Button kind={can ? undefined : 'go'} wide disabled={!!doing.busy} onClick={() => way.to('phone')}>Use another device</Button><Button wide disabled={!!doing.busy} onClick={carryOn}>{doing.busy === 'older' ? 'Looking for your account' : 'Carry on from the older InFlite'}</Button><Button kind="plain" wide href="/recover">I can’t get in</Button><Button kind="plain" wide href="/join">I have an invitation</Button></>}>
    {!can && <Banner>This browser can’t use passkeys. Use a device that’s signed in, or open InFlite in Safari, Chrome, Edge or Firefox.</Banner>}
    <Trouble of={doing.error} />{older && <Text>Sign in to the older InFlite in this browser, then come back.</Text>}<NeedsConnection>Signing in needs a connection.</NeedsConnection></Page>;
}
/** A code for a device that's signed in, and the number that shows both people mean the same one. */
function WithDevice({ way, onStart }: { way: Way; onStart: () => void }) {
  const [ask, set] = useState<Awaited<ReturnType<typeof session.askPhone>> | null>(null), [told, tell] = useState('waiting'), [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0);
  useEffect(() => {
    let on = true, stop = () => {}; set(null); fail(null); tell('waiting'); onStart();
    void (async () => { try { const q = await session.askPhone((s) => { if (on) tell(s); }); stop = q.stop; if (!on) return stop(); set(q); const r = await q.done; if (on) way.entered(r); } catch (e) { if (on) { set(null); fail(failed(e)); } } })();
    return () => { on = false; stop(); };
  }, [tries]);
  return <Page title="Use another device" lead="On a phone that’s signed in to InFlite, open the camera and point it at this code." actions={<>{bad && <Button kind="go" wide onClick={() => again(tries + 1)}>Start again</Button>}<Button wide onClick={() => way.to('signin')}>Back</Button></>}>
    {ask ? <Stack><QrCode value={ask.url} label="A code for your other device’s camera" /><Loud label="Then choose this number on it">{ask.number}</Loud><Text size={2} live>{told === 'seen' ? 'It’s been read. Choose the number on the other device.' : told === 'approved' ? 'That’s it. Signing you in.' : 'The code lasts three minutes.'}</Text></Stack> : bad ? <Trouble of={bad} /> : <Waiting lines={3} label="Making a code" />}</Page>;
}

/* ---- getting back in ---- */
function GetBackIn({ way }: { way: Way }) {
  // (someone who's asked already, and has come back to see)
  useEffect(() => { let on = true; void session.stillAsking().then((yes) => { if (yes && on) way.to('ask'); }, () => {}); return () => { on = false; }; }, []);
  return <Page title="Get back in" lead="Use whichever of these you have. Each one brings back everything, including old messages." actions={<Button wide href="/signin">Back</Button>}>
  <Options><Option title="A recovery key" detail="The line of letters and numbers you wrote down" onOpen={() => way.to('recovery-key')} /><Option title="Someone you trust" detail="Read them two words, and they let you in" onOpen={() => way.to('ask')} /><Option title="Another device" detail="One that’s still signed in" onOpen={() => way.to('phone')} /></Options>
  <Text size={2}>If you have none of these, InFlite can’t open your account for you: nobody but you holds its key. Whoever invited you can send a new invitation.</Text></Page>;
}
function WithRecoveryKey({ way, onStart }: { way: Way; onStart: () => void }) {
  const [code, set] = useState(''), doing = useDoing(), bad = doing.error, ours = !!bad && bad.field !== 'passkey' && bad.code !== 'offline';
  const enter = () => { if (!code.trim()) return; onStart(); void doing.run(async () => { await session.recoverWith(code); way.to('in-again'); }); };
  return <Page title="Your recovery key" lead="It’s seven groups of letters and numbers. You’ll make a new passkey for this device next." actions={<><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={enter}>{doing.busy ? 'Getting you back in' : 'Get back in'}</Button><Button wide disabled={!!doing.busy} onClick={() => way.to('recover')}>Back</Button></>}>
    <Field label="Recovery key" value={code} onInput={set} autoFocus autoComplete="off" rows={2} error={ours ? bad.message : undefined} />{!ours && <Trouble of={bad} />}</Page>;
}
/** It can take a day, so what's asked is kept on this device, and coming back here goes on with it. */
function WithHelp({ way, onStart }: { way: Way; onStart: () => void }) {
  const [name, set] = useState(''), [helper, setHelper] = useState(''), enough = !!name.trim() && !!helper.trim(), [ask, show] = useState<session.AskingNow | null | undefined>(undefined), [bad, fail] = useState<CallFailed | null>(null), [yes, helped] = useState<session.LetIn | null>(null), doing = useDoing(), on = useRef(true), one = useRef<session.AskingNow | null>(null), { now, zone } = useNow(); useEffect(() => { on.current = true; return () => { on.current = false; }; }, []); useEffect(() => () => ask?.leave(), [ask]);
  const follow = (a: session.AskingNow) => { if (!on.current) return a.leave(); one.current = a; show(a); helped(null); a.done.then((x) => { if (on.current && one.current === a) helped(x); }, (e) => { if (on.current && one.current === a) { fail(failed(e)); show(null); } }); };
  useEffect(() => { void session.askedBefore().then((a) => { if (a) follow(a); else if (on.current) show(null); }, () => { if (on.current) show(null); }); }, []);
  const start = () => { if (!enough) return; fail(null); void doing.run(async () => { follow(await session.askForHelp(name.trim(), helper.trim())); }); };
  // (the one it takes the place of is over as soon as it's asked, so nothing more is heard from that)
  const afresh = (a: session.AskingNow, wrong: boolean) => void doing.run(async () => { one.current = null; try { follow(await a.instead(wrong)); } catch (e) { one.current = a; throw e; } }, wrong ? 'wrong' : 'again');
  if (ask === undefined) return <Page title="Ask someone you trust"><Waiting lines={2} /></Page>;
  if (!ask) return <Page title="Ask someone you trust" lead="It has to be someone you chose while you could still get in." actions={<><Button kind="go" wide disabled={!enough || !!doing.busy} onClick={start}>{doing.busy ? 'Asking' : 'Ask them'}</Button><Button wide onClick={() => way.to('recover')}>Back</Button></>}><Field label="Your own name or email address on InFlite" value={name} onInput={set} autoFocus autoComplete="name" onEnter={start} hint="If you joined with an invitation, use your name." error={doing.error?.field === 'account' ? doing.error.message : undefined} /><Field label="Who are you asking?" value={helper} onInput={setHelper} autoComplete="off" onEnter={start} hint="Their first name is enough." /><Trouble of={doing.error} but={['account']} /><Trouble of={bad} /></Page>;
  const other = <Button wide disabled={!!doing.busy} onClick={() => afresh(ask, true)}>{doing.busy === 'wrong' ? 'Asking again' : 'Someone else answered'}</Button>;
  // (the address stays as it is until they're about to be in, so that it's the one to come back to)
  if (yes) return <Page title="They’ve let you in" lead={`${yes.by ? `${yes.by} has let you in. Is that who you spoke to?` : 'Is this your account?'} If it is, make a passkey for this device, and you’re back.`} actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={() => { onStart(); void doing.run(async () => { await ask.enter(); way.to('in-again'); }, 'enter'); }}>{doing.busy === 'enter' ? 'Waiting for your passkey' : 'Make a passkey'}</Button>{other}</>}><Stack>{yes.whose && <Text>{whoseSaid(yes.whose, zone, now)}</Text>}<Text size={2} tone="mut">If that isn’t you, or isn’t who you spoke to, choose “Someone else answered”, and it asks again without them.</Text><Trouble of={doing.error} /></Stack></Page>;
  const stop = <Button wide onClick={() => { ask.stop(); show(null); }}>Stop asking</Button>, words = ask.words.value, from = ask.from.value, by = ask.by.value;
  if (from) return <Page title="They’ve said yes" lead={`${by ? `${by} is letting you in. ` : ''}Your account’s been used in the last week, so it waits a day in case this isn’t you. You can get in ${fromSaid(from, zone, now)}.`} actions={<>{other}{stop}</>}><Stack>{by && <Text>{`If ${by} isn’t who you spoke to, choose “Someone else answered”, and it asks again without them.`}</Text>}<Trouble of={doing.error} /><Text>You can close this. Come back to this page in this browser, on this device, and it goes on from here.</Text><Text size={2} tone="mut">If you still have a device that’s signed in, use that instead: you won’t have to wait.</Text></Stack></Page>;
  if (words) return <Page title="Read them these two words" lead="They type them in on their side. Don’t send them in a message." actions={<><Button wide disabled={!!doing.busy} onClick={() => afresh(ask, false)}>{doing.busy === 'again' ? 'Asking again' : 'Start again'}</Button>{other}{stop}</>}><Stack><Loud label="Your two words">{words}</Loud>{by && <Text>{`They’re for ${by}. If they can’t type the words in, start again. If that doesn’t help, or ${by} isn’t who you’re talking to, someone else may have answered. Choose “Someone else answered”, and it asks again without them.`}</Text>}<Trouble of={doing.error} /><Text live size={2}>{`Waiting for them. You have ${left(ask.expires.value, now)}.`}</Text></Stack></Page>;
  return <Page title="Now call them" lead="Phone them or see them, so that they know it’s you. Ask them to open InFlite and choose “I’m talking to them”. Then two words show here for you to read out." actions={stop}><Stack><Text live size={2}>{`Waiting for them. Keep this open. You have ${left(ask.expires.value, now)}.`}</Text><Text size={2} tone="mut">{`If they can’t see it, stop asking and check both names. You said you’re ${ask.name}${ask.helper ? `, asking ${ask.helper}` : ''}.`}</Text></Stack></Page>;
}

/* ---- from the first generation ---- */
/** Passkeys belong to an address, and theirs were made at the old one. */
function NewAddress({ way, onCode }: { way: Way; onCode: (code: string) => void }) {
  const { data } = useRoute('access.list', {}, { keep: false }), old = data?.access.filter((a) => kindOfWay(a) === 'old-passkey').sort((a, b) => (a.used ?? a.created) < (b.used ?? b.created) ? 1 : -1)[0], [made, set] = useState(false), doing = useDoing();
  // (told to sign in to their old account again, they've come back from it: this device's sign-in is made as new as that one)
  const make = () => void doing.run(async () => { if (doing.error?.field === 'gen1') await session.carryOn(); if (!made) { await session.addPasskey(old?.id); set(true); } await setUp(way, onCode); });
  return <Page title={`Welcome, ${me.value?.name ?? 'you'}`} lead={old ? 'Your passkey was made for InFlite’s old address, so it can’t sign you in here. One tap makes one that can, in its place.' : 'Your face, your fingerprint or your device’s PIN will sign you in from now on. There’s no password here.'} actions={<><Button kind="go" wide disabled={!!doing.busy || (!data && !doing.error)} onClick={make}>{doing.busy ? 'Making it' : made ? 'Try again' : old ? 'Replace my passkey' : 'Make a passkey'}</Button><Button wide disabled={!!doing.busy} onClick={way.leave}>Not now</Button></>}><Trouble of={doing.error} /></Page>;
}
async function setUp(way: Way, onCode: (code: string) => void) { const r = await session.setUpKey(); if (r.recovery) onCode(r.recovery); else way.to(r.chat === 'locked' ? 'chats' : 'back'); }
function SetUpKeys({ way, onCode }: { way: Way; onCode: (code: string) => void }) {
  const doing = useDoing();
  return <Page title="One more thing" lead="InFlite locks your notes and messages with a key that only your devices have. Making yours takes a moment." actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={() => { void doing.run(() => setUp(way, onCode)); }}>{doing.busy ? 'Making your key' : 'Make my key'}</Button><Button wide disabled={!!doing.busy} onClick={way.leave}>Not now</Button></>}><Trouble of={doing.error} /></Page>;
}
function OldChats({ onDone }: { onDone: () => void }) {
  const [password, set] = useState(''), doing = useDoing(), bad = doing.error, bring = () => { if (password) void doing.run(async () => { await session.bringChat(password); onDone(); }); };
  return <Page title="Bring your old messages" lead="They’re locked with the password you had for InFlite before. It’s used on this device to open them, and it isn’t sent anywhere." actions={<><Button kind="go" wide disabled={!password || !!doing.busy} onClick={bring}>{doing.busy ? 'Opening them' : 'Bring them'}</Button><Button wide disabled={!!doing.busy} onClick={onDone}>Not now</Button></>}><Field label="Your old password" type="password" value={password} onInput={set} autoComplete="current-password" autoFocus onEnter={bring} hint="You can do this later, in Settings." error={bad?.field === 'password' ? bad.message : undefined} /><Trouble of={bad} but={['password']} /></Page>;
}
/** Signed in with something that can't open the account key by itself. */
function OpenHere({ onDone }: { onDone: () => void }) {
  const [code, set] = useState(''), [ways, know] = useState<Awaited<ReturnType<typeof session.otherWays>> | null>(null), [bare, needs] = useState(false), doing = useDoing(), look = () => session.otherWays().catch(() => null);
  useEffect(() => { let on = true; void look().then((w) => { if (on) know(w ?? { recovery: true, trusted: false, passkey: null }); }); return () => { on = false; }; }, []);
  // (opened with a passkey that's off the account, this device needs one that's on it before it can do any more)
  const then = async () => { if ((await look())?.passkey === 'gone') needs(true); else onDone(); };
  const open = () => { if (code.trim()) void doing.run(async () => { await session.openWith(code); await then(); }); };
  // (another passkey of theirs may do, or one that's been taken off the account since)
  const other = () => void doing.run(async () => { if (!await session.openKey()) throw new CallFailed('cannot', `That passkey can’t open it either.${ways?.recovery ? ' Use your recovery key.' : ''}`); await then(); }, 'other');
  if (bare) return <Page title="Add a passkey here" lead="Your notes and messages are open. This device needs a new passkey, so that you can always open them, and make a recovery key or replace your account key." actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={() => { void doing.run(async () => { await session.addPasskey(); onDone(); }); }}>{doing.busy ? 'Waiting for your passkey' : 'Add a passkey'}</Button><Button wide disabled={!!doing.busy} onClick={onDone}>Not now</Button></>}><Text size={2} tone="mut">You can do this later, in Settings.</Text><Trouble of={doing.error} /></Page>;
  if (!ways) return <Page title="Open your notes and messages"><Waiting lines={2} /></Page>;
  const last = <Button wide onClick={onDone}>Not now</Button>;
  if (!ways.recovery) return <Page title="Open your notes and messages" lead="You’re signed in, but what’s sealed isn’t open here yet. If this device had a passkey before, use it now." actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={other}>{doing.busy ? 'Waiting for your passkey' : 'Use a passkey'}</Button>{last}</>}><Stack><Elsewhere ways={ways} /><Text size={2} tone="mut">You can do this later, in Settings.</Text><Trouble of={doing.error} /></Stack></Page>;
  return <Page title="Open your notes and messages" lead="You’re signed in. This passkey can’t open what’s sealed, but your recovery key can." actions={<><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={open}>Open them</Button><Button wide disabled={!!doing.busy} onClick={other}>Try another passkey</Button>{last}</>}><Field label="Recovery key" value={code} onInput={set} autoComplete="off" rows={2} hint="You can do this later, in Settings." error={doing.error?.message} /></Page>;
}

/* ---- the last two steps ---- */
function WaysBack({ to }: { to: (s: Step) => void }) {
  const has = me.value?.has, { data } = useRoute('access.list', {}, { keep: false }), other = (data?.access.filter((a) => a.kind === 'device').length ?? 0) > 1, some = other || !!has?.recovery || !!has?.trusted;
  return <Page title="Choose a way back in" lead="If you lose this device, any of these restores everything, including old messages." actions={some ? <Button kind="go" wide onClick={() => to('day')}>Continue</Button> : <Button wide onClick={() => to('day')}>Do this later</Button>}>
    <Options><Option title="Another device" done={other} onOpen={() => to('back-device')} /><Option title="A recovery key" done={!!has?.recovery} onOpen={() => to('back-key')} /><Option title="Someone you trust" done={!!has?.trusted} onOpen={() => to('back-trust')} /></Options></Page>;
}
function StartYourDay({ onOpen }: { onOpen: () => void }) {
  const who = me.value!, may = who?.role !== 'guest', [open, set] = useState<'home' | 'calendar' | 'morning' | null>(null), [picked, pick] = useState(''), notifying = useNotifying(), doing = useDoing(), { data } = useRoute('connections.list', may ? {} : null), calendars = data?.connections.filter((c) => c.kind === 'calendar' && c.state !== 'soon') ?? [], on = calendars.filter(connected), one = calendars.find((c) => c.id === picked), shut = () => { set(null); pick(''); };
  if (!who) return null;
  return <Page title="Start your day" lead="Turn on what’s useful. Everything can wait." actions={<Button kind="go" wide onClick={onOpen}>Open Day</Button>}>
    <Options><Option title={who.home ? `Home: ${who.home.label}` : 'Say where home is'} done={!!who.home} onOpen={() => set('home')} />{may && <Option title={on.length ? `Calendar: ${on.map((c) => c.account ?? c.name).join(', ')}` : 'Connect a calendar'} done={!!on.length} onOpen={() => set('calendar')} />}<Option title={who.morning ? `Morning summary at ${who.morning}` : 'Morning summary'} done={!!who.morning} onOpen={() => set('morning')} /></Options>
    {open === 'home' && <Sheet title="Where’s home?" onClose={shut}><Text tone="mut">For the weather in your day, and when to set off. Only you can see it.</Text><PlacePick chosen={who.home?.label} onPick={(p) => { void doing.run(async () => { await changeYou({ home: { label: p.label, lat: p.lat, lon: p.lon } }); shut(); }); }} /><Trouble of={doing.error} /></Sheet>}
    {open === 'calendar' && <Sheet title={one ? one.name : 'Connect a calendar'} onClose={shut}>{one ? <><Text>{one.gives}</Text><Connect key={one.id} of={one} again={connected(one)} onDone={() => shut()} /></> : !data ? <Waiting lines={3} /> : <Rows>{calendars.map((c) => <Row key={c.id} wrap title={c.name} detail={c.gives} onOpen={() => pick(c.id)} end={connected(c) ? 'Connected' : undefined} />)}</Rows>}</Sheet>}
    {open === 'morning' && <Sheet title="Morning summary" onClose={shut} footer={<Button kind="go" onClick={shut}>Done</Button>}><Morning notifying={notifying} />{who.morning && <ThisDevice of={notifying} />}</Sheet>}</Page>;
}
