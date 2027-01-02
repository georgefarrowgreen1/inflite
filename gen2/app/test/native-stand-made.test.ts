// The app's late page, as its own tests draw it (ios/Fixtures/papers/paper-stand-*.json): a page that's on its way, can't be had, or is only as it was kept. Its name says which (`-IFGallery stand-late`:
// ios/Native/Frame/LatePage.swift), and its address which grey picture is under it. Each is what this page may say of one that isn't there.
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { test } from 'node:test';
import type { Paper } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';

const waits = (at: string, title: string): Paper => ({ at, title, look: 'plain', waiting: true, parts: [] });
const stands = (id: string, at: string, title: string, text: string, acts: { id: string; label: string; href?: string; kind?: 'go' }[]): Paper => ({ at, title, look: 'plain', parts: [{ id, k: 'say', text }, { id: 'stand:acts', k: 'acts', acts }] });
const AGAIN = { id: 'stand:again', label: 'Try again', kind: 'go' as const };
const MADE: Record<string, Paper> = {
  'stand-waits': waits('/fitness/progress', 'Progress'),
  'stand-slow': waits('/people', 'People'),
  'stand-late': waits('/money', 'Money'),
  'stand-silent': waits('/note/nte_made', 'What to ask Hollin Plumbing about the boiler, the tap and the cold bedroom'),
  'stand-off': waits('/weather/map', 'Rain'),
  'stand-cannot': stands('stand', '/mail/new', 'New email', 'This couldn’t be shown here.', [{ id: 'stand:back', label: 'Go to Library', href: '/library' }, AGAIN]),
  'stand-gone': stands('stand:gone', '/people/chat/cht_made', 'Jo Reyes', 'That’s gone. It was deleted, or isn’t shared with you now.', [{ id: 'stand:back', label: 'Go to People', href: '/people' }]),
  'stand-never': stands('stand:never', '/trip/trp_made', '', 'There’s nothing here. The address may be wrong.', [{ id: 'stand:back', label: 'Go to Library', href: '/library' }]),
  // (the lake's behind this one, so its words are on glass)
  'stand-broken': { at: '/', title: 'Today', look: 'full', waiting: true, parts: [] },
  'kept-off': { at: '/library', title: 'Library', look: 'plain', parts: [{ id: 'rows', k: 'list', title: 'Lately', rows: [
    { id: 'boiler', title: 'Boiler guarantee', detail: 'Paper, runs out in March', glyph: 'file', href: '/file/fil_boiler' }, { id: 'whitby', title: 'Whitby', detail: 'Trip, 12 to 14 June', glyph: 'trip', href: '/trip/trp_whitby' },
    { id: 'kitchen', title: 'Kitchen', detail: 'List, 4 left', glyph: 'list', href: '/list/lst_kitchen' }, { id: 'loop', title: 'River loop', detail: 'Note, Tuesday', glyph: 'note', href: '/note/nte_loop' }] }] },
};
test('the late page’s made-up ones are what a page may say (written with WRITE=1)', () => {
  for (const [name, p] of Object.entries(MADE)) { const file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; isPaper(p); if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name); }
});
test('the app has a word for each that’s drawn, and the press tests know them all', () => {
  const sums = readFileSync(new URL('../../ios/Native/Sums/LateSums.swift', import.meta.url), 'utf8'), list = readFileSync(new URL('../../ios/Send/new.txt', import.meta.url), 'utf8').split('\n');
  for (const name of Object.keys(MADE)) { assert.match(sums, new RegExp(`case [\\w, ]*\\b${name.split('-')[1]}\\b`), name); assert.ok(list.includes(name), `${name} isn’t in Send/new.txt`); }
});
