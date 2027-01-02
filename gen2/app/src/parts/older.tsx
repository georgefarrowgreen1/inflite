// "Your passkey is from InFlite's old address": the sheet that signs them in to the older InFlite once. The shell draws it when older.ts asks.
// It looks for their sign-in by itself on opening and each time they come back to this page, and never carries on as anybody else.
import type { ComponentType } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Field, Option, Options, Sheet, Stack, Steps, Text } from '@inflite/ui';
import { call, failed, load, me, online } from '../data.ts';
import { older } from '../older.ts';
import { NOBODY, NOT_LATELY, foundThere, olderSite, openThere, useBack, type There } from './coming-in.ts';
import { Trouble, useDoing } from './doing.tsx';
import { inApp } from './in-app.ts';
import { keyBox } from './key-box.ts';

/** `onDone`: they're here as the same person, so what asked can carry on. `onClose`: not now. */
export type OlderSheet = ComponentType<{ onDone: () => void; onClose: () => void }>;
const session = () => load(() => import('../session.ts'));

/** The phone's own sheet comes up as this is pressed, and not before. */
const Press = ({ making, onDone, onClose }: { making: boolean; onDone: () => void; onClose: () => void }) => <Sheet of="" title={making ? 'Make your passkey' : 'Use your passkey'} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="go" onClick={onDone}>{making ? 'Make my passkey' : 'Use my passkey'}</Button></>}><Text>{making ? 'Your device asks as you press this.' : 'This needs to know it’s you.'}</Text></Sheet>;

const Older: OlderSheet = ({ onDone, onClose }) => {
  // (who they are as it opens: a sign-in there is theirs or it isn't, whatever happens to this page meanwhile)
  const { who, none } = useRef({ who: me.peek(), none: older.peek()?.why === 'none' }).current, site = who?.has.older === 'here' ? olderSite(location.host, inApp(), true) : null, off = !online.value;
  const [view, set] = useState<'start' | 'device' | 'key'>('start'), [went, go] = useState(false), [looking, look] = useState(false), [said, tell] = useState(''), [ended, end] = useState(''), [code, type] = useState(''), doing = useDoing(), was = useRef<There | null>(null), on = useRef(false), told = useRef(false), still = useRef(true), body = useRef<HTMLDivElement>(null);
  useEffect(() => { still.current = true; return () => { still.current = false; }; }, []);
  /** Signed out, and why: nothing else can be done here from then on, whoever's in by now. */
  const out = (why: string) => { told.current = true; end(why); }, done = () => { if (me.peek()?.account === who?.account) onDone(); else onClose(); };
  /** `shown`: they're waiting for it, so it says that it's looking. `pressed`: and that there's nobody there. */
  const find = async (shown: boolean, pressed = false) => {
    if (!site || !who || told.current || on.current || doing.busy || !online.peek()) return; on.current = true; look(shown); if (shown) tell('');
    try {
      const l = await call('signin.gen1.look'), what = foundThere(l, was.current, who.name, Date.now()); was.current = l; if (!still.current) return;
      if (what !== 'carry') tell(what ?? (pressed ? NOBODY : '')); else { look(true); const r = await (await session()).carryOn(who.account, out); if (r.me.fresh) done(); else tell(NOT_LATELY); }
    } catch (e) { const f = failed(e); if (f.field === 'account') out(f.message); else if (shown || pressed) tell(f.message); } finally { on.current = false; look(false); }
  };
  useEffect(() => { void find(false); }, []); useBack(() => { if (view === 'start') void find(went); });
  // (signed out meanwhile, or somebody else is in: what asked was never theirs to ask. Told why, it stays until it's been read)
  const theirs = me.value?.account === who?.account; useEffect(() => { if (!theirs && !told.current) onClose(); }, [theirs]);
  // (the way that was pressed has made way for its own page, and the cursor goes on with it)
  useLayoutEffect(() => { const at = document.activeElement; if (!at || at === document.body || at.tagName === 'DIALOG') { const d = body.current?.closest('dialog'); (d?.querySelector<HTMLElement>('textarea') ?? d?.querySelector<HTMLElement>('footer button:last-child:not(:disabled)') ?? d?.querySelector<HTMLElement>('footer button'))?.focus(); } }, [view]);
  const there = () => { if (!site) return; openThere(site); go(true); tell(''); }, to = (v: typeof view) => { doing.clear(); set(v); }, back = <Button disabled={!!doing.busy} onClick={() => to('start')}>Back</Button>, waits = off || !!doing.busy;
  const offline = off && <Text tone="mut" live>This needs a connection.</Text>, show = () => void doing.run(async () => { await (await session()).showMe(); done(); }), use = () => { if (code.trim()) void doing.run(async () => { await (await session()).showWith(code); done(); }); };

  if (ended) return <Sheet of="" title="You’ve been signed out" onClose={onClose} footer={/* (not while it's still signing them out: that would sign them out again) */<Button kind="go" disabled={looking} onClick={onClose}>Sign in again</Button>}><Text>{ended}</Text></Sheet>;
  if (view === 'device') return <Sheet of="" title="Use another device" onClose={onClose} footer={<>{back}<Button kind="go" disabled={waits} onClick={show}>{doing.busy ? 'Waiting for your passkey' : 'Use my new passkey'}</Button></>}>
    <Stack><div ref={body}><Text>{none ? 'Make a passkey where you can, and use it here.' : 'Make a new passkey where your old one still works, and use it here.'}</Text></div>
      <Steps>{none ? [`Open ${location.host} in Safari or Chrome, on any device`, 'Carry on from the older InFlite there, then choose Make a passkey', 'Come back here and use it'] : [`Open ${location.host} on a phone or computer that lets you in`, 'Go to Settings, then Ways back in, and choose Replace', 'Come back here and use the new one']}</Steps>{offline}<Trouble of={doing.error} /></Stack></Sheet>;
  if (view === 'key') { const bad = doing.error, ours = !!bad && bad.field !== 'passkey' && bad.code !== 'offline'; return <Sheet of="" title="Your recovery key" onClose={onClose} footer={<>{back}<Button kind="go" disabled={waits || !code.trim()} onClick={use}>{doing.busy ? 'Checking it' : 'Use this key'}</Button></>}>
    <Stack><div ref={body}><Text>It’s seven groups of letters and numbers. You’ll make a new passkey for this device next.</Text></div><Field label="Recovery key" value={code} onInput={type} {...keyBox} error={ours ? bad.message : undefined} />{offline}{!ours && <Trouble of={bad} />}</Stack></Sheet>; }
  return <Sheet of="" title={none ? 'You need a passkey for this' : 'Your passkey is from InFlite’s old address'} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button>{site && <Button kind="go" disabled={off || looking} onClick={went ? () => { void find(true, true); } : there}>{looking ? 'Looking for your sign-in' : went ? 'I’ve signed in' : 'Sign in to the older InFlite'}</Button>}</>}>
    <Stack><div ref={body}><Text>{`${none ? 'You haven’t made one here yet.' : 'This browser can’t use it here.'} ${site ? 'Sign in to the older InFlite once, and you’ll carry on from where you were.' : 'Show it’s you another way, and you’ll carry on from where you were.'}`}</Text></div>
      {said && !looking && <Banner>{said}</Banner>}{offline}
      <Options>{site && went && <Option title="Open the older InFlite again" disabled={off} onOpen={there} />}<Option title="Use another device" detail={none ? 'Make a passkey there' : 'One where your passkey still works'} disabled={off} onOpen={() => to('device')} />{who?.has.recovery && <Option title="Use your recovery key" detail="The line of letters and numbers you wrote down" disabled={off} onOpen={() => to('key')} />}</Options></Stack></Sheet>;
};
/** One over the other, when it's the first that asked: it's still there underneath, on the step they were on. If that's settled some other way, the press isn't wanted. */
const Which: OlderSheet | null = () => {
  const ask = older.value, press = ask?.why === 'press' ? ask : null, under = press ? press.over : ask; if (!ask) return null;
  return <>{under && <Older key="older" onDone={() => { press?.no(); under.done(); }} onClose={() => { press?.no(); under.no(); }} />}{press && <Press key="press" making={!!press.making} onDone={press.done} onClose={press.no} />}</>;
};
export default Which;
