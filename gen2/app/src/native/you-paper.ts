// You, and Rules, for the app to draw. Their words are the web's own (../screens/settings/you.tsx, rules.tsx). Pure.
import { MODES, modeSaid, modesSaid, twinSaid, type Rule } from '../parts/getting-in.ts';
import { whenSaid } from '../parts/said.ts';
import { dateName, dayAt, timeAt } from '../parts/words.ts';
import { fact, goes, picks, set, settled, type Over, type Page, type Row } from './settled-bits.ts';

export const roleSaid = (role: string) => role === 'guest' ? 'A guest, seeing what’s shared with you' : role === 'owner' ? 'The person who runs this InFlite' : 'A member';
export interface YouIn extends Over { account: string; name: string; email: string; home: string | null; zone: string; zoneName: string; created: string; role: string; /** the app's name for their photo */ pic?: string | undefined; /** people they chat with see it too */ chats: boolean; now: number; today: string }
export function youPaper(o: YouIn): Page {
  const off = { off: o.off }, photo: Row = { id: 'photo', title: 'Your photo', detail: `People you share a space with see it.${o.chats ? ' So does anyone you chat with, or ask to.' : ''}`, face: { id: o.account, name: o.name, ...(o.pic ? { pic: o.pic } : {}) }, press: 'photo', ...(o.off ? { off: true } : {}) };
  return settled('You', o, 'Changing these needs a connection.', [{ id: 'face', k: 'list', rows: [photo] },
    ...set('you', [goes('name', 'Your name', { detail: o.name, press: 'name', ...off }), goes('email', 'Email', { detail: o.email, press: 'email' }), goes('home', 'Home', { detail: o.home ?? 'Not said yet', press: 'home', ...off }), goes('zone', 'Time zone', { detail: `${o.zoneName}. It’s ${timeAt(o.zone, o.now)} there`, press: 'zone', ...off })], { says: 'People you share with see your name. Home is for the weather in your day and when to set off, and only you can see it.' }),
    ...(o.pic ? set('without', [], { ends: [{ id: 'unphoto', label: 'Take your photo away', ...(o.off ? { off: true } : {}) }] }) : []),
    ...set('about', [fact('since', 'On InFlite since', undefined, dateName(dayAt(o.zone, o.created), o.today)), fact('role', 'You’re here as', roleSaid(o.role))], { says: 'Have another InFlite account? Sign in with that one, and delete this one here.' })]);
}

export const LEAD = 'A rule never works over the top of you: it says what it did and why, and you can undo it.';
export interface RulesIn extends Over { rules: Rule[]; /** what's just been chosen, by rule */ chosen: Record<string, Rule['mode']>; /** as in the web's own */ known: boolean; theirs: boolean; now: number; zone: string }
export function rulesPaper(o: RulesIn): Page {
  const rows = o.rules.map((of) => { const r = { ...of, mode: o.chosen[of.id] ?? of.mode }, said = [of.detail, modeSaid(r), of.last && `It last did something ${whenSaid(of.last, o.zone, o.now)}.`, twinSaid(r, o.theirs || r.mode !== 'quiet' && o.known)].filter(Boolean).join(' '); return picks(`rule:${of.id}`, of.label, r.mode, MODES, { detail: said, off: o.off }); });
  return settled('Rules', o, 'Changing a rule needs a connection.', set('rules', rows, { says: modesSaid.map(([name, does]) => `${name}: ${does}`).join(' ') }), { says: LEAD });
}
