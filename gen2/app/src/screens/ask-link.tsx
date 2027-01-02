// Opening a link that someone sent so that you can chat, at /people/ask#code. The code is read from location.hash, and goes to InFlite only in what's
// asked with it: never in an address, a title or a report. Nothing's agreed to until they press, and the address stays as it is until then, so that
// signing in, opening the key or getting a connection back all go on from here by themselves.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Button, Detail, Empty, Line, Stack, Text, Waiting, say } from '@inflite/ui';
import { friends, live, standing } from '../chat.ts';
import { home } from '../chat/home.ts';
import { failed, online, type CallFailed } from '../data.ts';
import { firstOf, shareIt, theirs } from '../parts/chats-here.tsx';
import { ChatsAway } from '../parts/chats.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { chatHref } from '../parts/talk.ts';
import { go } from '../router.ts';

type From = { account: string; name: string; own: boolean; chat?: string };
const codeNow = () => /^[\w-]{20,80}$/.exec(location.hash.slice(1))?.[0] ?? '';
const Out = () => <Button href="/people">Go to People</Button>, OUT: Asking['acts'][number] = { id: 'out', label: 'Go to People', does: () => go('/people') };
/** How it stands, for the iPhone app's own page for it (../native/ask-link.tsx). The code's never in it. */
export interface Asking { title: string; text?: string; /** whoever sent it */ who?: { id: string; name: string }; acts: { id: string; label: string; go?: true; off?: boolean; does: () => void }[]; wrong?: string }
export const asking = signal<Asking | null>(null);
/** What's on the page is also said to the app, for as long as it's so. */
function Told({ of, children }: { of: Asking; children: ComponentChildren }) { useEffect(() => { asking.value = of; }, [of.title, of.text, of.wrong, of.acts.map((a) => a.label + a.off).join()]); useEffect(() => () => { asking.value = null; }, []); return <>{children}</>; }
const Says = ({ title, text, acts = [], children }: { title: string; text: string; acts?: Asking['acts']; children?: ComponentChildren }) => <Told key={title} of={{ title, text, acts }}><Empty title={title} action={children}>{text}</Empty></Told>;
export default function AskLink() {
  const [code, set] = useState(codeNow); useEffect(() => { const f = () => set(codeNow()); addEventListener('hashchange', f); addEventListener('popstate', f); return () => { removeEventListener('hashchange', f); removeEventListener('popstate', f); }; }, []);
  // (they've said yes, and the connection went before they heard: the link's used up, but the chat's there, and it's what they wanted)
  const [yes, said] = useState<{ code: string; account: string } | null>(null), went = useRef(''), chat = yes?.code === code ? friends.value.find((f) => f.account === yes.account)?.id : undefined, opens = (id: string) => { if (went.current === code) return; went.current = code; go(chatHref(id), { replace: true }); };
  useEffect(() => { if (chat) opens(chat); }, [chat]);
  if (!code) return <Says title="This link isn’t whole" text="Ask for it again." acts={[OUT]}><Out /></Says>;
  if (home.value === 'gen1') return <Says title="This link can’t be opened just yet" text="Chats are being moved to this InFlite. Keep the link, and open it again later." acts={[OUT]}><Out /></Says>;
  if (!online.value) return <Says title="You’re offline" text="This needs a connection. It goes on by itself once there’s one." />;
  if (!live.value) return home.value === null || standing.value === 'opening' ? <Looking /> : <ChatsAway whole tell={(x) => { asking.value = x && { title: x.title, text: x.text, acts: x.act ? [{ id: 'away', go: true, ...x.act }] : [] }; }} />;
  return <Opened key={code} code={code} opens={opens} onYes={(account) => said({ code, account })} />;
}
const Looking = () => <Waiting lines={3} label="Looking at your link" />;
function Opened({ code, opens, onYes }: { code: string; opens: (chat: string) => void; onYes: (account: string) => void }) {
  const [from, set] = useState<From | null>(null), [error, fail] = useState<CallFailed | null>(null), [turn, again] = useState(0), [taken, take] = useState(false), doing = useDoing();
  useEffect(() => {
    let here = true; fail(null); void theirs().then((c) => c.linkFrom(code)).then((x) => { if (!here) return; if (x.chat && !x.own) opens(x.chat); else set(x); }, (e) => { if (here) fail(failed(e)); }); return () => { here = false; };
  }, [turn]);
  if (error) return error.code === 'not_found' ? <Says title="This link can’t be used" text={error.message} acts={[OUT]}><Out /></Says> : <Says title="This link couldn’t be opened" text={error.message} acts={[{ id: 'again', label: 'Try again', does: () => again(turn + 1) }]}><Button onClick={() => again(turn + 1)}>Try again</Button></Says>;
  if (!from) return <Looking />;
  // (sent from where it's open: the address is the link)
  if (from.own) return <Says title="This is your own link" text="Send it to a friend. Whoever opens it can chat with you straight away." acts={[{ id: 'share', label: 'Share it', go: true, does: () => { void share(); } }, OUT]}><Line gap={2}><Button kind="go" glyph="share" onClick={() => { void share(); }}>Share it</Button><Out /></Line></Says>;
  const first = firstOf(from.name), yes = async () => { onYes(from.account); const r = await doing.run(async () => (await theirs()).takeLink(code)); if (r.ok) { take(true); opens(r.got); } };
  // (their photo's for those who chat with them, so until then it's a letter)
  const title = `${from.name} would like to chat with you.`, text = `Only you and ${first} can read what you say to each other. ${first} hears nothing if you leave it.`, off = !!doing.busy || taken, leave = () => go('/people', { replace: true });
  return <Told of={{ title, text, who: { id: from.account, name: from.name }, acts: [{ id: 'yes', label: off ? 'Opening your chat' : `Chat with ${first}`, go: true, off, does: () => { void yes(); } }, { id: 'no', label: 'Not now', off, does: leave }], ...(doing.error ? { wrong: failed(doing.error).message } : {}) }}><Detail title={<Line gap={3}><Avatar size="large" id={from.account} name={from.name} /><span>{title}</span></Line>} main={<><Button kind="go" disabled={off} onClick={() => { void yes(); }}>{off ? 'Opening your chat' : `Chat with ${first}`}</Button><Button disabled={off} onClick={leave}>Not now</Button></>}>
    <Stack gap={3}><Text tone="mut">{text}</Text><Trouble of={doing.error} /></Stack></Detail></Told>;
}
async function share() {
  if (typeof navigator.share === 'function') return void shareIt(location.href).catch(() => {});
  try { await navigator.clipboard.writeText(location.href); say('Copied. Send it to one friend.'); } catch { say('Copy it from the address bar.'); }
}
