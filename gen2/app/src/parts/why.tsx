// Why something is where it is, and everything that's happened to it, each with the way back.
import { useState } from 'preact/hooks';
import { me } from '../data.ts';
import { Button, Changed, Label, Row, Rows } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { putBack } from './acts.tsx';
import type { Entry } from './kinds.ts';
import { useNames } from './names.ts';
import { useNow } from './now.ts';
import { changedSaid, entrySaid, stillNews } from './said.ts';
import { useWhyNot } from './where.tsx';

/** The line on an item that a rule, Ask, another person or a connection put where it is, for a week: after that it's only in its History. Nothing when it was you. */
export function Because({ item, onUndone }: { item: Pick<Item, 'because' | 'space' | 'readonly'> & Partial<Pick<Item, 'owner'>>; onUndone?: () => void }) {
  const { zone, now } = useNow(), { of } = useNames(), b = item.because, whose = item.owner && item.owner !== me.value?.account ? of(item.owner) : undefined, fixed = useWhyNot(b?.by === 'rule' ? { space: item.space } : item), [busy, set] = useState(false); if (!stillNews(b, now)) return null;
  const undo = async () => { if (busy) return; set(true); if (await putBack(b.journal!)) onUndone?.(); set(false); };
  return <Changed onUndo={b.undo && b.journal && !fixed ? () => { void undo(); } : undefined}>{changedSaid(b, zone, now, whose)}</Changed>;
}
/** Every change, newest first: who, when and why, with Undo where there's a way back. `few` shows that many to begin with. */
export function History({ entries, label = 'History', few = 4, onUndone }: { entries: Entry[]; label?: string | null; few?: number; onUndone?: () => void }) {
  const { zone, now } = useNow(), [all, show] = useState(false), [busy, set] = useState(''), seen = all ? entries : entries.slice(0, few); if (!entries.length) return null;
  const undo = async (id: string) => { if (busy) return; set(id); if (await putBack(id)) onUndone?.(); set(''); };
  return <div>{label && <Label>{label}</Label>}<Rows>{seen.map((e) => <Row key={e.id} wrap title={e.say} detail={`${entrySaid(e, zone, now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`} end={e.undo === 'can' ? <Button disabled={busy === e.id} label={`Undo: ${e.say}`} onClick={() => { void undo(e.id); }}>Undo</Button> : e.undo === 'done' ? 'Undone' : undefined} />)}</Rows>
    {entries.length > seen.length && <Button kind="plain" onClick={() => show(true)}>{`Show all ${entries.length}`}</Button>}</div>;
}
