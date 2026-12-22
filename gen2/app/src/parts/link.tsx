// Putting two things together: a file from this device, or anything someone has already.
import { useState } from 'preact/hooks';
import { Field, FileButton, Label, Row, Rows, Sheet, Text } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, online, useRoute } from '../data.ts';
import { kindName } from './kinds.ts';
import { Uploads, useSettled, useUploads } from './pick.tsx';

/** Links `other` to an item, and says so. */
export function link(item: Item, other: { id: string; title?: string }): void {
  if (item.links.includes(other.id) || item.id === other.id) return; try { did(`“${other.title || 'That'}” goes with it now`, items.change(item.id, { links: [...item.links, other.id] })); } catch (e) { did(failed(e).message); }
}
export function LinkSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const [q, set] = useState(''), asked = useSettled(q.trim()), recent = useRoute('library.get', { query: {} }), search = useRoute('search', asked ? { query: { q: asked } } : null, { keep: false, hold: true }), done = (x: { id: string; title?: string }) => { onClose(); link(item, x); }, up = useUploads(item.space === 'me' ? {} : { space: item.space }, done);
  const all = ((asked ? search.data?.results : recent.data?.items) ?? []).filter((x) => x.id !== item.id && !item.links.includes(x.id)).slice(0, 12);
  return <Sheet title="What goes with it?" onClose={onClose}><FileButton onPick={(f) => up.put(f.slice(0, 1))} disabled={!online.value} wide>A file from this device</FileButton><Uploads all={up.all} />{!online.value && <Text size={2} tone="mut">Adding a file, and searching, need a connection.</Text>}
    <Field label="Or something you have already" type="search" value={q} onInput={set} placeholder="A note, an event, a place" />
    {all.length > 0 ? <div><Label>{asked ? 'Found' : 'Lately'}</Label><Rows>{all.map((x) => <Row key={x.id} title={x.title || 'Untitled'} detail={x.detail} end={kindName(x) === 'Document' ? undefined : kindName(x)} onOpen={() => done(x)} />)}</Rows></div> : asked && search.data && <Text size={2} tone="mut">Nothing you have is called that.</Text>}</Sheet>;
}
