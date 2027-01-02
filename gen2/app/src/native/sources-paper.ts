// (can.native 14) Where it comes from, in Fitness, for the app to draw: each service and how it is, years of it coming in, files, and whose sleep is used. Its words are the web's own (../screens/fitness/sources.tsx, sources-said.ts). Pure.
import type { Fitness } from '@inflite/contract';
import { NIGHTS, historyOf, placeSaid, wrongSaid, type Connection, type Places, type Told } from '../screens/fitness/sources-said.ts';
import { fact, goes, nothing, picks, quietly, set, settled, type Over, type Page, type Part } from './settled-bits.ts';

export interface SourcesIn extends Over { from: Places; /** what each has given: undefined while it isn't known */ told?: Told[] | undefined; now: number; zone: string; /** undefined while it isn't known, or there's none here */ fit?: Pick<Fitness, 'count' | 'waiting'> & { nights: string } | undefined }
const AT = { up: { href: '/fitness', label: 'Fitness' } }, FILES = 'FIT, GPX or TCX, from a watch, a bike computer or another app', to = (c: Connection) => `/settings/connections/${c.id}`;
const waits = (soon: Connection[]): Part[] => set('soon', soon.map((c) => fact(c.id, c.name, c.note ?? c.gives)), { title: 'Waiting on someone else' });
export function sourcesPaper(o: SourcesIn): Page {
  const { from: { on, off, soon }, fit } = o, first = off[0]; if (!on.length) return settled('Where it comes from', o, '', [
    ...nothing('none', 'Bring your training in', first?.id === 'garmin' ? 'Garmin has your recordings and your sleep, so it’s a good one to start with. What you’ve done before comes too, and nothing’s changed there.' : first ? 'What you’ve done before comes too, and nothing’s changed there.' : 'From a watch, a bike computer or another app, as FIT, GPX or TCX files.', [...off.map((c, i) => ({ id: `add:${c.id}`, label: `Connect ${c.name}`, href: to(c), ...(i ? {} : { kind: 'go' as const }) })), { id: 'files', label: 'Add files', ...(first ? {} : { kind: 'go' as const }) }]),
    ...quietly('here', !!fit?.count && 'What’s here already came from files, or was recorded here.'), ...waits(soon)], AT);
  const h = fit && historyOf(on, fit);
  return settled('Where it comes from', o, 'Changing whose sleep is used needs a connection.', [
    ...on.flatMap((c): Part[] => { const w = wrongSaid(c); return w ? [{ id: `bad:${c.id}`, k: 'note', text: w.say, bad: true, acts: [{ id: `mend:${c.id}`, label: w.todo, href: to(c) }] }] : []; }),
    ...(h ? [{ id: 'history', k: 'going', label: `Reading your history. ${h.label}`, ...(h.value === undefined ? {} : { part: Math.max(0, Math.min(1, h.value)) }), ...(h.said ? { said: h.said } : {}) } satisfies Part, ...quietly('carries', 'It carries on when InFlite’s closed.')] : []),
    ...set('on', on.map((c) => goes(c.id, c.name, { detail: placeSaid(c, o.told?.find((t) => t.source === c.id), o.now, o.zone), href: to(c) })), { title: 'Connected' }), ...set('off', off.map((c) => goes(c.id, c.name, { detail: c.gives, href: to(c) })), { title: 'You could add' }), ...waits(soon),
    ...set('files', [goes('files', 'Add files', { detail: FILES, press: 'files' })], { title: 'Files' }), ...(fit ? set('sleep', [picks('nights', 'Sleep comes from', fit.nights, NIGHTS, { off: o.off })], { title: 'Sleep' }) : [])], AT);
}
