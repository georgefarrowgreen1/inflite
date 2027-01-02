// Mail from one person or place: whether it's proved to be theirs, where it goes, whether their pictures show, and asking them to stop.
import { useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Address, Choice, Glyph, Label, Row, Rows, Sheet, Stack, Switch, Text } from '@inflite/ui';
import { useRoute } from '../../data.ts';
import { plain } from '../../parts/mail.ts';
import { decide, under, type Decision } from '../../parts/post.ts';
import { StopSheet, stopSaid } from './stop.tsx';

export type About = NonNullable<AnswerOf<'mail.thread'>['about']>;
/** `about` and `thread`: when it's opened from one of their messages. Settings has only the address and name, from `mail.known`. */
export interface SenderProps { address: string; name: string; about?: About; thread?: string; /** the address of yours it came to */ came?: string; /** whether that message itself is proved to be theirs, which another of theirs doesn't make it */ proved?: boolean; /** it's still the older InFlite's, which nothing decided here would change */ older?: boolean; onClose: () => void }
export const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** What's been decided, with what's still on its way from here. */
export const decidedNow = (had: Omit<Decision, 'address'>, address: string): Omit<Decision, 'address'> => under.value.reduce((d, j) => j.do === 'sender' && sameAddress(j.body.address, address) ? { ...d, ...j.body } : d, had);

const PLACES = [{ value: 'any', label: 'As it comes' }, { value: 'people', label: 'People' }, { value: 'updates', label: 'Updates' }] as const;
export function SenderSheet({ address, name: said, about, thread, came, proved, older, onClose }: SenderProps) {
  const known = useRoute('mail.known', { query: { decided: '1' } }, { fresh: 5000 }), mine = known.data?.people.find((p) => sameAddress(p.address, address)), name = plain(said) || plain(address), sure = proved ?? about?.sure ?? !thread, stop = about?.stop, [stopping, setStopping] = useState(false);
  const now = decidedNow({ sort: about ? about.sort : mine?.sort ?? null, pictures: about ? about.pictures : !!mine?.pictures, unwanted: !!mine?.unwanted }, address), set = (what: Omit<Decision, 'address'>, words: string) => decide({ address, ...what }, words);
  if (stopping && stop && thread) return <StopSheet thread={thread} address={address} name={name} stop={stop} came={came} onClose={onClose} />;
  return <Sheet shape="c" of="mail" title={`Mail from ${name}`} onClose={onClose}>
    <Stack gap={1}><Text strong><Address>{plain(address)}</Address></Text>{!older && (about || proved !== undefined) && <Text size={2} tone={sure ? 'good' : 'bad'}>{sure ? `Proved to be from ${plain(address.split('@').at(-1)!)}` : 'InFlite can’t be sure who sent this.'}</Text>}</Stack>
    <Rows><Row lead={<Glyph name="search" />} title="See all their mail" href={`/mail?q=${encodeURIComponent(`from:${address}`)}`} /></Rows>
    {older ? <Text tone="mut">This mail still comes to the older InFlite. Once your mail has moved here, you can choose where theirs goes.</Text> : <>{!now.unwanted && <div><Label>Where it goes</Label><Choice label="Where their mail goes" value={now.sort ?? 'any'} options={[...PLACES]} onChange={(v) => set({ sort: v === 'any' ? null : v }, v === 'any' ? `Mail from ${name} goes where it seems to belong` : `Mail from ${name} goes to ${v === 'people' ? 'People' : 'Updates'}`)} /></div>}
    <Rows>{!now.unwanted && <Row wrap lead={<Glyph name="image" />} title="Always show pictures" detail={sure ? 'Loading them can tell the sender you’ve opened it.' : 'Only for senders InFlite can be sure of.'} end={<Switch label="Always show pictures" on={sure && !!now.pictures} disabled={!sure} onChange={(on) => set({ pictures: on }, on ? `Pictures from ${name} always show` : `Pictures from ${name} stay off until you ask`)} />} />}
      {now.unwanted ? <Row wrap lead={<Glyph name="mail" />} title="Let their mail in" detail="What they send goes to Spam now." onOpen={() => set({ unwanted: false }, `Mail from ${name} is let in again`)} /> : <Row wrap lead={<Glyph name="spam" />} title="Send to Spam from now on" onOpen={() => set({ unwanted: true }, `Mail from ${name} goes to Spam from now on`)} />}
      {stop && thread && !now.unwanted && <Row wrap lead={<Glyph name="close" />} title="Unsubscribe" detail={stopSaid(stop) || undefined} onOpen={() => setStopping(true)} />}</Rows></>}</Sheet>;
}
