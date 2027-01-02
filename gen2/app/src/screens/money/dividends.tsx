// What Dividends and Looking ahead both begin from: the question, asked again by itself while some prices are still on their way, and
// what each says when there's nothing to work it out from.
import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button, Empty, Stack, Text } from '@inflite/ui';
import { online, useRoute, type Read } from '../../data.ts'; import { Ready } from '../../parts/state.tsx'; import { listOf } from '../../parts/words.ts';
import type { Dividends } from './earn.ts'; import { isCash, type Answer } from './sums.ts';

/** How long after an answer with old or missing prices it asks again, in seconds. After the last it waits to be opened again. */
const AGAIN = [4, 12, 40];
/** What they've been paid and may be. `holds`: whether they have anything that could pay one, without which nobody's asked. */
export function useDividends(m: Answer | undefined): { holds: boolean; r: Read<Dividends> } {
  const holds = !!m && (!!m.investments?.holdings.length || m.kept.filter(isCash).some((i) => i.data.kind === 'holding')), r = useRoute('money.income', holds ? {} : null), tried = useRef(0), late = !!r.data?.stale && online.value;
  useEffect(() => { if (!late) { tried.current = 0; return; } const s = AGAIN[tried.current]; if (s === undefined) return; const t = setTimeout(() => { tried.current++; void r.refresh(); }, s * 1000); return () => clearTimeout(t); }, [late, r.at]); return { holds, r };
}
export function WithDividends({ m, children }: { m: Answer; children: (r: Dividends, /** some prices haven't come, so what isn't there may only not be known */ unsure: boolean) => ComponentChildren }) {
  const { holds, r } = useDividends(m);
  if (!holds) return <Empty title="Nothing here to pay dividends yet" action={<Button href="/money/held">Go to Investments</Button>}>Add what you hold, with its symbol. Then what it has paid you, and what it may, is worked out here.</Empty>;
  return <Ready of={r} what="This page">{(data) => <Stack gap={4}>{children(data, !!data.stale || !!r.error)}<Notes r={data} m={m} /></Stack>}</Ready>;
}
/** In place of saying there's nothing, when it's only that nobody could be asked. */
export const Unsure = () => <Empty title="Not known just now">What these pay comes with their prices. It’s here again once they answer.</Empty>;
const few = (names: string[]) => names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : listOf(names);
/** What isn't in it and why, that some of it's old, and whose prices they are. */
export const notesSaid = (r: Dividends, m: Answer, on: boolean): string[] => [r.left.length > 0 && `Not in any of this: ${few(r.left)}. Nobody could say what ${r.left.length === 1 ? 'it pays' : 'they pay'}.`, r.stale && (on ? 'Some prices haven’t come yet, so this may change in a moment.' : 'Some of this is from the last prices there were.'), m.investments?.credit].filter((x): x is string => !!x);
const Notes = ({ r, m }: { r: Dividends; m: Answer }) => <Stack gap={2}>{notesSaid(r, m, online.value).map((x) => <Text key={x} size={2} tone="mut">{x}</Text>)}</Stack>;
