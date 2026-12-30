// Writing an email in the app is read off the web's own page, and set out by what that page calls each thing (ios/Native/Sums/LetterSums.swift). These hold the two together. Everyone in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, writeFileSync } from 'node:fs';
import type { Paper } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';
const read = (at: string) => readFileSync(new URL(at, import.meta.url), 'utf8'), LETTER = '../../ios/Fixtures/papers/paper-mail-new.json', SUMS = read('../../ios/Native/Sums/LetterSums.swift');

const paper: Paper = { at: '/mail/new', title: 'Lunch next week?', look: 'plain', up: { href: '/mail', label: 'Mail' }, parts: [
  { id: 'acts:Close', k: 'acts', acts: [{ id: 'press:Close', label: 'Close', glyph: 'close' }, { id: 'press:Send', label: 'Send', kind: 'go' }] },
  { id: 'type:To', k: 'people', label: 'To', items: [{ id: 'out:Priya Shah', label: 'Priya Shah' }], value: '', options: [], acts: [{ id: 'press:Cc, Bcc and From', label: 'Cc, Bcc and From', glyph: 'down' }] },
  { id: 'type:Subject', k: 'input', label: 'Subject', kind: 'long', value: 'Lunch next week?', most: 500, holds: 'Subject', fill: 'off' },
  { id: 'write:Message', k: 'write', label: 'Message', holds: 'Write your message', lines: [{ k: 'text', runs: [{ t: 'Hi Priya,' }] }, { k: 'text' }, { k: 'text', runs: [{ t: 'Lovely to hear from you. How about lunch on Thursday at 12:30, at the new place on Mill Street?' }] }] },
  { id: 'say:Lunch, Thursday at 12:30You’re free, and it’s dry', k: 'say', text: 'Lunch, Thursday at 12:30You’re free, and it’s dry', runs: [{ t: 'Lunch, Thursday at 12:30', b: true }, { t: 'You’re free, and it’s dry' }] },
  { id: 'acts:Let Priya say yes or no', k: 'acts', acts: [{ id: 'press:Let Priya say yes or no', label: 'Let Priya say yes or no', on: true }, { id: 'press:No thanks', label: 'No thanks', glyph: 'close' }, { id: 'press:Add files', label: 'Add files', glyph: 'attach' }, { id: 'press:Add a time', label: 'Add a time', glyph: 'calendar' }, { id: 'press:More', label: 'More', glyph: 'more' }] },
  { id: 'say:Saved', k: 'say', text: 'Saved' }] };

test('the app’s own example is a page it can draw', () => {
  isPaper(paper, true); const said = `${JSON.stringify(paper, null, 1)}\n`; if (process.env.WRITE) writeFileSync(new URL(LETTER, import.meta.url), said); assert.equal(read(LETTER), said);
});
test('what the app looks for is still what the page calls it', () => {
  const pages = ['../../packages/ui/src/more/pen.tsx', '../src/screens/mail/write.tsx', '../src/screens/mail/plan.tsx', '../src/screens/mail/files.tsx'].map((at) => { try { return read(at); } catch { return ''; } }).join('\n');
  for (const name of ['Send', 'Sending', 'Close', 'Add files', 'Add a time', 'More', 'Change it', 'No thanks', 'Looking']) { assert.ok(SUMS.includes(`"${name}"`), `the app doesn’t know ${name}`); assert.ok(new RegExp(`['">]${name}['"<]`).test(pages), `the page has no ${name}`); }
  for (const begins of ['Take out ', 'Stop adding ']) { assert.ok(SUMS.includes(`"${begins}"`)); assert.ok(pages.includes(`\`${begins}\${`), `nothing on the page is called “${begins}…”`); } assert.ok(pages.includes('label="Subject"') || pages.includes('Subject'));
});
test('only an app that has the page for it has the longer name on its button', () => {
  assert.match(read('../src/screens/mail/plan.tsx'), /hello\.value\?\.native === 'on' && \(hello\.value\.can\.native \?\? 0\) >= 8 \? `Let \$\{name \?\? 'them'\} say yes or no` : undefined/);
});
