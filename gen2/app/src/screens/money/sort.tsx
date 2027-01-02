// What a payment was spent on: where that came from, and a tap to say it was something else. From any payment there is, on any page of Money's and over the app's.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Facts, Field, Line, Rows, Sheet, Stack, Text } from '@inflite/ui';
import { items, me, useItem } from '../../data.ts'; import { asks } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { TickRow } from '../../parts/pick.tsx'; import { useWhyNot } from '../../parts/where.tsx';
import { cap, dayShort, money } from '../../parts/words.ts';
import { SORTS, rulesOf, sortAs, sortOf, unsort, usePurse2 } from '../../parts/purse.ts';
import { keyOf } from '@inflite/purse/sorts.ts'; import { paidOn } from './payers.ts'; import { isCash, type Cash } from './sums.ts';

/** Opens it over whatever's here. */
export const sortSheet = (id: string): void => { const shut = () => { asks.value = null; }; asks.value = <SortSheet id={id} onClose={shut} />; };
/** What a sort's called, by its id alone: InFlite's own have names, and anybody's own is its words. */
export const sortName = (id: string) => id === 'moved' ? 'Moved' : SORTS.find((s) => s.id === id)?.label ?? cap(id.replaceAll('-', ' '));
const FROM = { you: 'You chose this.', bill: 'It’s one of your bills.', bank: 'From your bank.', name: 'From its name.', pair: 'It went from one of your accounts to another.' } as const;

export interface Is { id: string; label: string; by: keyof typeof FROM }
/** What sort a payment is, and who says so; null when nobody has, and undefined until that's known. `own`: sorts there are here that aren't InFlite's, theirs or their bank's. */
export function useSort(item: Cash | null): { is: Is | null | undefined; own: { id: string; label: string }[] } {
  const [all, set] = useState<Cash[] | null>(null), id = item?.id, mine = me.value?.account ?? ''; useEffect(() => { if (!id) return; let on = true; void items.all(isCash).then((x) => { if (on) set(x as Cash[]); }, () => {}); return () => { on = false; }; }, [id]);
  const { purse } = usePurse2(!!id), between = !!id && !!purse?.between?.includes(id);
  return useMemo(() => {
    if (!item || !all) return { is: undefined, own: [] }; const now = all.map((i) => i.id === item.id ? item : i), rules = rulesOf(now, mine), /* (one they've said is none of them is theirs to take back too) */ of = (i: Cash): Is | null => sortOf(i, rules) ?? (i.data.sort || rules.said.has(keyOf(i.data.payee || i.title)) ? { id: 'other', label: 'Other', by: 'you' } : null), own = new Map<string, string>();
    for (const i of now) if (i.data.sort || i.data.category) { const s = of(i); if (s && s.id !== 'moved' && s.id !== 'other' && !SORTS.some((x) => x.id === s.id)) own.set(s.id, s.label); }
    return { is: of(item) ?? (between ? { id: 'moved', label: 'Moved', by: 'pair' } : null), own: [...own].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)).slice(0, 8) };
  }, [item, all, mine, between]);
}

export function SortSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { item: got } = useItem(id), item = got && isCash(got) ? got : null, { zone, today } = useNow(), fixed = useWhyNot(item), { is, own } = useSort(item), { purse } = usePurse2(true), [all, every] = useState(true), [other, type] = useState<string | null>(null);
  if (!item) return <Sheet of="money" title="What it was for" onClose={onClose}>{got === null && <Text>This isn’t here any more.</Text>}</Sheet>;
  const d = item.data, into = d.amount > 0, say = (as: string) => { sortAs(item.id, as, all); onClose(); }, words = other?.trim() ?? '', same = SORTS.find((s) => s.label.toLowerCase() === words.toLowerCase())?.id ?? own.find((x) => x.label.toLowerCase() === words.toLowerCase())?.label;
  const pays = [...(purse?.sorts ?? []).flatMap((s) => s.pays), ...(purse?.loose ?? [])], twice = pays.some((p) => p.id === item.id && p.twice || p.twice === item.id), from = is && FROM[is.by], name = is?.label ?? 'Not sorted';
  const one = (id: string, label: string, as = id) => <Button key={id} pressed={other === null && is?.id === id} onClick={() => say(as)}>{label}</Button>;
  return <Sheet of="money" title={item.title} onClose={onClose}><Stack>
    <Text>{`${money(d.amount, d.currency)}${into ? ' in' : ''}, ${dayShort(paidOn(item, zone), today)}`}</Text>
    {fixed ? <><Facts items={[['Kind', name], ...(d.account ? [['Account', d.account] as [string, string]] : [])]} />{from && <Text size={2} tone="mut">{from}</Text>}<Text size={2} tone="mut">You can look at this one, but not change it.</Text></>
      : <><Line gap={2}>{!into && <>{SORTS.map((s) => one(s.id, s.label))}{own.map((x) => one(x.id, x.label, x.label))}</>}{one('moved', into ? 'Moved, not earned' : 'Moved, not spent')}{!into && <Button pressed={other !== null} expanded={other !== null} onClick={() => type(other === null ? '' : null)}>Something else</Button>}</Line>
        {other !== null && <><Field label="What it was for" value={other} onInput={type} maxLength={40} autoFocus onEnter={() => { if (words) say(same ?? words); }} /><Button kind="go" disabled={!words} onClick={() => say(same ?? words)}>Save</Button></>}
        <Rows><TickRow label={`Every payment ${into ? 'from' : 'to'} ${item.title}`} detail="Before this one and after it" on={all} onChange={every} /></Rows>
        {from && <Text size={2} tone="mut">{from}</Text>}{is?.by === 'you' && <Button onClick={() => { unsort(item.id); onClose(); }}>Let InFlite sort it</Button>}</>}
    {twice && <Text size={2} tone="mut">Written down, and on your statement. It’s counted once.</Text>}
    <Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>All there is about it</Button></Stack></Sheet>;
}
