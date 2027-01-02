// Somebody locked out who chose this person to help, and somebody being let in as them, for the app to draw over a page of Settings. Helping is the web's own two steps, on a sheet (../parts/help-asked.tsx).
import { Sheet, Stack, say as pass } from '@inflite/ui';
import { call, confirmThen, online, refresh, useRoute } from '../data.ts';
import { heldSaid, type Held } from '../parts/getting-in.ts';
import { HelpAsked, fromSaid } from '../parts/help-asked.tsx';
import { useNow } from '../parts/now.ts';
import { whenSaid } from '../parts/said.ts';
import type { Does } from './made.ts';
import type { Part } from './paper.ts';
import { sheet, tried } from './wires.tsx';

export const askedPart = (name: string, n: number): Part[] => n ? [{ id: 'asked', k: 'note', text: n === 1 ? `Someone says they’re ${name}, and is locked out` : `${n} people say they’re locked out, and chose you to help`, acts: [{ id: 'asked:see', label: 'Help them' }] }] : [];
export const heldParts = (held: readonly Held[], now: number, zone: string, off: boolean): Part[] => held.map((h): Part => { const s = heldSaid(h); return { id: `held:${h.id}`, k: 'note', bad: true, text: `${s.title}. ${s.can} ${Date.parse(h.from) > now ? fromSaid(h.from, zone, now) : 'now'}. It began ${whenSaid(h.at, zone, now)}${h.where ? `, near ${h.where}` : ''}. ${s.wrong}`, acts: [{ id: `stop:${h.id}`, label: 'Stop them', kind: 'danger', ...(off ? { off: true as const } : {}) }] }; });
/** What's said of both, and what each does. `held`: from access.list, where the page has it. */
export function useAsked(held: readonly Held[] | undefined): { parts: Part[]; does: Does } {
  const asks = useRoute('recover.asks', {}, { keep: false, every: 10e3 }).data?.asks ?? [], { now, zone } = useNow(), all = held ?? [];
  return { parts: [...heldParts(all, now, zone, !online.value), ...askedPart(asks[0] ? asks[0].was ?? asks[0].name : '', asks.length)], does: {
    'asked:see': () => sheet((shut) => <Sheet of="" title="Locked out" onClose={shut}><Stack><HelpAsked /></Stack></Sheet>),
    ...Object.fromEntries(all.map((h) => [`stop:${h.id}`, () => tried(async () => { await confirmThen(() => call('recover.refuse', { params: { id: h.id } })); await refresh((n) => n === 'access.list'); pass('They’ve been stopped'); })])) } };
}
