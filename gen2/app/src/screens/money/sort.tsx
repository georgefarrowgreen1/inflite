// What a payment was spent on: where that came from, and a tap to say it was something else. From any payment there is, on any page of Money's and over the app's.
import { useEffect, useState } from 'preact/hooks';
import { Button, Facts, Field, Line, Rows, Sheet, Stack, Text } from '@inflite/ui';
import { items, me, useItem } from '../../data.ts'; import { asks } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { TickRow } from '../../parts/pick.tsx'; import { useWhyNot } from '../../parts/where.tsx';
import { cap, dayShort, money } from '../../parts/words.ts';
import { SORTS, rulesOf, sortAs, sortOf, unsort, usePurse2 } from '../../parts/purse.ts';
import { paidOn } from './payers.ts'; import { isCash, type Cash } from './sums.ts';

/** Opens it over whatever's here. */
export const sortSheet = (id: string): void => { const shut = () => { asks.value = null; }; asks.value = <SortSheet id={id} onClose={shut} />; };
export const sortName = (id: string) => id === 'moved' ? 'Moved' : SORTS.find((s) => s.id === id)?.label ?? cap(id);
const FROM = { you: 'You chose this.', bill: 'It’s one of your bills.', bank: 'From your bank.', name: 'From its name.' } as const;

/** What sort a payment is, and who says so; null when nobody has, and undefined until that's known. `own`: sorts that are only theirs. */
export function useSort(item: Cash | null): { is: { id: string; by: keyof typeof FROM } | null | undefined; own: string[] } {
  const [all, set] = useState<Cash[] | null>(null), id = item?.id; useEffect(() => { if (!id) return; let on = true; void items.all(isCash).then((x) => { if (on) set(x as Cash[]); }, () => {}); return () => { on = false; }; }, [id]);
  if (!item || !all) return { is: undefined, own: [] }; const now = all.map((i) => i.id === item.id ? item : i), rules = rulesOf(now, me.value?.account ?? '');
  return { is: sortOf(item, rules), own: [...new Set(now.flatMap((i) => i.data.sort ? [i.data.sort.as] : []))].filter((x) => x !== 'moved' && !SORTS.some((s) => s.id === x)).sort((a, b) => a.localeCompare(b)).slice(0, 8) };
}

export function SortSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { item: got } = useItem(id), item = got && isCash(got) ? got : null, { zone, today } = useNow(), fixed = useWhyNot(item), { is, own } = useSort(item), { purse } = usePurse2(true), [all, every] = useState(true), [other, type] = useState<string | null>(null);
  if (!item) return <Sheet of="money" title="What it was for" onClose={onClose}>{got === null && <Text>This isn’t here any more.</Text>}</Sheet>;
  const d = item.data, into = d.amount > 0, say = (as: string) => { sortAs(item.id, as, all); onClose(); }, words = other?.trim() ?? '', same = SORTS.find((s) => s.label.toLowerCase() === words.toLowerCase())?.id ?? own.find((x) => x.toLowerCase() === words.toLowerCase());
  const pays = [...(purse?.sorts ?? []).flatMap((s) => s.pays), ...(purse?.loose ?? [])], twice = pays.some((p) => p.id === item.id && p.twice || p.twice === item.id), from = is && FROM[is.by], name = is ? sortName(is.id) : 'Not sorted';
  const one = (as: string, label: string) => <Button key={as} pressed={other === null && is?.id === as} onClick={() => say(as)}>{label}</Button>;
  return <Sheet of="money" title={item.title} onClose={onClose}><Stack>
    <Text>{`${money(d.amount, d.currency)}${into ? ' in' : ''}, ${dayShort(paidOn(item, zone), today)}`}</Text>
    {fixed ? <><Facts items={[['Kind', name], ...(d.account ? [['Account', d.account] as [string, string]] : [])]} />{from && <Text size={2} tone="mut">{from}</Text>}<Text size={2} tone="mut">You can look at this one, but not change it.</Text></>
      : <><Line gap={2}>{!into && <>{SORTS.map((s) => one(s.id, s.label))}{own.map((x) => one(x, sortName(x)))}</>}{one('moved', into ? 'Moved, not earned' : 'Moved, not spent')}{!into && <Button pressed={other !== null} expanded={other !== null} onClick={() => type(other === null ? '' : null)}>Something else</Button>}</Line>
        {other !== null && <><Field label="What it was for" value={other} onInput={type} maxLength={40} autoFocus onEnter={() => { if (words) say(same ?? words); }} /><Button kind="go" disabled={!words} onClick={() => say(same ?? words)}>Save</Button></>}
        <Rows><TickRow label={`Every payment ${into ? 'from' : 'to'} ${item.title}`} detail="Before this one and after it" on={all} onChange={every} /></Rows>
        {from && <Text size={2} tone="mut">{from}</Text>}{is?.by === 'you' && <Button onClick={() => { unsort(item.id); onClose(); }}>Let InFlite sort it</Button>}</>}
    {twice && <Text size={2} tone="mut">Written down, and on your statement. It’s counted once.</Text>}
    <Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>All there is about it</Button></Stack></Sheet>;
}
