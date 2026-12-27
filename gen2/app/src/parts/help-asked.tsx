// Being let back in by someone who's trusted, seen from the other two sides: the person helping, and the account it's about.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Field, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, confirmThen, load, refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { useNow } from './now.ts';
import { heldSaid, type Held } from './getting-in.ts';
import { whenSaid } from './said.ts';
import { dateName, dayAt, sameName } from './words.ts';
import { useAccounts } from './ways-back.tsx';

/** "from 14:05", "from tomorrow at 14:05" */
export const fromSaid = (at: string, zone: string, now: number) => `from ${whenSaid(at, zone, now).replace(/^at |^on /, '')}`;
type Ask = AnswerOf<'recover.asks'>['asks'][number];
const session = () => load(() => import('../session.ts'));
/** The name they gave, which may be the one they had until lately. */
const nameOf = (a: Ask) => a.was ?? a.name;
/** Nothing at all when nobody's asking. Asks again now and then, since someone may be on the phone waiting. `quiet`: something else on the page is what to press. `onHelping`: whether
 *  one's been begun, and then letting them in is what to press, wherever this is. (With several asking, none of them comes first until one has been.) */
export function HelpAsked({ quiet, onHelping }: { quiet?: boolean; onHelping?: (yes: boolean) => void }) {
  const { data } = useRoute('recover.asks', {}, { keep: false, every: 10e3 }), asks = data?.asks ?? [], [on, talking] = useState<string | null>(null), which = asks.flatMap((a) => a.requests.map((r) => r.id)).join();
  // (they may have begun, and looked at something else since)
  useEffect(() => { let here = true; if (which) void load.quietly(() => import('../session.ts')).then((s) => s.helpingNow(asks)).then((a) => { if (here) talking(a); }, () => {}); return () => { here = false; }; }, [which]);
  const helping = asks.some((a) => a.account === on); useEffect(() => { onHelping?.(helping); }, [helping]);
  return <>{asks.map((a) => <One key={a.account} of={a} go={asks.length === 1 && !quiet} alike={asks.some((x) => x !== a && sameName(nameOf(x)) === sameName(nameOf(a)))} on={on === a.account} onTalking={talking} />)}</>;
}
/** Two steps, in this order: they're on the phone, and only then do their two words show there, for them to read out. */
/** Which of two of one name this is, in the words they were told apart by when they chose or were chosen: only when it's needed, as it asks who's known. */
function Which({ of: a }: { of: Ask }) {
  const all = useAccounts(), { now, zone } = useNow(), known = all?.find((p) => p.id === a.account);
  return <><Text size={2}>{`${all ? known ? `${known.detail}. ` : 'Not in a space with you, or in your people. ' : ''}${a.email ? `${a.email}. ` : ''}They chose you ${whenSaid(a.since, zone, now)}.`}</Text><Text size={2}>{`Someone else you help is called ${nameOf(a)} too. Before you go on, ask which they are: only one of these is their account.`}</Text></>;
}
function One({ of: a, go, alike, on, onTalking }: { of: Ask; go: boolean; alike: boolean; on: boolean; onTalking: (account: string | null) => void }) {
  const doing = useDoing(), [words, set] = useState(''), { now, zone, today } = useNow(), name = nameOf(a), first = name.split(' ')[0]!, again = () => refresh((n) => n === 'recover.asks');
  const begin = async () => { if ((await doing.run(async () => { const s = await session(); await s.openKey(); await s.answerThem(a.account); })).ok) { onTalking(a.account); void again(); } };
  const letIn = async () => { if (!words.trim()) return; const r = await doing.run(async () => (await session()).helpThem(a.account, words)); if (!r.ok) return; onTalking(null); await again(); say(r.got ? `${first} can get in ${fromSaid(r.got, zone, now)}` : `${first} can get back in now`); };
  const no = async () => { if ((await doing.run(async () => (await session()).turnAway(a))).ok) { onTalking(null); await again(); say('They haven’t been let in'); } };
  const title = `Someone says they’re ${name}, and is locked out`, which = <>{a.was && <Text size={2} tone="mut">{`They were called that until lately, and are ${a.name} here now.${alike ? '' : ` ${a.email ? `${a.email}. ` : ''}They chose you on ${dateName(dayAt(zone, a.since), today)}.`}`}</Text>}{alike && <Which of={a} />}</>, stop = !a.taken && <Button disabled={!!doing.busy} onClick={() => { void no(); }}>It isn’t them</Button>;
  if (on) return <Card title={title} actions={<><Button kind="go" disabled={!words.trim() || !!doing.busy} onClick={() => { void letIn(); }}>{doing.busy ? 'Letting them in' : 'Let them in'}</Button>{stop}<Button disabled={!!doing.busy} onClick={() => { void begin(); }}>Start again</Button></>}>
    <Stack gap={3}>{which}<Text size={2}>{`Two words are on ${first}’s screen now. Ask for them, and type what you hear.`}</Text><Field label="Their two words" value={words} onInput={set} onEnter={() => { void letIn(); }} autoComplete="off" autoFocus maxLength={60} error={doing.error?.field === 'code' ? doing.error.message : undefined} /><Trouble of={doing.error} but={['code']} /></Stack></Card>;
  return <Card title={title} actions={!a.taken && <><Button kind={go ? 'go' : undefined} disabled={!!doing.busy} onClick={() => { void begin(); }}>I’m talking to them</Button>{stop}</>}>
    <Stack gap={3}>{which}<Text size={2}>{a.taken ? `Someone else ${first} trusts is helping. If it’s you they’ve called, ask them to start again.` : `Call ${first} on a number you know, or see them. When you’re sure it’s them, go on, and their screen will show two words to read to you.`}</Text><Trouble of={doing.error} /></Stack></Card>;
}

/** Someone's being let in as this person, or wants to start their account again. If that isn't them, one press ends it. */
export function LettingIn({ of }: { of: Held[] | undefined }) {
  const doing = useDoing(), { now, zone } = useNow(); if (!of?.length) return null;
  const stop = (h: Held) => void doing.run(async () => { await confirmThen(() => call('recover.refuse', { params: { id: h.id } })); await refresh((n) => n === 'access.list'); say('They’ve been stopped'); });
  return <>{of.map((h) => ({ ...h, ...heldSaid(h) })).map((h) => <Card key={h.id} title={h.title} actions={<Button kind="bad" disabled={!!doing.busy} onClick={() => stop(h)}>{doing.busy ? 'Stopping them' : 'Stop them'}</Button>}>
    <Stack gap={3}><Text size={2}>{`${h.can} ${Date.parse(h.from) > now ? fromSaid(h.from, zone, now) : 'now'}. It began ${whenSaid(h.at, zone, now)}${h.where ? `, near ${h.where}` : ''}. ${h.wrong}`}</Text><Trouble of={doing.error} /></Stack></Card>)}</>;
}
