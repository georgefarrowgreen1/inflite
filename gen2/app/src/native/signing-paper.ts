// Signing in, for the app to draw: their passkeys, where they're signed in, and the ways back in. The words are the web's own (../screens/settings/recovery.tsx).
// A recovery key itself is never on it: one's only ever shown by the web's own sheet. Pure.
import { kindOfWay, usedSaid, type Way } from '../parts/getting-in.ts';
import { whenSaid } from '../parts/said.ts';
import { cap, dateName, dayAt } from '../parts/words.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';
import type { TuneRow } from './parts-tune.ts';
import { NEEDS, UP, set } from './tune-bits.ts';

/** As many people as they can trust. */
export const MOST = 5;
export interface SigningIn {
  ways: Way[]; /** which of two of one name somebody is */ which: (w: Pick<Way, 'account'>) => string; now: number; zone: string; off: boolean; /** something's being done */ busy: boolean; /** the account key isn't open here, so neither way back can be made */ shut?: boolean; notes: Part[];
  /** there's an account key to replace, whether somebody else may have had it, and whether it's from before the newer lock */ key: boolean; renew: boolean; older: boolean; /** the six words for their key, once they're known */ words: string; /** there are old messages that could be brought */ bring: boolean;
}
export type Pressed = { does: 'end' | 'replace'; id: string } | { does: 'add' | 'recovery' | 'trusted' | 'chats' };
const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** What it's signed in on, by what it's called. */
const SORTS: [RegExp, string][] = [[/ipad|tablet/i, 'ipad'], [/iphone|android|phone|mobile/i, 'iphone']];
const machine = (name: string) => SORTS.find(([r]) => r.test(name))?.[1] ?? 'desktop', here = (name: string) => machine(name) === 'ipad' ? 'This iPad' : 'This iPhone';

export function signingPaper(o: SigningIn): { paper: Page; does: Record<string, Pressed> } {
  const does: Record<string, Pressed> = {}, can = (id: string, x: Pressed) => { does[id] = x; return id; }, of = (...k: string[]) => o.ways.filter((w) => k.includes(kindOfWay(w))), stop = o.off || o.busy ? { off: true } : {}, shut = o.shut ? { off: true as const } : {}, today = dayAt(o.zone, o.now), add = (id: string, label: string, x: Pressed): Act => ({ id: can(id, x), label, glyph: 'plus', ...stop }), open = (w: Way) => ({ press: can(`way:${w.id}`, { does: 'end', id: w.id }) });
  const passkeys = of('passkey', 'old-passkey').map((w): TuneRow => ({ id: w.id, title: w.name, detail: `${w.detail ?? 'Passkey'}, ${small(usedSaid(w, o.now, o.zone))}`, tile: { hue: 'teal', glyph: 'key' }, ...open(w), ...(kindOfWay(w) === 'old-passkey' ? { act: { id: can(`replace:${w.id}`, { does: 'replace', id: w.id }), label: 'Replace', ...stop } } : {}) }));
  const devices = of('device').sort((a, b) => Number(b.here) - Number(a.here)).map((w): TuneRow => ({ id: w.id, title: w.here ? here(w.name) : w.name, detail: w.here ? 'Here' : [w.detail, cap(whenSaid(w.used ?? w.created, o.zone, o.now))].filter(Boolean).join('. '), tile: { hue: 'steel', glyph: machine(w.name) }, ...(w.here ? {} : { act: { id: can(`out:${w.id}`, { does: 'end', id: w.id }), label: 'Sign out' } }) }));
  const trusted = of('trusted'), recovery = of('recovery'), back: TuneRow[] = [...trusted.map((w): TuneRow => ({ id: w.id, title: `${w.name} can help`, detail: `${o.which(w)}Someone you trust`, tile: { hue: 'indigo', glyph: 'people' }, ...open(w) })), ...recovery.map((w): TuneRow => ({ id: w.id, title: 'Recovery key', detail: `Made on ${dateName(dayAt(o.zone, w.created), today)}`, tile: { hue: 'amber', glyph: 'file' }, ...open(w) })),
    ...(trusted.length ? [] : [{ id: 'nobody', title: 'Someone you trust', detail: 'They can let you back in after you’ve read them two words. You haven’t chosen anyone yet.', tile: { hue: 'indigo', glyph: 'people' } } satisfies TuneRow]), ...(recovery.length ? [] : [{ id: 'nokey', title: 'Recovery key', detail: 'A line of letters and numbers to keep on paper. You don’t have one yet.', tile: { hue: 'amber', glyph: 'file' } } satisfies TuneRow])];
  const fresh = o.older && !o.renew, key: TuneRow[] = [...(o.key ? [{ id: 'key', title: fresh ? 'Make a fresh account key' : 'Replace your account key', detail: o.renew ? 'Someone else may have had it. Replace it to be sure.' : o.older ? 'Yours is from before InFlite’s quantum-safe lock. A fresh one has it from the start.' : 'For a lost device, or a recovery key someone’s seen', tile: { hue: o.renew ? 'red' : 'gold', glyph: 'key' }, href: '/settings/key' } satisfies TuneRow] : []),
    ...(o.bring ? [{ id: 'chats', title: 'Bring your old messages', detail: 'If they aren’t here already, your password for the older InFlite opens them.', tile: { hue: 'green', glyph: 'chat' }, act: { id: can('chats', { does: 'chats' }), label: 'Bring', ...stop } } satisfies TuneRow] : []), ...(o.words ? [{ id: 'words', title: o.words, detail: 'When someone chooses you to help them back in, they see six words. They should be these.', tile: { hue: 'grey', glyph: 'lock' } } satisfies TuneRow] : [])];
  return { does, paper: { title: 'Ways back in', look: 'plain', up: UP, parts: [...o.notes, ...NEEDS('Changing these needs a connection.', o.off),
    ...set('passkeys', passkeys, { ends: [add('add', 'Add a passkey', { does: 'add' })], ...(passkeys.length ? {} : { says: 'You don’t have a passkey yet.' }) }),
    ...set('devices', devices, { title: 'Signed in now', ends: [{ id: 'access', label: 'Everything that can get in', href: '/settings/access' }] }),
    ...set('back', back, { title: 'If you’re locked out', ends: [...(trusted.length < MOST ? [{ ...add('trusted', 'Choose someone you trust', { does: 'trusted' }), ...shut }] : []), { ...add('recovery', recovery.length ? 'Make a new recovery key' : 'Make a recovery key', { does: 'recovery' }), ...shut }], says: 'If you lose this device, any of these brings back everything, including old messages. Have at least two. InFlite can’t open your account for you.' }),
    ...set('key', key, { title: 'Your key' })] } };
}

/** (can.native 14) What's out of the usual, over the rest of it: a key that's locked, or was never made, or may not have been kept, and the one from before. */
export interface Amiss { /** it hasn't been opened here, or there isn't one */ key: 'locked' | 'none' | 'open' | null; /** they came back with nothing that opens it: when they may start again, in words, or that they can now */ wait?: { soon?: string | undefined } | undefined; came: boolean; unwritten?: string | undefined; earlier?: { until: string; began: string } | undefined; busy: boolean; trouble?: string | undefined; off: boolean }
export function amissParts(o: Amiss): Part[] {
  const stop = o.busy ? { off: true as const } : {};
  return [...(o.earlier ? [{ id: 'earlier', k: 'note', text: `Your earlier key is still here, until ${o.earlier.until}. It opens what was sealed before there was a new one, on ${o.earlier.began}.`, acts: [{ id: 'earlier', label: 'Use it', ...(o.off ? { off: true as const } : {}) }] } satisfies Part] : []),
    ...(o.key === 'locked' ? [{ id: 'locked', k: 'note', text: `Your sealed notes and messages are locked here. ${o.wait?.soon ? `You’ve asked to start with a new key. You can ${o.wait.soon}, unless you find something that opens the one you had.` : o.wait ? 'You asked to start with a new key, and now you can.' : 'This iPhone hasn’t opened your account key yet.'}`, acts: [{ id: 'unlock', label: o.busy ? 'Opening' : 'Open them', ...stop }, ...(o.came && !o.wait?.soon ? [{ id: 'anew', label: o.wait ? 'Start with a new key' : 'I can’t open them', href: '/welcome/back' }] : [])] } satisfies Part] : []),
    ...(o.key === 'none' ? [{ id: 'nokey', k: 'note', text: 'Your account key isn’t made yet. It locks your notes and messages, so that only your devices can read them. You need it before you can choose a way back in.', acts: [{ id: 'unlock', label: o.busy ? 'Making it' : 'Make my key', ...stop }] } satisfies Part] : []),
    ...(o.unwritten && o.key === 'open' ? [{ id: 'unwritten', k: 'note', text: `${o.unwritten}. It was shown on this device once, and can’t be shown again. If you don’t have it, make another to take its place.`, acts: [{ id: 'recovery', label: 'Make another' }, { id: 'have', label: 'I have it' }] } satisfies Part] : []),
    ...(o.trouble ? [{ id: 'trouble', k: 'note', text: o.trouble, bad: true } satisfies Part] : [])];
}
