// Blocking someone, and telling whoever runs InFlite about them. Nothing in a chat is sent but what's ticked, and it says so first.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Label, Rows, Select, Sheet, Stack, Text, WholeTick, say } from '@inflite/ui';
import { block, chats, friends, report, useTalk, type Line, type Report as What } from '../../chat/index.ts';
import { inShort } from '../../chat/body.ts';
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
/** The last few things they said, oldest first, with any that's ticked, however much they've said since, and the one that was pressed, however old it is. */
function useTheirs(account: string, chat: string, ticked: string[], line?: string): Line[] {
  const now = useTalk(chat), then = useTalk(chat, line), looked = useRef(0), theirs = (all: Line[]) => all.filter((l) => l.by === account && !!l.body && !l.going), said = theirs(now.lines), last = said.filter((l, i) => i >= said.length - LAST || ticked.includes(l.id)), one = line ? theirs(then.lines).find((l) => l.id === line) : undefined, { older } = now;
  // (in a busy group theirs may be some way back)
  useEffect(() => { if (said.length >= LAST || !older || older.waiting || older.error || looked.current >= PAGES) return; looked.current++; older.get(); });
  return one && !last.some((l) => l.id === one.id) ? [one, ...last] : last;
}
/** `chat`: where the messages to choose from are. `why`: chosen already. `line`: ticked already, when it was that one they pressed. */
export function Report({ account, chat, why: first, line, onClose }: { account: string; chat?: string; why?: What['why']; line?: string; onClose(): void }) {
  const [why, setWhy] = useState<What['why'] | ''>(first ?? ''), [note, write] = useState(''), [ticked, tick] = useState<string[]>(line ? [line] : []), [too, setToo] = useState(true), [none, need] = useState(false), [sent, went] = useState(false), does = useDoing(), clock = useNow();
  const all = useTheirs(account, chat ?? (chats.value ?? []).find((c) => c.kind === 'friend' && c.people[0]?.account === account)?.id ?? '', ticked, line), /* (someone who's left the group is still called what they were) */ name = firstName(known(account)?.name ?? all[0]?.name), files = all.some((l) => l.files.length > 0);
  const go = async () => {
    if (!why) return need(true); let told = sent;
    // (it isn't sent twice when it's only the blocking that didn't work)
    const { ok } = await does.run(async () => { if (!told) { await report(account, { why, ...(note.trim() ? { note: note.trim() } : {}) }, all.filter((l) => ticked.includes(l.id)).map((l) => l.id)); told = true; went(true); } if (too) await block(account, true); });
    if (ok) { onClose(); say(too ? `Your report’s been sent, and ${name}’s blocked` : 'Your report’s been sent'); }
  };
  if (sent) return <Sheet title={`Report ${name}`} onClose={onClose} footer={<><Trouble of={does.error} /><Button onClick={onClose}>Leave it</Button><Button kind="bad" disabled={!!does.busy || !online.value} onClick={() => { void go(); }}>{`Block ${name}`}</Button></>}><Text live>{`Your report’s been sent. ${name} hasn’t been blocked yet.`}</Text></Sheet>;
  return <Sheet title={`Report ${name}`} onClose={onClose} footer={<><Trouble of={does.error} /><NeedsConnection>Sending a report needs a connection.</NeedsConnection><Button kind="go" disabled={!!does.busy || !online.value} onClick={() => { void go(); }}>Send the report</Button></>}><Stack>
    <Select label="What’s wrong?" value={why} onChange={(v) => { setWhy(v); need(false); }} options={WHY} error={none ? 'Choose what’s wrong first.' : undefined} />
    <Field label="Your note" hint="Only if you’d like to add something." rows={3} maxLength={1000} value={note} onInput={write} />
    <Text size={2}>{`Whoever runs InFlite will see ${all.length ? 'the messages you tick, and your note' : 'your note'}. Nothing else in the chat can be read.${files ? ' Photos and files aren’t sent, only that there were some.' : ''}`}</Text>
    {all.length > 0 && <div><Label>Messages to show</Label><Rows>{all.map((l) => <WholeTick key={l.id} label={inShort(l.body!)} detail={ago(l.at, clock.now, clock.zone)} on={ticked.includes(l.id)} onChange={(on) => tick(on ? [...ticked, l.id] : ticked.filter((x) => x !== l.id))} />)}</Rows></div>}
    <Rows><WholeTick label={`Block ${name} too`} detail="They aren’t told." on={too} onChange={setToo} /></Rows></Stack></Sheet>;
}
export function Block({ account, name, onClose, onDone }: { account: string; name: string; onClose(): void; onDone?(): void }) {
  const first = firstName(name), chatting = friends.value.some((f) => f.account === account);
  return <Sure title={`Block ${first}?`} yes="Block" keep={chatting ? 'Keep chatting' : 'Not now'} onYes={() => block(account, true)} onDone={() => { say(`${first}’s blocked. You can unblock them in Settings`); onDone?.(); }} onClose={onClose}>{`${first} can’t message you, ask to, or see when you’re here, and isn’t told. In groups you’re both in, neither of you sees what the other says.`}</Sure>;
}
