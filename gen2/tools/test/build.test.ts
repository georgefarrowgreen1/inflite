// What a build puts beside the app's own scripts, and what every device is told to keep.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { run } from '../build.mjs';

test('the worker that reads training files is a file of its own, and it’s kept for when there’s no connection', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'built-')), out = join(dir, 'public'); try {
    const { files } = await run({ out, quick: true, say: () => {} }) as { files: string[] }, work = files.filter((f) => f.includes('fit-work')); assert.equal(work.length, 1); assert.match(work[0]!, /^\/assets\/fit-work-[A-Z2-7]{8}\.js$/, 'as public/sw.js knows a file that never changes');
    assert.match(readFileSync(join(out, work[0]!), 'utf8'), /cannot/); assert.ok(readFileSync(join(out, 'sw.js'), 'utf8').includes(JSON.stringify(work[0]))); assert.ok(!readFileSync(join(out, 'index.html'), 'utf8').includes('fit-work'), 'and isn’t in the first visit'); assert.deepEqual(files.filter((f) => f.startsWith('/assets/astra/')), [], 'nor is Astra on every device');
    const page = readFileSync(join(out, 'index.html'), 'utf8'), mark = /includes\('(<meta name="inflite"[^']+)'\)/.exec(readFileSync(join(out, 'sw.js'), 'utf8'))![1]!; assert.equal(page.split(mark).length, 2, 'the page says it’s this InFlite’s, in the words its worker looks for'); assert.ok(page.includes('</html>'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('each icon has a manifest that’s InFlite’s but for its pictures, which are all there, and a device keeps what Settings shows', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'built-')), out = join(dir, 'public'), read = (f: string) => readFileSync(join(out, f)); try {
    const { files } = await run({ out, quick: true, say: () => {} }) as { files: string[] }, { icons: _, ...its } = JSON.parse(String(read('manifest.webmanifest'))) as { icons: { src: string }[] };
    for (const i of ['porcelain', 'daybreak', 'petal']) {
      const { icons, ...rest } = JSON.parse(String(read(`icons/${i}/manifest.webmanifest`))) as typeof its & { icons: { src: string }[] }; assert.deepEqual(rest, its); assert.equal(icons.length, 4);
      for (const { src } of icons) { assert.ok(src.startsWith(`/icons/${i}/`), src); assert.ok(read(src).length); } for (const f of ['light.svg', 'dark.svg', 'manifest.webmanifest']) assert.ok(files.includes(`/icons/${i}/${f}`));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Weather by itself: its own page, name, icons and worker, and none of the rest of InFlite', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'built-')), out = join(dir, 'public'), read = (f: string) => readFileSync(join(out, f), 'utf8'); try {
    const { files, version, alone } = await run({ out, quick: true, say: () => {} }) as { files: string[]; version: string; alone: { weather: { files: string[]; version: string } } }, its = alone.weather, page = read('alone/weather/index.html'), sw = read('alone/weather/sw.js');
    assert.match(page, /<title>Weather<\/title>/); assert.match(page, /name="apple-mobile-web-app-title" content="Weather"/); assert.ok(page.includes('<meta name="inflite" content="2">')); assert.ok(page.includes('<meta name="inflite-alone" content="weather" data-home="__HOME__">')); assert.doesNotMatch(page, /InFlite/);
    assert.doesNotMatch(read('index.html'), /inflite-alone|__/); assert.equal((JSON.parse(read('alone/weather/manifest.webmanifest')) as { name: string }).name, 'Weather'); assert.notEqual(read('alone/weather/icon.svg'), read('icon.svg')); for (const f of ['manifest.webmanifest', 'icon.svg', 'icon-180.png']) assert.ok(page.includes(`href="/${f}"`), f);
    assert.notEqual(its.version, version); assert.ok(sw.includes(JSON.stringify(its.version))); assert.doesNotMatch(sw + read('sw.js'), /'__\w+__'|__FILES__/); assert.match(sw, /FIRST = \/\^wx-\//); assert.match(sw, /CHAT = "", APP = "Weather"/);
    // (what a phone keeps of it is what it needs)
    const script = its.files.filter((f) => f.endsWith('.js')).map(read).join('\n'); for (const f of its.files) if (f !== '/') assert.ok(read(f.startsWith('/assets/') ? f : `alone/weather${f}`)); assert.ok(its.files.length < files.length / 2, `${its.files.length} of ${files.length}`);
    for (const x of ['screens/weather/whole.tsx', 'screens/welcome.tsx']) assert.ok(script.includes(`// app/src/${x}`), x); for (const x of ['screens/day.tsx', 'screens/mail.tsx', 'screens/chat.tsx', 'screens/settings.tsx', 'screens/about.tsx', 'screens/fitness.tsx', 'parts/fit/read.ts']) assert.ok(!script.includes(`// app/src/${x}`), `has ${x}`);
    // (nor has InFlite's own any of what only this does)
    const whole = files.filter((f) => f.endsWith('.js')).map(read).join('\n'); assert.ok(!whole.includes('// app/src/alone')); assert.doesNotMatch(whole, /ALONE \?|function FrameAlone/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
