// Keeps the parts apart: node tools/lint-walls.mjs
// Calls go one way (web to the rest, live to core, mail, identity and chat, some of them to the first generation, core to live for a file in someone's Drive, nothing to web), only the front door
// and the status page have an address, no file lays a route of the zone's (tools/switch.mjs does), a part is used only by name, and staging never touches anything live.
import { existsSync } from 'node:fs'; import { dirname, join } from 'node:path/posix'; import { code, files, jsonc, lineOf, quoted, report, root, uncommented } from './source.mjs';

const all = ['@inflite/contract', '@inflite/server', '@inflite/server/service.ts'];
/** What each part may import, besides its own files. A trailing `/` allows a package's own folders. A part inside another comes before it. */
export const imports = {
  'packages/contract': ['zod'],
  'packages/server': ['@inflite/contract', 'cloudflare:workers'],
  'packages/crypto': ['@inflite/contract', '@noble/hashes/', '@noble/post-quantum/ml-kem.js', 'type zod'],
  'packages/client': ['@inflite/contract', '@preact/signals'],
  // (served to the browser as it is, so it can ask only for its own files and for addresses. The app loads it the same way, never by name)
  'packages/hive': ['/assets/hive-local/'],
  'packages/ui': ['preact', 'preact/', '@preact/signals'],
  // (the rain map, moved from the first generation as it was. Only what reads one point of the radar is anyone else's: core's, by name)
  'packages/radar': [],
  // (training's sums, from the first generation: nothing of ours in them, the contract included, so that they give the same answers wherever they're run)
  'packages/fit': [],
  // (Money's sums: no clock, no network and nothing but names, so that the page and core get the same answer)
  'packages/purse': ['type @inflite/contract'],
  // (Astra's engine. The app may name its types and no more, so that nobody can put it in everyone's first visit by mistake; what a race is judged by is in rules/, for the services too)
  'packages/astra': ['@inflite/fit', '@inflite/fit/'],
  'connectors': ['@inflite/contract', '@inflite/server/smtp.ts'],
  // (old.ts alone is run there as well: a plain table, with nothing imported, fetched only for an old address. And whence.ts, a few plain words, so that a screen says where something's from as the services do)
  'app': ['type @inflite/contract', '@inflite/contract/old.ts', '@inflite/contract/alone.ts', '@inflite/contract/whence.ts', '@inflite/contract/parted.ts', '@inflite/client', '@inflite/client/', '@inflite/crypto', '@inflite/crypto/', '@inflite/ui', '@inflite/ui/', '@inflite/fit', '@inflite/fit/', '@inflite/purse', '@inflite/purse/', 'type @inflite/astra', '@inflite/astra/rules/', 'preact', 'preact/', '@preact/signals'],
  'services/web': [...all, '@inflite/contract/alone.ts', 'zod', '@cloudflare/workers-oauth-provider'],
  'services/identity': [...all, '@inflite/server/webauthn.ts', '@inflite/crypto', '@inflite/crypto/', 'type zod'],
  // (takes a message apart, and knows nothing of who it's for or where it's kept)
  'services/mail/reader': ['postal-mime'],
  'services/core': [...all, '@inflite/radar/point.ts', '@inflite/fit', '@inflite/fit/', '@inflite/purse', '@inflite/purse/', '@inflite/astra/rules/'], 'services/mail': all, 'services/routes': [...all, '@inflite/fit/route/'],
  'services/live': [...all, '@inflite/server/webpush.ts', '@inflite/connectors', '@inflite/astra/rules/', 'cloudflare:sockets'],
  'services/chat': [...all, '@inflite/crypto', '@inflite/crypto/'],
  // (it has to know the owner and tell browsers by itself, with the same checks and locks as the two that do so for InFlite)
  'services/status': [...all, '@inflite/server/webauthn.ts', '@inflite/server/webpush.ts', '@inflite/ui', 'preact', 'preact/', 'preact-render-to-string'],
  // (it answers strangers at old addresses, and has nothing of anyone's: only the table of where each one is now)
  'services/doors': ['@inflite/contract', '@inflite/contract/old.ts'],
};
/** What only one file of a part may use, though the part may. Chat opens nothing but a message whose own key came with a report of it. */
const ONLY = { 'services/chat': [/^@inflite\/crypto/, 'services/chat/src/reports.ts'] };
/** Sealing the first generation's way: only for putting back what someone said, when everyone goes back to its Chat. The file it's in is judged by what's
 *  taken from it, since its names are the first generation's own: nothing that seals, nor the whole of it, which would have those in it. */
const OLD_SEAL = /\bsealGen1\w*/, PUTS_BACK = 'app/src/chat/back.ts', OLD_WAY = 'packages/crypto/src/chat-gen1.ts', TAKES_SEAL = /\bseal(?!Gen1)|\*/;
/** The services each one may be bound to: ours by name, and the first generation's by the Worker's. */
export const calls = {
  web: ['identity', 'core', 'mail', 'live', 'routes', 'chat', 'status', 'inflite-apps'], live: ['core', 'mail', 'identity', 'chat', 'inflite-apps'],
  // (core asks live for one thing: a file that's in someone's own Google Drive, since only live holds a sign-in to anywhere)
  identity: ['inflite-apps'], core: ['live', 'inflite-apps'], mail: ['inflite-email'], routes: [], chat: ['inflite-apps'], status: [],
  doors: ['inflite-apps', 'inflite-email', 'inflite', 'inflite-next'],
};
/** The ones with an address: the front door, and the page that says how it is when it doesn't answer. */
const OPENS = ['web', 'status'];
/** A Worker with an address and a way in for the services as well: a binding says which, or it would be the one that's everyone's. */
const INSIDE = { status: 'Inside' };
/** On staging, one Worker of ours stands in for the first generation (tools/older), bound as what it stands in for. */
const STANDIN = 'inflite2-next-gen1', AS = { GEN1: 'inflite-apps', GEN1MAIL: 'inflite-email', APPS: 'inflite-apps', EMAIL: 'inflite-email', TODAY: 'inflite', NEXT: 'inflite-next' };
/** Names a part must never use. The first generation's readers were made for one file of the person's own, in their browser: they've no limit on what comes out of a zip, or on how long a badly made file keeps them. A Worker is everyone's. */
const NEVER = { 'services/core': [/\b(?:unzip|readAny|readFit|activityFrom(?:Fit|Gpx|Tcx)|workoutFrom(?:Fit|Zwo|Course))\b/, 'use unpack and then work from @inflite/fit, which stop in time, and never unzip, readAny or a reader of 1.0’s'] };
/** The tests that run the first generation's Mail beside ours, for as long as it's there: one reads everything both ways, two ask it for its mailbox and its Trash, one asks it for its page from its own door, and one opens its queue on a device after ours has. No other test here reaches into it. */
const BOTH = new Set(['services/mail/test/same.test.ts', 'services/mail/test/gen1box.test.ts', 'services/mail/test/bin.test.ts', 'services/doors/test/doors.test.ts', 'app/test/left-letters.test.ts']);
const RUNTIME = /^cloudflare:/, OPEN = /^packages\/server\/src\/service\.ts$|^services\/\w+\/src\/index\.ts$/, TESTING = /(^|\/)testing\.ts$/;
const IMPORT = /(?:^|[;\n])\s*(import|export)\s+(type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"\n]+)['"]|(\bimport)(\s*)\(\s*['"]([^'"\n]+)['"]\s*\)/g;

export function lintImports(sources) {
  const found = [];
  for (const [name, text] of Object.entries(sources)) if (!name.endsWith('.d.ts')) {
    const part = Object.keys(imports).find((p) => name.startsWith(p + '/')), told = uncommented(text); if (!part) { found.push(`${name}: isn't in any part the walls know of`); continue; }
    if (part !== 'packages/crypto' && name !== PUTS_BACK) for (const m of told.matchAll(new RegExp(OLD_SEAL, 'g'))) found.push(`${name}:${lineOf(told, m.index)}: only ${PUTS_BACK} may seal the first generation's way (${m[0]})`);
    const never = NEVER[part], used = never && never[0].exec(code(text)); if (used) found.push(`${name}:${lineOf(text, used.index)}: ${never[1]}`);
    for (const m of told.matchAll(IMPORT)) {
      // (an `import('x').Y` in a type is a type's import, and so is `import { type A, type B }`)
      const what = m[3] ?? m[6], say = (why) => found.push(`${name}:${lineOf(told, m.index + m[0].indexOf(what))}: ${why}`), after = told.slice(m.index + m[0].length), type = !!m[2] || (!!m[6] && /^\s*\.\s*(?!then\b|catch\b)[A-Z]/.test(after)) || /\{\s*type\s[^}]*\}/.test(m[0]) && !/[{,]\s*(?!type\s)[\w$]+/.test(m[0]);
      if ((what.replace('@inflite/crypto/', 'packages/crypto/src/') === OLD_WAY || (name.startsWith('packages/crypto/src/') && join(dirname(name), what) === OLD_WAY)) && name !== PUTS_BACK && !type && (m[6] || TAKES_SEAL.test(m[0]))) say(`only ${PUTS_BACK} may seal the first generation's way: take only what opens from ${what}, by name`);
      if (TESTING.test(what) && !TESTING.test(name)) say(`${what} is for tests`);
      else if (what.startsWith('.')) { const to = join(dirname(name), what); if (!to.startsWith(part + '/')) say(`reaches out of ${part} for ${what}: import it by its package's name`); if (part !== 'packages/ui' && !/\.\w+$/.test(what)) say(`${what} needs its ending`); }
      else if (ONLY[part]?.[0].test(what) && name !== ONLY[part][1]) say(`only ${ONLY[part][1]} may use ${what}`);
      else if (what.startsWith('node:')) { if (!TESTING.test(name)) say(`${what} is Node's, and this runs in a Worker or a browser`); }
      else if (RUNTIME.test(what) && !OPEN.test(name)) say(`only src/index.ts may import ${what}, so that everything else runs in tests`);
      else if (!imports[part].some((a) => { const only = a.startsWith('type '), n = only ? a.slice(5) : a; return (!only || type) && (n.endsWith('/') ? what.startsWith(n) : what === n || (RUNTIME.test(what) && part.startsWith('services/') && what === 'cloudflare:workers')); })) say(imports[part].includes(`type ${what}`) ? `${part} may use ${what} for types only` : `${part} may not use ${what}`);
    }
  }
  return found;
}
export const lintTests = (tests) => Object.entries(tests).flatMap(([name, text]) => BOTH.has(name) ? [] : quoted(text).filter((q) => /^([\w./${}-]*\/)?\.\.\/email(\/|$)/.test(q.text)).map((q) => `${name}:${lineOf(text, q.at)}: ${q.text} is the first generation's: Mail's reader is in services/mail/reader`));

/** The app loads its parts one way, load() in app/src/data.ts: some browsers never ask twice for a file that didn't come, so a bare import() can leave a button dead. */
const LOAD = /\bload(?:\.(?:quietly|later))?\(\s*\(\)\s*=>\s*$/, SCREEN = /[\w'-]+:\s*\(\)\s*=>\s*$/, OF_SCREEN = /^import\(\s*'\.\/screens\//;
export function lintLoads(sources) {
  const found = [];
  for (const [name, text] of Object.entries(sources)) if (name.startsWith('app/src/') && !name.endsWith('.d.ts')) {
    const only = code(text), told = uncommented(text);
    for (const m of only.matchAll(/(\btypeof\s+)?(?<![\w$.])import\s*\(/g)) {
      const at = m.index + (m[1]?.length ?? 0), before = only.slice(0, at), type = !!m[1] || /^import\s*\(\s*['"][^'"]*['"]\s*\)\s*\.\s*(?!then\b|catch\b|finally\b)[A-Z]/.test(told.slice(at));
      // (the shell's list of screens is loaded by its fetchScreen)
      if (type || LOAD.test(before) || (name === 'app/src/shell.tsx' && SCREEN.test(before) && OF_SCREEN.test(told.slice(at)))) continue;
      found.push(`${name}:${lineOf(only, at)}: a bare import(). Some browsers never ask twice for a file that didn’t come, so what needs it would be dead until InFlite was opened again. Use load(() => import('./x.ts')) from app/src/data.ts (or load.ts, for a file that tests read without a browser) when someone’s waiting for it, load.quietly(() => import('./x.ts')) when what asked says so itself, or load.later(() => import('./x.ts')) when nobody’s asked for it yet`);
    }
  }
  return found;
}

const named = (c) => [...(c.d1_databases ?? []).flatMap((x) => [x.database_name, x.database_id]), ...(c.r2_buckets ?? []).map((x) => x.bucket_name), ...(c.kv_namespaces ?? []).map((x) => x.id), ...(c.ratelimits ?? []).map((x) => x.namespace_id),
  ...(c.queues?.producers ?? []).map((x) => x.queue), ...(c.queues?.consumers ?? []).flatMap((x) => [x.queue, x.dead_letter_queue]), ...(c.services ?? []).map((x) => x.service), ...(c.durable_objects?.bindings ?? []).map((x) => x.script_name), ...(c.routes ?? []).map((x) => x.pattern ?? x), c.name].filter(Boolean);
const bound = (c) => [...['d1_databases', 'r2_buckets', 'kv_namespaces', 'services', 'analytics_engine_datasets'].flatMap((k) => c[k] ?? []).map((x) => x.binding), ...(c.ratelimits ?? []).map((x) => x.name), ...(c.send_email ?? []).map((x) => x.name), ...(c.queues?.producers ?? []).map((x) => x.binding), ...(c.durable_objects?.bindings ?? []).map((x) => x.name), ...Object.keys(c.vars ?? {})];
/** A setting that's a list (`ORIGINS`, `HOSTS`): each thing in it, without what an address is said to be for. */
const each = (v) => typeof v === 'string' ? v.split(',').map((x) => x.trim().replace(/=[a-z]+$/, '')).filter(Boolean) : [];
const PRIVATE = /KEY|SECRET|TOKEN|PASSWORD|GEN1$/;

/** Each service's wrangler.jsonc, as { web: { text, src } }: `src` is all of that service's code, to see that what it's given is what it uses. */
export function lintBindings(services) {
  const found = [], live = new Set();
  const parsed = Object.fromEntries(Object.entries(services).map(([n, s]) => [n, jsonc(s.text)]));
  for (const c of Object.values(parsed)) for (const n of named(c)) live.add(n);
  for (const c of Object.values(parsed)) for (const v of Object.values(c.vars ?? {})) for (const x of each(v)) live.add(x);
  for (const n of Object.keys(calls)) if (!parsed[n]) found.push(`services/${n}: has no wrangler.jsonc`);
  for (const [n, c] of Object.entries(parsed)) {
    const say = (why) => found.push(`services/${n}/wrangler.jsonc: ${why}`), next = c.env?.next;
    if (!calls[n]) { say('isn’t in the list of services: add it to `calls`'); continue; }
    if (!next) { say('has no staging (env.next)'); continue; }
    for (const other of Object.keys(c.env)) if (other !== 'next') say(`has an environment nothing here knows of: ${other}`);
    for (const [where, e, own] of [['live', c, 'inflite2-'], ['staging', next, 'inflite2-next-']]) {
      if (e.name !== own + n) say(`${where} is named ${e.name}, and should be ${own}${n}`);
      if (e.workers_dev !== false || e.preview_urls !== false) say(`${where} has an address of Cloudflare's: set workers_dev and preview_urls to false`);
      if (!OPENS.includes(n) && (e.routes?.length || e.route)) say(`${where} has an address: only web and the status page may`);
      // (Cloudflare writes down each request with its whole address, and an invitation's code can be in one)
      if ((e.observability ?? c.observability)?.logs?.invocation_logs !== false) say(`${where} keeps every address that’s asked for: set observability.logs.invocation_logs to false`);
      if (e.compatibility_date && e.compatibility_date !== parsed.web?.compatibility_date) say('has another compatibility date than web');
      for (const s of e.services ?? []) {
        if (where === 'staging' && s.service === STANDIN && calls[n].some((x) => Object.values(AS).includes(x))) { if (!calls[n].includes(AS[s.binding])) say(`${STANDIN} stands in for the first generation, so it’s bound as ${Object.keys(AS).find((k) => calls[n].includes(AS[k]))}`); continue; }
        const ours = s.service.startsWith(own) ? s.service.slice(own.length) : null;
        if (where === 'staging' && !ours) say(`staging may not call ${s.service}: it's live`);
        else if (!calls[n].includes(ours ?? s.service)) say(`${n} may not call ${s.service}`);
        else if (ours && INSIDE[ours] && s.entrypoint !== INSIDE[ours]) say(`${s.binding} has to be bound to ${ours} by its \`${INSIDE[ours]}\`: its other way in is everyone's`);
      }
      for (const v of Object.keys(e.vars ?? {})) if (PRIVATE.test(v)) say(`${v} is a secret: name it in secrets.required and set it with wrangler, never here`);
      if (services[n].src !== undefined) for (const b of bound(e)) if (!new RegExp(`\\b${b}\\b`).test(services[n].src)) say(`${where} is given ${b}, which nothing uses`);
    }
    for (const x of named(next)) if (live.has(x)) say(`staging uses ${x}, which is live`);
    for (const [k, v] of Object.entries(next.vars ?? {})) if (/ORIGIN|DOMAIN|^(RP_ID|ALSO|HOME|HOSTS|WATCHES|OWN|FROM)$/.test(k)) for (const x of each(v)) if (live.has(x)) say(`staging's ${k} is the live one${x === v ? '' : `: ${x}`}`);
    // (an environment inherits none of these from the file's top level, so one left out would be missing only there)
    const has = new Set(bound(next)), gone = new Set((c.services ?? []).filter((s) => !s.service.startsWith('inflite2-')).map((s) => s.binding));
    for (const b of bound(c)) if (!has.has(b) && !gone.has(b)) say(`staging has no ${b}`);
  }
  return found;
}

/** An address of a Worker's own (`custom_domain`) goes with a release, and stays put. A route of the zone's takes part of an address from whoever has it, so it's laid by hand, in order, with a way back: none may be in a file, where the next release would lay it without either. */
export function lintRoutes(sources) {
  const found = [];
  for (const [name, text] of Object.entries(sources)) { const c = jsonc(text);
    for (const [where, e] of [['live', c], ...Object.entries(c.env ?? {}).map(([k, x]) => [k === 'next' ? 'staging' : k, x])]) for (const r of [...(e.routes ?? []), ...(e.route ? [e.route] : [])])
      if (typeof r === 'string' || r.custom_domain !== true || r.zone_name || r.zone_id || /[/*]/.test(r.pattern)) found.push(`${name}: ${where} lays ${r.pattern ?? r}, a route of the zone’s. They’re in tools/doors.mjs, and only tools/switch.mjs lays one: here, only a whole address of its own may be, with custom_domain: true`);
  }
  return found;
}

if (import.meta.main) {
  // (Astra's and training's are JavaScript, as they came)
  const sources = { ...files(['packages/fit', 'packages/astra'].filter((f) => existsSync(join(root, f))), /\.(ts|m?js)$/), ...files(['packages/contract', 'packages/server', 'packages/crypto', 'packages/client', 'packages/hive', 'packages/ui', 'packages/radar', 'packages/purse', 'connectors', 'app/src', ...Object.keys(calls).map((s) => `services/${s}/src`), 'services/mail/reader', ...(existsSync(join(root, 'services/status/client')) ? ['services/status/client'] : [])], /\.(tsx?|js)$/) }, given = {};
  const tests = files([...[...Object.keys(imports), 'tools'].map((p) => `${p}/test`), 'tests/e2e'].filter((p) => existsSync(`${root}/${p}`)), /\.tsx?$/);
  for (const [name, text] of Object.entries(files(['services'], /^wrangler\.jsonc?$/))) given[name.split('/')[1]] = { text, src: Object.entries(sources).filter(([f]) => f.startsWith(`services/${name.split('/')[1]}/src/`) || f.startsWith('packages/server/')).map(([, t]) => t).join('\n') };
  report('Walls', [...lintImports(sources), ...lintLoads(sources), ...lintTests(tests), ...lintBindings(given), ...lintRoutes(files(['services', 'tools'], /^wrangler\.jsonc?$/))]);
}
