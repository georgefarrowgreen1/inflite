// A ride someone's shared with a space: who, how far, and what's been said about it. On Friends, and on the space's own page.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Shared } from '@inflite/contract';
import { Avatar, Button, RoundButton, Say, Sheet, Stack, Text, Waiting } from '@inflite/ui';
import { OutingCard, SaidList } from '@inflite/ui/more/outing.tsx';
import { me, online, useRoute } from '../../data.ts';
import { faceOf } from '../faces.ts'; import { useNow } from '../now.ts'; import { Failed, Older } from '../state.tsx'; import { useSpaces } from '../where.tsx';
import { ago, cap, count, dayShort } from '../words.ts';
import { countNow, figuresOf, isOf, likedNow, likedSaid, tooLong, wordsNow } from './outings.ts';
import { comment, like, typed, typedFor, unsay, waiting } from './said.ts';

export interface OutingProps { /** as share.list gives it: never where it began, or anyone's heart rate */ of: Shared; /** the space whose page it's on, which needn't be said again */ within?: string }
const Face = ({ account, name, size }: { account: string; name: string; size?: 'small' }) => <Avatar id={account} name={name} src={faceOf(account)} size={size} hue={account === me.value?.account ? 'navy' : undefined} />;
/** An outline was only its corners before it was settled that it's a path. */
const pathOf = (shape: string) => /^M/i.test(shape) ? shape : `M${shape.trim().split(/\s+/).join('L')}`;
export const Outing: ComponentType<OutingProps> = ({ of: o, within }) => {
  const { today } = useNow(), { nameOf, ready } = useSpaces(), [open, set] = useState(false), here = waiting.value.filter(isOf(o)), liked = likedNow(o.kudos, here), n = countNow(o.comments, here), day = cap(dayShort(o.day, today));
  return <><OutingCard lead={<Face account={o.by.account} name={o.by.name} />} who={o.mine ? 'You' : o.by.name} when={within === o.space || !ready ? day : `${day}, in ${nameOf(o.space)}`} title={o.name} words={o.words || undefined} shape={o.shape ? pathOf(o.shape) : undefined} figures={figuresOf(o)} foot={likedSaid(liked)}
    actions={<>{!o.mine && <Button pressed={liked.mine} glyph={liked.mine ? 'check' : undefined} label={`Well done${liked.count ? ` ${liked.count}` : ''}, for ${o.name}`} onClick={() => like(o, !liked.mine)}>{`Well done${liked.count ? ` ${liked.count}` : ''}`}</Button>}<Button glyph="chat" popup="dialog" label={`${n ? count(n, 'comment') : 'Comment'} on ${o.name}`} onClick={() => set(true)}>{n ? count(n, 'comment') : 'Comment'}</Button></>} />
    {open && <Words of={o} onClose={() => set(false)} />}</>;
};
/** What's been said of it, and a box to say more. */
function Words({ of: o, onClose }: { of: Shared; onClose: () => void }) {
  const r = useRoute('share.words', { params: { id: o.space, item: o.id } }), { now, zone } = useNow(), key = typedFor(o), [text, set] = useState(() => typed.get(key) ?? ''), over = tooLong(text), here = waiting.value.filter(isOf(o)), all = wordsNow(r.data?.words ?? [], here, me.value?.name ?? 'You'), gone = r.error?.code === 'not_found';
  const type = (v: string) => { set(v); typed.set(key, v); }, send = () => { if (over || !text.trim()) return; comment(o, text); type(''); }, take = (id: string) => { unsay(o, id); /* (its button goes with it) */ document.querySelector<HTMLElement>('dialog[open] [aria-label="Close"]')?.focus(); };
  // (one that was refused is given back to the box it was written in)
  useEffect(() => { const back = typed.get(key) ?? ''; if (back !== text) set(back); }, [here.length]);
  // (InFlite says who by name and not by account, and whose it is themselves)
  const faces = new Map([[o.by.name, o.by.account], [me.value?.name ?? '', me.value?.account ?? '']]);
  return <Sheet title={`Comments on ${o.name}`} onClose={onClose} footer={!gone && <Say label="Add a comment" placeholder="Say something" value={text} onInput={type} onSend={send} busy={!!over} />}><Stack>
    {r.data && r.error?.code !== 'offline' && <Older of={r} />}{r.data === undefined && !all.length ? r.error && !r.waiting ? r.error.code === 'offline' ? <Text tone="mut">What’s been said shows once you’re connected. You can say something now, and it’ll go then.</Text> : <Failed error={r.error} what="What’s been said" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={2} label="Loading the comments" />
      : !all.length ? <Text tone="mut">{o.mine ? 'Nobody’s said anything yet.' : `Be the first to say something. Everyone it’s shared with sees it.`}</Text>
      : <SaidList label="Comments" all={all.map((w) => ({ id: w.id, lead: <Face account={w.mine ? me.value?.account ?? '' : faces.get(w.who) ?? w.who} name={w.who} size="small" />, who: w.mine ? 'You' : w.who, when: w.waiting ? online.value ? 'Sending' : 'Goes when you’re connected' : ago(w.at, now, zone), text: w.text, end: (w.mine || o.mine) && <RoundButton kind="plain" glyph="bin" label={`Take away ${w.mine ? 'your comment' : `the comment by ${w.who}`}: ${w.text.slice(0, 40)}`} onClick={() => take(w.id)} /> }))} />}
    {over && <Text size={2} tone="bad" live>{over}</Text>}</Stack></Sheet>;
}
