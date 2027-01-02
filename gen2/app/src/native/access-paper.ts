// What can get in, one assistant, and what it sees, for the app to draw. Their words are the web's own (../parts/getting-in.ts, ../parts/reach-said.ts, ../parts/paused-said.ts). Pure.
import type { AnswerOf } from '@inflite/contract';
import { groupsOf, usedSaid, waysOf, type Way } from '../parts/getting-in.ts';
import { whenSaid } from '../parts/said.ts';
import { cap, listOf, timeAt } from '../parts/words.ts';
import { fact, goes, list, moreSaid, nothing, quietly, says, set, settled, stop, type Act, type Over, type Page, type Part, type TuneRow } from './settled-bits.ts';

type Clock = { now: number; zone: string };
const at = (id: string, more = '') => `/settings/access/${encodeURIComponent(id)}${more}`, UP = { href: '/settings/access', label: 'What can get in' };

/* ---- what can get in ---- */
export interface AccessIn extends Over, Clock { ways: Way[]; older: unknown; recent: { say: string; at: string; where?: string | null | undefined }[]; few: boolean; busy: boolean; /** which of two of one name */ which: (w: Way) => string; /** the assistants, as their own list says them */ apps: (all: Way[]) => TuneRow[]; asked: Part[] }
export function accessPaper(o: AccessIn): Page {
  const row = (w: Way): TuneRow => goes(`way:${w.id}`, w.name, { detail: [o.which(w).replace(/\. $/, ''), w.detail !== 'Passkey' && w.detail, w.id !== 'gen1' && usedSaid(w, o.now, o.zone)].filter(Boolean).join('. '), press: `end:${w.id}` });
  return settled('What can get in', o, 'Ending something needs a connection.', [...o.asked, ...groupsOf(waysOf(o.ways, o.older)).flatMap((g, i) => set(`ways:${i}`, g.label === 'Assistants' ? o.apps(g.ways) : g.ways.map(row), { title: g.label, ...(g.label === 'Devices' && g.ways.length > 1 ? { ends: [{ id: 'others', label: 'Sign out the others', ...stop(o.busy || o.off) }] } : {}) })),
    ...set('notme', [], { title: 'Something you don’t recognise?', says: 'End everything but this device in one go, then replace your account key.', ends: [{ id: 'notme', label: 'This wasn’t me', kind: 'danger' }] }),
    ...set('lately', (o.few ? o.recent.slice(0, 6) : o.recent).map((e, i) => fact(`lately:${i}`, e.say, cap(`${whenSaid(e.at, o.zone, o.now)}${e.where ? `, near ${e.where}` : ''}`))), { title: 'Lately', ...(o.few && o.recent.length > 6 ? { ends: [{ id: 'all', label: `Show all ${o.recent.length}` }] } : {}) })], { says: 'Everything that can reach your account. If you don’t know what something is, end it.' });
}

/* ---- one assistant ---- */
type Did = AnswerOf<'access.did'>['did'][number];
export interface AssistantIn extends Over, Clock { id: string; name: string; lead: string; /** InFlite can't check whose it is */ not?: string | undefined; /** its time's up, or its address has gone: why, and the way to have it again */ gone?: { says: string; out: boolean } | undefined
  /** it's stopped: why, and whether letting it go on is theirs to say */ held?: { title: string; says: string[]; when?: string | undefined; again?: boolean; goOn?: boolean; changed?: boolean | undefined }[] | undefined; reach?: { see: string; whose: string; acts: string; time: string; wide: boolean } | undefined; /** what it's done, a visit at a time. null: on its way */ did: Did[][] | null; lost?: string | undefined; /** how many visits are shown */ most: number; not2: string[]; busy: boolean; named: (d: Did) => string }
export function assistantPaper(o: AssistantIn): Page {
  const off = stop(o.off || o.busy), seen = (o.did ?? []).slice(0, o.most), end: Act = { id: 'end', label: o.gone ? 'End this one' : 'End its access', kind: 'danger' };
  const line = (id: string, title: string, value: string): TuneRow => goes(id, title, { detail: value, press: id });
  return settled(o.name, o, 'Changing this needs a connection.', [...(o.not ? [{ id: 'not', k: 'note', text: `${o.not} Anything you let it see goes to whoever made it.` } satisfies Part] : []),
    ...(o.gone ? [...says('gone', o.gone.says), ...set('again', [], { ends: [{ id: o.gone.out ? 'add' : 'again', label: 'Add it again' }] })] : []),
    ...(o.held ?? []).flatMap((h, i): Part[] => [...set(`held:${i}`, [], { title: h.title, says: h.says.join(' '), ends: [...(h.goOn ? [{ id: 'go-on', label: 'Let it go on', ...off }] : []), ...(h.again ? [{ id: 'again', label: 'Add it again' }] : [])] }), ...(h.when || h.changed !== undefined ? set(`then:${i}`, [...(h.when ? [fact('when', h.when)] : []), ...(h.changed === undefined ? [] : h.changed ? [goes('changed', 'It put changes forward, too', { detail: 'Anything it did is in Changes', href: '/settings/changes' })] : [fact('unchanged', 'Nothing was changed')])]) : [])]),
    ...(o.reach ? [...(o.reach.wide ? [{ id: 'wide', k: 'note', text: 'It can see every space you’re in, as it could before. Choose which.' } satisfies Part] : []), ...set('reach', [line('see', 'It can see', o.reach.see), line('whose', 'Whose', o.reach.whose), line('acts', 'Changes', o.reach.acts), line('time', 'It lasts', o.reach.time)], { says: 'Less is at once. More needs your passkey.' }), ...set('sees', [goes('sees', `See what ${o.name} sees`, { detail: 'Your day, as it gets it', href: at(o.id, '/sees') })])] : []),
    ...(o.not2.length ? [{ id: 'kept', k: 'note', bad: true, text: `This couldn’t all be put back, as it’s been changed since: ${listOf(o.not2)}.` } satisfies Part] : []),
    ...(o.lost ? quietly('did', o.lost) : !o.did ? [] : !o.did.length ? quietly('did', 'It hasn’t done anything in the last thirty days.') : seen.flatMap((v, i) => { const from = v.at(-1)!; return set(`did:${i}`, v.map((d, j) => ({ ...fact(`did:${i}:${j}`, d.say, [timeAt(o.zone, d.at), o.named(d)].filter(Boolean).join('. ')), ...(d.undo ? { act: { id: `undo:${d.undo}`, label: 'Undo', ...off } } : {}) })), { title: `${i ? '' : 'What it’s done '}${i ? cap(whenSaid(from.at, o.zone, o.now)) : whenSaid(from.at, o.zone, o.now)}`, ...(v.filter((d) => d.undo).length > 1 ? { ends: [{ id: `back:${i}`, label: 'Undo all', ...off }] } : {}) }); })),
    ...(o.did && o.did.length > seen.length ? set('more', [], { ends: [{ id: 'every', label: moreSaid(o.did.length, seen.length, `${o.did.length} visits`) }] }) : []), ...quietly('kept-for', !!o.did && 'Kept for thirty days. What it searched for, and what it read, never is.'),
    ...set('stop', [], { ends: [...(!o.gone && !o.held ? [{ id: 'pause', label: 'Pause it', ...off }] : []), end] })], { says: o.lead, up: UP });
}

/* ---- what it sees ---- */
export interface SeesIn extends Over { id: string; name: string; lead: string; /** it can't open their day, and whether it still sees something another way. Undefined: it can */ shut?: { some: boolean } | undefined; /** null: it's being asked */ rows: { id: string; title: string; detail: string; sees: boolean }[] | null; next: boolean; rest: { id: string; label: string; detail: string; sees: boolean }[]; missing: Part[]; lost?: string | undefined }
const IS = (yes: boolean): string => yes ? 'Sees it' : 'Hidden';
export function seesPaper(o: SeesIn): Page {
  return settled(`What ${o.name} sees`, o, '', [...o.missing, ...(o.lost ? [{ id: 'lost', k: 'note', bad: true, text: o.lost, acts: [{ id: 'again', label: 'Try again' }] } satisfies Part] : o.shut ? says('shut', `${o.name} can’t open your day.${o.shut.some ? ' It can still see some things by themselves, and they’re below.' : ''}`) : !o.rows ? quietly('asking', 'Asking what it sees') : o.rows.length ? list('day', o.rows.map((r) => ({ ...fact(`it:${r.id}`, r.title, r.detail, IS(r.sees)) }))) : nothing('none', 'Nothing’s on', `There’s nothing here for you or for ${o.name} to see.`)),
    ...set('rest', o.rest.map((r) => fact(`else:${r.id}`, r.label, r.detail, IS(r.sees))), { title: 'Elsewhere', says: `Only you see what’s hidden. ${o.name} can tell that something’s off, but nothing about what’s in it.` }),
    { id: 'turn', k: 'acts', acts: [...(o.shut ? [] : [{ id: 'next', label: o.next ? 'See today' : 'See tomorrow' }]), { id: 'change', label: 'Change what it sees', href: at(o.id) }] }], { says: o.lead, up: { href: at(o.id), label: o.name } });
}
