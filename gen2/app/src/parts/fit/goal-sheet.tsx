// Setting a goal, changing it and letting it go, wherever goals are shown: Fitness in Settings, and Engine for what they can hold.
import { useState } from 'preact/hooks';
import type { Goal } from '@inflite/contract';
import { Button, Choice, Field, Select, Sheet, Stack, say } from '@inflite/ui';
import { call, failed, newId, online, refresh } from '../../data.ts';
import { Trouble, useDoing } from '../doing.tsx'; import { useNow } from '../now.ts'; import { NeedsConnection } from '../state.tsx'; import { dateName, isDay } from '../words.ts';
import { KINDS, PER, aimOf, bodyOf, goalSaid, goalWrong, held, sportsIn, valueSaid, wholeOf, type Aim } from './goals.ts';
import { SheetIs } from '../sheet-is.tsx';

const again = () => refresh((n) => n === 'fitness.get');
const back = (g: Goal) => { void call('goals.set', { params: { id: g.id }, body: wholeOf(g) }).then(again, (e: unknown) => say(`It couldn’t be put back. ${failed(e).message}`)); };
/** After "Your goal is": "to ride 100 km a week", "3 runs a week". */
const inside = (s: string) => /^[A-Z][a-z]/.test(s) ? `to ${s.charAt(0).toLowerCase()}${s.slice(1)}` : s;

export function GoalSheet({ was, kinds, ftp, onClose }: { was?: Goal; /** the only kinds it may be, the likeliest first; any, when it isn't said */ kinds?: Aim['kind'][]; /** theirs now, to go by */ ftp?: number; onClose: () => void }) {
  const { today } = useNow(), first = kinds?.[0] ?? 'distance', all = KINDS.filter((k) => !kinds || kinds.includes(k.value) || k.value === was?.kind), [id] = useState(() => was?.id ?? `gol_${newId('key')}`), [a, set] = useState<Aim>(() => was ? aimOf(was) : { kind: first, sport: '', value: '', per: held(first) ? 'by' : 'week', by: '' }), [tried, tryIt] = useState(false), doing = useDoing(), wrong = goalWrong(a, today, was?.by), power = held(a.kind), off = !!doing.busy || !online.value;
  const change = (x: Partial<Aim>) => { set({ ...a, ...x }); doing.clear(); }, told = (f: 'value' | 'by') => tried && wrong?.field === f ? wrong.say : doing.error?.field === f ? doing.error.message : undefined;
  const save = () => { if (wrong) return tryIt(true); void doing.run(() => call('goals.set', { params: { id }, body: bodyOf(a, was) })).then((r) => { if (!r.ok) return; void again(); onClose(); say(`${was ? 'Your goal is now' : 'Your goal is'} ${inside(goalSaid(r.got.goal, today))}`, was && (() => back(was))); }); };
  const remove = () => void doing.run(() => call('goals.remove', { params: { id } }), 'off').then((r) => { if (!r.ok) return; void again(); onClose(); say('That goal is gone', was && (() => back(was))); });
  return <Sheet of="" title={was ? 'Your goal' : 'Set a goal'} onClose={onClose} footer={<>{was && <Button glyph="bin" disabled={off} onClick={remove}>Remove</Button>}<Button kind="go" disabled={off} onClick={save}>{doing.busy === 'yes' ? 'Saving' : was ? 'Save' : 'Set it'}</Button></>}><SheetIs a="f" /><Stack><Trouble of={doing.error} but={['value', 'by']} />
    {all.length > 1 && <Select label="What for" value={a.kind} options={all} onChange={(kind) => change({ kind, value: '', sport: sportsIn(kind).some((s) => s.value === a.sport) ? a.sport : '', ...(held(kind) ? { per: 'by' as const } : power ? { per: 'week' as const } : {}) })} />}
    {!power && <Select label="Of what" value={a.sport} options={sportsIn(a.kind)} onChange={(sport) => change({ sport })} />}<Field label={valueSaid(a.kind)} hint={a.kind === 'ftp' && ftp ? `It’s ${Math.round(ftp)} now.` : undefined} value={a.value} inputMode="decimal" autoFocus={!was} onInput={(value) => change({ value })} error={told('value')} onEnter={save} />
    {!power && <Choice label="Over how long" value={a.per} options={PER} onChange={(per) => change({ per })} />}{(power || a.per === 'by') && <Field label="By" type="date" min={today} value={a.by} hint={power ? 'Leave it empty if there’s no day.' : isDay(a.by) && a.by >= today ? `It counts from today to ${dateName(a.by, today)}.` : undefined} onInput={(by) => change({ by })} error={told('by')} />}<NeedsConnection>This needs a connection.</NeedsConnection></Stack></Sheet>;
}
