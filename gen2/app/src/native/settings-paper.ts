// What's on Settings, in the app's own page for it (settings.tsx): the web's own list (../screens/settings/rows.ts), in the same order. Nothing in it is done in
// one press but signing out, so there are no switches here: each of them is on the page it's about. Pure.
import type { ListRow } from '../screens/settings/rows.ts';
import { list } from './bits.ts';
import type { Face, Paper, Part } from './paper.ts';

export interface SettingsIn { name: string; first: string; face: Face; phone: string; groups: { label: string; rows: ListRow[] }[]; /** what's left of setting up */ left: { id: string; title: string; detail?: string; href: string }[]; leaving: boolean; notes: Part[] }
export const settingsPaper = (o: SettingsIn): Omit<Paper, 'at'> => ({ title: 'Settings', look: 'plain', parts: [...o.notes,
  ...list('setup', o.left.map((x) => ({ id: `setup:${x.id}`, title: x.title, ...(x.detail ? { detail: x.detail } : {}), href: x.href })), { fold: `Finish setting up: ${o.left.length === 1 ? '1 thing' : `${o.left.length} things`} left` }),
  ...list('you', [{ id: 'you', title: o.name, detail: o.first, face: o.face, href: '/settings/you' }]), ...list('phone', [{ id: 'iphone', title: 'This iPhone', detail: o.phone, glyph: 'gear', href: '/settings/iphone' }]),
  ...o.groups.flatMap((g) => list(g.label.toLowerCase().replaceAll(' ', '-'), g.rows.map(({ id, title, detail, glyph, href }) => ({ id, title, ...(detail ? { detail } : {}), glyph, ...(href ? { href } : { acts: [{ id, label: 'Write to us' }] }) })), { title: g.label })),
  { id: 'out', k: 'acts', acts: [{ id: 'out', label: o.leaving ? 'Signing out' : 'Sign out', kind: 'plain', ...(o.leaving ? { off: true } : {}) }] }] });
