// Who's in a group, and what's said when InFlite's list of them isn't the group's own.
import { useState } from 'preact/hooks';
import { Avatar, Banner, Button, Glyph, Label, Line as Beside, Menu, Option, Options, Person, Rows, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { chats, friends, lookAgain, mine, readBy, takeOut, type Chat, type Line, type Them, type WhoIsHere } from '../../chat/index.ts';
import { online, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { useSettled } from '../../parts/pick.tsx';
import { LOOKS, aboutNow, chatHref } from '../../parts/talk.ts';
import { ago, calledIn } from '../../parts/words.ts';
import { Block, Report } from './report.tsx';
import { Safety } from './safety.tsx';
import { Sure } from './sure.tsx';
import { headSaid } from './words.ts';

/** Someone in any chat there is, by their account. */
export const known = (account: string): Them | undefined => (chats.value ?? []).flatMap((c) => c.people).find((p) => p.account === account);
export const firstName = (name: string | undefined): string => name?.trim().split(/\s+/)[0] || 'Someone';
/** What someone's colour goes by: who they are in People, so that they're the same one everywhere. */
export function useHue(): (account: string) => string { const { data } = useRoute('people.list', {}, { fresh: 60e3 }); return (account) => data?.people.find((p) => p.account === account)?.id ?? account; }
/** "Here now", "Last here at 14:20", as far as they've let it be known. */
export const aboutThem = (p: Them, c: { zone: string; now: number }): string => aboutNow({ id: p.account, handle: p.handle ?? '', name: p.name, avatar: p.avatar, online: p.online, lastSeen: p.lastSeen, keyChanged: p.keyChanged, verified: p.checked, blocked: false }, c);

/** In the box's place while `who.state` isn't 'right': "Checking who's here" while it's looking, and what's wrong once it's known to be. */
export function NotMatching({ chat, who, onReport }: { chat: Chat; who: WhoIsHere; onReport(account: string): void }) {
  const [all, see] = useState(false), [same, still] = useState(false), does = useDoing(), again = async () => { still(false); if ((await does.run(() => lookAgain(chat.id))).ok) still(true); };
  if (who.state === 'right') return null;
  return <>{who.state === 'looking' ? <Text size={2} tone="mut" live>{online.value ? 'Checking who’s here' : 'Who’s here will be checked when you’re back online.'}</Text>
    : <Stack gap={2}><Banner tone="bad" action={<Beside gap={1}>{online.value && <Button disabled={!!does.busy} onClick={() => { void again(); }}>Look again</Button>}<Button onClick={() => see(true)}>See who’s here</Button>{who.unknown.length > 0 && <Menu label="More about this" items={who.unknown.map((p) => ({ label: who.unknown.length > 1 ? `Report ${p.name}` : 'Report', onPick: () => onReport(p.account) }))} />}</Beside>}>InFlite’s list of who’s here doesn’t match the group’s own. Nothing will be sent until it does.</Banner>
      {who.unknown.map((p) => <Text key={p.account} size={2}>{`${p.name} is on InFlite’s list, but nobody here added them.`}</Text>)}
      {!online.value ? <Text size={2} tone="mut">This will be looked at again when you’re back online.</Text> : does.error ? <Trouble of={does.error} /> : same && !does.busy && <Text size={2} strong live>It still doesn’t match.</Text>}</Stack>}
    {all && <Everyone chat={chat} who={who} onClose={() => see(false)} />}</>;
}

/** Everyone, as lines: you, the rest, and last those nobody here added. */
export function People({ chat, who, most = Infinity, onPick }: { chat: Chat; who: WhoIsHere; most?: number; onPick(account: string): void }) {
  const clock = useNow(), hue = useHue(), me = mine.value, odd = new Set(who.unknown.map((p) => p.account)), all = [...chat.people.filter((p) => !odd.has(p.account)), ...who.unknown];
  return <Rows>{me && <Person id={me.account} name="You" src={me.avatar ?? undefined} you detail={chat.runs === me.account ? 'You run this group' : undefined} />}
    {all.map((p, i) => (i < most || odd.has(p.account)) && <Person key={p.account} id={hue(p.account)} name={p.name} src={p.avatar ?? undefined} onOpen={() => onPick(p.account)} detail={odd.has(p.account) ? 'Not added by anyone here' : p.keyChanged ? 'Their key has changed' : !p.came ? 'Hasn’t opened the new InFlite yet' : [chat.runs === p.account ? 'Runs this group' : '', aboutThem(p, clock)].filter(Boolean).join('. ') || undefined} />)}</Rows>;
}
/** Everyone in it, those nobody added last, and taking someone out for whoever runs it. */
export function Everyone({ chat, who, onClose }: { chat: Chat; who: WhoIsHere; onClose(): void }) {
  const [one, pick] = useState(''), [out, take] = useState<Them | null>(null), runs = chat.runs === mine.value?.account, them = chat.people.find((p) => p.account === chat.runs), odd = who.unknown;
  return <><Sheet shape="p" title="Who’s here" onClose={onClose}><Stack><People chat={chat} who={who} onPick={pick} />
    {odd.length > 0 && (runs ? odd.map((p) => <Beside key={p.account}><Button kind="bad" onClick={() => take(p)}>{odd.length > 1 ? `Take ${p.name} out of the group` : 'Take out of the group'}</Button></Beside>) : <Text size={2}>{asks(them, 'them')}</Text>)}</Stack></Sheet>
    {one && <Member chat={chat} who={who} account={one} onClose={() => pick('')} />}{out && <TakeOut chat={chat} them={out} onClose={() => take(null)} />}</>;
}
const asks = (them: Them | undefined, whom: string) => `Ask ${them ? `${firstName(them.name)}, who runs this group,` : 'whoever runs this group'} to take ${whom} out. Someone can add them again.`;
/** One of them, and what can be done about them. */
export function Member({ chat, who, account, onClose }: { chat: Chat; who: WhoIsHere; account: string; onClose(): void }) {
  const [sheet, open] = useState<'' | 'check' | 'out' | 'report' | 'block'>(''), clock = useNow(), hue = useHue(), odd = who.unknown.some((p) => p.account === account), p = chat.people.find((x) => x.account === account) ?? who.unknown.find((x) => x.account === account), pal = friends.value.find((f) => f.account === account), runs = chat.runs === mine.value?.account; if (!p) return null;
  const first = firstName(p.name), shut = () => open('');
  return <><Sheet title={p.name} onClose={onClose}><Stack><Beside gap={3}><Avatar size="large" id={hue(p.account)} name={p.name} src={p.avatar ?? undefined} /><Text tone="mut">{odd ? 'Not added by anyone here' : [chat.runs === account ? 'Runs this group' : '', aboutThem(p, clock), p.keyChanged ? 'Their key has changed' : p.checked ? 'You’ve checked it’s them' : ''].filter(Boolean).join('. ') || 'In this group'}</Text></Beside>
    {odd && !runs && <Text>{asks(chat.people.find((x) => x.account === chat.runs), first)}</Text>}
    <Options>{pal && <Option title={`Chat with ${first}`} glyph="chat" href={chatHref(pal.id)} />}{!odd && <Option title="Check it’s them" detail="Compare the numbers you both see" glyph={LOOKS.check} onOpen={() => open('check')} />}
      {runs && !chat.over && <Option title="Take out of the group" glyph="close" onOpen={() => open('out')} />}<Option title="Block" glyph={LOOKS.block} onOpen={() => open('block')} /><Option title="Report" glyph={LOOKS.report} onOpen={() => open('report')} /></Options></Stack></Sheet>
    {sheet === 'check' && <Safety account={account} onClose={shut} />}{sheet === 'out' && <TakeOut chat={chat} them={p} onClose={shut} onDone={onClose} />}{sheet === 'block' && <Block account={account} name={p.name} onClose={shut} />}{sheet === 'report' && <Report account={account} chat={chat.id} why={odd ? 'pretending' : undefined} onClose={shut} />}</>;
}
const TakeOut = ({ chat, them, onClose, onDone }: { chat: Chat; them: Them; onClose(): void; onDone?(): void }) => <Sure title={`Take ${firstName(them.name)} out of the group?`} yes="Take out of the group" keep="Keep them" onYes={() => takeOut(chat.id, them.account)} onDone={() => { say(`${firstName(them.name)} isn’t in ${chat.name} any more`); onDone?.(); }} onClose={onClose}>{`${firstName(them.name)} won’t get what’s said after this. What they had already stays with them. Everyone in it will see that you did, and someone can add them again.`}</Sure>;

/** Who's read something of yours. */
export function WhoRead({ of, onClose }: { of: Line; onClose(): void }) {
  const r = readBy(of.id), clock = useNow(), hue = useHue(), all = [...r.read.map((x) => x.who), ...r.got, ...r.not, ...r.silent], none = !all.length, sure = useSettled(none, 400) && none, hidden = mine.value?.receipts === false;
  const part = (label: string, who: { p: Them; at?: number }[]) => who.length > 0 && <div><Label>{label}</Label><Rows>{who.map(({ p, at }) => <Person key={p.account} id={hue(p.account)} name={calledIn(all, p.account) ?? p.name} src={p.avatar ?? undefined} end={at === undefined ? undefined : ago(at, clock.now, clock.zone)} />)}</Rows></div>, plain = (l: Them[]) => l.map((p) => ({ p }));
  return <Sheet shape="p" title="Who’s read it" onClose={onClose}><Stack>{part('Read', r.read.map((x) => ({ p: x.who, at: x.at })))}{part('Got it', plain(r.got))}{part('Not yet', plain(r.not))}{part('They don’t say', plain(r.silent))}
    {r.silent.length > 0 && hidden && <><Text size={2} tone="mut">You don’t let people see when you’ve read things, so you don’t see when they have.</Text><Beside><Button kind="plain" href="/settings/chats">Change it in Settings</Button></Beside></>}{sure ? <Text tone="mut">There’s nobody else here to read it.</Text> : none && <Waiting lines={2} label="Opening who’s read it" />}</Stack></Sheet>;
}
/** Under a chat's name, at the top of it. */
export function Top({ chat, typing, who }: { chat: Chat; typing: string[]; who: WhoIsHere }) { const clock = useNow(), { sealed, said } = headSaid(chat, typing, clock, who); return sealed ? <><Glyph name="lock" />{` Sealed${said && `. ${said}`}`}</> : <>{said}</>; }
