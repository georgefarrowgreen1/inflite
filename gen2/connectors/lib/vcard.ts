// Contact cards, versions 3 and 4 (RFC 2426, RFC 6350), and Apple's own additions. Reads who someone is; writes a
// change into the card as it was, so photographs, relations and anything else stay.
import type { Change, Found, ItemOf } from '@inflite/contract';
import { escapeText, parseBlocks, prop, props, put, splitValue, unescapeText, writeBlock, type Block, type Prop } from './lines.ts';
import { clean, clip, emailOf, some, titled } from './text.ts';

const value = (b: Block, k: string) => { const p = prop(b, k); return p ? unescapeText(p.value).trim() : ''; };
const parts = (p: Prop | undefined) => p ? splitValue(p.value, ';').map((x) => unescapeText(x).trim()) : [];
/** The preferred one first. */
const ranked = (all: Prop[]) => all.map((p, i) => ({ p, i, rank: p.params.PREF ? Number(p.params.PREF) || 100 : /\bpref\b/i.test(p.params.TYPE ?? '') ? 1 : 101 })).sort((a, b) => a.rank - b.rank || a.i - b.i).map((x) => x.p);
/** "1990-04-02", or "--04-02" when nobody said which year. */
export function birthdayFrom(v: string, noYear?: string): string | undefined {
  const s = v.trim(), m = /^(\d{4})-?(\d\d)-?(\d\d)(?:$|T)/.exec(s) ?? /^(--)(\d\d)-?(\d\d)(?:$|T)/.exec(s); if (!m) return undefined;
  const month = Number(m[2]), day = Number(m[3]); if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(2000, month, 0)).getUTCDate()) return undefined;
  // (Apple writes 1604 for a birthday with no year)
  return m[1] === '--' || m[1] === noYear || m[1] === '1604' ? `--${m[2]}-${m[3]}` : `${m[1]}-${m[2]}-${m[3]}`;
}
export interface Card { uid: string; name: string; business: boolean; emails: string[]; phones: string[]; birthday?: string; address?: string; notes: string; organisation?: string; group: boolean }
export function readCard(b: Block): Card {
  const org = parts(prop(b, 'ORG')).filter(Boolean).join(', '), n = parts(prop(b, 'N')), full = value(b, 'FN') || [n[3], n[1], n[2], n[0], n[4]].filter(Boolean).join(' '), kind = value(b, 'KIND').toLowerCase() || value(b, 'X-ADDRESSBOOKSERVER-KIND').toLowerCase();
  const emails = some(ranked(props(b, 'EMAIL')).map((p) => emailOf(unescapeText(p.value).replace(/^mailto:/i, ''))), 20), phones = some(ranked(props(b, 'TEL')).map((p) => clip(unescapeText(p.value).replace(/^tel:/i, ''), 40)), 20);
  const adr = ranked(props(b, 'ADR'))[0], bday = prop(b, 'BDAY');
  return { uid: value(b, 'UID').replace(/^urn:uuid:/i, ''), name: full || org || emails[0] || phones[0] || 'No name', business: kind === 'org' || value(b, 'X-ABSHOWAS').toUpperCase() === 'COMPANY' || (!!org && full === org && !n.some(Boolean)), emails, phones, birthday: bday ? birthdayFrom(bday.value, bday.params['X-APPLE-OMIT-YEAR']) : undefined, address: adr ? clip(parts(adr).flatMap((x) => x.split('\n')).map((x) => x.trim()).filter(Boolean).join(', '), 500) : undefined, notes: clip(value(b, 'NOTE'), 5000), ...(org ? { organisation: org } : {}), group: kind === 'group' };
}
export const readCards = (text: string) => parseBlocks(text).filter((b) => b.name === 'VCARD').map(readCard);
export const person = (c: Card, ref: string, updated?: string): Found => ({ type: 'person', ref, title: titled(c.name, 'No name'), data: { kind: c.business ? 'business' : 'person', emails: c.emails, phones: c.phones, ...(c.birthday ? { birthday: c.birthday } : {}), address: c.address ?? '', notes: c.notes }, ...(c.birthday ? {} : { clear: ['birthday'] }), ...(updated ? { updated } : {}) });

/* ---- writing ---- */
export type PersonItem = ItemOf<'person'>;
export type PersonField = 'title' | 'emails' | 'phones' | 'birthday' | 'address' | 'notes';
export function changedPerson(c: Change): Set<PersonField> {
  const a = c.item as PersonItem, b = c.did === 'made' ? undefined : c.before as PersonItem | undefined, out = new Set<PersonField>(); if (!b || a.title !== b.title) out.add('title');
  for (const k of ['emails', 'phones', 'birthday', 'address', 'notes'] as const) if (!b || JSON.stringify(a.data[k] || null) !== JSON.stringify(b.data[k] || null)) out.add(k);
  return out;
}
/** A name as a card splits it. The last word is the family's: a guess, but the one every address book makes. */
export function nameParts(full: string): { family: string; given: string } { const all = clean(full).trim().split(/\s+/); return all.length < 2 ? { family: '', given: all[0] ?? '' } : { family: all.at(-1)!, given: all.slice(0, -1).join(' ') }; }
/** Keeps the lines that still hold (with their labels), takes away the ones that went, adds the new ones. */
function setMany(b: Block, name: string, want: string[], same: (p: Prop) => string | null, type: string) {
  const have = props(b, name), keep = have.filter((p) => { const v = same(p); return v !== null && want.includes(v); }), had = new Set(keep.map(same)), labels = new Set(have.filter((p) => !keep.includes(p) && p.group).map((p) => p.group));
  const at = b.props.findIndex((p) => p.name === name), rest = b.props.filter((p) => p.name !== name && !(p.group && labels.has(p.group))), add = want.filter((v) => !had.has(v)).map((v): Prop => ({ name, params: { TYPE: type }, value: escapeText(v) }));
  rest.splice(at < 0 ? rest.length : Math.min(at, rest.length), 0, ...keep, ...add); b.props = rest;
}
export function writeCard(file: string | null, uid: string, c: Change, now: Date): string {
  const old = file ? parseBlocks(file).find((x) => x.name === 'VCARD') : null, b: Block = old ?? { name: 'VCARD', props: [{ name: 'VERSION', params: {}, value: '3.0' }, { name: 'UID', params: {}, value: uid }], blocks: [] };
  const i = c.item as PersonItem, d = i.data, what = old ? changedPerson(c) : changedPerson({ ...c, did: 'made' }), four = value(b, 'VERSION') === '4.0';
  if (what.has('title')) { const n = nameParts(i.title); put(b, 'FN', escapeText(i.title)); put(b, 'N', d.kind === 'business' ? ';;;;' : `${escapeText(n.family)};${escapeText(n.given)};;;`); if (d.kind === 'business') { put(b, 'ORG', escapeText(i.title)); put(b, 'X-ABSHOWAS', 'COMPANY'); } }
  if (what.has('emails')) setMany(b, 'EMAIL', d.emails, (p) => emailOf(unescapeText(p.value).replace(/^mailto:/i, '')), four ? 'home' : 'INTERNET');
  if (what.has('phones')) setMany(b, 'TEL', d.phones, (p) => clip(unescapeText(p.value).replace(/^tel:/i, ''), 40), four ? 'cell' : 'CELL');
  if (what.has('birthday')) { const m = /^(\d{4}|--)-?(\d\d)-(\d\d)$/.exec(d.birthday ?? ''); if (!m) put(b, 'BDAY', null); else if (m[1] !== '--') put(b, 'BDAY', four ? `${m[1]}${m[2]}${m[3]}` : `${m[1]}-${m[2]}-${m[3]}`); else if (four) put(b, 'BDAY', `--${m[2]}${m[3]}`); else put(b, 'BDAY', `1604-${m[2]}-${m[3]}`, { 'X-APPLE-OMIT-YEAR': '1604' }); }
  if (what.has('address')) put(b, 'ADR', d.address ? `;;${escapeText(d.address)};;;;` : null, { TYPE: four ? 'home' : 'HOME' });
  if (what.has('notes')) put(b, 'NOTE', d.notes ? escapeText(d.notes) : null);
  put(b, 'REV', new Date(now).toISOString().replace(/\.\d+/, '')); return `${writeBlock(b)}\r\n`;
}
