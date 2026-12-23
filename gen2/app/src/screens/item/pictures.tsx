// Looking at a picture over the whole screen, and at the others kept in the same place. Fetched when someone first looks at one.
import { useEffect, useState } from 'preact/hooks';
import { Viewer, type MenuItem, type ViewItem } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { items, online, useItem } from '../../data.ts';
import { showsAs } from '../../parts/facts.ts';
import { sizeName } from '../../parts/words.ts';
import { srcOf } from '../../parts/kept-files.ts';
import { go } from '../../router.ts';
import { ShareOut, inReach, saveAs, sendable, shownAt } from './file.tsx';
import type { AFile } from './plain.ts';

const isPicture = (i: Item): i is AFile => i.type === 'document' && i.data.kind === 'file' && !!i.data.file && showsAs(i.data.mime) === 'picture';
/** `item`: the one whose page is open. The rest are those in its folder, or straight in the Library as it is, seen by the same people, in the order the Library has them. `onShare`: shows who can see that one. */
export function Pictures({ item, onShare, onClose }: { item: AFile; onShare?: () => void; onClose: () => void }) {
  const [{ all, at }, set] = useState({ all: [item], at: 0 }), [sharing, share] = useState(false);
  // (as they were when it was opened: one that's added meanwhile doesn't move what's being looked at)
  useEffect(() => { let on = true; void items.all((i) => isPicture(i) && i.space === item.space && (i.data.folder ?? '') === (item.data.folder ?? '')).then((x) => { const all = (x as AFile[]).sort((a, b) => b.updated.localeCompare(a.updated) || (a.id < b.id ? 1 : -1)), n = all.findIndex((i) => i.id === item.id); if (on && n >= 0) set({ all, at: n }); }, () => {}); return () => { on = false; }; }, []);
  const was = all[at]!, live = useItem(was.id).item, one = live && isPicture(live) ? live : was, gone = live === null;
  // (removed, here or by somebody else, while it was being looked at)
  useEffect(() => { if (!gone) return; if (all.length < 2 || was.id === item.id) onClose(); else set({ all: all.filter((i) => i.id !== was.id), at: Math.max(0, at - 1) }); }, [gone, was.id]);
  const views = all.map((i, n): ViewItem => { const it = n === at ? one : i, near = Math.abs(n - at) < 2, can = near && inReach(it); return { id: it.id, kind: 'picture', name: it.title || 'Untitled', detail: it.data.size ? sizeName(it.data.size) : undefined, src: can ? shownAt(it) : undefined, state: near && !can ? 'away' : 'coming' }; });
  const src = srcOf(one), can = inReach(one), page = () => { onClose(); go(`/file/${one.id}`); };
  const actions: MenuItem[] = [...(can && src ? [{ label: 'Download', glyph: 'fell' as const, onPick: () => saveAs(src, one.title) }] : []), ...sendable(one, { can, onShare: one.id === item.id ? onShare : undefined, share: () => share(true) }).map((x) => ({ ...x, onPick: () => { if (x.glyph === 'mail') onClose(); x.onPick!(); } })), ...(one.id === item.id ? [] : [{ label: 'Go to its page', glyph: 'file' as const, onPick: page }])];
  return <><Viewer items={views} at={at} onAt={(n) => set({ all, at: n })} onClose={onClose} actions={actions} />{sharing && <ShareOut item={one} onClose={() => share(false)} />}</>;
}
