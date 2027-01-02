// Changing the few things the adding sheet doesn't make: a file, a route or a training session.
import { useState } from 'preact/hooks';
import { Button, Field, Grid, Sheet, Text } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, type Patch } from '../data.ts';
import { useNow } from './now.ts';
import { sessionPatch, type Session } from './change.ts';
import { dayAt, isDay, timeAt } from './words.ts';

type Doc = Extract<Item, { type: 'document' }>;
/** Whether there's a sheet here for it. */
export const changesHere = (i: Item): i is Doc | Session => i.type === 'activity' || (i.type === 'document' && (i.data.kind === 'file' || i.data.kind === 'route'));
export function ChangeSheet({ item, onClose }: { item: Doc | Session; onClose: () => void }) {
  const { zone } = useNow(), [title, name] = useState(item.title), [expires, setExpires] = useState(item.type === 'document' ? item.data.expires ?? '' : ''), [error, setError] = useState(''), file = item.type === 'document' && item.data.kind === 'file';
  const [s, setS] = useState(() => item.type === 'activity' ? { day: item.starts ? dayAt(zone, item.starts) : item.allDay ?? '', from: item.starts ? timeAt(zone, item.starts) : '', minutes: item.data.minutes ? String(Math.round(item.data.minutes)) : '', notes: item.data.notes ?? '' } : { day: '', from: '', minutes: '', notes: '' }), put = (p: Partial<typeof s>) => setS({ ...s, ...p });
  const save = () => {
    const t = title.trim(), patch: Patch | null | string = item.type === 'activity' ? sessionPatch(item, { title, ...s }, zone) : !t ? 'Give it a name.' : expires && !isDay(expires) ? 'That isn’t a date.' : t === item.title && expires === (item.data.expires ?? '') ? null : { ...(t === item.title ? {} : { title: t }), ...(expires === (item.data.expires ?? '') ? {} : { data: { expires: expires || null } }) };
    if (typeof patch === 'string') return setError(patch); if (!patch) return onClose();
    try { const c = items.change(item.id, patch); onClose(); did(`“${t}” is changed`, c); } catch (e) { setError(failed(e).message); }
  };
  return <Sheet of="" title={item.type === 'activity' ? 'Change session' : file ? 'Change file' : 'Change route'} onClose={onClose} footer={<Button kind="go" onClick={save}>Save</Button>}>
    <Field label="Name" value={title} onInput={name} onEnter={save} maxLength={500} autoFocus error={error || undefined} />
    {item.type === 'activity' && <><Field label="Day" type="date" value={s.day} onInput={(day) => put({ day })} /><Grid min="small"><Field label="Starts" type="time" value={s.from} onInput={(from) => put({ from })} hint={s.from ? undefined : 'Any time that day'} /><Field label="Minutes" inputMode="numeric" value={s.minutes} onInput={(minutes) => put({ minutes })} /></Grid><Field label="Notes" rows={3} value={s.notes} onInput={(notes) => put({ notes })} /></>}
    {file && <><Field label="Runs out, if it does" type="date" value={expires} onInput={setExpires} /><Text size={2} tone="mut">For a passport, a warranty or a ticket. It’s said beside its name.</Text></>}</Sheet>;
}
