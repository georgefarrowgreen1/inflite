// Coming back in with a code that was emailed, or a link from whoever runs InFlite; the way to stop one, from the email that says it was asked for; and
// starting with a new key when nothing opens the last. The way in (screens/welcome.tsx) draws these, and fetches them only when they're wanted.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Field, Option, Options, Stack, Text, Waiting } from '@inflite/ui';
import { CallFailed, call, failed, me, newId, signedIn, useRoute } from '../data.ts';
import { at, go } from '../router.ts';
import * as session from '../session.ts';
import { deviceName } from './browser.ts';
import { cameBack, setAsked, setCame, useCame } from './came-back.ts';
import { addressSaid, askedHere, backParts, newKeyUntil, sixIn, wholeAddress } from './coming-back.ts';
import { Trouble, cut, useDoing } from './doing.tsx';
import { EarlierSteps } from './earlier-key.tsx';
import { fromSaid } from './help-asked.tsx';
import { keyBox } from './key-box.ts';
import { Elsewhere } from './locked.tsx';
import { useNow } from './now.ts';
import { Page } from './page.tsx';
import { useHeld, useSub, useTyped } from './steps.ts';
import { setUnwritten } from './unwritten.ts';
import { WriteDown } from './ways-back.tsx';

/** `by`: 'back' is its own address, where a link opens and where someone who's been let in goes on from; 'email' asks which address; 'stop' ends one;
 *  'key' is for someone who's in, with nothing here that opens their key. `to`: the way in's own steps. `onStart`: to that address, without starting this page
 *  again, so that it's the one to come back to. `onLeave`: on to InFlite. */
export interface Coming { by: 'back' | 'email' | 'stop' | 'key'; to: (step: 'recover' | 'come-passkey' | 'no-key' | 'ask' | 'back') => void; onStart: () => void; onLeave: () => void }
export type ComingBack = ComponentType<Coming>;

/* ---- in ---- */
/** What this page calls its asking, the same each time it asks by the same one: if the answer's lost on the way, asking again has it, though it works once. It's nobody
 *  else's to know, and kept as the code is, for a page that's opened again. */
const asking = new Map<string, string>(), askingBy = (id: string): string => { const at = `back.${id}`, make = () => { const k = newId('key'); asking.set(id, k); try { sessionStorage.setItem(at, k); } catch { /* storage is off */ } return k; }; try { return asking.get(id) ?? sessionStorage.getItem(at) ?? make(); } catch { return asking.get(id) ?? make(); } };
async function letIn(id: string, code: string) {
  const { me: who } = await session.anew(() => call('signin.back', { key: askingBy(id), params: { id }, body: { code, device: deviceName(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London' } }));
  sent(null); asking.delete(id); try { sessionStorage.removeItem(`back.${id}`); } catch { /* storage is off */ } await signedIn(who); await setCame();
}
/** The code that's on its way. A phone may drop this page while they're reading the email, so it's kept for as long as the tab is. (Which address it was isn't.) */
interface Asked { id: string; expires: string }
const sent = (a?: Asked | null): Asked | null => { try { if (a) sessionStorage.setItem('back', JSON.stringify(a)); else if (a === null) sessionStorage.removeItem('back'); const had = JSON.parse(sessionStorage.getItem('back') ?? 'null') as Asked | null; return had && Date.parse(had.expires) > Date.now() ? had : null; } catch { return a ?? null; } };
/** Whoever comes in has to make a passkey, so there's no use letting them use up their way in where they can't. */
const NoPasskeys = () => <Banner tone="bad">This browser can’t make passkeys, and you’ll need one. Open this in Safari, Chrome, Edge or Firefox.</Banner>;
const NeedsNet = () => !cut() ? null : <Text tone="mut" live>Getting back in needs a connection.</Text>;

/** What the address has after its #. (Another link opened over this one, from a notification or by hand, only changes that, and the page stays as it is: `at` is what says so) */
const useLink = () => { void at.value; return backParts(location.hash); };

const ComeBack: ComingBack = (p) => p.by === 'stop' ? <StopOne /> : p.by === 'key' ? <NoKey {...p} /> : p.by === 'email' ? <ByEmail {...p} /> : <Back {...p} />;
export default ComeBack;

function Back(p: Coming) {
  const link = useLink(), [emailed] = useState(() => !!sent()), entering = useRef(false), who = me.value, [other, set] = useState(false);
  // (someone who's in, and has opened this again: on from wherever they'd got to)
  useEffect(() => { if (!who || entering.current) return; let on = true; void (async () => {
    if (link) return set(true); const came = await cameBack(); if (!came) return p.onLeave(); if (!came.made) return p.to('come-passkey');
    const key = who.epoch ? await session.lookForKey().catch(() => 'locked') : 'none'; if (on) { if (key === 'locked') p.to('no-key'); else p.onLeave(); }
  })(); return () => { on = false; }; }, [link?.id, who?.account]);
  const come: Come = async (id, code) => { entering.current = true; try { await letIn(id, code); } catch (e) { entering.current = false; throw e; } if (location.hash) go(location.pathname, { replace: true }); p.to('come-passkey'); };
  if (who && !entering.current) return other ? <Page title="You’re already signed in" lead={`This device is signed in as ${who.name}, so there’s nothing to come back from. If the link was meant for someone else, they should open it on their own device.`} actions={<Button kind="go" wide href="/">Open Today</Button>} /> : <Page title="Come back in"><Waiting lines={2} /></Page>;
  if (link) return <ByLink key={`${link.id}.${link.code}`} of={link} come={come} back={() => p.to('recover')} />;
  if (emailed) return <ByEmail {...p} come={come} />;
  return <Page title="That link isn’t whole" lead="Open it again from the email, or copy all of it. If it’s been used or has run out, ask for another." actions={<><Button wide onClick={() => p.to('recover')}>Other ways back in</Button><Button wide href="/">Open InFlite</Button></>} />;
}
type Come = (id: string, code: string) => Promise<void>;
function ByLink({ of: { id, code }, come, back }: { of: { id: string; code: string }; come: Come; back: () => void }) {
  const doing = useDoing(), bad = doing.error, over = bad?.field === 'code', [when, wait] = useState(''), can = session.canPasskey(), enter = () => { void doing.run(() => come(id, code).catch((e: unknown) => { const f = failed(e); if (f.field === 'ready') wait(f.message); throw e; })); }, others = <Button wide disabled={!!doing.busy} onClick={back}>Other ways back in</Button>;
  if (over) return <Page title="That link’s been used or has run out" lead="Ask whoever sent it for another." actions={<>{others}<Button wide href="/contact">Get in touch</Button></>} />;
  if (when) return <Page title="Not quite yet" lead={when} actions={<><Button kind="go" wide disabled={cut() || !!doing.busy} onClick={enter}>{doing.busy ? 'Looking' : 'Try again'}</Button>{others}</>}><Stack><Text live>You can close this. When it’s time, open the link again. It works once.</Text><NeedsNet /><Trouble of={bad} but={['ready']} /></Stack></Page>;
  return <Page orb title="Come back in to InFlite?" lead="This link lets you into your account. Next you’ll make a passkey, so that you can always get in." actions={<><Button kind="go" wide disabled={!can || cut() || !!doing.busy} onClick={enter}>{doing.busy ? 'Letting you in' : 'Come in'}</Button>{others}</>}>
    <Stack><Text size={2}>If you didn’t ask for this, leave it, and tell whoever runs InFlite. If you were sent an email about it, that has a way to stop it.</Text>{!can && <NoPasskeys />}<NeedsNet /><Trouble of={bad} /></Stack></Page>;
}
/** The answer's the same whoever's address it is, so nothing here says any more than that. */
function ByEmail({ to, onStart, come = letIn }: Coming & { come?: Come }) {
  const [asked, set] = useState<Asked | null>(() => sent()), steps = useSub(), [began, begin] = useState(!!asked), [email, type] = useTyped('email'), [code, write] = useState(''), [again, count] = useState(0), [left, leave] = useState(false), doing = useDoing(), bad = doing.error, six = sixIn(code), good = wholeAddress(email), can = session.canPasskey(), others = <Button wide disabled={!!doing.busy} onClick={() => to('recover')}>Other ways back in</Button>;
  const ask = () => { leave(true); if (good && can) void doing.run(async () => { const { id, expires } = await call('signin.code', { body: { email: email.trim() } }); const a = { id, expires }; sent(a); write(''); count(again + 1); set(a); begin(false); steps.open('code'); onStart(); }); };
  const enter = () => { if (six && asked) void doing.run(async () => { await come(asked.id, six); to('come-passkey'); }, 'in'); };
  // (come back to from the code, the address is still there to be put right)
  if (!asked || !began && steps.sub !== 'code') return <Page title="What address did you use?" lead="If you have neither a passkey nor a recovery key, a code sent to your email address lets you back in." actions={<><Button kind="go" wide disabled={!good || !can || cut() || !!doing.busy} onClick={ask}>{doing.busy ? 'Sending it' : 'Send a code'}</Button>{others}</>}>
    <Stack><Field label="Your email address" type="email" value={email} onInput={type} onEnter={ask} onBlur={() => leave(true)} autoComplete="email" autoFocus maxLength={320} hint="The one that’s on your InFlite account." error={bad?.field === 'email' ? bad.message : addressSaid(email, left)} />{!can && <NoPasskeys />}<NeedsNet /><Trouble of={bad} but={['email']} /></Stack></Page>;
  return <Page title="Type the code" lead="If that address can be used to get in, a code’s on its way. It works for 15 minutes." actions={<><Button kind="go" wide disabled={!six || cut() || !!doing.busy} onClick={enter}>{doing.busy ? 'Getting you back in' : 'Go on'}</Button><Button wide disabled={!!doing.busy} onClick={() => { sent(null); doing.clear(); set(null); steps.shut(); }}>Ask for another</Button>{others}</>}>
    <Stack><Field key={again} label="Six-digit code" value={code} onInput={write} onEnter={enter} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={60} error={bad?.field === 'code' ? bad.message : undefined} /><NeedsNet /><Trouble of={bad} but={['code']} />
      <Text size={2} tone="mut">Nothing came? Look in spam, or use a passkey or a recovery key: a code only works if you have neither.</Text></Stack></Page>;
}

/* ---- stopped ---- */
/** From an email that may have gone to an address nobody ever proved, so nothing's said about whose account it is, or whether there was anything to stop. */
function StopOne() {
  const link = useLink(); return link ? <Stop key={`${link.id}.${link.code}`} of={link} /> : <Page title="That link isn’t whole" lead="Open it again from the email, or copy all of it." actions={<Button wide href="/">Open InFlite</Button>} />;
}
function Stop({ of: link }: { of: { id: string; code: string } }) {
  const doing = useDoing(), [done, set] = useState(false);
  if (done) return <Page title="Stopped" lead="Whoever it was can’t get any further with it." actions={<Button wide href="/">Open InFlite</Button>} />;
  return <Page title="Stop someone getting into this account?" lead="If you didn’t ask for this, stop it. If you did, leave this page." actions={<><Button kind="bad" wide disabled={cut() || !!doing.busy} onClick={() => { void doing.run(async () => { await call('signin.stop', { params: { id: link.id }, body: { stop: link.code } }); set(true); }); }}>{doing.busy ? 'Stopping it' : 'Stop it'}</Button><Button wide disabled={!!doing.busy} href="/">Leave it</Button></>}>
    <Stack>{cut() && <Text tone="mut" live>Stopping it needs a connection.</Text>}<Trouble of={doing.error} /></Stack></Page>;
}

/* ---- nothing opens their key ---- */
function NoKey({ to, onLeave }: Coming) {
  const [ways, know] = useState<Awaited<ReturnType<typeof session.otherWays>> | null>(null), [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), { sub: at, open, shut } = useSub(), [mine, set] = useState(false), [before, had] = useState(false), [ended, end] = useState(false), doing = useDoing();
  useEffect(() => { let on = true; fail(null); void Promise.all([session.otherWays(), cameBack(), me.peek()?.has.earlier ? session.earlierKey() : null]).then(([w, came, old]) => { if (on) { had(!!old?.open); set(!!came); know(w); } }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [tries]);
  const last = <Button wide disabled={!!doing.busy} onClick={onLeave}>Not now</Button>, title = 'Open your notes and messages';

  if (!ways) return bad ? <Page title={title} lead={bad.message} actions={<><Button kind="go" wide onClick={() => again(tries + 1)}>Try again</Button>{last}</>} /> : <Page title={title}><Waiting lines={2} /></Page>;
  // (back in with the recovery key they had before someone started again)
  if (before) return <Page title="You’re back in" lead="The recovery key you used is for the key you had before a new one was made." actions={ended ? undefined : last}><EarlierSteps onClose={onLeave} onDone={onLeave} onEnd={end} /></Page>;
  if (at === 'recovery') return <ByRecovery onBack={shut} onOpen={onLeave} />; if (at === 'start') return <StartAgain onBack={shut} onDone={() => to('back')} onLeave={onLeave} />;
  const passkey = () => void doing.run(async () => { if (!await session.openKey()) throw new CallFailed('cannot', 'That passkey can’t open them either.'); onLeave(); }), some = [ways.recovery, ways.trusted, ways.passkey].filter(Boolean).length;
  return <Page title={title} lead="Your sealed notes and old messages are locked with a key this device doesn’t have." actions={<>{mine && <Button kind={some ? 'plain' : 'go'} wide disabled={!!doing.busy} onClick={() => open('start')}>{['Start with a new key', 'I don’t have that', 'I have neither', 'I have none of these'][some]}</Button>}{last}</>}><Stack>
    {some > 0 && <Options>{ways.recovery && <Option title="Use a recovery key" detail="The line of letters and numbers you wrote down" onOpen={() => open('recovery')} />}{ways.trusted && <Option title="Ask someone you trust" detail="Read them two words, and they open it for you" onOpen={() => to('ask')} />}{ways.passkey && <Option title="Use another passkey" detail="One you had before, if it’s on this device or shared with it" disabled={!!doing.busy} onOpen={passkey} />}</Options>}
    {ways.passkey && <Elsewhere ways={{ ...ways, trusted: false }} />}<Text size={2} tone="mut">{`Everything else is here. ${some ? 'You can do this later, in Settings, under Ways back in.' : 'Nothing you have now can open them.'}`}</Text><Trouble of={doing.error} /></Stack></Page>;
}
function ByRecovery({ onBack, onOpen }: { onBack: () => void; onOpen: () => void }) {
  const [code, set] = useState(''), doing = useDoing(), open = () => { if (code.trim()) void doing.run(async () => { await session.openWith(code.trim()); onOpen(); }); };
  return <Page title="Your recovery key" lead="It’s seven groups of letters and numbers." actions={<><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={open}>{doing.busy ? 'Opening them' : 'Open them'}</Button><Button wide disabled={!!doing.busy} onClick={onBack}>Back</Button></>}><Field label="Recovery key" value={code} onInput={set} autoFocus {...keyBox} error={doing.error?.message} /></Page>;
}
/** The last resort. What's sealed stays where it is, and the key it's locked with is kept for a while, in case something turns up that opens it. */
function StartAgain({ onBack, onDone, onLeave }: { onBack: () => void; onDone: () => void; onLeave: () => void }) {
  const doing = useDoing(), bad = doing.error, { now, zone } = useNow(), [code, show] = useState(''), of = useRoute('access.list', {}, { keep: false }), held = askedHere(useCame(), of.data?.held), asked = held && Date.parse(held.from) > now ? held : undefined, early = bad?.field === 'ready';
  useHeld(!!code); const start = () => void doing.run(async () => { const { recovery } = await session.startAgain().catch(async (e: unknown) => { if (failed(e).field === 'ready') await setAsked(); throw e; }); await setCame(true); if (recovery) show(recovery); else onDone(); });
  if (code) return <Page title="Write this down" lead="This device’s passkey can sign you in, but it can’t open your sealed notes and messages anywhere else. This key can, so you need it before you go on."><WriteDown code={code} onDone={() => { void setUnwritten(); onDone(); }} /></Page>;
  if (early || asked) return <Page title="There’s a day’s wait" lead={early ? bad.message : `Someone else has used this account lately, so you can start with a new key ${fromSaid(asked!.from, zone, now)}.`} actions={<><Button kind="go" wide onClick={onLeave}>Open Today</Button><Button wide onClick={() => { doing.clear(); onBack(); }}>Back</Button></>}>
    <Stack><Text>If that was you, find that device: it can open everything.</Text><Text size={2} tone="mut">Everything that isn’t sealed is here meanwhile. When it’s time, go to Settings, then Ways back in.</Text></Stack></Page>;
  return <Page title="Start with a new key?" lead="Your sealed notes, old messages and what Ask remembers stay locked unless you find something that opens them." actions={<><Button kind="go" wide disabled={!!doing.busy || cut()} onClick={start}>{doing.busy ? 'Making your key' : 'Start with a new key'}</Button><Button wide disabled={!!doing.busy} onClick={onBack}>Back</Button></>}>
    <Stack><Text>{`We keep your earlier key for 30 days, so if your recovery key or an old device turns up by ${newKeyUntil(now, zone)}, you can use it. After that they’re locked for good.`}</Text><Text>Everything else is here.</Text>{cut() && <Text tone="mut" live>This needs a connection.</Text>}<Trouble of={bad} /></Stack></Page>;
}
