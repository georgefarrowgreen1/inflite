// A page read off the web, set out as the app's own are.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { signOf, signed, tidied } from '../src/native/tidy.ts'; import type { Act, Part } from '../src/native/paper.ts';

const head = (text: string, acts?: Act[]): Part => ({ id: `head:${text}`, k: 'head', text, ...(acts ? { acts } : {}) }), say = (text: string): Part => ({ id: `say:${text}`, k: 'say', text }), act = (label: string, more: Partial<Act> = {}): Act => ({ id: `press:${label}`, label, ...more }), acts = (...a: Act[]): Part => ({ id: `acts:${a[0]!.label}`, k: 'acts', acts: a });
const plan = (when: string, a: Act, ...more: Part[]): Part => ({ id: `card:${when}`, k: 'card', parts: [say(when), { id: 'card:in', k: 'card', parts: [acts(a), ...more] }] }), of = (title: string, parts: Part[], corner: Act[] = []) => ({ title, parts, acts: corner });

test('its name isn’t said twice, and what was beside it is in the corner', () => {
  assert.deepEqual(tidied(of('Lisbon trip', [head('Lisbon trip', [act('Share')]), say('12 to 15 February')])), of('Lisbon trip', [say('12 to 15 February')], [act('Share')]));
  const other = of('Lisbon trip', [head('Friday')]); assert.deepEqual(tidied(other), other);
  // (a sheet's corner is only for what sets it off)
  assert.deepEqual(tidied(of('Add', [head('Add', [act('Share')])]), true), of('Add', [{ id: 'head:Add', k: 'acts', acts: [act('Share')] }]));
});
test('a day’s plans are one list, each with its time', () => {
  const r = tidied(of('Month', [head('Today'), plan('09:30', act('Dentist', { href: '/item/a' })), plan('19:00', act('Dinner'), say('Leave at 18:35')), head('Tomorrow'), plan('10:00', act('Tram'))]));
  assert.deepEqual(r.parts, [head('Today'), { id: 'planspress:Dentist', k: 'list', rows: [{ id: 'press:Dentist', title: 'Dentist', end: '09:30', href: '/item/a' }, { id: 'press:Dinner', title: 'Dinner', detail: 'Leave at 18:35', end: '19:00', press: 'press:Dinner' }] }, head('Tomorrow'), { id: 'planspress:Tram', k: 'list', rows: [{ id: 'press:Tram', title: 'Tram', end: '10:00', press: 'press:Tram' }] }]);
});
test('what does more than a row can is left as it is', () => {
  for (const p of [plan('09:30', act('Delete', { kind: 'danger' })), plan('09:30', act('Dentist'), acts(act('Undo'))), plan('Notes', act('Dentist')), plan('09:30', act('Leave', { sure: { title: 'Leave?', label: 'Leave' } }))]) assert.deepEqual(tidied(of('Month', [p])).parts, [p]);
});
test('the month before and after are beside its name', () => {
  const back = act('The month before', { glyph: 'back' }), on = act('The month after', { glyph: 'next' });
  assert.deepEqual(tidied(of('Month', [acts(back), head('December'), acts(on), say('x')])).parts, [head('December', [{ ...back, small: true }, { ...on, small: true }]), say('x')]);
});
test('more to do with it all is a glyph in the corner, where there’s room', () => {
  const more = act('More for Lisbon trip', { glyph: 'more' }), it = of('Lisbon trip', [say('12 to 15 February'), acts(more, act('Change'))]);
  assert.deepEqual(tidied(it), of('Lisbon trip', [say('12 to 15 February'), acts(act('Change'))].map((p, i) => i ? { ...p, id: 'acts:More for Lisbon trip' } : p), [more]));
  assert.deepEqual(tidied(it, true), it); const full = { ...it, acts: [act('a'), act('b'), act('c')] }; assert.deepEqual(tidied(full), full);
});
test('an empty page has a glyph for what it’s about', () => {
  assert.deepEqual([signOf('No payments yet', '/money'), signOf('Nothing here yet', '/library'), signOf('Needs a connection to work it out', '/money'), signOf('The Bin’s empty', '/bin'), signOf('Nothing', '/nowhere')], ['money', 'folder', 'link', 'bin', 'note']);
  assert.deepEqual(signed([say('Hello'), { id: 'none:x', k: 'none', title: 'Nobody’s here yet' }], '/people'), [say('Hello'), { id: 'none:x', k: 'none', title: 'Nobody’s here yet', glyph: 'people' }]);
});
