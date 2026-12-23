// Blocking someone, and telling whoever runs InFlite about them. Nothing in a chat is sent but what's ticked, and it says so first.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Label, Rows, Select, Sheet, Stack, Text, WholeTick, say } from '@inflite/ui';
import { block, chats, friends, report, useTalk, type Line, type Report as What, type Ticked } from '../../chat/index.ts';
import { MOST, cut, inShort } from '../../chat/body.ts';
import { online } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { ago } from '../../parts/words.ts';
import { firstName, known } from './who.tsx';
import { Sure } from './sure.tsx';

const WHY: { value: What['why'] | ''; label: string }[] = [{ value: '', label: 'Choose one' }, { value: 'spam', label: 'Adverts, or the same thing over and over' }, { value: 'threats', label: 'Threats or bullying' }, { value: 'pretending', label: 'Pretending to be someone' }, { value: 'sexual', label: 'Something sexual I didn’t ask for' }, { value: 'other', label: 'Something else' }];
/** How many of theirs there are to choose from, and how far back it looks for them. */
const LAST = 5, PAGES = 6;
/** The last few things they said, oldest first, with any that's ticked, however much they've said since, and the one that was pressed, however old it is. `back`: whether one's been taken back. */
function useTheirs(account: string, chat: string, ticked: string[], line?: string): { all: Line[]; back(id: string): boolean } {
  const now = useTalk(chat), then = useTalk(chat, line), looked = useRef(0), theirs = (all: Line[]) => all.filter((l) => l.by === account && !!l.body && !l.going), said = theirs(now.lines), last = said.filter((l, i) => i >= said.length - LAST || ticked.includes(l.id)), one = line ? theirs(then.lines).find((l) => l.id === line) : undefined, { older } = now;
  // (in a busy group theirs may be some way back)
  useEffect(() => { if (said.length >= LAST || !older || older.waiting || older.error || looked.current >= PAGES) return; looked.current++; older.get(); });
  return { all: one && !last.some((l) => l.id === one.id) ? [one, ...last] : last, back: (id) => [...now.lines, ...then.lines].some((l) => l.id === id && l.not === 'back') };
}
const asTicked = (l: Line): Ticked => ({ id: l.id, at: l.at, by: l.by, t: l.body!.t?.trim() ? l.body!.t : inShort(l.body!) });
/** `chat`: where the messages to choose from are. `why`: chosen already. `line`: ticked already, when it was that one they pressed. */
export function Report({ account, chat, why: first, line, onClose }: { account: string; chat?: string; why?: What['why']; line?: Line; onClose(): void }) {
  const [why, setWhy] = useState<What['why'] | ''>(first ?? ''), [note, write] = useState(''), [ticked, tick] = useState<string[]>(line?.body ? [line.id] : []), [too, setToo] = useState(true), [none, need] = useState(false), [sent, went] = useState(false), does = useDoing(), clock = useNow();
  const { all, back } = useTheirs(account, chat ?? (chats.value ?? []).find((c) => c.kind === 'friend' && c.people[0]?.account === account)?.id ?? '', ticked, line?.id), /* (someone who's left the group is still called what they were) */ name = firstName(known(account)?.name ?? (all[0] ?? line)?.name), files = all.some((l) => l.files.length > 0);
  // (each as it was when it was ticked, or as it's been changed to since: taking it back while this is open doesn't take it out of the report, nor off the list)
  const kept = useRef(new Map<string, Ticked>(line?.body ? [[line.id, asTicked(line)]] : [])).current, gone = useRef(new Set<string>()).current; for (const l of all) if (ticked.includes(l.id)) kept.set(l.id, asTicked(l)); for (const x of ticked) if (!all.some((l) => l.id === x)) gone.add(x);
  const list = [...all.map((l) => ({ id: l.id, at: l.at, t: inShort(l.body!) })), ...[...gone].filter((x) => !all.some((l) => l.id === x)).map((x) => kept.get(x)!)].sort((a, b) => a.at - b.at);
  const go = async () => {
    if (!why) return need(true); let told = sent;
    // (it isn't sent twice when it's only the blocking that didn't work)
    const { ok } = await does.run(async () => { if (!told) { await report(account, { why, ...(note.trim() ? { note: note.trim() } : {}) }, ticked.map((x) => kept.get(x)!)); told = true; went(true); } if (too) await block(account, true); });
    if (ok) { onClose(); say(too ? `Your report’s been sent, and ${name}’s blocked` : 'Your report’s been sent'); }
  };
  if (sent) return <Sheet title={`Report ${name}`} onClose={onClose} footer={<><Trouble of={does.error} /><Button onClick={onClose}>Leave it</Button><Button kind="bad" disabled={!!does.busy || !online.value} onClick={() => { void go(); }}>{`Block ${name}`}</Button></>}><Text live>{`Your report’s been sent. ${name} hasn’t been blocked yet.`}</Text></Sheet>;
  return <Sheet title={`Report ${name}`} onClose={onClose} footer={<><Trouble of={does.error} /><NeedsConnection>Sending a report needs a connection.</NeedsConnection><Button kind="go" disabled={!!does.busy || !online.value} onClick={() => { void go(); }}>Send the report</Button></>}><Stack>
    <Select label="What’s wrong?" value={why} onChange={(v) => { setWhy(v); need(false); }} options={WHY} error={none ? 'Choose what’s wrong first.' : undefined} />
    <Field label="Your note" hint="Only if you’d like to add something." rows={3} maxLength={1000} value={note} onInput={write} />
    <Text size={2}>{`Whoever runs InFlite will see ${list.length ? 'the messages you tick, and your note' : 'your note'}. Nothing else in the chat can be read.${files ? ' Photos and files aren’t sent, only that there were some.' : ''}`}</Text>
    {list.length > 0 && <div><Label>Messages to show</Label><Rows>{list.map((l) => <WholeTick key={l.id} label={cut(l.t.replace(/\s+/g, ' ').trim(), MOST.quote)} detail={back(l.id) ? 'They’ve taken this back' : ago(l.at, clock.now, clock.zone)} on={ticked.includes(l.id)} onChange={(on) => tick(on ? [...ticked, l.id] : ticked.filter((x) => x !== l.id))} />)}</Rows></div>}
    <Rows><WholeTick label={`Block ${name} too`} detail="They aren’t told." on={too} onChange={setToo} /></Rows></Stack></Sheet>;
}
export function Block({ account, name, onClose, onDone }: { account: string; name: string; onClose(): void; onDone?(): void }) {
  const first = firstName(name), chatting = friends.value.some((f) => f.account === account);
  return <Sure title={`Block ${first}?`} yes="Block" keep={chatting ? 'Keep chatting' : 'Not now'} onYes={() => block(account, true)} onDone={() => { say(`${first}’s blocked. You can unblock them in Settings`); onDone?.(); }} onClose={onClose}>{`${first} can’t message you, ask to, or see when you’re here, and isn’t told. In groups you’re both in, neither of you sees what the other says.`}</Sure>;
}
