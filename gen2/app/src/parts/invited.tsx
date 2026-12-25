// An invitation, from the link to being in: for someone new, someone who's here already, and someone from the older InFlite.
// It's kept until it's used (coming-in.ts), so that signing in, or as somebody else, comes back to it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, CopyBox, Field, Option, Options, Sheet, Stack, Text, Waiting } from '@inflite/ui';
import { CallFailed, call, failed, me, online, refresh, type Me } from '../data.ts';
import { go } from '../router.ts';
import * as session from '../session.ts';
import { cameInto, forThem, forgetInvite, joinSaid, keepInvite, keptInvite, useBack, type There } from './coming-in.ts';
import { Trouble, useDoing } from './doing.tsx';
import { inviteCode, inviteSaid, left, lostBy, lostTitle, type Invite } from './getting-in.ts';
import type { Lost } from './half.ts';
import { useInHand } from './in-hand.ts';
import { useNow } from './now.ts';
import { Page } from './page.tsx';
import { leaveCode, useCodeHere, useSub, useTyped } from './steps.ts';

/** Where they've come in to: what its last button is called, and what's said once they're there. */
export interface Landing { to: string; name: string; said: string }
interface To {
  /** someone new, with their first passkey */ joined(recovery?: string): void;
  /** someone who was in already */ landed(at: Landing): void;
  /** someone who's just carried on from the older InFlite. `at`: null when there was only an account in it, and now they have one */ carried(r: Awaited<ReturnType<typeof session.carryOn>>, at: Landing | null): void;
}
const NOTHING = 'You already have everything this invitation gives', PATIENCE = 2500, day = () => { forgetInvite(); go('/', { replace: true }); };

export function Invited({ joined, landed, carried }: To) {
  const [link, type] = useState(''), [code, set] = useState(() => inviteCode(location.hash) ?? keptInvite()), [found, show] = useState<Invite | null>(null), [bad, fail] = useState<CallFailed | null>(null), [there, saw] = useState<There | null>(null), [shut, close] = useState(''), [other, leave] = useState(false), [tries, again] = useState(0), doing = useDoing(), { now } = useNow(), can = session.canPasskey(), on = online.value;
  // (carrying on makes them somebody who's in, a moment before the invitation's used: the page stays as it was until it's all done)
  const held = useRef<Me | null>(null); if (!doing.busy) held.current = me.value; const who = held.current;
  const [named, name] = useTyped('you'), steps = useSub(), naming = steps.sub === 'name', wrong = doing.error, /* (they came with a link, and there's no invitation in it) */ [poor] = useState(() => !inviteCode(location.hash) && (location.hash.length > 1 || location.pathname.startsWith('/join/')));
  useEffect(() => { if (code) keepInvite(code); }, [code]); useCodeHere(code, steps.sub); /* (an account that's being made is made whether or not they wait, and only this page can then open it) */ useInHand(!!doing.busy);
  // (another link opened over this one changes only what's after the #)
  useEffect(() => { const next = () => { const c = inviteCode(location.hash); if (c) { set(c); again((n) => n + 1); show(null); fail(null); steps.shut(); close(''); doing.clear(); } }; addEventListener('hashchange', next); return () => removeEventListener('hashchange', next); }, []);
  useEffect(() => { if (!code) return; let here = true; fail(null); call('invite.look', { params: { code } }).then((r) => { if (here) show(r); }, (e) => { if (!here) return; const f = failed(e); fail(f); if (f.code === 'not_found') forgetInvite(); }); return () => { here = false; }; }, [code, tries]);
  // (used by somebody else, taken back or run out since it was opened)
  useEffect(() => { if (wrong?.code === 'not_found') { forgetInvite(); show(null); steps.shut(); fail(wrong); doing.clear(); } }, [wrong]);
  useEffect(() => { if (on && bad && bad.code !== 'not_found') again(tries + 1); }, [on]);
  // (whether they're signed in to the older InFlite decides which buttons come first, so it's waited for, but not for long. After that the page stays as it is, whatever a later look can't find out)
  const out = !who, notThem = useRef(''), looks = useRef(0), look = () => { const n = ++looks.current; void Promise.race([call('signin.gen1.look').catch(() => null), new Promise<null>((ok) => { setTimeout(ok, PATIENCE, null); })]).then((l) => { if (n === looks.current) saw((had) => l ?? had ?? { name: null, known: false, same: false, at: null }); }); };
  useEffect(() => { if (out) look(); return () => { looks.current++; }; }, [out]); useBack(() => { if (out && !doing.busy && !naming) look(); });
  // (what was said to whoever's signed out since wasn't said to them)
  useEffect(() => { if (out) doing.clear(); }, [out]);
  useEffect(() => { if (naming) document.querySelector<HTMLElement>('#main input')?.focus(); }, [naming]);

  const mine = <Button wide href="/signin">I already use InFlite</Button>;
  if (!code) { const next = inviteCode(link), open = () => { if (next) set(next); }; return <Page title="Open your invitation" lead={poor ? 'That link isn’t right, so there’s no invitation to open. Copy the whole of the one you were sent and paste it here, or ask whoever sent it for another.' : 'InFlite is joined by invitation. Paste the link you were sent.'} actions={<><Button kind="go" wide disabled={!next} onClick={open}>Continue</Button>{who ? <Button wide onClick={day}>Open Today</Button> : mine}</>}><Field label="Invitation link" type="url" value={link} onInput={type} onEnter={open} autoComplete="off" autoFocus error={link.trim().length > 7 && !next ? 'That doesn’t look like an invitation. Copy the whole link.' : undefined} /></Page>; }
  if (shut) return <Page title={`You couldn’t be added to ${shut}`} lead={`The invitation has been used, but ${shut} isn’t open to you. Ask ${found?.from ?? 'whoever invited you'} to add you to it.`} actions={<Button kind="go" wide onClick={day}>Open Today</Button>} />;
  if (bad && !found) return bad.code === 'not_found' ? <Page title="This invitation can’t be used" lead={bad.message} actions={<>{who ? <Button kind="go" wide onClick={day}>Open Today</Button> : mine}<Button wide onClick={() => { set(null); fail(null); }}>Paste another link</Button></>} />
    : <Page title="Your invitation couldn’t be opened" lead={bad.code === 'offline' ? 'Opening an invitation needs a connection. It opens by itself once there’s one.' : bad.message} actions={<Button kind="go" wide onClick={() => again(tries + 1)}>Try again</Button>} />;
  if (!found || out && !there) return <Page title="Opening your invitation"><Waiting lines={2} label="Opening your invitation" /></Page>;

  /** Uses it, for whoever's in now. Null: it couldn't let them in, which is said on a page of its own. */
  const accept = async (): Promise<Landing | null> => {
    const { spaces: before } = await call('spaces.list'), r = await call('invite.accept', { body: { code } }), after = r.space && await call('spaces.list').then((x) => x.spaces, () => null); forgetInvite(); leaveCode(); void refresh((n) => n === 'spaces.list' || n === 'me.get');
    if (!r.space) return { to: '/', name: 'Today', said: r.already ? NOTHING : 'You have all of InFlite now' };
    const at = cameInto(r.space, before, after || null); if (!at) close(r.space.name); return at && { ...at, name: at.to === '/' ? 'Today' : r.space.name };
  };
  const last = <Text size={2} tone="mut">{`The invitation lasts another ${left(found.expires, now)}.`}</Text>, title = `${found.from} invited you to ${found.space?.name ?? 'InFlite'}`;

  if (who) {
    const gives = forThem(found, who.role), use = () => void doing.run(async () => { const at = await accept(); if (at) landed(at); }), swap = <Button kind="plain" wide disabled={!!doing.busy} onClick={() => { notThem.current = who.name; leave(true); }}>I’m someone else</Button>;
    const theLink = <CopyBox label="The invitation" value={`${location.origin}/join#${code}`} />, own = wrong?.field === 'yours';
    return <>{own ? <Page title="This is your own invitation" lead="Give this link to the person it’s for." actions={<><Button kind="go" wide onClick={day}>Open Today</Button>{swap}</>}><Stack>{theLink}{last}</Stack></Page>
      : gives ? <Page orb title={title} lead={`You’re signed in as ${who.name}.`} actions={<><Button kind="go" wide disabled={!!doing.busy || !on} onClick={use}>{doing.busy ? 'Joining' : `Join as ${who.name}`}</Button>{swap}<Button kind="plain" wide disabled={!!doing.busy} onClick={day}>Not now</Button></>}><Stack><Text>{joinSaid(found)}</Text>{last}{!on && <Text tone="mut" live>This needs a connection.</Text>}<Trouble of={wrong} /></Stack></Page>
      : <Page title={NOTHING} lead="You can pass it on to someone else." actions={<><Button kind="go" wide onClick={day}>Open Today</Button>{swap}</>}><Stack>{theLink}{last}</Stack></Page>}
      {other && <SomeoneElse name={who.name} onClose={() => leave(false)} />}</>;
  }

  if (naming) { const join = () => { if (named.trim()) void doing.run(async () => { const r = await session.join({ invite: code, name: named.trim() }); forgetInvite(); joined(r.recovery); }); };
    return <Page title="What should people call you?" actions={<><Button kind="go" wide disabled={!named.trim() || !!doing.busy} onClick={join}>{doing.busy ? 'Creating your account' : 'Create account'}</Button><Button kind="plain" wide disabled={!!doing.busy} onClick={() => { steps.shut(); doing.clear(); }}>Back</Button></>}>
      <Field label="Your name" hideLabel value={named} onInput={name} autoComplete="name" maxLength={80} onEnter={join} error={wrong?.field === 'name' ? wrong.message : undefined} /><Text>Face ID, Touch ID or your device PIN signs you in. There’s no password to make.</Text><Trouble of={wrong} but={['name']} /><Text size={2} tone="mut">Already have InFlite? Sign in, and this invitation still works.</Text></Page>; }

  const fresh = () => { doing.clear(); steps.open('name'); }, no = !can && <><Banner tone="bad">This browser can’t make passkeys. Open your invitation in Safari, Chrome, Edge or Firefox.</Banner><CopyBox label="Your invitation" value={`${location.origin}/join#${code}`} /></>;
  // (somebody with a passkey for here signs in with it, and the invitation's there when they have)
  if (there?.name && !there.passkey && there.name !== notThem.current) {
    const carry = () => void doing.run(async () => {
      // (looked at again, as it may be somebody else by now, and nobody's carried on as whoever isn't named on the button)
      const l = await call('signin.gen1.look'); if (l.name !== there.name) { saw(l); throw new CallFailed('cannot', l.name ? `The older InFlite is signed in as ${l.name} in this browser now.` : 'You’re not signed in to the older InFlite in this browser any more.'); }
      const r = await session.carryOn(), may = forThem(found, r.me.role); if (may) { const at = await accept(); if (at) carried(r, at); return; }
      forgetInvite(); carried(r, r.first ? null : { to: '/', name: 'Today', said: NOTHING });
    });
    return <Page orb title={title} lead="You already have an InFlite account, and everything in it comes with you." actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={carry}>{doing.busy ? 'Bringing your account' : `Carry on as ${there.name}`}</Button>{can && <Button wide disabled={!!doing.busy} onClick={fresh}>I’m new here</Button>}<Button kind="plain" wide href="/signin">Sign in another way</Button></>}><Stack>{found.space && <Text>{inviteSaid({ ...found, role: 'member' })}</Text>}{no}{last}<Trouble of={wrong} /></Stack></Page>;
  }
  return <Page orb title={`${found.from} invited you to InFlite`} lead={inviteSaid(found)}><Stack>{no}<Options>{can && <Option title="I’m new here" detail="Make an account with a passkey" onOpen={fresh} />}<Option title="I already use InFlite" detail="Including the older InFlite" href="/signin" /></Options><Trouble of={wrong} />{last}</Stack></Page>;
}

/** Signing out here to use it as somebody else. The invitation stays. */
function SomeoneElse({ name, onClose }: { name: string; onClose: () => void }) {
  const doing = useDoing(), [lost, set] = useState<Lost | null>(null);
  const out = () => void doing.run(async () => { const n = await session.leave(!!lost); if (n) set(n); else onClose(); });
  return <Sheet title={lost ? lostTitle(lost) : `Sign out ${name}?`} onClose={onClose} footer={<><Button disabled={!!doing.busy} onClick={onClose}>Stay signed in</Button><Button kind={lost ? 'bad' : 'go'} disabled={!!doing.busy} onClick={out}>{doing.busy ? 'Signing out' : lost ? 'Sign out anyway' : 'Sign out'}</Button></>}>
    <Stack><Text>{lost ? lostBy(lost) : `${name} is signed out on this device, and what InFlite keeps here is wiped. This invitation stays open, so you can sign in or join as yourself.`}</Text><Trouble of={doing.error} /></Stack></Sheet>;
}
