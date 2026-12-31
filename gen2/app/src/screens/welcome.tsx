// Joining, signing in and getting back in. The shell shows this at any address when nobody's signed in, so where someone
// was going is kept until they're in. There are no receipts here (they belong to the frame): what goes wrong is said in place.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Field, Lakeside, Loud, Option, Options, QrCode, Row, Rows, Sheet, Stack, Text, Typed, Waiting, Welcome, say } from '@inflite/ui';
import { ALONE, HOME } from '../alone.ts';
import { CallFailed, answer, call, failed, load, me, online, refresh, signedIn, state, useRoute } from '../data.ts';
import { go, look as whatsAt, type ScreenProps } from '../router.ts';
import { early, found } from '../left/names.ts';
import type { First } from '../parts/bring-all.tsx';
import type { Met } from '../parts/must.tsx';
import { bringing, type Bringing } from '../parts/bringing.tsx';
import { setCame } from '../parts/came-back.ts';
import type { Coming, ComingBack } from '../parts/come-back.tsx';
import { FROM_WEATHER, backTo, keptInvite, olderSite, openThere, useBack, type There } from '../parts/coming-in.ts';
import { Connect } from '../parts/connect.tsx';
import { Trouble, cut, useDoing } from '../parts/doing.tsx';
import { Elsewhere } from '../parts/locked.tsx';
import { connected, inviteCode, kindOfWay, left, whoseSaid } from '../parts/getting-in.ts';
import { hellos, hourAt } from '../parts/hellos.ts';
import { inApp } from '../parts/in-app.ts';
import { keyBox } from '../parts/key-box.ts';
import { mustTouch } from '../parts/must-touch.ts';
import { lakeOf, lightOf } from '../parts/lake.ts';
import { Invited, type Landing } from '../parts/invited.tsx';
import { useFirstly } from '../native/first.ts';
import { sceneIn, wayIn as said, wayInPaper } from '../native/way-in.ts';
import { nowHere, useNow } from '../parts/now.ts';
import { dayAt } from '../parts/words.ts';
import { fromSaid } from '../parts/help-asked.tsx';
import { PlacePick } from '../parts/pick.tsx';
import { Page } from '../parts/page.tsx';
import type { RebuiltPage } from '../parts/rebuilt.tsx';
import { forgetTyped, useHeld, useSteps, useTyped, wantedBefore } from '../parts/steps.ts';
import { setUnwritten, useUnwritten } from '../parts/unwritten.ts';
import { AnotherDevice, ChooseTrusted, MakeRecovery, WriteDown } from '../parts/ways-back.tsx';
import { Morning, ThisDevice, changeYou, useNotifying } from '../parts/you.tsx';
import * as session from '../session.ts';

type Step = 'signin' | 'phone' | 'recover' | 'recovery-key' | 'ask' | 'in-again' | 'invite' | 'undo' | 'write' | 'passkey' | 'keys' | 'chats' | 'locked' | 'bring' | 'back' | 'back-device' | 'back-key' | 'back-trust' | 'day' | 'notices';
/** Someone who has just come back in: with a code or a link, stopping one, their first passkey, and when nothing opens their key. */
type Back = 'come-back' | 'email' | 'stop' | 'come-passkey' | 'no-key';
type Entered = Awaited<ReturnType<typeof session.signIn>>;
interface Way { /** they're in, by whichever way: said before anything else is done about it */ came(r: Entered): void; to(step: Step | Back): void; /** to the step before, or this address when there's none */ back(or: string): void; /** in, and on to wherever they were going */ leave(): void; /** what the last button opens */ next: string; entered(r: Entered): void }

/** The lake's behind every step, in the light there is where they are: the same one that's on Today, once they're in. Where that is isn't known yet, so nor is its weather. */
export default function Join(p: ScreenProps) {
  const { now, zone } = useNow(), light = lightOf(null, now, zone, dayAt(zone, now));
  return <Lakeside src={lakeOf(light)} light={light}><Steps {...p} /></Lakeside>;
}
function Steps({ params }: ScreenProps) {
  const who = me.value, [code, write] = useState(''), wanted = useRef(''), onwards = useRef(() => {}), weather = useRef(ALONE ? null : backTo(location.host, location.search));
  // (one of these pages may lead to another address before they're in: that's then where they were going)
  // (one of these pages is never that. The address is one already as the browser goes back, a moment before this is told of it)
  wanted.current ||= wantedBefore(); const poor = !params.step && location.pathname.startsWith('/join/'); if (!params.step && (poor || whatsAt(location.pathname).list.screen !== 'welcome')) wanted.current = poor ? '/' : location.pathname + location.search + location.hash;
  const steps = useSteps(state.value === 'opening' ? null : { who: !!who, passkeys: !!who?.has.passkeys, epoch: !!who?.epoch, open: session.keyState.value === 'open' }, wanted.current, () => onwards.current()), { move } = steps;
  // (a key that's on the screen is nowhere else: opened again without it, the next step says it hasn't been kept)
  useHeld(!!code); useEffect(() => { if (who) forgetTyped(); }, [!!who]);
  // (signing in, they're in a moment before that's finished: the page they pressed it on stays until it has, and then leaves by itself)
  const shown = useRef<Step | Back | null>(null), at: Step | Back = steps.step as Step | Back | undefined ?? (params.step === 'come-back' || params.step === 'stop' ? params.step : params.step === 'join' || poor && !who ? 'invite' : params.step === 'undo' ? 'undo' : params.step === 'recover' ? 'recover' : who ? weather.current && !who.has.passkeys ? 'passkey' : shown.current === 'signin' ? 'signin' : 'day' : 'signin'); shown.current = at;
  // (an invitation that hasn't been used yet comes before their day, and what one of them led to before anything)
  const set = (s: Step | Back) => steps.to(s, at), landing = useRef<Landing | null>(null), invited = wanted.current === '/' && params.step !== 'join' && !!keptInvite(), /** somebody Weather sent here to carry on, once they've a passkey: it takes nothing else there */ there = !invited && who?.has.passkeys ? weather.current : null;
  // (what they've come from the older InFlite with is brought next, once: after their key's made, and before whatever comes then. It's asked about while they're making it. Not where Weather's by itself: it's InFlite's to offer)
  const offered = useRef<Promise<Brings> | null>(null), then = useRef<First>({ next: '', onDone() {} }), after = (next: string, go: () => void) => { if (!offered.current) return go(); then.current = { next, onDone() { offered.current = null; go(); } }; set('bring'); }, to = (s: Step | Back) => s === 'back' ? after('Go on', () => set('back')) : set(s);
  // (the address this leads to starts again from what it says, whatever page they were on: an invitation still kept is one of these)
  const out = () => { if (there && !landing.current) return location.assign(`${there}/signin`); const to = landing.current; landing.current = null; steps.settle(() => { go(to?.to ?? (invited ? '/join' : wanted.current), { replace: true }); if (to) say(to.said); }); }; onwards.current = out;
  // (last of all, whether this device may tell them things, where it could and doesn't: a browser only asks from a press. Not on the way to an invitation, which leads here again, or back to Weather)
  const asks = () => !ALONE && !there && !invited && couldTell(), leave = () => after(way.next, () => { if (asks()) set('notices'); else out(); });
  const way: Way = { came: (r) => { if (!ALONE && r.first) offered.current ??= Promise.all([answer('moves.list', {}), load.quietly(() => import('../parts/must.ts'))]).then(([{ data }, { toMeet }]): Brings => toMeet(data, r.me.has, []) ? 'must' : data.offer?.show ? 'offer' : null, () => null); }, to, back: steps.back, leave, next: asks() ? 'Go on' : landing.current ? `Open ${landing.current.name}` : invited ? 'Go on to your invitation' : there ? 'Back to Weather' : ALONE ? 'See the weather' : 'Open Today', entered: (r) => { way.came(r); if (r.key === 'open') leave(); else set(r.key === 'none' ? 'keys' : 'locked'); } };
  /** Before anything that signs them in: away from an address that would show itself the moment they are. */
  const here = () => move('/signin');
  if (state.value === 'opening') return <Opening />;
  const back = (by: Coming['by']) => <ComeBack by={by} to={to} onStart={() => move('/welcome/back')} onLeave={leave} />;
  switch (at) {
    case 'come-back': return back('back'); case 'email': return back('email'); case 'stop': return back('stop'); case 'no-key': return back('key');
    case 'come-passkey': return <NewAddress back way={way} onCode={(c) => { write(c); set('write'); }} />;
    case 'invite': return <Invited joined={(recovery) => { move('/welcome'); if (recovery) { write(recovery); set('write'); } else to('back'); }} landed={(to) => { landing.current = to; leave(); }} carried={(r, to) => { landing.current = to; here(); way.came(r); if (r.me.has.passkeys) way.entered(r); else set('passkey'); }} />;
    case 'undo': return <PutBack />;
    case 'write': return <Page title="Write this down" lead="This device’s passkey can sign you in, but it can’t open your sealed notes and messages anywhere else. This key can, so you need it before you go on."><WriteDown code={code} onDone={() => { write(''); void setUnwritten(); to('back'); }} /></Page>;
    case 'phone': return <WithDevice way={way} onStart={here} />;
    case 'recover': return <GetBackIn way={way} came={steps.came} />;
    case 'recovery-key': return <WithRecoveryKey way={way} onStart={here} />;
    case 'ask': return <WithHelp way={way} onStart={here} />;
    case 'in-again': return <Page title="You’re back in" lead="Your days, notes and messages are here. If a device was lost or stolen, end its access now." actions={<><Button kind="go" wide href="/settings/access">See what can get in</Button>{invited ? <Button wide onClick={leave}>{way.next}</Button> : <Button wide href="/" onClick={(e) => { e.preventDefault(); out(); }}>{ALONE ? 'See the weather' : 'Open Today'}</Button>}</>} />;
    case 'passkey': return <NewAddress way={way} onCode={(c) => { write(c); set('write'); }} />;
    case 'keys': return <SetUpKeys way={way} onCode={(c) => { write(c); set('write'); }} />;
    case 'chats': return <OldChats onDone={() => to('back')} />;
    case 'bring': return <BringFirst offered={offered.current} {...then.current} />;
    case 'locked': return <OpenHere onDone={leave} />;
    case 'back': return <WaysBack to={set} />;
    case 'back-device': return <Page title="Another device"><AnotherDevice onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'back-key': return <Page title="A recovery key"><MakeRecovery onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'back-trust': return <Page title="Someone you trust"><ChooseTrusted onDone={() => set('back')} onBack={() => set('back')} /></Page>;
    case 'notices': return <TellMe onDone={out} />;
    case 'day': return <StartYourDay onOpen={leave} next={way.next} />;
    default: return <SignIn way={way} onStart={here} wanted={wanted.current} invited={invited} signedIn={!!who} />;
  }
}

/** Few people ever need these, so they're in a file of their own. */
function ComeBack(p: Coming) {
  const [Of, got] = useState<ComingBack | null>(null), [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0);
  useEffect(() => { fail(null); void load.quietly(() => import('../parts/come-back.tsx')).then((m) => got(() => m.default), (e) => fail(failed(e))); }, [tries]);
  return Of ? <Of {...p} /> : bad ? <Page title="This page couldn’t be opened" lead={bad.message} actions={<Button kind="go" wide onClick={() => again(tries + 1)}>Try again</Button>} /> : <Page title="InFlite"><Waiting lines={2} /></Page>;
}

/** What they can bring here from the older InFlite, as they first come from it. With nothing to offer, or when that can't be told in a moment, they go straight on: Day has it later. */
/** What has to come, which is told; or what they may bring, which is offered. */
type Brings = 'must' | 'offer' | null;
function BringFirst({ offered, ...on }: { offered: Promise<Brings> | null } & First) {
  const [it, got] = useState<Bringing | null>(null), [Must, tell] = useState<Met | null>(null);
  useEffect(() => { let here = true; const pass = () => { if (here) { here = false; on.onDone(); } }, slow = setTimeout(pass, 4000); void (async () => { const is = await offered, m = is === 'offer' ? await bringing() : null, must = is === 'must' ? (await load.quietly(() => import('../parts/must.tsx'))).default : null; if (!here) return; clearTimeout(slow); if (must) tell(() => must); else if (m) got(m); else pass(); })().catch(pass); return () => { here = false; clearTimeout(slow); }; }, []);
  return Must ? <Must onDone={on.onDone} /> : it ? <it.default first={on} /> : <Page title="InFlite"><Waiting lines={2} label="Looking at what you can bring" /></Page>;
}

/* ---- signing in ---- */
/** Before it's known which page this is. It has no words of its own: the first there are, are the page's. */
const Opening = () => <Welcome orb front><Waiting lines={2} label="Opening InFlite" /></Welcome>;
/** The way in is one of two pages, and stays the one it was: null is the ordinary one, undefined until it's known. Finding what the older InFlite left has this long. */
let wayIn: RebuiltPage | null | undefined; const LOOKS = 600;
function SignIn({ way, onStart, wanted, invited, signedIn }: { way: Way; onStart: () => void; wanted: string; invited: boolean; signedIn: boolean }) {
  const doing = useDoing(), can = session.canPasskey(), older = doing.error?.code === 'signed_out', [there, look] = useState<There | null>(null), site = ALONE ? null : olderSite(location.host, inApp(), !!there?.name), [went, set] = useState(false), [notThem, other] = useState(false), [Rebuilt, got] = useState<RebuiltPage | null | undefined>(() => wayIn);
  // (someone who's in already, or has just come in from another tab)
  useEffect(() => { if (signedIn && !doing.busy) way.leave(); }, [signedIn, doing.busy]);
  useEffect(() => {
    let on = true; const asked = call('signin.gen1.look').then((l) => { if (on) look(l); }, () => {});
    // (what the older InFlite left here is looked for before anything's said, so that no words or buttons change under someone. Too slow, and it's the ordinary page)
    const is = (page: RebuiltPage | null) => { if (wayIn === undefined) wayIn = page; if (on) got(() => wayIn); }, slow = setTimeout(() => is(null), LOOKS);
    // (Weather by itself has only its own way in: what the older InFlite left there is Weather's alone, and most people's hasn't come here)
    if (ALONE || early()) is(null); else void (async () => { await (await load.quietly(() => import('../left/find.ts'))).begin(); const page = found.peek() ? (await load.quietly(() => import('../parts/rebuilt.tsx'))).default : null; /* (whether they're signed in there decides which way in is first, so there's a moment more for that) */ if (page) { clearTimeout(slow); await Promise.race([asked, new Promise((ok) => setTimeout(ok, LOOKS))]); } else if (inApp()) await asked; /* (the app draws its buttons once: none of them comes and then goes) */ is(page); })().catch(() => is(null));
    return () => { on = false; clearTimeout(slow); };
  }, []);
  // (got before it's pressed, and again before it runs out, for as long as this page is looked at. One that's lost is asked for again: signed out nothing else asks, so nothing else would find that there's a connection)
  useEffect(() => { if (!can || signedIn) return; const go = () => { if (document.visibilityState !== 'hidden' && navigator.onLine !== false) void session.readySignIn(); }, t = setInterval(go, 15e3); go(); document.addEventListener('visibilitychange', go); addEventListener('online', go); return () => { clearInterval(t); document.removeEventListener('visibilitychange', go); removeEventListener('online', go); }; }, [can, signedIn]);
  const enter = () => { onStart(); void doing.run(async () => { way.entered(await session.signIn(way.came)); }); };
  const carryOn = () => { onStart(); void doing.run(async () => { const r = await session.carryOn(); way.came(r); if (!r.me.has.passkeys) way.to('passkey'); else way.entered(r); }, 'older'); };
  // (they've been to sign in there and come back. If nobody has, nothing's said)
  useBack(() => { if ((went || there?.passkey) && !doing.busy && !signedIn) void call('signin.gen1.look').then((l) => { if (me.peek()) return; look(l); if (went && l.name && !l.passkey) carryOn(); }, () => {}); });
  // (signed in there already, as whoever's just been there to is, carrying on is all there is to do. Not once it's been said that they aren't)
  const known = !ALONE && !older && !notThem && !there?.shut && (Rebuilt || !there?.passkey) ? there?.name : null, again = older || went, passkey = (words: string) => can && <Button kind={known ? undefined : 'go'} wide disabled={!!doing.busy} onClick={enter}>{doing.busy === 'yes' ? 'Signing in' : words}</Button>, phone = <Button kind={can || known ? undefined : 'go'} wide disabled={!!doing.busy} onClick={() => way.to('phone')}>Use another device</Button>, // (the older sign-in is only ever read at InFlite's own address: they carry on there, make a passkey, and it's good here)
    carry = ALONE ? <Button wide href={`${HOME}/signin${FROM_WEATHER}`}>Carry on from the older InFlite</Button> : !there?.shut && <Button kind={known ? 'go' : undefined} wide disabled={!!doing.busy} onClick={carryOn}>{doing.busy === 'older' ? 'Looking for your account' : 'Carry on from the older InFlite'}</Button>, stuck = <Button kind="plain" href="/recover">I can’t get in</Button>;
  // (cancelled, or not one InFlite knows. Another refusal says what to do itself, and carrying on may be refused for the same reason)
  const bad = doing.error, unusable = bad?.field === 'passkey' && (bad.code === 'not_found' || bad.code === 'cannot' && !bad.request);
  // (one button, where it says who they are. With a passkey for here that's what it asks for, as often as it's pressed: cancelling it is never a way in without it)
  const onward = there?.passkey && !can ? phone : <Button kind="go" wide disabled={!!doing.busy} onClick={there?.passkey ? enter : carryOn}>{doing.busy ? 'Signing you in' : 'Continue'}</Button>;
  const wrong = <>{wanted.startsWith('/?share=') && <Text>What you shared wasn’t kept. Sign in, then share it again.</Text>}{known && !Rebuilt && <Text>{`You’re signed in to the older InFlite as ${known}, so you can carry on from there.`}</Text>}{!can && <Banner>This browser can’t use passkeys. Use a device that’s signed in, or open InFlite in Safari, Chrome, Edge or Firefox.</Banner>}
    <Trouble of={bad} />{unusable && site && !there?.passkey && !there?.shut && <Text>{`If your passkey was made at georgefarrowgreen.com, it can’t sign you in here. Use ${Rebuilt && found.value && !again ? 'Sign in as I did before' : 'Carry on from the older InFlite'}, and you’ll make a new one.`}</Text>}{again && site && !there?.shut && <Stack gap={3}><Text>Sign in to the older InFlite once, then come back, and you’ll carry on here.</Text><Button wide disabled={!!doing.busy} onClick={() => { openThere(site); set(true); }}>Sign in to the older InFlite</Button></Stack>}{!online.value && <Text tone="mut" live>Signing in needs a connection.</Text>}</>;
  // (those for the hour it was opened at. They start again only if it's somebody else)
  const whose = Rebuilt && found.value ? known : null, lines = useMemo(() => { const { now, zone } = nowHere(); return hellos(hourAt(now, zone), whose); }, [whose]), hello = <Typed lines={lines} />;
  const lead = wanted.startsWith('/qr/') ? 'Sign in here first. Then you can let the other device in.' : wanted.startsWith('/apps/') || wanted.startsWith('/ask/more/') ? 'Sign in first. Then you can choose what the app may do.' : invited ? 'Sign in first. Then you can use your invitation.' : 'Your face, your fingerprint or your device’s PIN signs you in.';
  // (the iPhone app draws this page itself: ../native/way-in.ts. The same words, and the same things pressed)
  useEffect(() => {
    if (!inApp() || ALONE || mustTouch()) return; if (Rebuilt) { said.value = null; return; } const { now, zone } = nowHere(), off = doing.busy ? { off: true } : {}, opens = Rebuilt === undefined;
    said.value = { does: { in: enter, phone: () => way.to('phone'), older: carryOn }, paper: wayInPaper({ hello: lines, lead, busy: opens || !!doing.busy, scene: sceneIn(now, zone), links: opens ? [] : [{ id: 'stuck', label: 'I can’t get in', href: '/recover' }, { id: 'join', label: invited ? 'Back to your invitation' : 'I have an invitation', href: '/join' }],
      notes: opens ? [] : [wanted.startsWith('/?share=') && 'What you shared wasn’t kept. Sign in, then share it again.', known && `You’re signed in to the older InFlite as ${known}, so you can carry on from there.`, !can && 'This phone can’t use passkeys here. Use a device that’s signed in.', bad?.message, !online.value && 'Signing in needs a connection.'],
      acts: opens ? [] : [can && { id: 'in', label: doing.busy === 'yes' ? 'Signing in' : 'Sign in with a passkey', glyph: 'key', ...(known ? {} : { kind: 'go' }), ...off }, { id: 'phone', label: 'Use another device', glyph: 'computer', ...(can || known ? {} : { kind: 'go' }), ...off }, !there?.shut && { id: 'older', label: doing.busy === 'older' ? 'Looking for your account' : 'Carry on from the older InFlite', glyph: 'clock', ...(known ? { kind: 'go' } : {}), ...off }] }) };
  });
  // (this page itself is what's pressed there: the app's own is there only long enough to say what the lake behind it is like)
  useEffect(() => { if (!inApp() || ALONE || Rebuilt || !mustTouch()) return; const { now, zone } = nowHere(); said.value = { does: {}, paper: wayInPaper({ hello: lines, lead, notes: [], acts: [], links: [], busy: true, scene: sceneIn(now, zone) }) }; const t = setTimeout(() => { said.value = null; }, 60); return () => clearTimeout(t); }, [Rebuilt]);
  useEffect(() => () => { said.value = null; }, []);
  if (Rebuilt === undefined) return <Opening />; if (Rebuilt && found.value) { const way = passkey('Continue with a passkey') || phone; return <Rebuilt can={can} known={known} hello={hello} actions={known ? onward : way} next={again && carry || undefined} last={<>{known && <Button kind="plain" disabled={!!doing.busy} onClick={() => { doing.clear(); other(true); }}>Not you?</Button>}{stuck}</>}>{wrong}</Rebuilt>; }
  return <Page orb front hello={hello} title="Sign in to InFlite" lead={lead}
    actions={<>{passkey('Sign in with a passkey')}{phone}{carry}</>} links={<>{stuck}<Button kind="plain" href="/join">{invited ? 'Back to your invitation' : 'I have an invitation'}</Button></>}>{ALONE && <Text size={2} tone="mut">Only used the older InFlite? Carry on from it: you’ll make a passkey at InFlite, then come back here and sign in with it.</Text>}{wrong}</Page>;
}
/** A code for a device that's signed in to read. Once it's said yes it shows a code of its own, to be typed here. */
function WithDevice({ way, onStart }: { way: Way; onStart: () => void }) {
  const [ask, set] = useState<Awaited<ReturnType<typeof session.askPhone>> | null>(null), [told, tell] = useState('waiting'), [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), [code, write] = useState(''), doing = useDoing(), wrong = doing.error?.field === 'code' ? doing.error : null;
  useEffect(() => {
    let on = true, stop = () => {}; set(null); fail(null); tell('waiting'); write(''); onStart();
    void (async () => { try { const q = await session.askPhone((s) => { if (on) tell(s); }); stop = q.stop; if (!on) return stop(); set(q); const r = await q.done; if (on) way.entered(r); } catch (e) { if (on) { set(null); fail(failed(e)); } } })();
    return () => { on = false; stop(); };
  }, [tries]);
  const enter = (all = code) => { if (ask && all.length === 6 && !doing.busy) void doing.run(() => ask.type(all)); }, digits = (v: string) => { const n = v.replace(/\D/g, '').slice(0, 6); write(n); if (n.length === 6 && n !== code) enter(n); }, back = <Button wide onClick={() => way.back('/signin')}>Back</Button>;
  if (ask && told === 'approved') return <Page key="code" title="Type the code on your phone" lead="Your phone is showing six digits." actions={<><Button kind="go" wide disabled={code.length < 6 || !!doing.busy} onClick={() => enter()}>{doing.busy ? 'Signing you in' : 'Sign in'}</Button>{back}</>}>
    <Field label="Six-digit code" value={code} onInput={digits} onEnter={() => enter()} inputMode="numeric" autoComplete="off" autoFocus error={wrong?.message} />{!wrong && <Trouble of={doing.error} />}</Page>;
  return <Page key="scan" title="Use another device" lead="On a phone that’s signed in to InFlite, open the camera and point it at this code." actions={<>{bad && <Button kind="go" wide onClick={() => again(tries + 1)}>Start again</Button>}{back}</>}>
    {ask ? <Stack><QrCode value={ask.url} label="A code for your other device’s camera" /><Text size={2} live>{told === 'seen' ? 'It’s been read. Now say yes on the other device.' : 'The code lasts three minutes.'}</Text></Stack> : bad ? <Trouble of={bad} /> : <Waiting lines={3} label="Making a code" />}</Page>;
}

/* ---- getting back in ---- */
function GetBackIn({ way, came }: { way: Way; /** from a step after this one */ came: boolean }) {
  // (someone who's asked already, and has come back to see)
  useEffect(() => { if (came) return; let on = true; void session.stillAsking().then((yes) => { if (yes && on) way.to('ask'); }, () => {}); return () => { on = false; }; }, []);
  return <Page title="Get back in" lead="Use whichever of these you have. The first three bring back everything, including old messages." actions={<Button wide onClick={() => way.back('/signin')}>Back</Button>}>
  <Options><Option title="A recovery key" detail="The line of letters and numbers you wrote down" onOpen={() => way.to('recovery-key')} /><Option title="Someone you trust" detail="Read them two words, and they let you in" onOpen={() => way.to('ask')} /><Option title="Another device" detail="One that’s still signed in" onOpen={() => way.to('phone')} /><Option title="An email to the address I used" detail="A code, if you have neither a passkey nor a recovery key" onOpen={() => way.to('email')} /></Options>
  <Text size={2}>If none of these works, <a href="/contact">get in touch</a>. Whoever runs InFlite can make you a way back in, though what’s sealed stays locked: nobody but you holds its key.</Text></Page>;
}
function WithRecoveryKey({ way, onStart }: { way: Way; onStart: () => void }) {
  const [code, set] = useState(''), doing = useDoing(), bad = doing.error, ours = !!bad && bad.field !== 'passkey' && bad.code !== 'offline';
  const enter = () => { if (!code.trim()) return; onStart(); void doing.run(async () => { const r = await session.recoverWith(code); way.to(r.key === 'locked' ? 'no-key' : 'in-again'); }); };
  return <Page title="Your recovery key" lead="It’s seven groups of letters and numbers. You’ll make a new passkey for this device next." actions={<><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={enter}>{doing.busy ? 'Getting you back in' : 'Get back in'}</Button><Button wide disabled={!!doing.busy} onClick={() => way.back('/recover')}>Back</Button></>}>
    <Field label="Recovery key" value={code} onInput={set} autoFocus {...keyBox} error={ours ? bad.message : undefined} />{!ours && <Trouble of={bad} />}</Page>;
}
/** It can take a day, so what's asked is kept on this device, and coming back here goes on with it. */
function WithHelp({ way, onStart }: { way: Way; onStart: () => void }) {
  const [name, set] = useTyped('name'), [helper, setHelper] = useTyped('helper'), enough = !!name.trim() && !!helper.trim(), [ask, show] = useState<session.AskingNow | null | undefined>(undefined), [bad, fail] = useState<CallFailed | null>(null), [yes, helped] = useState<session.LetIn | null>(null), doing = useDoing(), on = useRef(true), one = useRef<session.AskingNow | null>(null), { now, zone } = useNow(); useEffect(() => { on.current = true; return () => { on.current = false; }; }, []); useEffect(() => () => ask?.leave(), [ask]);
  const follow = (a: session.AskingNow) => { if (!on.current) return a.leave(); one.current = a; show(a); helped(null); a.done.then((x) => { if (on.current && one.current === a) helped(x); }, (e) => { if (on.current && one.current === a) { fail(failed(e)); show(null); } }); };
  useEffect(() => { void session.askedBefore().then((a) => { if (a) follow(a); else if (on.current) show(null); }, () => { if (on.current) show(null); }); }, []);
  const start = () => { if (!enough) return; fail(null); void doing.run(async () => { follow(await session.askForHelp(name.trim(), helper.trim())); }); };
  // (the one it takes the place of is over as soon as it's asked, so nothing more is heard from that)
  const afresh = (a: session.AskingNow, wrong: boolean) => void doing.run(async () => { one.current = null; try { follow(await a.instead(wrong)); } catch (e) { one.current = a; throw e; } }, wrong ? 'wrong' : 'again');
  if (ask === undefined) return <Page title="Ask someone you trust"><Waiting lines={2} /></Page>;
  if (!ask) return <Page title="Ask someone you trust" lead="It has to be someone you chose while you could still get in." actions={<><Button kind="go" wide disabled={!enough || !!doing.busy} onClick={start}>{doing.busy ? 'Asking' : 'Ask them'}</Button><Button wide onClick={() => way.back('/recover')}>Back</Button></>}><Field label="Your own name or email address on InFlite" value={name} onInput={set} autoFocus autoComplete="name" onEnter={start} hint="If you joined with an invitation, use your name." error={doing.error?.field === 'account' ? doing.error.message : undefined} /><Field label="Who are you asking?" value={helper} onInput={setHelper} autoComplete="off" onEnter={start} hint="Their first name is enough." /><Trouble of={doing.error} but={['account']} /><Trouble of={bad} /></Page>;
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
function NewAddress({ way, back, onCode }: { way: Way; /** let back in with a code or a link: this passkey is all they'll have, so it can't be left for later */ back?: boolean; onCode: (code: string) => void }) {
  const { data } = useRoute('access.list', back ? null : {}, { keep: false }), old = data?.access.filter((a) => kindOfWay(a) === 'old-passkey').sort((a, b) => (a.used ?? a.created) < (b.used ?? b.created) ? 1 : -1)[0], [made, set] = useState(false), doing = useDoing();
  const make = () => void doing.run(async () => { if (!made) { await session.addPasskey(back ? undefined : old?.id); set(true); if (back) { await setCame(true); await call('me.get').then(signedIn).catch(() => {}); } } if (back && me.peek()?.epoch && await session.lookForKey() === 'locked') way.to('no-key'); else await setUp(way, onCode); });
  // (a link may be for someone whose passkey is on this device after all. A browser won't make another beside it, and that one does all a new one would)
  const has = back && !made && !!me.value?.has.passkeys, use = () => void doing.run(async () => { const r = await session.signIn(); await setCame(null); way.entered(r); }, 'use');
  return <Page title={back ? `Welcome back, ${me.value?.name ?? 'you'}` : `Welcome, ${me.value?.name ?? 'you'}`} lead={back ? 'You’re in. Make a passkey for this device first: from now on your face, your fingerprint or your device’s PIN signs you in.' : old ? 'Your passkey was made for InFlite’s old address, so it can’t sign you in here. One tap makes one that can, in its place.' : 'Your face, your fingerprint or your device’s PIN will sign you in from now on. There’s no password here.'} actions={<><Button kind="go" wide disabled={!!doing.busy || (!back && !data && !doing.error)} onClick={make}>{doing.busy && doing.busy !== 'use' ? 'Making it' : made ? 'Try again' : old ? 'Replace my passkey' : 'Make a passkey'}</Button>{has && <Button wide disabled={!!doing.busy} onClick={use}>{doing.busy === 'use' ? 'Signing in' : 'Use one I already have'}</Button>}{!back && <Button wide disabled={!!doing.busy} onClick={way.leave}>Not now</Button>}</>}><Trouble of={doing.error} /></Page>;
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
  return <Page title="Open your notes and messages" lead="You’re signed in, but what’s sealed isn’t open here yet. Your recovery key opens it, and another passkey may." actions={<><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={open}>Open them</Button><Button wide disabled={!!doing.busy} onClick={other}>Try another passkey</Button>{last}</>}><Field label="Recovery key" value={code} onInput={set} {...keyBox} hint="You can do this later, in Settings." error={doing.error?.message} /></Page>;
}

/* ---- the last two steps ---- */
function WaysBack({ to }: { to: (s: Step) => void }) {
  const has = me.value?.has, unwritten = useUnwritten(), { data } = useRoute('access.list', {}, { keep: false }), other = (data?.access.filter((a) => a.kind === 'device').length ?? 0) > 1, spare = !!has?.recovery && unwritten === false, some = other || spare || !!has?.trusted; useFirstly({ is: 'back', device: other, key: spare, trusted: !!has?.trusted, to });
  return <Page title="Choose a way back in" lead="If you lose this device, any of these restores everything, including old messages." actions={some ? <Button kind="go" wide onClick={() => to('day')}>Continue</Button> : <Button wide onClick={() => to('day')}>Do this later</Button>}>
    <Options><Option title="Another device" done={other} onOpen={() => to('back-device')} /><Option title="A recovery key" done={spare} onOpen={() => to('back-key')} /><Option title="Someone you trust" done={!!has?.trusted} onOpen={() => to('back-trust')} /></Options></Page>;
}
function StartYourDay({ onOpen, next }: { onOpen: () => void; next: string }) {
  const who = me.value!, may = who?.role !== 'guest', [open, set] = useState<'home' | 'calendar' | 'morning' | null>(null), [picked, pick] = useState(''), notifying = useNotifying(), doing = useDoing(), { data } = useRoute('connections.list', may ? {} : null), calendars = data?.connections.filter((c) => c.kind === 'calendar' && c.state !== 'soon') ?? [], on = calendars.filter(connected), one = calendars.find((c) => c.id === picked), shut = () => { set(null); pick(''); };
  useFirstly(who ? { is: 'day', home: who.home?.label, calendars: may ? on.map((c) => c.account ?? c.name) : undefined, morning: who.morning ?? undefined, open: set, next, go: onOpen } : null);
  if (!who) return null;
  return <Page title="Start your day" lead="Turn on what’s useful. Everything can wait." actions={<Button kind="go" wide onClick={onOpen}>{next}</Button>}>
    <Options><Option title={who.home ? `Home: ${who.home.label}` : 'Say where home is'} done={!!who.home} onOpen={() => set('home')} />{may && <Option title={on.length ? `Calendar: ${on.map((c) => c.account ?? c.name).join(', ')}` : 'Connect a calendar'} done={!!on.length} onOpen={() => set('calendar')} />}<Option title={who.morning ? `Morning summary at ${who.morning}` : 'Morning summary'} done={!!who.morning} onOpen={() => set('morning')} /></Options>
    {open === 'home' && <Sheet title="Where’s home?" onClose={shut}><Text tone="mut">For the weather in your day, and when to set off. Only you can see it.</Text><PlacePick chosen={who.home?.label} onPick={(p) => { void doing.run(async () => { await changeYou({ home: { label: p.label, lat: p.lat, lon: p.lon } }); shut(); }); }} /><Trouble of={doing.error} /></Sheet>}
    {open === 'calendar' && <Sheet title={one ? one.name : 'Connect a calendar'} onClose={shut}>{one ? <><Text>{one.gives}</Text><Connect key={one.id} of={one} again={connected(one)} onDone={() => shut()} /></> : !data ? <Waiting lines={3} /> : <Rows>{calendars.map((c) => <Row key={c.id} wrap title={c.name} detail={c.gives} onOpen={() => pick(c.id)} end={connected(c) ? 'Connected' : undefined} />)}</Rows>}</Sheet>}
    {open === 'morning' && <Sheet title="Morning summary" onClose={shut} footer={<Button kind="go" onClick={shut}>Done</Button>}><Morning notifying={notifying} />{who.morning && <ThisDevice of={notifying} />}</Sheet>}</Page>;
}

/** Whether this device could tell them things and doesn't, as can be said at once: what was on here for them is theirs still (notices.ts), and turned down, only the browser's own settings can change it. */
const couldTell = () => { if (inApp() || !('Notification' in globalThis && 'PushManager' in globalThis) || Notification.permission === 'denied') return false; try { return (JSON.parse(localStorage.getItem('inflite:notices') ?? 'null') as { who?: string } | null)?.who !== me.peek()?.account; } catch { return true; } };
/** Asked as the last thing before they're in. Whatever they answer, they go on. */
function TellMe({ onDone }: { onDone: () => void }) {
  const { turn } = useNotifying(), doing = useDoing(), left = useRef(false), on = () => { if (!left.current) { left.current = true; onDone(); } };
  // (opened again, or come back to, with nothing left to ask)
  useEffect(() => { if (!couldTell()) on(); }, []);
  return <Page title="Turn on notifications?" lead="For reminders, your morning summary and anything waiting for you. Your device may ask you to allow it." actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={() => { void doing.run(() => turn(true)).then((r) => { if (r.ok) on(); }); }}>{doing.busy ? 'Turning them on' : 'Turn on'}</Button><Button wide disabled={!!doing.busy} onClick={on}>Not now</Button></>}><Stack><Text size={2} tone="mut">You can change this later, in Settings.</Text><Trouble of={doing.error} /></Stack></Page>;
}

/* ---- an email address that was changed by somebody else ---- */
/** From the link that went to the old one. Whoever has that needn't be signed in, and what it ends may include this very device. */
function PutBack() {
  const [code, read] = useState(() => inviteCode(location.hash)), [done, set] = useState<'back' | 'late' | null>(null), doing = useDoing(), who = me.value;
  useEffect(() => { const next = () => { read(inviteCode(location.hash)); set(null); }; addEventListener('hashchange', next); return () => removeEventListener('hashchange', next); }, []);
  const put = () => { if (code) void doing.run(async () => { const { email } = await call('email.undo', { body: { code } }); if (email) void refresh(() => true); set(email ? 'back' : 'late'); }); };
  if (done === 'back') return <Page title="Your address is back" lead="Sign in, then look at what can get in." actions={<Button kind="go" wide href="/settings/access">{who ? 'See what can get in' : 'Sign in'}</Button>} />;
  if (done === 'late' || !code) return <Page title="This link can’t be used" lead={code ? 'This link has been used, or it’s more than seven days old.' : 'Part of it is missing. Open it from the email again, or copy the whole link.'} actions={<><Button kind="go" wide href="/settings/access">{who ? 'See what can get in' : 'Sign in'}</Button>{!who && <Button wide href="/recover">I can’t get in</Button>}</>}>
    <Text>If somebody else has been using your account, end their access as soon as you’re in.</Text></Page>;
  return <Page title="Put your old email address back?" lead="This also signs out every device." actions={<><Button kind="go" wide disabled={!!doing.busy || cut()} onClick={put}>{doing.busy ? 'Putting it back' : 'Put it back'}</Button><Button wide disabled={!!doing.busy} href="/">Not now</Button></>}>
    <Stack><Text>Do this if it wasn’t you who changed it. Ways in, invitations and connections added since then are removed too.</Text>{cut() && <Text tone="mut" live>This needs a connection.</Text>}<Trouble of={doing.error} /></Stack></Page>;
}
