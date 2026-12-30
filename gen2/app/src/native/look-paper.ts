// Light or dark, the app's icon, and what it's all said in, for the app to draw. The words are the web's own (../screens/settings/you.tsx, ../parts/units.tsx). Pure.
import { list } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { TuneParts } from './parts-tune.ts';
import { NEEDS, UP, set } from './tune-bits.ts';

type Theme = 'auto' | 'light' | 'dark';
export interface LookIn {
  theme: Theme; /** which icon it has, where this app can change it */ icon?: string | undefined; icons: { value: string; label: string }[]; units: { id: string; label: string; on: string; options: { value: string; label: string }[] }[]; unitsSaid: string; /** what Today leaves out, in words */ today: string;
  beside: { id: string; label: string; on: boolean }[]; besideSaid: string; off: boolean; notes: Part[]; /** what went wrong */ wrong?: string | undefined;
}
const LOOKS: Extract<TuneParts, { k: 'looks' }>['items'] = [{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'auto', label: 'Automatic' }];
export const themeOf = (v: string | undefined): Theme | null => v === 'auto' || v === 'light' || v === 'dark' ? v : null;
export function lookPaper(o: LookIn): Page {
  const stop = o.off ? { off: true } : {};
  return { title: 'Look and icon', look: 'plain', up: UP, parts: [...o.notes, ...NEEDS('Changing these needs a connection.', o.off), ...(o.wrong ? [{ id: 'wrong', k: 'note', text: o.wrong, bad: true } satisfies Part] : []),
    { id: 'theme', k: 'looks', label: 'Light or dark', on: o.theme, items: LOOKS }, { id: 'follows', k: 'say', text: 'Automatic follows this iPhone. Text follows the size you’ve chosen in its settings.', quiet: true },
    ...(o.icon ? [{ id: 'icon', k: 'icons', title: 'Icon', on: o.icon, items: o.icons.map((i) => ({ id: i.value, label: i.label })) } satisfies Part] : []),
    ...set('units', o.units.map((u) => ({ id: u.id, title: u.label, pick: { id: `unit:${u.id}`, on: u.on, items: u.options.map((x) => ({ id: x.value, label: x.label })), ...stop } })), { title: 'Units', says: o.unitsSaid }),
    ...set('today', [{ id: 'shows', title: 'What Today shows', detail: o.today || 'Everything', press: 'shows' }]),
    ...list('beside', o.beside.map((b) => ({ id: `in:${b.id}`, title: b.label, turn: { id: `pin:${b.id}`, on: b.on, ...stop } })), { fold: 'Beside the places' }), { id: 'wide', k: 'say', text: o.besideSaid, quiet: true }] };
}
