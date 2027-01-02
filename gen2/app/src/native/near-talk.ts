// What Ask has to say that's more than an answer, as the app draws it from 14 on: a plan waiting for a yes in the middle of a conversation, what was done, a key to open, and an answer from an earlier day.
// A plan's own parts are its own page's (./near-yes.ts). Pure.
import { cap } from '../parts/words.ts'; import type { Turn } from '../screens/ask/talk.ts';
import { waitingIn } from './ask-parts.ts'; import { tell } from './deep-bits.ts'; import { donePage, yesPage, type DoneAsked, type YesAsked } from './near-yes.ts'; import { acts, type Page } from './page-bits.ts'; import type { Act, Part } from './paper.ts';

export interface KnotAsked { t: Turn; /** the last thing said, and not something they've gone back to */ last: boolean; others: readonly Turn[]; notes: Part[]; /** its key can be opened here, and this is what opening it says */ key?: { busy: boolean; wrong?: string }; yes?: Omit<YesAsked, 'notes' | 'wrong'>; done?: Omit<DoneAsked, 'notes' | 'wrong'> }
const NEW: Act = { id: 'new', label: 'New conversation', glyph: 'plus' }, BOX: Part = { id: 'ask', k: 'field', hint: 'Ask something else', send: 'Ask' };
/** (what a plan asks is at the foot, where a thumb is, so what else there is goes over it) */
const footed = (p: Page): Page => ({ ...p, parts: [...p.parts.filter((x) => x.id !== 'do'), ...p.parts.filter((x) => x.id === 'do')] });
export const knotPage = (a: KnotAsked): Page => footed(knot(a));
function knot(a: KnotAsked): Page {
  const { t } = a, asked: Part = { id: 'asked', k: 'say', text: cap(t.asked.trim()).slice(0, 2000) }, said: Part[] = t.answer ? [tell('said', t.answer.say, { small: true, ...(t.answer.detail ? { text: t.answer.detail } : {}) })] : [], foot: Part[] = t.foot ? [{ id: 'foot', k: 'say', text: t.foot, quiet: true }] : [], wrong = t.wrong ? { wrong: t.wrong } : {}, end: Part[] = [...foot, ...waitingIn(a.others), ...(t.busy || t.offer?.state === 'busy' ? [] : [BOX])], back: Act[] = a.last ? [] : [{ id: 'back', label: 'Back to what was said last', glyph: 'undo' }];
  if (a.yes) { const p = yesPage({ ...a.yes, ...wrong }); return { ...rest(p), acts: [...p.acts ?? [], ...back, NEW], parts: [asked, ...a.notes, ...said, ...p.parts, ...end] }; }
  if (a.done) { const p = donePage({ ...a.done, ...wrong }); return { ...rest(p), acts: [...back, NEW], parts: [asked, ...a.notes, ...said, ...p.parts.flatMap((x): Part[] => x.k !== 'acts' ? [x] : (() => { const some = x.acts.filter((y) => y.href !== '/ask'); return some.length ? [{ ...x, acts: some }] : []; })()), ...end] }; }
  const bare = { title: 'Ask', look: 'plain' as const, acts: [NEW] }, retry: Act = { id: 'again', label: 'Ask again', kind: 'go' };
  if (a.key && t.unlock) return { ...bare, parts: [asked, ...a.notes, ...said, ...(a.key.wrong ?? t.wrong ? [{ id: 'wrong', k: 'note', text: (a.key.wrong ?? t.wrong)!, bad: true } satisfies Part] : []), ...acts('do', [{ id: 'open', label: a.key.busy ? 'Opening it' : 'Open it', kind: 'go', ...(a.key.busy ? { off: true } : {}) }]), ...end] };
  return { ...bare, parts: [asked, ...a.notes, ...(t.before ? [tell('top', 'From before', { text: 'This was answered from your records as they were.' })] : [tell('top', t.wrong ?? 'It stopped before there was an answer', {})]), ...acts('do', [retry]), ...end] };
}
/** (it's at Ask already, so there's nowhere up to go) */
const rest = ({ title, look }: Page) => ({ title, look });
