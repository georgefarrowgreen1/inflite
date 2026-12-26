// Letting something in: another device of yours that's showing a code, or an outside app. Shown on its own, with nothing
// round it, and nothing happens until it's answered.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Facts, Label, Numbers, Rows, Stack, Text, Waiting } from '@inflite/ui';
import { call, confirmThen, failed, me, useRoute, type CallFailed } from '../data.ts';
import { scopeWords } from '@inflite/client/scopes.ts';
import type { ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { Page } from '../parts/page.tsx';
import { TickRow } from '../parts/pick.tsx';
import { NeedsConnection } from '../parts/state.tsx';
import * as session from '../session.ts';

export default function Allow({ params }: ScreenProps) { return params.qr ? <Device key={params.qr} id={params.qr} /> : <App />; }
const done = <Button kind="go" wide href="/">Open Today</Button>;

/* ---- a device of yours ---- */
function Device({ id }: { id: string }) {
  // (the part after the # has never been sent anywhere: it's what shows that the code came from the device itself)
  const [secret] = useState(() => location.hash.slice(1)), [found, set] = useState<Awaited<ReturnType<typeof session.lookQr>> | null>(null), [bad, fail] = useState<CallFailed | null>(null), [answer, say] = useState<'yes' | 'no' | null>(null), [open, opens] = useState(true), doing = useDoing();
  useEffect(() => { session.lookQr(id, secret).then(set, (e) => fail(failed(e))); void session.lookForKey().then((k) => opens(k === 'open'), () => {}); }, []);
  const pick = (n: string) => void doing.run(async () => { if (session.keyState.peek() === 'locked') opens(await session.openKey().catch(() => false)); await session.answerQr(id, secret, n); say('yes'); });
  // (not answering is a no as well: the code runs out by itself, so nobody's asked for a passkey to refuse)
  const no = () => { say('no'); void call('signin.qr.answer', { params: { id }, body: { yes: false } }).catch(() => {}); };
  const over = bad ?? (doing.error?.field === 'number' || doing.error?.code === 'not_found' ? doing.error : null);
  if (answer === 'no') return <Page title="It hasn’t been let in" lead="If you didn’t start this, someone may have shown you their code. They can’t get in with it." actions={<>{done}<Button wide href="/settings/access">See what can get in</Button></>} />;
  if (answer === 'yes') return <Page title={`${found?.device ?? 'It'} is signed in`} lead={open ? 'It has your notes and messages too. You can close this.' : 'Its sealed notes and messages are locked until you use your passkey or recovery key there.'} actions={done} />;
  if (over) return <Page title="That device wasn’t signed in" lead={over.message} actions={done} />;
  if (!found) return <Page title="Looking at that code"><Waiting lines={2} label="Looking at that code" /></Page>;
  return <Page title={`Sign in ${found.device}?`} lead={`Only if it’s yours and it’s in front of you.${found.where ? ` It’s near ${found.where}.` : ''}`} actions={<Button wide onClick={no}>Don’t let it in</Button>}><Stack><Text strong>Choose the number it’s showing.</Text><Numbers label="The number on the other screen" numbers={found.numbers} disabled={!!doing.busy} onPick={pick} /><Text size={2}>{`It’ll be able to do everything you can, as ${me.value?.name ?? 'you'}, until you sign it out.`}</Text><Trouble of={doing.error} /><NeedsConnection /></Stack></Page>;
}

/* ---- an outside app ---- */
function App() {
  const [request] = useState(() => location.search.slice(1)), ask = useRoute('app.ask', request ? { query: { request } } : null, { keep: false, fresh: 600e3 }), a = ask.data, [off, set] = useState<string[]>([]), [no, refuse] = useState(false), doing = useDoing();
  if (!request) return <Page title="Nothing’s asking" lead="Start from the app you want to connect. It opens this page itself." actions={<Button kind="go" wide href="/settings/tools">See how to connect one</Button>} />;
  if (no) return <Page title="Nothing was connected" lead={`${a?.name ?? 'The app'} can’t see or change anything. You can close this.`} actions={done} />;
  if (!a) return ask.error && !ask.waiting ? <Page title="That app can’t be connected" lead={ask.error.message} actions={ask.error.code === 'cannot' ? done : <Button kind="go" wide onClick={() => { void ask.refresh(); }}>Try again</Button>} /> : <Page title="Seeing what it wants"><Waiting lines={3} label="Seeing what it wants" /></Page>;
  const may = a.scopes.filter((s) => !off.includes(s)), sends = may.includes('mail:send');
  const yes = () => void doing.run(async () => { location.assign((await confirmThen(() => call('app.allow', { body: { request, yes: true, scopes: may } }))).url); await new Promise(() => {}); });
  // (told if it can be without asking for a passkey. Saying nothing is a no as well)
  const never = () => { void call('app.allow', { body: { request, yes: false, scopes: [] } }).then(({ url }) => location.assign(url), () => refuse(true)); };
  return <Page title={`Let ${a.name} in?`} lead={`It’ll use your InFlite as you, ${me.value?.name ?? 'the person signed in'}, until you end it.`} actions={<><Button kind="go" wide disabled={!may.length || !!doing.busy} onClick={yes}>{doing.busy ? 'Letting it in' : 'Let it in'}</Button><Button wide disabled={!!doing.busy} onClick={never}>Don’t</Button></>}>
    {!a.known && <Banner>{`InFlite can’t check who made this app. “${a.name}” is only what it calls itself, so go on only if you’ve just started this yourself.`}</Banner>}
    <Facts items={[...(a.site ? [['From', new URL(a.site).hostname] as [string, string]] : []), ...(a.to ? [['Sends you back to', a.local ? 'An app on this computer' : a.to] as [string, string]] : [])]} />
    <div><Label>It wants to</Label><Rows>{a.scopes.map((s) => <TickRow key={s} label={scopeWords[s]} on={!off.includes(s)} onChange={(on) => set(on ? off.filter((x) => x !== s) : [...off, s])} />)}</Rows></div>
    {!may.length && <Text size={2}>Choose at least one thing it may do.</Text>}{sends && <Text size={2}>It could send mail without asking you first. Untick that unless you need it.</Text>}<Trouble of={doing.error} /><NeedsConnection /></Page>;
}
