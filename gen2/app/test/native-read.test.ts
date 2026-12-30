// What's read off a page, tidied: its title once, warnings that stand out, buttons that don't repeat their row, and settings with their tiles (../src/native/tidy.ts).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { isPaper } from './native-good.ts';
import { NOTES, inside, noted, signed, tidied } from '../src/native/tidy.ts'; import type { Act, Part, Row } from '../src/native/paper.ts';
const say = (text: string, more: object = {}): Part => ({ id: `say:${text}`, k: 'say', text, ...more }) as Part, of = (parts: Part[], title = 'Changes') => { const r = tidied({ title, acts: [] as Act[], parts }); isPaper({ at: '/settings/changes', title, look: 'plain', parts: r.parts }, true); return r.parts; }, rows = (parts: Part[]): Row[] => parts.flatMap((p) => p.k === 'list' ? p.rows : []);
const box = (cls: string, tone?: string) => ({ matches: (q: string) => q.split(', ').includes(`.${cls}`), getAttribute: (n: string) => n === 'data-tone' ? tone ?? null : null }) as unknown as Element;

test('something to heed is a warning, as what’s wrong is, and a plain banner is only a note', () => {
  assert.ok(box('i-reach-heed').matches(NOTES) && box('i-banner').matches(NOTES)); assert.deepEqual(noted(box('i-reach-heed'), 'This could have come from an email.', []), { k: 'note', text: 'This could have come from an email.', bad: true }); assert.deepEqual(noted(box('i-banner', 'bad'), 'It didn’t save.', [{ id: 'a', label: 'Try again' }]), { k: 'note', text: 'It didn’t save.', bad: true, acts: [{ id: 'a', label: 'Try again' }] }); assert.deepEqual(noted(box('i-banner'), 'New here.', []), { k: 'note', text: 'New here.' });
});
test('a bare page’s title is said once, and only its title', () => {
  const lead = say('A job for Claude'), heed: Part = { id: 'note:x', k: 'note', text: 'This could have come from an email.', bad: true }; assert.deepEqual(of([say('Pay the bills'), lead, heed], 'Pay the bills'), [lead, heed]); assert.deepEqual(of([lead, say('Pay the bills')], 'Pay the bills'), [lead, say('Pay the bills')]);
});
test('a button on a row doesn’t say the row’s name again', () => { const p = of([{ id: 'list', k: 'list', rows: [{ id: 'a', title: 'Added “Swim”', acts: [{ id: 'u', label: 'Undo: Added “Swim”' }] }, { id: 'b', title: 'Plans.pdf', acts: [{ id: 'o', label: 'Take off “Plans.pdf”' }, { id: 'd', label: 'Delete' }] }] }]); assert.deepEqual(rows(p).map((r) => r.acts!.map((a) => a.label)), [['Undo'], ['Take off', 'Delete']]); });
test('settings have a tile each where every one on the card has a meaning, and otherwise none', () => {
  const list = (id: string, ...titles: string[]): Part => ({ id, k: 'list', rows: titles.map((title) => ({ id: title, title })) }), g = (parts: Part[], path: string) => rows(signed(parts, path)).map((r) => r.glyph); assert.deepEqual(g([list('a', 'Mail', 'Weather', 'Quiet hours')], '/settings/notifications'), ['mail', 'cloud', 'moon']); assert.deepEqual(g([list('a', 'Mail', 'Something else')], '/settings/notifications'), [undefined, undefined]); assert.deepEqual(g([list('a', 'Mail')], '/library'), [undefined]);
  assert.deepEqual(g([{ id: 'h', k: 'head', text: 'Devices' }, list('a', 'Tom’s iPhone')], '/settings/access'), ['computer']); assert.deepEqual(g([{ id: 'h', k: 'head', text: 'Devices' }, list('a', 'A laptop')], '/settings/access'), [undefined]); assert.equal(rows(of([{ id: 'l', k: 'list', rows: [{ id: 'x', title: 'Signature', glyph: 'next', href: '/x' }] }]))[0]!.glyph, undefined);
});
test('what’s given to a program isn’t a page to open: it’s only pressed', () => {
  const link = (href: string, more: Record<string, string> = {}) => ({ localName: 'a', getAttribute: (n: string) => n === 'href' ? href : more[n] ?? null, hasAttribute: (n: string) => n in more }) as unknown as Element;
  assert.equal(inside(link('/settings/access')), '/settings/access'); assert.equal(inside(link('/settings/spaces?space=spc_1')), '/settings/spaces?space=spc_1'); for (const x of ['/v2/openapi.json', '//elsewhere.example', 'https://elsewhere.example', '#more']) assert.equal(inside(link(x)), undefined); assert.equal(inside(link('/file/itm_1', { download: '' })), undefined);
});
