// What's behind Ask, and what an assistant asks for, as the app draws them from 14 on: what was asked before, what it remembers, the model here, a job to read before it's theirs, what one left, a line to remember, and something
// it wants to see. Each says what the web's own page does (../screens/ask/pages.tsx, jobs.tsx, likes.tsx, more.tsx), in fewer pieces. Pure.
import { ago, cap, count } from '../parts/words.ts';
import { tell } from './deep-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';

const UP = { href: '/ask', label: 'Ask' }, none = (x: Part[] | undefined) => x ?? [];
export const bad = (id: string, text: string | undefined | false | null): Part[] => text ? [{ id, k: 'note', text, bad: true }] : [];
export const quiet = (id: string, text: string | undefined | false | null): Part[] => text ? [{ id, k: 'say', text, quiet: true }] : [];
const AWAY = 'Answering needs a connection.';
/** One thing said, and where to go from it. */
export const only = (title: string, text: string, all: (Act | false | undefined)[], up: Page['up'] = UP, notes?: Part[], gone = true): Page => ({ title: up?.label ?? 'Ask', look: 'plain', ...(up ? { up } : {}), parts: [...none(notes), { id: gone ? 'stand:gone' : 'top', k: 'deepSay', title, text }, ...acts('do', all)] });

/* ---- what was asked before ---- */
export interface EarlierAsked { all: { id: string; title: string; updated: number; count: number }[] | 'off'; here: string; plans: { id: string; title: string; steps: unknown[] }[]; now: number; zone: string; kept: string; notes?: Part[] }
export function earlierPage(a: EarlierAsked): Page {
  const all = a.all, done: Part[] = a.plans.length ? [{ id: 'plans', k: 'list', title: 'Plans that were done', rows: a.plans.map((p) => ({ id: p.id, title: p.title || 'A plan', detail: count(p.steps.length, 'step'), glyph: 'check', href: `/ask/plan/${p.id}` })) }] : [];
  if (all === 'off' || !all.length) return { title: 'Earlier', look: 'plain', up: UP, parts: [...none(a.notes), ...(all === 'off' ? [tell('top', 'Conversations can’t be kept here', { text: 'Ask still works.' })] : [tell('top', 'Nothing’s been asked yet', { text: `What you ask is kept on this phone, sealed, so you can come back to it. ${a.kept}` })]), ...done, ...acts('do', [all === 'off' ? { id: 'load', label: 'Try again', kind: 'go' } : { id: 'ask', label: 'Ask something', kind: 'go', href: '/ask' }])] };
  return { title: 'Earlier', look: 'plain', up: UP, acts: [{ id: 'more', label: 'More', glyph: 'more', acts: [{ id: 'clear', label: 'Remove them all', glyph: 'bin', kind: 'danger', sure: { title: 'Remove every conversation?', detail: 'What you’ve asked goes from this phone. What Ask did for you stays. This can’t be undone.', label: 'Remove them all' } }] }], parts: [
    ...none(a.notes), { id: 'all', k: 'list', rows: all.map((p): Row => ({ id: p.id, title: p.title || 'A conversation', detail: `${cap(ago(p.updated, a.now, a.zone))}, ${count(p.count, 'thing')} asked`, glyph: 'chat', href: p.id === a.here ? '/ask' : `/ask/${p.id}`, left: { id: `drop:${p.id}`, label: 'Remove', glyph: 'bin', kind: 'danger' } })) }, ...done,
    { id: 'about', k: 'say', quiet: true, text: `These are on this phone only, and sealed here. ${a.kept} Answers that came from your records aren’t kept, so ask again to see them as they are now.` },
  ] };
}

/* ---- what it remembers ---- */
export type MemoryAsked = { notes?: Part[] } & ({ is: 'open'; rows: { id: string; text: string }[]; most: number; longest: number; text: string; busy: boolean; wrong?: string } | { is: 'none' | 'locked'; busy: boolean } | { is: 'off'; why: string });
export function memoryPage(a: MemoryAsked): Page {
  const title = 'What Ask remembers', base = { title, look: 'plain' as const, up: UP };
  if (a.is === 'off') return { ...base, parts: [...none(a.notes), tell('top', 'It can’t be opened just now', { text: a.why }), ...acts('do', [{ id: 'load', label: 'Try again', kind: 'go' }])] };
  if (a.is !== 'open') return { ...base, parts: [...none(a.notes), tell('top', a.is === 'none' ? 'A key keeps this private' : 'Locked on this phone', { text: a.is === 'none' ? 'What you tell Ask about yourself is locked with your account key, so that only you can read it. You haven’t got one yet.' : 'What you’ve told Ask is locked with your account key, and this phone hasn’t opened it.' }), ...acts('do', [{ id: 'unlock', label: a.busy ? 'Opening' : a.is === 'none' ? 'Make my key' : 'Open with your passkey', kind: 'go', ...(a.busy ? { off: true } : {}) }])] };
  const n = a.rows.length, full = n >= a.most;
  return { ...base, ...(n ? { acts: [{ id: 'more', label: 'More', glyph: 'more', acts: [{ id: 'clear', label: 'Forget everything', glyph: 'bin', kind: 'danger', sure: { title: 'Forget everything?', detail: `${cap(count(n, 'thing'))} you’ve told Ask will go from this phone. This can’t be undone.`, label: 'Forget everything' } }] }] } : {}), parts: [
    ...none(a.notes), ...(n ? [{ id: 'all', k: 'list', rows: a.rows.map((f): Row => ({ id: f.id, title: f.text, glyph: 'heart', press: `open:${f.id}`, left: { id: `drop:${f.id}`, label: 'Forget', glyph: 'bin', kind: 'danger' } })) } satisfies Part] : [tell('top', 'Nothing yet', { text: 'Tell it something, such as “my sister is Ada” or “I ride on Sundays”. It uses that when you ask for something.' })]),
    ...(full ? quiet('full', 'That’s as much as Ask can remember. Forget something to make room.') : [{ id: 'text', k: 'input', kind: 'text', label: 'Something to remember', value: a.text, most: a.longest } satisfies Part]), ...bad('wrong', a.wrong),
    ...quiet('about', 'Only this phone has these, locked with your account key.'), ...(full ? [] : acts('do', [{ id: 'add', label: 'Remember it', kind: 'go', ...(a.busy || !a.text.trim() ? { off: true } : {}) }])),
  ] };
}

/* ---- the model ---- */
export interface DeviceAsked {
  /** Apple's own */ apple?: { on: boolean; ready: boolean; text: string }; /** one that was downloaded before, and what removing it frees */ old?: string;
  /** one that's fetched here */ got?: { title: string; text: string; sizes: { id: string; label: string }[]; want?: string; /** of the one that's chosen */ about?: string; here?: string; part?: number; get?: string; busy?: true; wrong?: string }; cannot?: string; missing?: string; online: boolean; notes?: Part[];
}
export function devicePage(a: DeviceAsked): Page {
  const base = { title: 'On this phone', look: 'plain' as const, up: UP };
  if (a.apple) return { ...base, parts: [...none(a.notes), tell('top', a.apple.on ? a.apple.ready ? 'Apple’s model is thinking for Ask' : 'Apple’s model isn’t here yet' : 'Ask works without a model', { text: a.apple.on && !a.apple.ready ? a.apple.text : 'Nothing you say, and nothing it reads, leaves this phone to be answered.' }), { id: 'use', k: 'list', rows: [{ id: 'apple', title: 'Use Apple’s model', turn: { id: 'apple', on: a.apple.on } }] },
    ...quiet('about', a.apple.on ? 'Dates, names and amounts are checked against your records before you see them. It can still get things wrong.' : 'Ask still finds things, answers from your records and makes plans.'), ...(a.old ? [tell('old', 'The one you downloaded', { small: true, text: `Ask doesn’t need it here now. Removing it frees ${a.old}.`, acts: [{ id: 'remove', label: 'Remove it', glyph: 'bin' }] })] : [])] };
  if (a.cannot !== undefined) return { ...base, parts: [...none(a.notes), tell('top', 'Not on this phone', { text: `${a.cannot} Ask works here without one.` })] };
  const g = a.got; if (a.missing !== undefined || !g) return { ...base, parts: [...none(a.notes), tell('top', 'This couldn’t be checked', { text: a.missing ?? '' }), ...acts('do', [{ id: 'load', label: 'Try again', kind: 'go' }])] };
  return { ...base, parts: [...none(a.notes), tell('top', g.title, { text: g.text }), ...(g.part !== undefined ? [{ id: 'part', k: 'deepFacts', items: [{ id: 'done', value: `${Math.floor(g.part * 100)}%`, label: 'is here', part: g.part }] } satisfies Part] : g.sizes.length > 1 ? [{ id: 'size', k: 'choose', label: 'Size', on: g.want ?? '', items: g.sizes } satisfies Part] : []), ...quiet('size:about', g.about), ...bad('wrong', g.wrong), ...quiet('wifi', g.get && 'Use Wi-Fi: it’s a large file.'), ...(a.online ? [] : quiet('away', 'The download needs a connection.')),
    ...acts('do', [g.part !== undefined && { id: 'stop', label: 'Stop' }, !!g.here && g.part === undefined && { id: 'remove', label: 'Remove it', glyph: 'bin', sure: { title: 'Remove the model?', detail: `That frees ${g.here}. Ask goes on finding, answering and planning, and you can download it again.`, label: 'Remove it' } }, !!g.get && g.part === undefined && { id: 'get', label: g.get, kind: 'go', ...(a.online ? {} : { off: true }) }])] };
}

/* ---- a line to remember ---- */
export interface LikeAsked { by: string; heed?: string; text: string; most: number; busy: boolean; yes?: boolean; online: boolean; wrong?: string; notes?: Part[] }
export const likePage = (a: LikeAsked): Page => ({ title: 'A suggestion', look: 'plain', up: { href: '/settings/likes', label: 'How I like things' }, parts: [
  ...none(a.notes), ...bad('heed', a.heed), tell('top', 'Remember this?', { text: a.by }), { id: 'text', k: 'input', kind: 'long', label: 'You can change the words', value: a.text, most: a.most }, ...bad('wrong', a.wrong), ...quiet('about', `Every assistant you let in will be told this, now and later. You can change it or take it away in How I like things.${a.online ? '' : ` ${AWAY}`}`),
  ...acts('do', [{ id: 'no', label: 'Don’t', ...(a.busy || !a.online ? { off: true } : {}) }, { id: 'yes:go', label: a.busy && a.yes ? 'Remembering it' : 'Remember it', kind: 'go', ...(a.busy || !a.online || !a.text.trim() ? { off: true } : {}) }])] });

/* ---- a job ---- */
export interface JobAsked {
  title: string; lead: string; heeds: string[]; /** it has no name yet */ name?: { value: string; most: number }; what: { label: string; value: string; most: number }; who?: { on: string; items: { id: string; label: string }[] }; when: string; sees?: { text: string; href: string }; nothing: string; /** none of theirs can do it */ lacks?: boolean; yes: string; no: string; off: boolean; noOff: boolean; online: boolean; wrong?: string; notes?: Part[];
}
export const jobPage = (a: JobAsked): Page => ({ title: 'A job', look: 'plain', up: { href: '/settings/jobs', label: 'Jobs' }, parts: [
  ...none(a.notes), ...a.heeds.flatMap((t, i) => bad(`heed:${i}`, t)), tell('top', a.title, { text: a.lead }), ...(a.name ? [{ id: 'name', k: 'input', kind: 'text', label: 'What it’s called', value: a.name.value, most: a.name.most } satisfies Part] : []), { id: 'what', k: 'input', kind: 'long', label: a.what.label, value: a.what.value, most: a.what.most },
  ...(a.who ? [{ id: 'who', k: 'pick', label: 'Which assistant does it', on: a.who.on, items: a.who.items } satisfies Part] : []), { id: 'its', k: 'list', rows: [{ id: 'when', title: 'When', detail: a.when, glyph: 'clock', press: 'when' }, ...(a.sees ? [{ id: 'sees', title: 'It can see', detail: a.sees.text, glyph: 'eye', href: a.sees.href }] : [])] },
  ...(a.lacks ? [{ id: 'lacks', k: 'note', text: 'None of your assistants can do this yet. Connect one, and let it put changes forward.', bad: true, acts: [{ id: 'connect', label: 'Connect one', href: '/settings/assistants' }] } satisfies Part] : []), ...bad('wrong', a.wrong), ...quiet('nothing', `${a.nothing}${a.online ? '' : ' Changing this needs a connection.'}`),
  ...acts('do', [{ id: 'no', label: a.no, ...(a.noOff ? { off: true } : {}) }, { id: 'yes:go', label: a.yes, kind: 'go', ...(a.off ? { off: true } : {}) }])] });

/* ---- what one left ---- */
export interface LeftAsked { title: string; lead: string; heeds: string[]; lines: { id: string; title: string; detail?: string; glyph: string; on: boolean; over: boolean }[]; votes: { id: string; title: string; detail: string }[]; note?: { by: string; text: string }; busy: string; online: boolean; wrong?: string; last: { href: string; said: string }; /** how it was answered before, or nothing to answer */ said?: string; /** just now */ came?: { did: number; not: string[] }; notes?: Part[] }
export function leftPage(a: LeftAsked): Page {
  const up = { href: '/settings/jobs', label: 'Jobs' }, off = !!a.busy || !a.online, on = a.lines.filter((l) => l.on).length, votes: Part[] = a.votes.length ? [{ id: 'votes', k: 'list', title: a.votes.length === 1 ? 'A vote to look at' : 'Votes to look at', rows: a.votes.map((v) => ({ id: v.id, title: v.title, detail: v.detail, glyph: 'people', href: `/ask/plan/${v.id}` })) }] : [], note: Part[] = a.note ? [tell('note', `${a.note.by}’s note`, { small: true, text: `“${a.note.text}”` })] : [], last: Act = { id: 'last', label: a.last.said, href: a.last.href };
  if (a.came) return { title: 'From a job', look: 'plain', up, parts: [...none(a.notes), tell('top', a.came.did ? `Kept ${a.came.did}` : 'Nothing was kept', { text: a.came.did ? 'They’re done, and in InFlite now.' : 'Nothing has changed.' }), ...bad('not', a.came.not.join(' ')), ...votes, ...bad('wrong', a.wrong), ...acts('do', [a.came.did > 0 ? { id: 'back', label: a.busy === 'back' ? 'Putting it back' : 'Undo', glyph: 'undo', ...(off ? { off: true } : {}) } : last, { id: 'today', label: 'Open Today', kind: 'go', href: '/' }])] };
  if (!a.lines.length) return { title: 'From a job', look: 'plain', up, parts: [...none(a.notes), tell('top', a.title, { text: [a.lead, !votes.length && a.said].filter(Boolean).join(' ') }), ...votes, ...note, ...acts('do', [{ ...last, kind: 'go' }])] };
  return { title: 'From a job', look: 'plain', up, parts: [...none(a.notes), ...a.heeds.flatMap((t, i) => bad(`heed:${i}`, t)), tell('top', a.title, { text: a.lead }), { id: 'lines', k: 'list', rows: a.lines.map((l): Row => ({ id: l.id, title: l.title, ...(l.detail ? { detail: l.detail } : {}), glyph: l.glyph, ...(l.over ? { tone: 'late' } : {}), tick: { id: `tick:${l.id}`, on: l.on, ...(l.over || a.busy ? { off: true } : {}) } })) }, ...votes, ...note, ...bad('wrong', a.wrong),
    ...quiet('about', `InFlite wrote these lines itself, from what each would do.${a.note ? ` The note is ${a.note.by}’s own words.` : ''}${a.online ? '' : ' Keeping them needs a connection.'}`), ...acts('do', [{ id: 'none', label: 'Keep none', ...(off ? { off: true } : {}) }, { id: 'yes:go', label: a.busy === 'keep' ? 'Keeping them' : on ? `Keep ${on}` : 'Choose what to keep', kind: 'go', ...(off || !on ? { off: true } : {}) }])] };
}

/* ---- something it wants to see ---- */
export interface MoreAsked { title: string; lead: string; heeds: string[]; spaces?: { id: string; title: string; detail: string; on: boolean }[] | 'wait' | 'lost' | 'all' | 'none'; hour: string; after: string; busy: string; off: boolean; online: boolean; wrong?: string; notes?: Part[] }
export function morePage(a: MoreAsked): Page {
  const s = a.spaces, off = a.off || !!a.busy || !a.online, which: Part[] = !s ? [] : s === 'wait' ? quiet('spaces', 'Opening your spaces') : s === 'lost' ? [{ id: 'lost', k: 'note', text: 'Your spaces couldn’t be opened.', bad: true, acts: [{ id: 'spaces', label: 'Try again' }] }] : s === 'all' ? quiet('spaces', 'It can see every space you’re in already.') : s === 'none' ? quiet('spaces', 'You don’t share a space with anyone yet.') : [{ id: 'spaces', k: 'list', title: 'Choose what', rows: s.map((x) => ({ id: x.id, title: x.title, detail: x.detail, glyph: 'people', tick: { id: `space:${x.id}`, on: x.on, ...(a.busy ? { off: true } : {}) } })) }];
  return { title: 'Let it see more', look: 'plain', up: { href: '/settings/access', label: 'What can get in' }, parts: [...none(a.notes), tell('top', a.title, { text: a.lead }), ...a.heeds.flatMap((t, i) => bad(`heed:${i}`, t)), ...which, ...bad('wrong', a.wrong), ...quiet('after', `${a.after}${a.online ? '' : ` ${AWAY}`}`),
    { id: 'till', k: 'acts', acts: [{ id: 'end', label: a.busy === 'end' ? 'Letting it' : 'Until I end it', ...(off ? { off: true } : {}) }] }, ...acts('do', [{ id: 'no', label: 'Not now', ...(a.busy || !a.online ? { off: true } : {}) }, { id: 'yes:go', label: a.busy === 'hour' ? 'Letting it' : a.hour, kind: 'go', ...(off ? { off: true } : {}) }])] };
}
