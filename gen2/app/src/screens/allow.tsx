// Letting something in: another device of yours that's showing a code, or an outside app. Shown on its own, with nothing
// round it, and nothing happens until it's answered.
import { useEffect, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Asker, Button, CannotSee, Checked, Heed, Loud, Stack, Text, Waiting } from '@inflite/ui';
import { call, confirmThen, failed, me, useRoute, type CallFailed } from '../data.ts';
import type { ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { useNow } from '../parts/now.ts';
import { Page } from '../parts/page.tsx';
import { ReachLines, useShared } from '../parts/reach.tsx';
import { enough, said, start } from '../parts/reach-said.ts';
import { NeedsConnection } from '../parts/state.tsx';
import * as session from '../session.ts';

export default function Allow({ params }: ScreenProps) { return params.qr ? <Device key={params.qr} id={params.qr} /> : <App />; }
const done = <Button kind="go" wide href="/">Open Today</Button>;

/* ---- a device of yours ---- */
function Device({ id }: { id: string }) {
  // (the part after the # has never been sent anywhere: it's what shows that the code came from the device itself)
  const [secret] = useState(() => location.hash.slice(1)), [found, set] = useState<Awaited<ReturnType<typeof session.lookQr>> | null>(null), [bad, fail] = useState<CallFailed | null>(null), [answer, say] = useState<string | null>(null), [open, opens] = useState(true), doing = useDoing();
  useEffect(() => { session.lookQr(id, secret).then(set, (e) => fail(failed(e))); void session.lookForKey().then((k) => opens(k === 'open'), () => {}); }, []);
  const yes = () => void doing.run(async () => { if (session.keyState.peek() === 'locked') opens(await session.openKey().catch(() => false)); say(await session.answerQr(id, secret)); });
  // (not answering is a no as well: the code runs out by itself, so nobody's asked for a passkey to refuse)
  const no = () => { say('no'); void call('signin.qr.answer', { params: { id }, body: { yes: false } }).catch(() => {}); };
  const over = bad ?? (doing.error?.code === 'not_found' ? doing.error : null);
  if (answer === 'no') return <Page title="It hasn’t been let in" lead="If you didn’t start this, someone may have shown you their code. They can’t get in with it." actions={<>{done}<Button wide href="/settings/access">See what can get in</Button></>} />;
  if (answer) return <Page title="Type this on the other screen" lead="It works for three minutes, and only on the device you just let in." actions={<><Button kind="go" wide href="/">Done</Button><Button wide onClick={no}>Don’t let it in</Button></>}><Stack><Loud label="Your code">{`${answer.slice(0, 3)} ${answer.slice(3)}`}</Loud><Heed>Type it yourself, and don’t tell it to anyone. Nobody from InFlite will ever ask for it.</Heed><Text size={2}>{open ? 'It’ll have your notes and messages too.' : 'Your sealed notes and messages stay locked there until you use your passkey or recovery key.'}</Text></Stack></Page>;
  if (over) return <Page title="That device wasn’t signed in" lead={over.message} actions={done} />;
  if (!found) return <Page title="Looking at that code"><Waiting lines={2} label="Looking at that code" /></Page>;
  // (a phone on its own signal can seem a town or two away, so it's said rather than refused)
  const { where, here } = found, apart = !!where && !!here && where !== here;
  return <Page title={`Sign in ${found.device}?`} lead={`Only if it’s yours and it’s in front of you.${where && !apart ? ` It’s near ${where}.` : ''}`} actions={<><Button kind="go" wide disabled={!!doing.busy} onClick={yes}>{doing.busy ? 'Letting it in' : 'Let it in'}</Button><Button wide disabled={!!doing.busy} onClick={no}>Don’t let it in</Button></>}><Stack>{apart && <Heed>{`It seems to be near ${where}, and you’re near ${here}. If somebody sent you this, don’t let it in.`}</Heed>}<Text size={2}>{`It’ll be able to do everything you can, as ${me.value?.name ?? 'you'}, until you sign it out.`}</Text><Trouble of={doing.error} /><NeedsConnection /></Stack></Page>;
}

/* ---- an outside app ---- */
function App() {
  const [request] = useState(() => location.search.slice(1)), ask = useRoute('app.ask', request ? { query: { request } } : null, { keep: false, fresh: 600e3 }), a = ask.data, [no, refuse] = useState(false);
  if (!request) return <Page title="Nothing’s asking" lead="Start from the app you want to connect. It opens this page itself." actions={<Button kind="go" wide href="/settings/assistants">See how to connect one</Button>} />;
  if (no) return <Page title="Nothing was connected" lead={`${a?.name ?? 'The app'} can’t see or change anything. You can close this.`} actions={done} />;
  if (!a) return ask.error && !ask.waiting ? <Page title="That app can’t be connected" lead={ask.error.message} actions={ask.error.code === 'cannot' ? done : <Button kind="go" wide onClick={() => { void ask.refresh(); }}>Try again</Button>} /> : <Page title="Seeing what it wants"><Waiting lines={3} label="Seeing what it wants" /></Page>;
  return <LetIn of={a} request={request} onNo={() => refuse(true)} />;
}
/** What it would see and do, as it starts out, and each of them to be changed before it's let in. */
function LetIn({ of: a, request, onNo }: { of: AnswerOf<'app.ask'>; request: string; onNo: () => void }) {
  // (how long is counted from when it's let in, however long this page has been open)
  const [opened] = useState(Date.now), { zone } = useNow(), spaces = useShared(), [r, set] = useState(() => start(a.scopes, !!a.known, opened)), doing = useDoing(), host = a.local ? 'the app on this computer' : a.to, title = `Let ${a.name} in?`, from = a.site && new URL(a.site).hostname, some = enough(r, a.scopes);
  const yes = () => void doing.run(async () => { const { scopes, spaces, acts } = r, until = () => r.until && new Date(Date.parse(r.until) + Date.now() - opened).toISOString(); location.assign((await confirmThen(() => call('app.allow', { body: { request, yes: true, scopes, spaces, acts, until: until() } }))).url); await new Promise(() => {}); });
  // (told if it can be without asking for a passkey. Saying nothing is a no as well)
  const never = () => { void call('app.allow', { body: { request, yes: false, scopes: [] } }).then(({ url }) => location.assign(url), onNo); };
  return <Page title={title} hello={<Asker name={a.name} known={!!a.known} title={title} />} lead={`It’ll use your InFlite as you, ${me.value?.name ?? 'the person signed in'}.`} links={host && <Text size={2} tone="mut">{`Then you go back to ${host}.`}</Text>}
    actions={<><Button kind="go" wide disabled={!some || !!doing.busy} onClick={yes}>{doing.busy ? 'Letting it in' : 'Let it in'}</Button><Button wide disabled={!!doing.busy} onClick={never}>Don’t</Button></>}>
    {/* (where it's sent back to says who'd get in, and nothing of who began it: someone else may have sent them here, so that's said of every one) */}
    {a.known ? <Checked>{`Checked: this is from ${from ?? a.to}. Go on only if you’ve just started this yourself.`}</Checked> : <Heed>{`InFlite can’t check who made this. “${a.name}” is only what it calls itself, so go on only if you’ve just started this yourself.${from && from !== a.to ? ` Its address is ${from}.` : ''}`}</Heed>}
    <ReachLines of={r} asked={a.scopes} known={!!a.known} spaces={spaces} now={opened} zone={zone} onChange={set} />
    <CannotSee off={said(r, spaces.spaces, { now: opened, zone }).off}>{some ? 'You can change any of this later.' : 'Choose at least one thing it can see.'}</CannotSee><Trouble of={doing.error} /><NeedsConnection /></Page>;
}
