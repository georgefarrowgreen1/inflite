// What every one of Money's own forms has: what's typed, what's wrong with it, the questions they all ask, and the sheet they're in.
import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Button, Field, Select, Sheet, Stack, Text } from '@inflite/ui';
import { did, failed, items } from '../../data.ts';
import { useNow } from '../../parts/now.ts'; import { SpacePick } from '../../parts/where.tsx';
import { blank, draftOf, itemFrom, patchFrom, wrongWith, type Draft, type Form, type Wrong } from './forms.ts';
import type { Cash } from './sums.ts';

const MONEY = ['GBP', 'EUR', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'JPY', 'AUD', 'CAD'];
export const currencies = (own: string) => [...new Set([...MONEY, own])].map((c) => ({ value: c, label: c }));

const TITLES: Record<Form, [string, string]> = { payment: ['Add a payment', 'Change this payment'], account: ['Add an account', 'Change this account'], holding: ['Add an investment', 'Change this investment'] };
export interface Writing { form: Form; item?: Cash; d: Draft; set: (p: Partial<Draft>) => void; wrong: Wrong; today: string; space: string; setSpace: (s: string) => void; error: string; /** asked to close with something typed that isn't saved */ leaving: boolean; stay: () => void; leave: () => void; close: () => void; save: () => void }
export function useForm({ form, item, live, day, start, onClose, onDone }: { form: Form; item?: Cash; /** what a new one has in it to begin with */ start?: Partial<Draft>; /** its worth is its price's to say */ live?: boolean; /** what's asked for is how it is on this day, and not on the one it was last written for */ day?: string; onClose: () => void; /** once it's added, in place of closing */ onDone?: (id: string) => void }): Writing {
  const { today, zone } = useNow(), first = useRef(item ? { ...draftOf(item, zone), ...(day ? { day } : {}) } : { ...blank(form, today), ...start }).current, [d, setD] = useState<Draft>(first), [space, setSpace] = useState('me'), [tried, setTried] = useState(false), [leaving, setLeaving] = useState(false), [error, setError] = useState(''), wrong = tried ? wrongWith(d, today, live, item) : {};
  const save = () => {
    if (Object.keys(wrongWith(d, today, live, item)).length) { setTried(true); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus())); return; }
    try { const name = d.name.trim(); if (item) { const p = patchFrom(d, item, zone, live); if (p) did(`“${name}” is changed`, items.change(item.id, p)); } else { const c = items.make({ ...itemFrom(d), space }); did(`“${name}” is added`, c); if (onDone) return onDone(c.id); } onClose(); } catch (e) { setError(failed(e).message); }
  };
  return { form, item, d, set: (p) => setD((x) => ({ ...x, ...p })), wrong, today, space, setSpace, error, leaving, stay: () => setLeaving(false), leave: onClose, close: () => { if (!leaving && JSON.stringify(d) !== JSON.stringify(first)) setLeaving(true); else onClose(); }, save };
}
export const FormFrame = ({ of: f, children }: { of: Writing; children: ComponentChildren }) => <Sheet of="money" title={f.leaving ? 'Leave without saving?' : TITLES[f.form][f.item ? 1 : 0]} onClose={f.close} footer={f.leaving ? <><Button onClick={f.stay}>Keep going</Button><Button kind="bad" onClick={f.leave}>Leave</Button></> : <Button kind="go" onClick={f.save}>{f.item ? 'Save' : 'Add'}</Button>}><Stack>
  {f.error && <Text tone="bad" live>{f.error}</Text>}{children}{!f.item && <SpacePick value={f.space} onChange={f.setSpace} />}</Stack></Sheet>;
/** How much, in what, and on what day. */
export const AmountOnDay = ({ of: f, amount, day, hint }: { of: Writing; amount: string; day: string; hint?: string }) => <><Field label={amount} value={f.d.amount} onInput={(v) => f.set({ amount: v })} inputMode="decimal" error={f.wrong.amount} /><Select label="Currency" value={f.d.currency} onChange={(v) => f.set({ currency: v })} options={currencies(f.d.currency)} /><Field label={day} type="date" max={f.today} value={f.d.day} onInput={(v) => f.set({ day: v })} error={f.wrong.day} hint={hint} /></>;
