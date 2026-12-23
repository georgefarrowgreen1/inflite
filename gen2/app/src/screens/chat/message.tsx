// One thing said, or what there is in place of it, and all that can be done with it. What asks first, or opens over the chat, is for open.tsx to
// draw (`onDo`), so that it stays when the message has scrolled away.
import { Button, Facts, Linkify, Sheet, TalkCard, TalkMsg, Text, onlyEmoji, say, type TalkDo, type TalkMark } from '@inflite/ui';
import { drop, fileOf, mark, readBy, retry, type Chat, type Line } from '../../chat/index.ts';
import { failed, useItem } from '../../data.ts';
import { detailOf, glyphOf, hrefOf } from '../../parts/kinds.ts';
import { useNow } from '../../parts/now.ts';
import { REACTIONS } from '../../parts/talk.ts';
import { cap, listOf } from '../../parts/words.ts';
import { Shared } from './cards.tsx';
import { Files } from './photos.tsx';
import { Played } from './voice.tsx';
import { atSaid, bareLink, first, insteadSaid, isOut, itemIn, parted } from './words.ts';

export type Want = 'answer' | 'edit' | 'forward' | 'pick' | 'back' | 'hide' | 'details' | 'why' | 'report';
export interface MessageProps { of: Line; chat: Chat; /** whose the one it answers is */ answers?: string; /** nothing can be written now, so nothing can be answered */ shut?: boolean; pick?: { on: boolean; onChange(id: string, on: boolean): void }; onDo(what: Want, of: Line): void; onTo(id: string): void; onFile(of: Line, file: string): void }
/** Says why when it couldn't be. */
export const told = (go: Promise<unknown>, done?: string): Promise<boolean> => go.then(() => { if (done) say(done); return true; }, (e) => { say(failed(e).message); return false; });
/** Puts a file on this device, under its own name. */
function saved(f: File) { const url = URL.createObjectURL(f), a = document.createElement('a'); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); }
export const copy = (t: string) => { void navigator.clipboard.writeText(t).then(() => say('Copied'), () => say('This browser wouldn’t copy it')); };
/** This person's own mark, with one emoji or none. (An answer to what's shared is in the same mark, so it's kept.) */
function react(l: Line, r: string | null) { const { r: _, ...rest } = l.marks.find((m) => m.mine)?.mark ?? {}, next = { ...rest, ...(r ? { r } : {}) }; void told(mark(l.id, Object.keys(next).length ? next : null)); }

const named = new Map(REACTIONS), marksOf = (l: Line): TalkMark[] => { const all = new Map<string, TalkMark>(); for (const { mark: { r }, mine } of l.marks) if (r) { const m = all.get(r); all.set(r, { emoji: r, name: named.get(r), n: (m?.n ?? 0) + 1, mine: m?.mine || mine }); } return [...all.values()]; };
/** Those that can be put on this device. */
const keepable = (l: Line) => l.files.filter((f) => !f.once && !f.gone);

/** Everything there is to do with one, each only when it can be. */
function doings({ of: l, shut, onDo }: MessageProps): TalkDo[] {
  const out = isOut(l), keep = keepable(l), on = (what: Want) => () => onDo(what, l), some = (yes: unknown, d: TalkDo): TalkDo[] => yes ? [d] : [];
  if (out) return [...some(l.body?.t, { label: 'Copy', glyph: 'file', key: 'c', onPick: () => copy(l.body!.t!) }), ...some(l.going!.state === 'waiting' || l.going!.why === 'key' || l.going!.why === 'who', { label: 'Don’t send it', glyph: 'bin', key: 'Delete', onPick: () => { void told(drop(l.id), 'It won’t be sent'); } })];
  return [
    ...some(l.can.mark && !shut, { label: 'Answer', glyph: 'reply', key: 'r', onPick: on('answer') }), ...some(l.body?.t, { label: 'Copy', glyph: 'file', key: 'c', onPick: () => copy(l.body!.t!) }), ...some(l.can.forward, { label: 'Forward', glyph: 'forward', key: 'f', onPick: on('forward') }),
    ...some(canEdit(l) && !shut, { label: 'Edit', glyph: 'edit', key: 'e', onPick: on('edit') }), ...some(keep.length, { label: keep.length > 1 ? `Save all ${keep.length}` : 'Save', glyph: 'down', onPick: () => { void told((async () => { for (const f of keep) saved(await fileOf(l.id, f.id)); })()); } }),
    { label: 'Pick several', glyph: 'check', onPick: on('pick') }, ...some(!l.not, { label: 'Details', glyph: 'clock', onPick: on('details') }), ...some(!l.mine && l.not !== 'back', { label: 'Report', glyph: 'alert', onPick: on('report') }),
    ...some(l.can.back, { label: 'Take back', glyph: 'undo', key: 'Delete', onPick: on('back') }), { label: 'Delete for me', glyph: 'bin', ...(l.can.back ? {} : { key: 'Delete' }), onPick: on('hide') },
  ];
}
/** Whether there are words in it to change, or a picture to put some to. */
export const canEdit = (l: Line) => l.can.edit && !l.body?.card && (!!l.body?.t || l.files.every((f) => f.kind === 'photo' || f.kind === 'video') && !l.files.some((f) => f.once));

export function Message(p: MessageProps) {
  const { of: l, chat, answers, shut, pick, onDo, onTo, onFile } = p, { body: b, going: g } = l, t = b?.t, out = isOut(l), voice = l.files.filter((f) => f.kind === 'voice'), files = l.files.length > voice.length, link = t && !b.at && !b.re ? bareLink(t, location.origin) : null, item = itemIn(link?.path);
  // (a recording by itself is in the bubble, where its words would be)
  const alone = voice.length > 0 && !t, spoken = voice.map((f) => <Played key={f.id} of={l} file={f} />), media = files || b?.card || item || voice.length && !alone ? <>{files && <Files of={l} onOpen={(f) => onFile(l, f)} />}{!alone && spoken}{b?.card && <Shared of={l} chat={chat} />}{item && <Thing id={item} link={link!} />}</> : undefined;
  const words = l.not ? insteadSaid(l) : alone ? spoken : item ? undefined : link ? <a href={link.path ?? link.href} {...(link.path ? {} : { target: '_blank', rel: 'noopener noreferrer nofollow' })}><b>{link.site}</b>{link.rest}</a> : t ? parted(t, b.at).map((x, i) => x.who ? <b key={i}>{x.t}</b> : <Linkify key={i} text={x.t} />) : undefined;
  return <TalkMsg id={l.id} state={!out ? undefined : g!.state === 'sending' ? 'going' : g!.state === 'stopped' && g!.why === 'no' ? 'lost' : 'waiting'} done={g?.state === 'sending' ? g.done : undefined} over={b?.fwd && 'Forwarded'} edited={!!l.edited && !l.not} quiet={!!l.not} big={!!t && !link && onlyEmoji(t)} media={media}
    quote={b?.re && { who: answers ?? 'Someone', text: b.re.t, onOpen: () => onTo(b.re!.id) }} marks={marksOf(l)} six={REACTIONS} onMark={l.can.mark ? (r) => react(l, r) : undefined} menu={doings(p)} onReply={l.can.mark && !shut ? () => onDo('answer', l) : undefined} pick={pick && !out ? { on: pick.on, onChange: (on) => pick.onChange(l.id, on) } : undefined} below={below(l, () => onDo('why', l))}>{words}</TalkMsg>;
}
/** What there is to do about one that hasn't gone, or can't be opened. */
function below(l: Line, onWhy: () => void) {
  const g = l.going; if (l.not === 'locked' && !g) return <Button kind="plain" onClick={onWhy}>Why?</Button>; if (g?.state !== 'stopped') return undefined;
  if (g.why === 'key') return <Text as="span" size={2} tone="mut">Waiting: check it’s them</Text>; if (g.why === 'who') return <Text as="span" size={2} tone="mut">Waiting: check who’s here</Text>;
  // (it's there already: it's something done to it since that couldn't be)
  const out = isOut(l); return <><Text as="span" size={2} tone="mut">{`${out ? '' : 'That change wasn’t made. '}${g.said ?? (out ? 'InFlite couldn’t take it.' : '')}`.trim()}</Text><Button onClick={() => { void told(retry(l.id)); }}>Try again</Button><Button onClick={() => { void told(drop(l.id)); }}>{out ? 'Delete' : 'Leave it as it was'}</Button></>;
}
/** Something in InFlite, by its address: as that thing when this person can open it, and the address when they can't. */
function Thing({ id, link }: { id: string; link: NonNullable<ReturnType<typeof bareLink>> }) {
  const { item, waiting } = useItem(id), { zone, now } = useNow(); return item ? <TalkCard glyph={glyphOf(item)} title={item.title || 'Untitled'} detail={detailOf(item, zone, now)} href={hrefOf(item)} /> : <TalkCard glyph="link" title="Something in InFlite" detail={waiting ? 'Opening it' : 'You can’t open it, or it isn’t there any more'} href={link.path} />;
}

/** When it was said, changed, had and read, and who left which mark. */
export function Details({ of: l, chat, onClose }: { of: Line; chat: Chat; onClose: () => void }) {
  const c = useNow(), r = l.mine ? readBy(l.id) : null, at = (n: number) => cap(atSaid(n, c)), group = chat.kind === 'group', who = (all: { name: string }[]) => listOf(all.map((p) => group ? p.name : first(p.name)));
  const all: [string, string][] = [['Sent', at(l.at)], ...(l.edited ? [['Edited', at(l.edited)] as [string, string]] : []), ...(r?.read ?? []).map((x): [string, string] => [group ? `Read by ${x.who.name}` : 'Read', at(x.at)]), ...(r?.got.length ? [['Delivered', group ? who(r.got) : 'Not read yet'] as [string, string]] : []), ...(r?.not.length ? [['Not there yet', who(r.not)] as [string, string]] : []),
    ...(r?.silent.length ? [['They don’t say', who(r.silent)] as [string, string]] : []), ...(l.goes ? [['Goes', at(l.goes)] as [string, string]] : []), ...marksOf(l).map((m): [string, string] => [m.name ?? m.emoji, `${m.emoji} ${listOf(l.marks.filter((x) => x.mark.r === m.emoji).map((x) => x.mine ? 'You' : x.name))}`])];
  return <Sheet title={l.mine ? 'Your message' : `${first(l.name)}’s message`} onClose={onClose}><Facts items={all} /></Sheet>;
}
