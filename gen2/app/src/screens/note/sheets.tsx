// The questions a note asks: what's in a picture, and whether it's sealed.
import { useState } from 'preact/hooks';
import { Banner, Button, Field, Sheet, Stack, Text, say } from '@inflite/ui';
import { failed, items, online } from '../../data.ts';
import type { Keeper } from '../../parts/keeping.ts';
import { fileAt, insideIn, picturesIn, swapped, tooBig, type Doc } from '../../parts/note.ts';
import { fileFrom } from '../../parts/pictures.ts';
import { useUnlock } from '../../parts/locked.tsx';
import { sealWords } from '../../parts/sealed.ts';
import { putUp } from '../../parts/uploads.ts';

export function PictureSheet({ alt, onSave, onRemove, onClose }: { alt: string; onSave: (alt: string) => void; onRemove: () => void; onClose: () => void }) {
  const [v, set] = useState(alt); return <Sheet of="" title="This picture" onClose={onClose} footer={<><Button kind="bad" onClick={onRemove}>Take it out</Button><Button kind="go" onClick={() => onSave(v.trim())}>Save</Button></>}><Field label="What’s in it?" hint="For anyone who can’t see it. A few words will do." value={v} onInput={set} maxLength={300} autoFocus onEnter={() => onSave(v.trim())} /></Sheet>;
}
const kindOf = (i: Doc) => i.data.kind === 'list' ? 'list' : 'note';
export function SealSheet({ item, keep, onClose }: { item: Doc; keep: Keeper; onClose: () => void }) {
  const [busy, set] = useState(false), [error, setError] = useState(''), lock = useUnlock(seal), what = kindOf(item), files = picturesIn(keep.words.value.body).length > 0 || item.links.length > 0;
  async function seal() {
    set(true); setError('');
    try {
      await keep.save(); const w = keep.words.peek(), big = tooBig(w, true); if (big) { setError(`There’s too much in this ${what} to seal it. Split it in two first.`); return; }
      const sealed = await sealWords(item.id, w); await keep.freeze(true); items.change(item.id, { title: what === 'list' ? 'Sealed list' : 'Sealed note', data: { sealed, body: null, checks: null } }, keep.item); say(`This ${what} is sealed`); onClose();
    } catch (e) { void keep.freeze(false); setError(e instanceof Error ? e.message : failed(e).message); } finally { set(false); }
  }
  return <Sheet of="" title={`Seal this ${what}?`} onClose={onClose} footer={<Button kind="go" glyph="lock" disabled={busy || lock.busy} onClick={lock.open}>{busy || lock.busy ? 'Sealing' : 'Seal it'}</Button>}><Stack>{error && <Banner tone="bad">{error}</Banner>}{lock.trouble}{lock.sheet}
    <Text>Only your own devices will be able to open it. InFlite keeps it, but can’t read a word of it, its title included.</Text><Text>So search in Ask and on other people’s devices won’t find it, Ask can’t use it, and it can’t be shared. You can still find it here, on a device that’s open.</Text>
    <Text>Its earlier versions are wiped, and it leaves the older InFlite if it’s there too. If you ever lose every way into your account, nobody can get it back.</Text>{files && <Text tone="mut">Files and pictures that are already with it stay as they are: they aren’t sealed.</Text>}</Stack></Sheet>;
}
export function UnsealSheet({ item, keep, onClose }: { item: Doc; keep: Keeper; onClose: () => void }) {
  const [busy, set] = useState(false), [error, setError] = useState(''), what = kindOf(item), pictures = insideIn(keep.words.value.body), waits = pictures.length > 0 && !online.value;
  async function unseal() {
    set(true); setError('');
    try {
      await keep.save(); const w = keep.words.peek(); let { body } = w; const made: string[] = [], inside = insideIn(body); if (inside.length) { const up = await putUp(inside.map((d, i) => fileFrom(d, `${w.title || 'Picture'}${inside.length > 1 ? ` ${i + 1}` : ''}`)), {}, true); up.forEach((f, i) => { if (f) { body = swapped(body, inside[i]!, fileAt(f.id)); made.push(f.id); } }); if (made.length < inside.length) { setError('Its pictures couldn’t be moved out, so it’s still sealed.'); return; } }
      await keep.freeze(true); items.change(item.id, { title: w.title, data: { sealed: null, body: body || null, checks: w.checks.length || what === 'list' ? w.checks : null }, ...(made.length ? { links: [...new Set([...item.links, ...made])] } : {}) }, keep.item); say(`This ${what} isn’t sealed any more`); onClose();
    } catch (e) { void keep.freeze(false); setError(e instanceof Error ? e.message : failed(e).message); } finally { set(false); }
  }
  return <Sheet of="" title={`Unseal this ${what}?`} onClose={onClose} footer={<Button disabled={busy || waits} onClick={() => { void unseal(); }}>{busy ? 'Unsealing' : 'Unseal it'}</Button>}><Stack>{error && <Banner tone="bad">{error}</Banner>}
    <Text>InFlite will be able to read it from then on. Search will find it, Ask can use it, and you can share it.</Text><Text>It’s still private: nobody else sees it until you share it. You can seal it again whenever you like.</Text>{waits && <Text tone="mut">Its pictures become files in your Library, which needs a connection.</Text>}</Stack></Sheet>;
}
