// Spaces: which there are, choosing one, and saying who can see something and whether it can be changed.
import { Banner, Button, Glyph, Grow, Line, Select, Sheet, Stack, Text } from '@inflite/ui';
import { useState } from 'preact/hooks';
import type { Item } from '@inflite/contract';
import { letterOf } from '@inflite/contract/whence.ts';
import { did, failed, items, me, useRoute } from '../data.ts';
import { withName } from './apart.ts';
import type { Space } from './kinds.ts';
import { useMayMail } from './mail-access.ts';
import { copyOf, keptAs, mayEditIn, ofTheirs, staysWith, whoSees, whyNot, writable, type Placed } from './rights.ts';

/** The spaces this person is in. `ready` is false until they're known: until then only their own can be changed. */
export function useSpaces(): { spaces: Space[]; ready: boolean; may: (space: string) => boolean; nameOf: (space: string) => string } {
  const { data } = useRoute('spaces.list', me.value ? {} : null, { fresh: 60e3 }), spaces = data?.spaces ?? [];
  return { spaces, ready: !!data, may: (id) => mayEditIn(id, spaces), nameOf: (id) => id === 'me' ? 'Only you' : spaces.find((s) => s.id === id)?.name ?? 'Shared' };
}
/** Whether an item may be changed by this person: null if it may, or why not. Draw no controls when it says why not. */
export function useWhyNot(item: Placed | null | undefined): string | null { const { spaces } = useSpaces(); return item ? whyNot(item, spaces) : null; }
/** Which space something goes in. Nothing at all when there's only their own. */
export function SpacePick({ value, onChange, label = 'Who can see it', sealed }: { value: string; onChange: (space: string) => void; label?: string; /** a sealed thing can only be kept to yourself */ sealed?: boolean }) {
  const { spaces } = useSpaces(), all = writable(spaces), account = me.value?.account ?? ''; if (!all.length || sealed) return null;
  return <Select label={label} value={value} onChange={onChange} hint={value === 'me' ? undefined : `${withName(whoSees(value, spaces, account), 'can see it')}.`} options={[{ value: 'me', label: 'Only you' }, ...all.map((s) => ({ value: s.id, label: s.name }))]} />;
}
/** One line at the foot of an item: sealed, private or shared, and with whom. */
export function Kept({ item }: { item: Pick<Item, 'space' | 'sealed' | 'readonly'> }) {
  const { spaces } = useSpaces(), account = me.value?.account ?? '';
  return <Line gap={2}><Glyph name={item.sealed ? 'lock' : item.space === 'me' ? 'key' : 'people'} /><Grow><Text size={2} tone="mut" as="span">{keptAs(item, spaces, account)}</Text></Grow></Line>;
}
/** Says why something can't be changed, where its controls would have been, with the way to where it's from when that's somewhere here. */
export function LookOnly({ item }: { item: Item }) { const why = useWhyNot(item), { ready } = useSpaces(); return why && (ready || item.readonly) ? <Banner action={item.readonly && ofTheirs(item) && <Where item={item} />}>{why}</Banner> : null; }
/** The letter it was found in, or Mail if that's gone or can't be asked for; or the calendar they follow, by the name it has in Connections. */
function Where({ item }: { item: Item }) {
  const may = useMayMail(), ref = letterOf(item), of = useRoute('mail.letter', ref && may ? { query: { ref } } : null, { fresh: 60e3 }), thread = of.data?.thread;
  if (item.source.startsWith('calendar-link')) return <Button href={`/settings/connections/${encodeURIComponent(item.source)}`}>See the calendar</Button>;
  return item.source !== 'mail' || !may || ref && !of.data && !of.error ? null : <Button href={thread ? `/mail/${encodeURIComponent(thread)}` : '/mail'}>{thread ? 'Open the letter' : 'Open Mail'}</Button>;
}
/** Moves an item to another space, saying first who will see it. What someone else added isn't taken from where they are: a copy goes instead. */
export function MoveSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const [space, set] = useState<string>(item.space), { nameOf, spaces } = useSpaces(), stays = staysWith(item, space, spaces, me.value?.account ?? ''), copy = stays ? copyOf(item, space) : null;
  const again = () => { try { did(space === 'me' ? `You have a copy of “${item.title}”` : `A copy of “${item.title}” is in ${nameOf(space)}`, items.make(copy!)); } catch (e) { did(failed(e).message); } onClose(); };
  const move = () => { try { did(space === 'me' ? `“${item.title}” is only yours now` : `“${item.title}” is shared with ${nameOf(space)}`, items.change(item.id, { space })); } catch (e) { did(failed(e).message); } onClose(); };
  return <Sheet of="" title="Who can see this?" onClose={onClose} footer={stays ? copy && <Button kind="go" onClick={again}>Make a copy</Button> : <Button kind="go" disabled={space === item.space} onClick={move}>{space === 'me' ? 'Keep it to yourself' : 'Share it'}</Button>}>
    <Stack><div data-shape="p"><SpacePick value={space} onChange={set} label="Kept in" sealed={item.sealed} /></div>{item.sealed && <Text>This is sealed, so only your own devices can open it. A sealed note can’t be shared.</Text>}{stays ? <Text live>{`${stays}${copy ? ` You can make a copy ${space === 'me' ? 'that’s only yours' : `for ${nameOf(space)}`} instead.` : ''}`}</Text> : space !== item.space && item.space !== 'me' && <Text size={2} tone="mut">{`People in ${nameOf(item.space)} won’t see it any more.`}</Text>}</Stack></Sheet>;
}
