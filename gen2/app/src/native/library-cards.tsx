// What the last few things in Library look like, for its cards: a note's first lines, a route's shape, a picture. Each is asked for by itself, and is from
// this device where it's here. A sealed one is never asked for.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChild } from 'preact';
import { useItem } from '../data.ts';
import { shownAt } from '../screens/item/file.tsx';
import type { Kept } from './library-paper.ts';
import { wordsIn, type Inside } from './library-look.ts';
import { markOf } from './routes-paper.ts';
import { picOf } from './wires.tsx';

const ASKED = new Set(['note', 'list', 'file', 'route']);
type AFile = Parameters<typeof shownAt>[0];
function Look({ id, on }: { id: string; on: (id: string, is: Inside) => void }) {
  const { item: i } = useItem(id), d = i?.type === 'document' && !i.data.sealed ? i.data : undefined, src = d?.kind === 'file' && d.mime?.startsWith('image/') ? shownAt(i as AFile, { card: true }) : undefined;
  const is: Inside = !d ? {} : d.kind === 'route' ? { line: markOf(i as Parameters<typeof markOf>[0]) } : d.kind === 'file' ? { pic: picOf(src) } : { words: wordsIn(d) }, key = JSON.stringify(is);
  useEffect(() => { on(id, is); }, [key]); return null;
}
/** What's in each, by its id, as it comes; and what has to be drawn for them to be asked for. */
export function useInside(all: Kept[]): { inside: ReadonlyMap<string, Inside>; draws: ComponentChild } {
  const [inside, put] = useState<ReadonlyMap<string, Inside>>(new Map());
  return { inside, draws: <>{all.filter((x) => x.type === 'document' && !x.sealed && ASKED.has(x.kind ?? '')).map((x) => <Look key={x.id} id={x.id} on={(id, is) => put((was) => new Map(was).set(id, is))} />)}</> };
}
