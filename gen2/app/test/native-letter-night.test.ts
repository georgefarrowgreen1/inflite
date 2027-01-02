// The colours of a letter that has a look of its own, for the iPhone app's page by day and by night (packages/ui/src/letter-night.ts). Nobody in it is real.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { test } from 'node:test';
import { brightOf, dayAndNight, inkOf, sheetAtNight } from '@inflite/ui/letter-night.ts';
/** What one's said as, by day and by night. What was white paper is the page itself. */
const both = (k: string, v: string) => { const x = dayAndNight(k, v), [, day, night] = /^light-dark\((.+),(#[\da-f]+|rgba\([^)]*\))\)$/.exec(x) ?? [], on = x.startsWith('var(--ifl-ground') ? ['#f3f3f7', '#000'] : [day ?? x, night ?? x]; return on.map((c) => brightOf(inkOf(c)!)); }, apart = (a: number, b: number) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
test('white paper is the page it’s on, and a pale block is a dark one', () => {
  for (const white of ['#fff', '#FFFFFF', 'white', 'rgb(255, 255, 255)']) assert.equal(dayAndNight('background-color', white), `var(--ifl-ground,${white})`); for (const pale of ['#f4f4f4', '#eef2f8', 'beige', '#ffcc00', '#ff6600', 'rgb(200,220,240)']) assert.ok(both('background', pale)[1]! <= .15, pale);
});
test('by day it’s as it was sent, and what can be read by day can be by night', () => {
  for (const [words, block] of [['#000', '#fff'], ['#333', '#f4f4f4'], ['#26588f', '#fff'], ['#666', '#fafafa'], ['#0b57d0', '#eef2f8'], ['#d00000', '#fff'], ['#000', '#ffcc00'], ['#fff', '#28406b'], ['#fff', '#1a73e8'], ['#fff', '#b00020'], ['#111', '#c8dcf0'], ['#eee', '#111'], ['darkslategray', 'linen'], ['green', 'white']] as const) { const [w, n] = both('color', words), [b, m] = both('background-color', block); assert.equal(w, brightOf(inkOf(words)!)); assert.ok(apart(n!, m!) >= 4.5, `${words} on ${block}: ${apart(n!, m!).toFixed(1)} by night, ${apart(w!, b!).toFixed(1)} by day`); }
  for (const c of ['#28406b', '#111111', 'navy']) assert.equal(dayAndNight('background-color', c), c, 'a dark block stays as it was'); assert.equal(dayAndNight('color', '#fff'), '#fff');
});
test('only its colours are touched, wherever in a look they are', () => {
  assert.equal(dayAndNight('border-top', '1px solid #b9bac4'), '1px solid light-dark(#b9bac4,#4c4d5a)'); assert.equal(dayAndNight('color', 'inherit !important'), 'inherit !important'); assert.match(dayAndNight('color', 'red!important'), /^light-dark\(red,#[\da-f]{6}\)!important$/); assert.match(dayAndNight('background', 'linear-gradient(to right, #eee, white) no-repeat'), /^linear-gradient\(to right, light-dark\(#eee,#\w+\), var\(--ifl-ground,white\)\) no-repeat$/);
  for (const [k, v] of [['font-family', 'Red Hat, sans-serif'], ['width', '10px'], ['background', 'url(data:image/png;base64,red) white'], ['color-scheme', 'light dark'], ['background-color', 'transparent'], ['color', 'rgba(0,0,0,0)']] as const) assert.equal(dayAndNight(k, v), v); assert.equal(dayAndNight('color', 'hsl(1 2% 3%)'), 'light-dark(hsl(1 2% 3%),#f2f2f5)', 'one that isn’t read here is still seen');
  assert.equal(sheetAtNight('.red{color:#000;margin:0}@media (max-width:600px){td.white{background:#fff!important;border-radius:4px}}'), '.red{color:light-dark(#000,#f2f2f2);margin:0}@media (max-width:600px){td.white{background:var(--ifl-ground,#fff)!important;border-radius:4px}}');
});
test('the letters the app draws to be looked at are as these would be said', () => {
  const made = readFileSync(new URL('../../ios/Native/Frame/Gallery.swift', import.meta.url), 'utf8'), stay = /let stay = "(.+)"\n/.exec(made)![1]!, all = [...stay.matchAll(/([a-z-]+):([^;:"]*?)light-dark\((#\w+),(#\w+)\)/g)]; assert.equal(all.length, 2); for (const [, k, , day, night] of all) assert.equal(dayAndNight(k!, day!), `light-dark(${day},${night})`);
});
