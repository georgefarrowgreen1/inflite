// What's theirs, for the app to draw: every change, a copy of it all, deleting the account, what a keyboard does, and their own tools (../screens/settings/data.tsx, tools.tsx). Pure.
import { didSaid } from '../parts/coming-back.ts';
import type { Way } from '../parts/getting-in.ts';
import type { Entry } from '../parts/kinds.ts';
import { entrySaid } from '../parts/said.ts';
import { ago, within } from '../parts/words.ts';
import { fact, goes, nothing, quietly, says, set, settled, stop, type Over, type Page, type Part, type TuneRow } from './settled-bits.ts';

/* ---- changes ---- */
/** `entries`: null while they're on their way. `busy`: the one that's being put back, or `more`. */
export interface ChangesIn extends Over { entries: Entry[] | null; spaces: { id: string; name: string }[]; space: string; more: boolean; busy: string; now: number; zone: string }
export function changesPaper(o: ChangesIn): Page {
  const row = (e: Entry): TuneRow => ({ ...fact(`past:${e.id}`, e.say, `${entrySaid(e, o.zone, o.now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`, e.undo === 'done' ? 'Undone' : undefined), ...(e.undo === 'can' ? { act: { id: `undo:${e.id}`, label: 'Undo', ...stop(o.busy === e.id) } } : {}) });
  return settled('Changes', o, '', [...(o.spaces.length ? set('show', [{ id: 'which', title: 'Show', pick: { id: 'space', on: o.space, items: [{ id: '', label: 'Everything' }, { id: 'me', label: 'Only yours' }, ...o.spaces.map((s) => ({ id: s.id, label: s.name }))] } }]) : []),
    ...(!o.entries ? [] : o.entries.length ? set('changes', o.entries.map(row), o.more ? { ends: [{ id: 'more', label: o.busy === 'more' ? 'Getting more' : 'Show more', ...stop(!!o.busy || o.off) }] } : {}) : nothing('none', 'Nothing’s changed yet', 'When you, someone you share with, a rule or Ask changes something, it’s written down here.'))], { says: 'Whoever or whatever made a change, it’s here with the reason, and you can put it back.' });
}

/* ---- a copy ---- */
export const exportPaper = (o: Over & { busy: boolean; label: string; said: string }): Page => settled('Take a copy', o, 'Making a copy needs a connection.', [...says('about', 'Sealed notes stay sealed in it, because InFlite can’t read them. What’s in your Bin is there too, kept apart. Files in your Library are listed, and you can save each one from there.'), ...says('said', o.said),
  { id: 'copy', k: 'acts', acts: [{ id: 'get', label: o.label, kind: 'go', ...stop(o.busy || o.off) }] }], { says: 'One file with everything InFlite holds about you: your account, your days, notes, people, mail, connections and every change. It’s JSON, which other tools can read.' });

/* ---- leaving ---- */
/** `sure`: they've typed it. Nothing here asks any less than the web's own page does. */
export interface DeleteIn extends Over { lead: string; goes: readonly (readonly [string, string])[]; warns: string[]; word: string; text: string; sure: boolean; busy: boolean }
export const deletePaper = (o: DeleteIn): Page => settled('Delete your account', o, 'Deleting your account needs a connection.', [...set('goes', o.goes.map(([title, detail], i) => fact(`goes:${i}`, title, detail))), ...set('first', [goes('copy', 'Take a copy first', { href: '/settings/export' })]), ...o.warns.map((text, i): Part => ({ id: `warn:${i}`, k: 'note', text })),
  { id: 'type', k: 'input', label: `Type “${o.word}”`, kind: 'text', value: o.text, plain: true, fill: 'off' }, { id: 'end', k: 'acts', acts: [{ id: 'delete', label: o.busy ? 'Asking for it' : 'Delete my account', kind: 'danger', ...stop(!o.sure || o.busy || o.off) }] }], { says: o.lead });

/* ---- keys ---- */
export const keysPaper = (o: Over & { groups: { label: string; keys: [string, string[], string?][] }[]; mail: boolean }): Page => settled('Keyboard', o, '', [...o.groups.flatMap((g, i) => set(`keys:${i}`, g.keys.map(([what, keys, more]) => fact(what, what, more, keys.join(' '))), { title: g.label })), ...(o.mail ? set('mail', [goes('mail', 'See Mail’s own keys', { detail: 'Moving through your mail, and dealing with it. Press this in Mail.', end: '?', href: '/mail' })], { title: 'In Mail' }) : [])], { says: 'With a keyboard joined to this iPhone.' });

/* ---- their own tools ---- */
export interface ToolsIn extends Over { tokens: Way[] | null; hooks: { id: string; host: string; says: string; last?: string | null | undefined; on: boolean }[] | null; lost: string[]; now: number; zone: string }
export function toolsPaper(o: ToolsIn): Page {
  return settled('Tools', o, o.tokens || o.hooks ? 'Changing these needs a connection.' : 'Your tokens and webhooks aren’t kept on this iPhone, so seeing them needs a connection.', [
    ...set('tokens', (o.tokens ?? []).map((w) => goes(`token:${w.id}`, w.name, { detail: `${w.detail}. ${didSaid(w, o.now, o.zone)}`, press: `end:${w.id}` })), { title: 'Personal tokens', says: 'For a script or a tool of your own. Each does only what you choose, and runs out.', ends: [{ id: 'token', label: 'Make one', ...stop(o.off) }] }),
    ...set('hooks', (o.hooks ?? []).map((h) => ({ ...fact(`hook:${h.id}`, h.host, `${h.says}${h.on && h.last ? `. Last told ${within(ago(h.last, o.now, o.zone))}` : ''}`), act: { id: `unhook:${h.id}`, label: 'Remove', ...stop(o.off) } })), { title: 'Webhooks', says: 'InFlite tells an address of yours when something changes. It says what changed, never what’s in it.', ends: [{ id: 'hook', label: 'Add one', ...stop(o.off) }] }),
    ...o.lost.flatMap((t, i) => quietly(`lost:${i}`, t)), ...set('all', [goes('api', 'API description', { detail: 'Everything InFlite can do, as OpenAPI', press: 'api' })])], { says: 'For scripts and tools of your own.' });
}
