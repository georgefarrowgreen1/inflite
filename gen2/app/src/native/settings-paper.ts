// What's on Settings, in the app's own page for it (settings.tsx): the web's own list (../screens/settings/rows.ts). Nothing in it is done in one press but
// signing out, so there are no switches here: each of them is on the page it's about. An app with the glass look has it in a few calm cards, what's opened least
// folded away under what it's about; an older one has it in the web's own order. Pure.
import type { ListRow } from '../screens/settings/rows.ts';
import { list } from './bits.ts';
import type { Face, Paper, Part, Row } from './paper.ts';

export interface SettingsIn {
  name: string; first: string; face: Face; phone: string; groups: { label: string; rows: ListRow[] }[]; /** what's left of setting up */ left: { id: string; title: string; detail?: string; href: string }[]; leaving: boolean; notes: Part[];
  /** the app has the glass look, and what's said at the end of a row in it: how it looks, whether this iPhone's told things (and when each morning), and what's connected */ glassy?: boolean; theme?: string; notifying?: string | null; morning?: string | null; links?: number; /** the one connection that needs them, in words */ hurt?: string; /** they may never have kept their recovery key */ unwritten?: boolean;
}
const THEMES: Record<string, string> = { auto: 'Automatic', light: 'Light', dark: 'Dark' }, TOLD: Record<string, string> = { on: 'On', lost: 'Stopped' };
const rowOf = ({ id, title, detail, glyph, href }: ListRow): Row => ({ id, title, ...(detail ? { detail } : {}), glyph, ...(href ? { href } : { acts: [{ id, label: 'Report it' }] }) });
const outOf = (o: SettingsIn): Part => ({ id: 'out', k: 'acts', acts: [{ id: 'out', label: o.leaving ? 'Signing out' : 'Sign out', kind: 'plain', ...(o.leaving ? { off: true } : {}) }] });

/** The cards. What's before the colon in a part's id is the card it's on, which the app draws as one (SettingsPage.swift): each of the rest is a row there, or a fold that opens where it is. */
function calm(o: SettingsIn): Part[] {
  const all = new Map(o.groups.flatMap((g) => g.rows).map((r) => [r.id, r])), take = (id: string, to: Partial<Row> = {}): Row[] => { const r = all.get(id); if (!r) return []; all.delete(id); return [{ ...rowOf(r), ...to }]; }, only = (id: string, to: Partial<Row> = {}): Row[] => take(id, to).map(({ detail: _, ...r }) => ({ ...r, ...(to.detail ? { detail: to.detail } : {}) }));
  // (a computer's keys are nothing to somebody with a phone in their hand)
  all.delete('shortcuts'); const phone: Row = { id: 'iphone', title: 'This iPhone', detail: o.phone, glyph: 'gear', href: '/settings/iphone' }, told = o.notifying ? TOLD[o.notifying] ?? 'Off' : undefined, theme = THEMES[o.theme ?? ''];
  const up = o.unwritten ? take('recovery', { tone: 'late' }) : [], bell = only('notifications', { ...(told ? { end: told } : {}), ...(o.morning ? { detail: `Morning summary at ${o.morning}` } : {}) }), look = only('look', { title: 'Look and icon', glyph: 'sunrise', ...(theme ? { end: theme } : {}) }), lock = all.get('lock'), face = take('lock', lock?.detail ? { end: lock.detail } : {}).map(({ detail: _, ...r }) => r);
  const day = [...take('rules'), ...take('changes'), ...take('likes')], others = [...take('chats'), ...take('spaces'), ...take('invitations'), ...take('people')], mail = take('mail'), fitness = take('fitness');
  const links = only('connections', o.hurt ? { detail: o.hurt, tone: 'late' } : o.links ? { end: `${o.links}` } : {}), ai = [...take('assistants'), ...take('jobs'), ...take('tools')], moved = take('moved'), safe = [...take('access'), ...take('recovery'), ...take('export'), ...take('delete')], kept = [...take('storage'), ...take('bin')];
  // (whatever's new on the web's own list is at the foot until it's given a place, and is never lost)
  const help = [...take('about'), ...take('report'), ...take('running'), ...[...all.values()].map(rowOf)];
  return [...list('back', up), ...list('you', [{ id: 'you', title: o.name, detail: o.first, face: o.face, href: '/settings/you' }]), ...list('phone', [phone, ...bell, ...look, ...face]),
    ...list('life:day', day, { fold: 'Your day' }), ...list('life:people', others, { fold: 'People and sharing' }), ...list('life:rows', [...mail, ...fitness]),
    ...list('rest:links', links), ...list('rest:ai', ai, { fold: 'Assistants and jobs' }), ...list('rest:moved', moved), ...list('rest:privacy', safe, { fold: 'Privacy' }), ...list('rest:storage', kept, { fold: 'Storage and Bin' }), ...list('help:help', help, { fold: 'Help and about' })];
}
export const settingsPaper = (o: SettingsIn): Omit<Paper, 'at'> => ({ title: 'Settings', look: 'plain', parts: [...o.notes,
  ...list('setup', o.left.map((x) => ({ id: `setup:${x.id}`, title: x.title, ...(x.detail ? { detail: x.detail } : {}), href: x.href })), { fold: `Finish setting up: ${o.left.length === 1 ? '1 thing' : `${o.left.length} things`} left` }),
  ...(o.glassy ? calm(o) : [...list('you', [{ id: 'you', title: o.name, detail: o.first, face: o.face, href: '/settings/you' }]), ...list('phone', [{ id: 'iphone', title: 'This iPhone', detail: o.phone, glyph: 'gear', href: '/settings/iphone' }]),
    ...o.groups.flatMap((g) => list(g.label.toLowerCase().replaceAll(' ', '-'), g.rows.map(rowOf), { title: g.label }))]),
  outOf(o)] });
