// The checks catch what they're for, and let through what's allowed.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { lint } from '../lint-design.mjs'; import { lintBindings, lintImports, lintLoads, lintRoutes, lintTests } from '../lint-walls.mjs'; import { sheets } from '../styles.mjs'; import { files, uncommented } from '../source.mjs';
import { routes } from '@inflite/contract'; import { z } from 'zod';

const screen = (text: string) => lint({ 'app/src/screens/day.tsx': text });
test('a look outside packages/ui is found, and named by its line', () => {
  for (const [bad, what] of [
    ["const a = 1;\nconst c = '#1a2b3c';", 'a colour'], ["go('x', 'rgb(0 0 0 / 20%)')", 'a colour'], ["const w = '12px';", 'a size'], ["matchMedia('(min-width: 60rem)')", 'a size'], ["x('font-size: big')", 'type'],
    ['<div style={{ a: 1 }}>', 'style='], ['<div class="x">', 'class='], ['<p className={x}>', 'class='], ['<style>{x}</style>', '<style>'], ["el.style.color = 'red'", 'by hand'], ['el.classList.add(x)', 'by hand'],
    ['<button onClick={f}>Go</button>', 'raw control'], ['<input />', 'raw control'], ['<select>', 'raw control'], ['<textarea/>', 'raw control'], ['<dialog open>', 'raw control'], ['<svg viewBox="0 0 1 1"/>', 'raw control'], ["h('button', {})", '<button>'], ["import './day.css';", 'a stylesheet'],
  ] as const) { const f = screen(bad); assert.ok(f.some((x) => x.includes(what)), `${bad} → ${f}`); }
  assert.match(screen("const a = 1;\nconst c = '#1a2b3c';")[0]!, /^app\/src\/screens\/day\.tsx:2: /);
  assert.equal(lint({ 'app/src/x.css': '', 'services/web/src/y.css': '' }).length, 2);
  // (the cards an assistant shows have one of their own, and only that one)
  assert.deepEqual(lint({ 'services/web/cards/card.css': 'a { color: #fff; }' }), []); assert.equal(lint({ 'services/web/cards/day.css': '', 'app/services/web/cards/card.css': '', 'services/live/cards/card.css': '' }).length, 3);
  assert.ok(lint({ 'app/public/index.html': '<p style="color:red">' }).length);
});
test('what a screen really says is let through', () => {
  for (const good of ["go('/join#code')", "<a href='#pane'>", "// a colour like '#fff', 12px, <button>", "/* <style> */ const style = pick();", "<Button tone=\"go\">5 km</Button>", "new Intl.NumberFormat('en-GB', { style: 'currency' })", "const why = 'It’s 20 km away'", "location.hash === '#invite'", "<Input label=\"Name\" />"]) assert.deepEqual(screen(good), [], good);
});
test('a screen’s own styles in packages/ui/src/more are made of tokens', () => {
  const own = (text: string, name = 'packages/ui/src/more/day.css') => lint({ [name]: text });
  for (const [bad, what] of [['.i-x { color: #fff; }', 'a colour'], ['.i-x { background: rgb(0 0 0); }', 'a colour'], ['.i-x { color: white; }', 'a colour'], ['.i-x { font-size: 14px; }', 'a text size'], ['.i-x { font: 600 .9em var(--font); }', 'a text size'], ['@media (min-width: 640px) { .i-x { gap: 0; } }', 'one of the three'], ['.day { gap: 0; }', '.i-'], ['.i-x { gap: 0 !important; }', '!important']] as const) assert.ok(own(bad).some((x) => x.includes(what)), `${bad} → ${own(bad)}`);
  assert.deepEqual(own('/* #fff, 12px */ .i-x { color: var(--ink); font-size: var(--t2); height: 44px; background: color-mix(in srgb, var(--ink) 10%, transparent); }\n@media (min-width: 700px) { .i-x[data-on]:not(.i-y) { gap: .5rem; } }\n@media (max-height: 26rem) { .i-x { gap: 0; } }\n@media (prefers-reduced-motion: reduce) { .i-x { animation: none; } }'), []);
  assert.match(own("const c = '#1a2b3c';", 'packages/ui/src/more/day.tsx')[0]!, /^packages\/ui\/src\/more\/day\.tsx:1: a colour/); assert.deepEqual(own('<div class="i-x" style={{ inset: 0 }} />', 'packages/ui/src/more/day.tsx'), []);
  for (const bad of ['.i-x:has(.i-y) > span { gap: 0; }', '.i-x:has(> .i-y) .i-glyph { gap: 0; }', '.i-z, .i-x:not(:has(u, s)) i { gap: 0; }', '.i-x:has(.i-y) > * { gap: 0; }', '.i-x:has(.i-y) li + li { gap: 0; }', '@media print { .i-x:has(.i-y) > :not(.i-z) { gap: 0; } }']) assert.ok(own(bad).some((x) => x.includes('a name of its own')), `${bad} → ${own(bad)}`);
  assert.match(own('\n.i-x:has(.i-y) > * { gap: 0; }', 'packages/ui/src/ui.css').join(), /^packages\/ui\/src\/ui\.css:2: /);
  assert.deepEqual(own('.i-x:has(> span) { gap: 0; } .i-x:has(.i-y) > .i-z { gap: 0; } .i-x:has(> .i-y) + p { gap: 0; } .i-x > span:has(.i-y) { gap: 0; } .i-x:has(.i-y) .i-z:not(.i-w)::after { gap: 0; }'), []);
  assert.deepEqual(sheets().slice(0, 2), ['tokens.css', 'ui.css']); assert.ok(sheets().includes('more/parts.css'), 'and are in the one stylesheet');
});
test('Astra’s engine may draw as it likes, and nothing else may because of it', () => {
  const css = '.hud { color: #fff; font-size: 14px; }', page = "<button style={{ color: '#fff' }}>"; assert.deepEqual(lint({ 'packages/astra/css/astra.css': css, 'packages/astra/index.js': page }), []);
  for (const name of ['app/src/screens/astra/ride.tsx', 'app/src/screens/astra.tsx', 'app/src/packages/astra/x.tsx']) assert.ok(lint({ [name]: page }).length, name); for (const name of ['packages/ui/src/more/astra.css', 'packages/astra2/a.css', 'packages/fit/a.css', 'app/packages/astra/a.css']) assert.ok(lint({ [name]: css }).length, name);
});

const at = (name: string, text: string) => lintImports({ [name]: text });
test('a part can’t reach into another', () => {
  for (const [name, text] of [
    ['app/src/data.ts', "import { routes } from '@inflite/contract';"], ['app/src/a.ts', "import { type Item, routes } from '@inflite/contract';"], ['app/src/a.ts', "const x = await import('@inflite/contract');"], ['app/src/a.ts', "import { z } from 'zod';"], ['app/src/a.ts', "import { stillThere } from '@inflite/contract/older.ts';"], ['app/src/a.ts', "import x from '../../services/core/src/day.ts';"],
    ['services/core/src/a.ts', "import x from '../../mail/src/store.ts';"], ['services/core/src/a.ts', "import { env } from 'cloudflare:workers';"], ['services/core/src/a.ts', "import { x } from '@inflite/connectors';"], ['services/core/src/a.ts', "import { readFileSync } from 'node:fs';"], ['services/core/src/a.ts', "import { x } from '@inflite/server/testing.ts';"],
    ['services/live/src/a.ts', "import x from '../../../../email/src/read.js';"], ['services/web/src/a.ts', 'const a = 1; import b from "@inflite/ui";'], ['packages/ui/src/a.tsx', "import { call } from '@inflite/client';"], ['packages/contract/src/a.ts', "export * from '@inflite/server';"], ['packages/client/src/a.ts', "import './x';"], ['services/web/src/a.ts', "import { x } from '@inflite/core';"],
    ['services/doors/src/a.ts', "import { newId } from '@inflite/server';"], ['services/doors/src/pages.ts', "import { env } from 'cloudflare:workers';"],
    ['services/mail/src/a.ts', "import x from '../../../../email/src/read.js';"], ['services/mail/src/a.ts', "import PostalMime from 'postal-mime';"], ['services/core/src/a.ts', "import x from '../../mail/reader/spot.js';"], ['services/mail/reader/a.js', 'import { flat } from "../src/mime.ts";'], ['services/mail/reader/a.js', 'import { hashText } from "@inflite/server";'], ['services/mail/reader/a.js', 'import { x } from "../../../../email/src/db.js";'], ['services/mail/reader/a.js', 'const fs = await import("node:fs");'],
    ['app/src/a.ts', "import { x } from '@inflite/hive';"], ['app/src/a.ts', "import x from '../../packages/hive/roof/local-model.js';"], ['packages/hive/roof/a.js', 'import nspell from "nspell";'], ['packages/hive/roof/a.js', 'import { x } from "../../contract/src/index.ts";'], ['packages/hive/roof/a.js', 'import x from "../../../../today/public/hive/roof/local-model.js";'],
    ['services/core/src/a.ts', "import { map } from '@inflite/radar/map.ts';"], ['services/core/src/a.ts', "import { x } from '@inflite/radar';"], ['services/live/src/a.ts', "import { point } from '@inflite/radar/point.ts';"], ['packages/radar/src/map.ts', "import { x } from '@inflite/server';"], ['packages/radar/src/map.ts', "import x from '../../ui/src/index.ts';"],
    ['services/chat/src/said.ts', "import { openShown } from '@inflite/crypto/chat.ts';"], ['services/chat/src/move/old.ts', "import { openSaid } from '@inflite/crypto';"], ['services/chat/src/a.ts', "import x from '../../core/src/ties.ts';"], ['services/live/src/moves/chat.ts', "import x from '../../../chat/src/feed.ts';"], ['services/status/src/look.ts', "import { x } from '@inflite/connectors';"],
    ['packages/fit/src/a.js', "import { x } from '@inflite/contract';"], ['packages/fit/src/a.ts', "import x from '../../astra/rules/finish.js';"], ['packages/astra/index.js', "import { x } from '@inflite/ui';"], ['app/src/a.ts', "const x = await import('@inflite/astra');"], ['app/src/a.ts', "import { open } from '@inflite/astra';"], ['services/core/src/a.ts', "import { open } from '@inflite/astra';"],
    ['services/live/src/a.ts', "import { x } from '@inflite/fit';"], ['services/live/src/a.ts', "import { open } from '@inflite/astra/scene.js';"], ['services/routes/src/a.ts', "import { x } from '@inflite/fit/load.js';"], ['services/web/src/a.ts', "import { x } from '@inflite/fit/route/line.js';"], ['services/core/src/fitness/a.ts', "import { unzip } from '@inflite/fit/formats.js';"], ['services/core/src/fitness/a.ts', "import * as f from '@inflite/fit/formats.js';\nf.unzip(b);"], ...['readAny', 'readFit', 'activityFromFit', 'activityFromGpx', 'activityFromTcx', 'workoutFromFit'].map((n) => ['services/core/src/fitness/a.ts', `import { ${n} } from '@inflite/fit';`] as [string, string]),
  ] as const) assert.equal(at(name, text).length, 1, `${name}: ${text} → ${at(name, text)}`);
  for (const [name, text] of [
    ['app/src/a.ts', "import type { Item } from '@inflite/contract';\nimport { type Me } from '@inflite/contract';\nlet a: import('@inflite/contract').Item;"], ['app/src/a.ts', "// import x from 'zod'\nconst a = await import('./session.ts');"], ['services/core/src/index.ts', "import { env } from 'cloudflare:workers';"],
    ['services/mail/src/a.ts', "import x from '../reader/read.js';"], ['services/mail/reader/a.js', 'import PostalMime from "postal-mime";\nimport { x } from "./tags.js";\nconst y = (await import("./mail-read/pkg/mail_read_bg.wasm")).default;'],
    ['packages/hive/local/a.js', 'import { x } from "../roof/local-model.js";\nconst { y } = await import("/assets/hive-local/4.0.0/tone.js");'], ['packages/server/src/testing.ts', "import { readFileSync } from 'node:fs';"], ['services/identity/src/keys/a.ts', "import x from '../store.ts';"],
    ['app/src/a.ts', "const { oldPlace } = await import('@inflite/contract/old.ts');"], ['services/doors/src/standin.ts', "import { oldPlace } from '@inflite/contract/old.ts';"],
    ['services/core/src/weather/a.ts', "import { point } from '@inflite/radar/point.ts';"], ['packages/radar/src/map.ts', "import { point } from './point.ts';"],
    ['services/chat/src/reports.ts', "import { openShown } from '@inflite/crypto/chat.ts';"], ['services/status/src/page.tsx', "import { Mark } from '@inflite/ui';\nimport { render } from 'preact-render-to-string';\nimport { h } from 'preact';"], ['services/status/client/page.ts', "import { statusRoutes } from '@inflite/contract';"],
    ['services/core/src/fitness/a.ts', "// (never unzip)\nimport { unpack } from '@inflite/fit/unpack.ts';\nimport { loadOf } from '@inflite/fit';\nimport { finish } from '@inflite/astra/rules/finish.js';\nconst said = 'could not unzip';"], ['services/live/src/world.ts', "import { finish } from '@inflite/astra/rules/finish.js';"], ['services/routes/src/a.ts', "import { line } from '@inflite/fit/route/line.js';"], ['packages/fit/src/a.js', "import { x } from './formats.js';"],
    ['packages/astra/index.js', "import { x } from '@inflite/fit/ride.js';"], ['app/src/screens/astra/ride.tsx', "import type { Astra } from '@inflite/astra';\nimport { goals } from '@inflite/astra/rules/goals.js';\nimport { x } from '@inflite/fit/workouts.js';\nconst a = await import(ASTRA_FILES.entry);"],
  ] as const) assert.deepEqual(at(name, text), [], `${name}: ${text}`);
});
test('only the two tests that run it beside ours reach into the first generation’s Mail', () => {
  const reach = "const old = '../../../../email/src/reader.js';", say = (name: string, text: string) => lintTests({ [name]: text });
  assert.match(say('services/mail/test/read.test.ts', `import { test } from 'node:test';\n${reach}`)[0]!, /^services\/mail\/test\/read\.test\.ts:2: /); assert.equal(say('services/mail/test/a.test.ts', "import x from '../../../../email/src/read.js';").length, 1); assert.equal(say('tests/e2e/a.test.ts', "readFileSync(`../../../email/rs/a.eml`);").length, 1);
  // (however the way there is put together)
  for (const way of ["const corpus = '/../../../../email/rs/mail-read/corpus';", 'readdirSync(`${import.meta.dirname}/../../../../email/rs`);', "join(import.meta.dirname, '../../../../email')"]) assert.equal(say('services/mail/test/read.test.ts', way).length, 1, way); assert.deepEqual(say('services/live/test/a.test.ts', "go('../emails'); go('/settings/email/');"), []);
  for (const n of ['same', 'gen1box']) assert.deepEqual(say(`services/mail/test/${n}.test.ts`, reach), []); assert.deepEqual(say('services/mail/test/read.test.ts', "import x from '../reader/read.js'; // not '../../../../email/src/read.js'"), []);
});

test('the app’s parts are loaded one way, so that one that doesn’t come has a way on', () => {
  const on = (text: string, name = 'app/src/parts/a.ts') => lintLoads({ [name]: text });
  for (const bad of ["const s = await import('./session.ts');", "const session = () => import('../session.ts');", "void import('./a.ts').then((m) => m.go());", 'const x = await import(from);', "<Later from={() => import('./known.tsx')} />", "reload(() => import('./a.ts'));", "const a = { day: () => import('./screens/day.tsx') };", "import ('./a.ts')"]) assert.equal(on(bad).length, 1, bad);
  for (const good of ["const s = await load(() => import('./session.ts'));", "load.quietly(() => import(url) as Promise<X>)", "void load.later(() =>\n  import('./a.ts')).then(go, () => {});", "type Chats = typeof import('../../chat.ts');", "let a: import('@inflite/contract').Item;", "// never a bare import('./a.ts')", "say('import() it')", "import { a } from './a.ts';"]) assert.deepEqual(on(good), [], good);
  assert.deepEqual(on("const screens = { day: () => import('./screens/day.tsx'), 'not-found': () => import('./screens/not-found.tsx') };", 'app/src/shell.tsx'), []); assert.equal(on("const a = { day: () => import('./day.tsx') };", 'app/src/shell.tsx').length, 1); assert.deepEqual(on("await import('./a.ts')", 'services/core/src/a.ts'), []);
  const [said] = on("\nconst a = 1; await import('./x.ts');"); assert.match(said!, /^app\/src\/parts\/a\.ts:2: a bare import\(\)/); for (const what of ['load(', 'load.quietly(', 'load.later(', 'app/src/data.ts']) assert.ok(said!.includes(what), what);
});

type Config = { [k: string]: unknown };
const quiet = { observability: { enabled: true, logs: { invocation_logs: false } } }, flat = { workers_dev: false, preview_urls: false }, web = (more: Config = {}, next: Config = {}) => ({ name: 'inflite2-web', ...flat, ...quiet, routes: [{ pattern: '2.inflite.ai' }], services: [{ binding: 'CORE', service: 'inflite2-core' }, { binding: 'GEN1', service: 'inflite-apps' }], vars: { ORIGIN: 'https://2.inflite.ai' }, ...more, env: { next: { name: 'inflite2-next-web', ...flat, routes: [{ pattern: '2-next.inflite.ai' }], services: [{ binding: 'CORE', service: 'inflite2-next-core' }], vars: { ORIGIN: 'https://2-next.inflite.ai' }, ...next } } });
const plain = (n: string, more: Config = {}, next: Config = {}) => ({ name: `inflite2-${n}`, ...flat, ...quiet, ...more, env: { next: { name: `inflite2-next-${n}`, ...flat, ...next } } });
const bindings = (over: Record<string, Config> = {}) => lintBindings(Object.fromEntries(Object.entries({ web: web(), identity: plain('identity'), core: plain('core'), mail: plain('mail'), live: plain('live'), routes: plain('routes'), chat: plain('chat'), status: plain('status'), doors: plain('doors'), ...over }).map(([n, c]) => [n, { text: `// ${n}\n${JSON.stringify(c)}`, src: 'env.CORE env.GEN1 env.GEN1MAIL env.ORIGIN env.DB env.WEB env.MAIL_KEY' }])));
test('bindings: only web has an address, calls go one way, and staging has nothing live', () => {
  assert.deepEqual(bindings(), []);
  const db = (n: string) => ({ d1_databases: [{ binding: 'DB', database_name: n }] });
  for (const [over, what] of [
    [{ core: plain('core', { routes: [{ pattern: 'core.inflite.ai' }] }) }, 'only web and the status page may'], [{ core: plain('core', { workers_dev: true }) }, 'address of Cloudflare'], [{ core: plain('core', { services: [{ binding: 'WEB', service: 'inflite2-web' }] }, { services: [{ binding: 'WEB', service: 'inflite2-next-web' }] }) }, 'core may not call inflite2-web'],
    [{ core: plain('core', { services: [{ binding: 'GEN1', service: 'inflite-email' }] }) }, 'may not call inflite-email'], [{ web: web({}, { services: [{ binding: 'CORE', service: 'inflite2-core' }] }) }, 'it\'s live'], [{ web: web({}, { services: [{ binding: 'CORE', service: 'inflite2-next-core' }, { binding: 'GEN1', service: 'inflite-apps' }] }) }, 'it\'s live'],
    [{ core: plain('core', db('one'), db('one')) }, 'staging uses one'], [{ core: plain('core', db('one')) }, 'staging has no DB'], [{ web: web({}, { vars: { ORIGIN: 'https://2.inflite.ai' } }) }, 'ORIGIN is the live one'], [{ core: { ...plain('core'), env: {} } }, 'no staging'],
    [{ core: plain('core', { vars: { MAIL_KEY: 'x' } }, { vars: { MAIL_KEY: 'y' } }) }, 'is a secret'], [{ core: plain('core', { r2_buckets: [{ binding: 'SPARE', bucket_name: 'a' }] }, { r2_buckets: [{ binding: 'SPARE', bucket_name: 'b' }] }) }, 'nothing uses'],
  ] as [Record<string, Config>, string][]) { const f = bindings(over); assert.ok(f.some((x) => x.includes(what)), `${what} → ${f}`); }
});
test('no service keeps the addresses it’s asked for: an invitation’s code can be in one', () => {
  const loud = (o: unknown) => ({ observability: o }), says = (over: Record<string, Config>) => bindings(over).filter((x) => x.includes('invocation_logs'));
  for (const o of [undefined, { enabled: true }, { enabled: true, logs: {} }, { enabled: true, logs: { invocation_logs: true } }]) assert.deepEqual(says({ core: plain('core', loud(o)) }).map((x) => /: (\w+) keeps/.exec(x)?.[1]), ['live', 'staging'], `${JSON.stringify(o)}: staging has what the file says`);
  // (one of its own takes the place of all of that)
  assert.deepEqual(says({ mail: plain('mail', {}, loud({ enabled: true })) }).map((x) => /: (\w+) keeps/.exec(x)?.[1]), ['staging']); assert.deepEqual(says({}), []);
});
test('staging may have the stand-in for the first generation, by its name, and the live site may not', () => {
  const to = (binding: string, service: string) => ({ services: [{ binding, service }] }), own = 'inflite2-next-gen1';
  for (const n of ['web', 'identity', 'core', 'live', 'mail']) { const b = n === 'mail' ? 'GEN1MAIL' : 'GEN1', made = n === 'web' ? web({}, { services: [{ binding: 'CORE', service: 'inflite2-next-core' }, { binding: b, service: own }] }) : plain(n, {}, to(b, own)); assert.deepEqual(bindings({ [n]: made }), [], n); }
  assert.ok(bindings({ core: plain('core', to('GEN1', own)) }).some((x) => x.includes(`core may not call ${own}`))); assert.ok(bindings({ routes: plain('routes', {}, to('GEN1', own)) }).some((x) => x.includes(`routes may not call ${own}`)), 'nor one that has nothing to ask it');
  assert.ok(bindings({ core: plain('core', {}, to('CORE', own)) }).some((x) => x.includes('GEN1')), 'and only as what it stands in for');
});
test('routes asks nobody: its roads are its own', () => { for (const to of ['inflite-routing', 'inflite2-core', 'inflite-apps']) assert.ok(bindings({ routes: plain('routes', { services: [{ binding: 'CORE', service: to }] }) }).some((x) => x.includes('routes may not call') && x.includes(to)), to); });
test('a service nobody’s written down is said to be', () => assert.ok(bindings({ tides: plain('tides') }).some((x) => /services\/tides\/wrangler\.jsonc: isn’t in the list of services/.test(x))));
test('chat asks nothing of ours, live and web may ask it, and nothing of it is anyone else’s', () => {
  const to = (binding: string, n: string) => [{ services: [{ binding, service: `inflite2-${n}` }] }, { services: [{ binding, service: `inflite2-next-${n}` }] }] as const, no = (n: string, b: string, t: string) => bindings({ [n]: plain(n, ...to(b, t)) }).filter((x) => x.includes(`${n} may not call`)).length;
  for (const t of ['core', 'mail', 'identity', 'live', 'web', 'status']) assert.ok(no('chat', 'CORE', t), t); for (const n of ['core', 'mail', 'identity', 'routes', 'status']) assert.ok(no(n, 'CORE', 'chat'), n); assert.equal(no('live', 'CORE', 'chat'), 0);
});
test('the status page has an address, is asked only by the front door, and only by the way in that’s for it', () => {
  const at = { routes: [{ pattern: 'status2.inflite.ai', custom_domain: true }] }, there = { routes: [{ pattern: 'status.2-next.inflite.ai', custom_domain: true }] }, both = (o: object): Record<string, Config> => { const s = (own: string) => [{ binding: 'CORE', service: `${own}core` }, { binding: 'WEB', service: `${own}status`, ...o }]; return { web: web({ services: s('inflite2-') }, { services: s('inflite2-next-') }) }; };
  assert.deepEqual(bindings({ status: plain('status', at, there) }), []); assert.deepEqual(bindings(both({ entrypoint: 'Inside' })), []); assert.ok(bindings(both({})).some((x) => /its `Inside`/.test(x)), 'its other way in is everyone’s');
  const asks = plain('status', { services: [{ binding: 'CORE', service: 'inflite2-core' }] }, { services: [{ binding: 'CORE', service: 'inflite2-next-core' }] }); assert.ok(bindings({ status: asks }).some((x) => x.includes('status may not call')));
  for (const [k, v] of [['WATCHES', 'https://2.inflite.ai'], ['OWN', 'https://status.inflite.ai'], ['FROM', 'status@inflite.ai']] as const) assert.ok(bindings({ status: plain('status', { vars: { [k]: v } }, { vars: { [k]: v } }) }).some((x) => x.includes(`staging's ${k} is the live one`)), k);
});
test('sealing the older Chat’s way is only for putting back what was said', () => {
  const used = "import { sealGen1Said } from '@inflite/crypto/chat-gen1.ts';"; assert.equal(at('app/src/chat/send.ts', used).length, 1); assert.deepEqual(at('app/src/chat/back.ts', used), []); assert.deepEqual(at('packages/crypto/src/chat-gen1.ts', 'export async function sealGen1Said() {}'), []);
  assert.deepEqual(at('app/src/chat/open.ts', "import { openGen1Said } from '@inflite/crypto/chat-gen1.ts';"), []);
  // (by the names they have in the first generation, and by whatever would bring them in without saying so)
  const its = "'@inflite/crypto/chat-gen1.ts'"; for (const x of [`import { seal } from ${its};`, `import { open, sealGroup as lock } from ${its};`, `import { sealPhoto } from ${its};`, `import * as old from ${its};`, `export { seal } from ${its};`, `export * from ${its};`, `const { seal } = await import(${its});`]) { assert.equal(at('app/src/chat/send.ts', x).length, 1, x); assert.deepEqual(at('app/src/chat/back.ts', x), [], x); }
  for (const x of [`import { open, openGroup, openPhoto, safety } from ${its};`, `import type * as old from ${its};`]) assert.deepEqual(at('app/src/chat/open.ts', x), [], x); assert.equal(at('services/chat/src/reports.ts', `import { sealGroup } from ${its};`).length, 1);
  // (nor does the package pass them on under its own name)
  for (const x of ["export { open, seal } from './chat-gen1.ts';", "export * from './chat-gen1.ts';", "import { sealGroup } from './chat-gen1.ts';"]) assert.equal(at('packages/crypto/src/index.ts', x).length, 1, x); assert.deepEqual(at('packages/crypto/src/index.ts', "export { open as openGen1, openGroup } from './chat-gen1.ts';"), []); assert.deepEqual(at('packages/crypto/test/chat-gen1.test.ts', "import { seal } from '../src/chat-gen1.ts';"), []);
});

/** Every route of Chat's named in a folder's code. */
const asked = (folder: string) => [...new Set(Object.values(files([folder], /\.tsx?$/)).flatMap((t) => [...uncommented(t).matchAll(/['"`](chat\.[a-z.]+)['"`]/g)].map((m) => m[1]!)))].filter((n) => Object.hasOwn(routes, n)).sort();
test('live asks Chat how a move’s going and which notices are over, and nothing else, so nothing said, even locked, ever reaches it', () => {
  const may = ['chat.bring', 'chat.home', 'chat.moving', 'chat.still'], did = asked('services/live/src'); assert.ok(did.length, 'it’s looking in the right place'); assert.deepEqual(did.filter((n) => !may.includes(n)), []);
  for (const n of may) assert.doesNotMatch(JSON.stringify(z.toJSONSchema(routes[n as 'chat.bring'].output, { unrepresentable: 'any' })), /"(body|wrap|wraps|box|said)"/, n);
});
test('nothing but the front door and live names a route of Chat’s, on the services’ side', () => { for (const s of ['core', 'identity', 'mail', 'routes', 'status']) assert.deepEqual(asked(`services/${s}/src`), [], s); });
test('a list of addresses is read one by one: staging may have none of the live ones among its own', () => {
  const vars = (k: string, a: string, b: string) => ({ core: plain('core', { vars: { [k]: a } }, { vars: { [k]: b } }) }), says = (k: string, a: string, b: string) => bindings(vars(k, a, b)).filter((x) => x.includes('is the live one'));
  for (const k of ['ORIGINS', 'ALSO', 'HOSTS']) { assert.equal(says(k, 'https://a.example,https://b.example', 'https://c.example, https://b.example').length, 1, k); assert.deepEqual(says(k, 'https://a.example', 'https://c.example'), [], k); }
  assert.match(says('HOSTS', 'chat.example=chat', '1-chat.example=chat,chat.example=mail')[0]!, /HOSTS is the live one: chat\.example/); assert.deepEqual(says('MOVES', 'diary:all', 'diary:all'), [], 'what isn’t an address may be the same');
});
test('the doors reach the first generation’s own Workers, and nothing of ours', () => {
  const to = (...all: [string, string][]) => ({ services: all.map(([binding, service]) => ({ binding, service })) }), on = (more: Config, next: Config) => bindings({ doors: plain('doors', more, next) }).filter((x) => !x.includes('nothing uses')), own = 'inflite2-next-gen1';
  assert.deepEqual(on(to(['APPS', 'inflite-apps'], ['EMAIL', 'inflite-email'], ['TODAY', 'inflite'], ['NEXT', 'inflite-next']), to(['APPS', own], ['EMAIL', own], ['TODAY', own], ['NEXT', own])), []); assert.ok(on(to(['CORE', 'inflite2-core']), to(['CORE', 'inflite2-next-core'])).some((x) => x.includes('doors may not call inflite2-core'))); assert.ok(on({}, to(['TODAY', 'inflite'])).some((x) => x.includes('it\'s live')));
  assert.ok(bindings({ doors: plain('doors', { routes: [{ pattern: 'chat.inflite.ai', custom_domain: true }] }) }).some((x) => x.includes('only web and the status page may')), 'its addresses are laid, never sent');
});
test('no file lays a route of the zone’s: only a whole address of a Worker’s own', () => {
  const says = (more: Config, next: Config = {}) => lintRoutes({ 'services/web/wrangler.jsonc': `// web\n${JSON.stringify({ ...more, env: { next } })}` }), own = (pattern: string) => ({ pattern, custom_domain: true });
  assert.deepEqual(says({ routes: [own('2.inflite.ai')] }, { routes: [own('2-next.inflite.ai')] }), []); assert.deepEqual(says({}), []);
  for (const r of ['inflite.ai/*', 'inflite.ai', { pattern: 'inflite.ai/*', zone_name: 'inflite.ai' }, { pattern: 'inflite.ai/v2/*', zone_id: 'z' }, { pattern: 'inflite.ai' }, { pattern: 'inflite.ai', custom_domain: false }, own('*.inflite.ai'), own('inflite.ai/x'), { ...own('inflite.ai'), zone_name: 'inflite.ai' }]) {
    assert.equal(says({ routes: [r] }).length, 1, JSON.stringify(r)); assert.match(says({}, { routes: [own('a.example'), r] })[0]!, /staging lays .+tools\/switch\.mjs/); assert.equal(says({ route: r }).length, 1, 'said the other way');
  }
});
