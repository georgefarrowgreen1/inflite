// Brings Astra's engine over from the first generation, for as long as it's still changed there:
//   node tools/bring-astra.mjs [--from ../../georgefarrowgreen] [--at commit]     brings it, and says what it brought in packages/astra/MOVED.md
//     --check   changes nothing, and says what bringing it would        --keep   makes the patches again from what's here now
//     --merge   for a patch that no longer fits: puts what's new there into the file here, marking anything only you can settle. Then --keep --at that commit
// What comes and what's left behind is the list below; what's changed in a file is its patch, in packages/astra/patches; and nothing is ever anything else. So change
// the engine here, then --keep. If a patch no longer fits, or a name in the list is gone, it says which and stops before a file has changed.
import { execFileSync, spawnSync } from 'node:child_process'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { dirname, join, resolve } from 'node:path'; import { parseArgs } from 'node:util';

const HERE = resolve(import.meta.dirname, '../packages/astra'), OLDER = resolve(import.meta.dirname, '../../../georgefarrowgreen'), words = (s) => s.trim().split(/\s+/);

/* ---- what comes ---- */
/** Each file here and what it's from. `without`: what's left out of it, by name. `only`: all that's taken. `says`: what stands in its place, as it's kept somewhere else.
 *  `ours`: one that was never there. `picture`: an SVG, as an address that can be drawn from. */
export const ENGINE = {
  'rules/identity.js': { from: 'fitness/astra-identity.js' }, 'rules/race-rules.js': { from: 'fitness/astra-race-rules.js' },
  'rules/courses.js': { from: 'functions/_fit-social.js', only: words('cafeRoads summitRoads summitPrefix validRegroup astraCourses lakeGates') }, 'rules/road.js': { from: 'functions/_astra-road.js', only: words('maxRoadBytes valid') },
  ...Object.fromEntries(words(`alpine alpine-course alpine-desktop alpine-land alpine-light alpine-mesh alpine-post alpine-rider alpine-scene alpine-scenery alpine-wgsl astra-club astra-continent
    astra-contract astra-deck astra-earth astra-earth-data astra-expeditions astra-garage astra-journeys astra-peloton astra-planner astra-portrait astra-racing astra-regulars astra-return astra-review
    astra-ride-core astra-timing astra-tv astra-twin ride-recorder ride-hud routes-geometry reader roof/route-files ui`).map((f) => [`engine/${f}.js`, { from: `fitness/${f}.js` }])),
  // (these two are what a race and a garage are judged by, so a service has to be able to read them without the road)
  'engine/astra-identity.js': { says: "export * from '../rules/identity.js';" }, 'engine/astra-race-rules.js': { says: "export * from '../rules/race-rules.js';" },
  // (where the page and its workers find each other: index.js puts the host's addresses in it)
  'engine/files.js': { ours: 'export const files = {};\n// (a worker of the engine’s has no host to tell it, and starts one more like itself)\nexport const sceneAt = () => files.scene ?? globalThis.location?.href;' },
  'engine/logo.js': { from: 'fitness/astra.svg', picture: true },
  // (training's sums are in packages/fit, once)
  'engine/fit.js': { says: "export { FIT_EPOCH, FILE, SPORT, SUB, MAKER, DURATION, TARGET, INTENSITY, crc16, readFit, writeFit } from '@inflite/fit';" },
  'engine/formats.js': { says: "export { activityFromFit, activityFromGpx, activityFromTcx, fileName, fitFromActivity, readAny, routeShape } from '@inflite/fit';" },
  'engine/load.js': { says: "export { CURVE, bestEfforts, perSecond, stayingOf, summarise } from '@inflite/fit';" }, 'engine/rhythm.js': { says: "export { criticalPower } from '@inflite/fit';" },
  'engine/workouts.js': { says: "export { DAY, WORKOUTS, flatten, measure, startOfDay, workoutById } from '@inflite/fit';" },
};
ENGINE['engine/ui.js'].only = words('h svg ICONS icon');
// (what asked a server of ours by name, or belonged to an account of Astra's own: the host sees to it now, or a page does)
ENGINE['engine/alpine.js'].without = words('styles'); ENGINE['engine/ride-recorder.js'].without = words('checkCompanion recordWithLibrary');
ENGINE['engine/astra-garage.js'].without = words('fitnessSetup setupRequest setupWords sameSetup cloudGarage roadRequest cloudRoad'); ENGINE['engine/astra-racing.js'].without = words('captainPanel championshipView');
ENGINE['engine/astra-club.js'].without = words('teamName num astraAPI rideTransport eventBrowser shareScreen defaultTiles defaultBar tileTypes phonePreferences metricIcons companionStandby openCompanion openPhone canLockAlerts lockAlerts handoffStyles openHandoff');

/* ---- its tests ---- */
/** The tests that come, whole. Where they look for a file is all that's changed in them: none is ever edited to pass. */
export const TESTS = words(`astra-adaptive8 astra-approach astra-aprons astra-audio astra-audio8 astra-auto-gears astra-bend-preview astra-bike-frame astra-bikes astra-biomechanics astra-climb astra-climb-pacing
  astra-club-map astra-club-turnaround astra-companion-lap astra-companion-suggest astra-controller-buttons astra-descent-motion astra-earth astra-echelon astra-encounter
  astra-encounter-motion astra-equipment10 astra-fork-group astra-fork-weather astra-gfx-core astra-guardrail astra-immersion astra-instancing astra-journeys10 astra-junctions astra-land10
  astra-limb-palette astra-link astra-living astra-mac-metal astra-mac-notifications astra-map-relief astra-markings astra-motion8 astra-open-roads astra-pack8 astra-pause-settle astra-peloton astra-peloton-audio astra-physics8
  astra-plan-fit astra-plan-routes astra-portrait astra-prediction8 astra-race-screens astra-regulars astra-render10 astra-return astra-ride-core astra-ride-dynamics
  astra-ride-screen astra-rider-frame astra-road-arrows astra-road-geometry astra-road-riders astra-route-choices astra-saddle astra-scree astra-setup-layout astra-steering astra-tactics8
  astra-terrain-control astra-terrain8 astra-tile-stones astra-tile-stream astra-timing astra-trainer astra-trainer-compat astra-trainer-feel astra-trainer8 astra-tv10 astra-twin astra-volcano
  astra-volcano-audio astra-volcano-navigation astra-volcano-scenery astra-volcano-terrain astra-wayfinding astra-weather astra-wheel astra-wheel8 astra-wind fitness-bluetooth fitness-recorder
  ride-hud-roll zwift-shifter`);
/** …and those that come in part, each with the tests left behind (and what only they used), and what those are about. `through`: what stands for something they looked for elsewhere, or ''. */
export const PART = {
  'astra-650': { why: 'what a server passes on', without: ['A fourth exit reaches Companion and live friends without exposing unknown edges to previous clients'] },
  'astra-analysis8': { why: 'what a server passes to a phone', without: ["Only the rider's active group display can receive gap warnings or send a hand signal"] },
  'astra-audit': { why: 'a phone’s session, and the Mac’s waiting rides', without: ['An expired Companion command is never reported as received, and a new pause can replace it', 'Closing Companion during a late session open also closes the returned session', 'A rider change during outbox lookup cannot write an old ride or send it as the new rider'], through: [[',shareScreen', '']] },
  'astra-community10': { why: 'the old server’s check and roster', without: ['Continental shifts scale with density while imported routes keep a common server clock', 'Only matching continental routes see the same broadcast and fork through the live presence service'] },
  'astra-companion-7': { why: 'what the old server passes to a phone', without: ['remote', 'Close wheels are anonymous and ignore ghosts, other roads and riders coming the other way', 'Companion distinguishes laps from turnarounds in both directions without sending the route', 'Earth fork choices are bound to their public junction and expire when the recorder passes it', 'Companion relays only bounded environmental and virtual gear readings', 'Companion sends only the current climb gap and ramp and clears them past the crest'] },
  'astra-companion820': { why: 'what the old server passes to a phone', without: ['A full virtual world arrives as compact public markers, separate from friends, commands and accounts', 'Invalid markers cannot leak strings, private geometry or event positions'] },
  'astra-continent10': { why: 'the old server’s own check of a position', without: ['Every catalogue entry follows connected roads and fits the live imported-course protocol', 'Both choices at every continental hub steer through one shared point in either direction'] },
  'astra-contract': { why: 'the Mac app’s own copy', without: ["The Mac host's Swift contract is generated from the engine's", 'root'] },
  'astra-drafting': { why: 'what the old server passes to a phone', without: ['Companion forwards the rounded saving only to the current rider and clears it next frame'] },
  'astra-garage': { why: 'what the old server shows of a garage', without: ['Astra never broadcasts custom kit names, actual measurements or past efforts', 'Club meeting places are on the map, club-managed and expire with membership'] },
  'astra-live-clock': { why: 'what the old server checks', without: ['relative age is validated and never updates stored distance or enters a presence list'], through: [['{liveGroup} from "../../engine/alpine.js"', '{liveGroup} from "./older.js"']] },
  'astra-phone10': { why: 'what the old server passes to a phone', without: ['Companion gear changes expire on stale data, lost consent or manual shifts', 'A shift cannot outlive its queue deadline or retry when the trainer becomes available again'], through: [[',shareScreen', '']] },
  'astra-preferences': { why: 'the garage kept on a server, and the account it was for', without: ['Only public road identifiers, visual settings and non-identifying sensor preferences enter the shared setup', 'Astra-only readiness measures the account cloud without using social or Companion endpoints', 'Private road backup preserves projected geometry and course identity without origin, labels or account leakage', 'preferences'], through: [[', roadRequest', '']] },
  'astra-racing': { why: 'the old server’s events and rulings', without: ['setup', 'ride', 'Four events share one enrolment, club standings, qualifying order and revocable rulings', 'Clock interpolates close finishes and separates simulated rides even after reconnect', 'Course restrictions and tied points respect classifications and team scoring', 'Captaincy is scoped to the championship and plans stay within the appointed team', 'Series route checks agree with summit turnarounds and every Lake junction', 'alex'] },
  'astra-ready8': { why: 'the account Astra had alone, and a phone’s session', without: ['Astra-only pre-ride checks do not report unavailable group services as connection faults', 'A Companion service check cannot publish, reveal telemetry, alter a command or inspect another account', 'Network check sends only the owner-scoped read-only operation and rejects stale replies'], through: [[',checkCompanion', '']] },
  // (presence asked the old server by its address. older.js asks it that way still, so these say what they always said)
  'astra-rejoin8': { without: [], through: [['{liveGroup} from "../../engine/alpine.js"', '{liveGroup} from "./older.js"']] },
  'astra-regroup': { why: 'the old server’s roster', without: ['A regroup pin exists only for current riding friends, never spectators, private routes or lists'] },
  'astra-ridden-map': { why: 'what the old server keeps', without: ['only an explicitly marked indoor Astra ride with a valid outline retains the map flag', 'saved finish map keeps each ridden section, without adding a connecting road'] },
  'astra-ride-alerts': { why: 'pushing to a phone', without: ["the server takes an alert's words only, capped, and refuses anything else", "pushed to the phone only while it's away, once each, at most one every 30 s, and words only", 'phone'] },
  'astra-signals8': { why: 'what the old server passes on', without: ['Hand signals are short-lived social metadata and never steer the bike'] },
  'astra-stream': { why: 'the old relay', without: ['relay membership comes from the signed ride roster, including removals and opt-out', 'only the exact socket upgrade reaches the object and it gets no account headers', 'alex'] },
  'astra-wgsl': { why: 'the shaders’ generator, which is still there', without: ['alpine-wgsl.js is generated from the current GLSL (else run node .tools/wgsl.mjs)'],
    through: [["'../../../', import.meta.url", "'../../', import.meta.url"], ["const { fingerprint } = await import(new URL('.tools/wgsl.mjs', ROOT));\n", ""], ["'fitness/", "'engine/"]] },
  'astra': { why: 'the old server’s events', without: ['setup', 'Events isolate public, private, withdrawn and blocked riders', 'Relay handoff waits for the first leg and team results use second finisher', 'Only consented virtual times and distance splits are available to the chosen audience', 'Only opted-in, mutually approved active friends may exchange call setup', 'A relay reserves exactly two legs per team and reopens a vacated place', 'Relay riders joining on one clock tick score in handoff order', 'A private relay start follows the handoff even when the first rider is hidden', 'pos'],
    through: [["{astra,rideWorld,astraCourses} from \"../../../functions/_fit-social.js\"", "{astraCourses} from \"../../rules/courses.js\""]] },
  'astra61': { why: 'the old server, and the Mac’s waiting rides', without: ['Companion works without social membership, scopes data and commands to one authenticated ride', 'Reactions travel with current live friends and disappear on leaving', 'FIT outbox survives disconnection, checks duplicates byte for byte, serialises and observes sign-in'] },
  'astra62': { why: 'what the old server passes to a phone', without: ['Companion keeps only one interval ahead and never accepts private text or trainer commands', 'Companion expires turns after a junction, U-turn or loss of free steering', 'Astra confirms a turn immediately, but never confirms a turn the rider already passed'], through: [[',shareScreen', '']] },
  'fitness-alpine': { why: 'who the old server lets see whom', without: ['Live positions require mutual approval and exclude private details, muted and blocked friends', 'Watching requires mutual approval, explicit broadcast, matching course and an active session'],
    through: [["import { cleanState } from \"../../../functions/_fitness.js\";\n", ""], ["  assert.deepEqual(cleanState({profile}).profile,profile);\n", ""], ["  assert.deepEqual(cleanState({profile:{weight:-2,heightCm:296}}).profile,{});\n", ""]] },
};
/** …and those that stay where they are, being all about what isn't the engine's now. */
export const AWAY = words(`astra-api astra-cloud-client astra-handoff astra-presence-lapse astra-return-companion astra-road-api astra-setup-api astra-volcano-protocol astra-world-feed
  astra-access astra-host astra-licence-api astra-only-setup astra-outbox astra-outbox-recovery astra-passkeys astra-qr astra-motion-tokens astra-types
  astra-mac-bluetooth astra-mac-bridge astra-mac-glance astra-mac-numbers astra-mac-world-sigstore`);
/** What Astra for Mac puts between the engine and its own Bluetooth and screen: the engine's tests ride through it. */
export const MAC = words('bluetooth metal');

/* ---- its look ---- */
/** What it's drawn with: its own stylesheet, and what it borrowed from one that all of Fitness shared. Whatever's different here is in css/bridge.css, which is ours, so this one is never changed by hand. */
export const SHEET = { 'css/astra.css': ['fitness/alpine.css', 'fitness/interface.css'] };
/** Its pictures, as they are. */
export const PICTURES = { 'img/astra-coast.webp': 'fitness/astra-coast.webp', 'img/astra-pass.webp': 'fitness/astra-pass.webp' };
/** Where something ends that began at `i`: past its strings, comments and brackets, the first of `stops` that's not inside any. */
function upTo(s, i, stops) {
  for (let deep = 0; i < s.length; i++) { const c = s[i]; if (c === '/' && s[i + 1] === '*') i = s.indexOf('*/', i) + 1; else if (c === '"' || c === "'") { while (s[++i] !== c) if (s[i] === '\\') i++; } else if (!deep && stops.includes(c)) return i; else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) deep--; }
  return s.length;
}
const apart = (s, by = ',') => { const all = []; for (let i = 0; i <= s.length;) { const to = upTo(s, i, by); all.push(s.slice(i, to)); i = to + 1; } return all; };
/** A stylesheet's rules in order, each with what's said above it. */
export function rulesOf(text) {
  const all = []; for (let i = 0; i < text.length;) { const said = /^(?:\s|\/\*[^]*?\*\/)*/.exec(text.slice(i))[0], at = i + said.length; if (at >= text.length) break; const open = upTo(text, at, '{;'); if (text[open] !== '{') { all.push({ said, head: text.slice(at, open + 1) }); i = open + 1; continue; } const shut = upTo(text, open + 1, '}'); all.push({ said, head: text.slice(at, open).trim(), body: text.slice(open + 1, shut) }); i = shut + 1; }
  return all;
}
const WITHIN = /^@(media|supports|container|starting-style)\b/;
/** The rules of `text` that could ever be about what the engine draws: `named` says whether it has a class. What a page was set to there (its glass, its theme) is never so here. */
export function drawn(text, named) {
  const can = (s) => { const inner = /:(is|where|has)\(/.exec(s); if (inner) { const from = inner.index + inner[0].length, to = upTo(s, from, ')'); return apart(s.slice(from, to)).some(can) && can(s.slice(0, inner.index) + s.slice(to + 1)); } return !/^(:root|html)\[/.test(s.trim()) && [...s.matchAll(/\.(-?[a-z_][\w-]*)/gi)].every(([, c]) => named(c)); };
  const without = (s) => { for (let m; (m = /:not\(/.exec(s));) s = s.slice(0, m.index) + s.slice(upTo(s, m.index + 5, ')') + 1); return s; };
  const keep = (rules) => rules.flatMap((r) => { if (WITHIN.test(r.head)) { const inside = keep(rulesOf(r.body)); return inside.length ? [{ ...r, body: `${written(inside)}\n` }] : []; } if (r.head.startsWith('@')) return [r]; const all = apart(r.head), mine = all.filter((s) => can(without(s))); return mine.length ? [mine.length === all.length ? r : { ...r, head: mine.map((s) => s.trim()).join(',') }] : []; });
  return keep(rulesOf(text));
}
export const written = (rules) => rules.map((r) => r.said + r.head + (r.body === undefined ? '' : ` {${r.body}}`)).join('');
/** All of its look: every rule it could need, and no name for a movement that nothing makes. */
export function look([own, shared], engine) {
  const words = new Set(engine.flatMap((t) => t.replace(/^\s*\/\/.*$/gm, '').match(/[\w-]+/g) ?? [])), named = (c) => words.has(c), ours = (s) => [...s.matchAll(/\.((?:rr|ac|al|as|ax|ag|ae|ar|aj|at)(?:-[\w-]+)?)(?![\w-])/g)].some(([, c]) => named(c));
  const only = (rules, uses) => rules.flatMap((r) => { if (WITHIN.test(r.head)) { const inside = only(rulesOf(r.body), uses); return inside.length ? [{ ...r, body: `${written(inside)}\n` }] : []; } return (r.head === ':root' ? [...r.body.matchAll(/(--[\w-]+)\s*:/g)].some(([, v]) => uses.has(v)) : r.head.startsWith('@') || ours(r.head)) ? [r] : []; });
  const mine = written(drawn(own, named)), uses = new Set([...mine.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1])), theirs = written(only(drawn(shared, named), uses)), all = `${theirs.trim()}\n\n${mine.trim()}\n`;
  // (a change of view is the page's, whoever makes it: these are only for one made in a ride)
  const inRide = (r) => r.head.startsWith('::view-transition') ? { ...r, head: apart(r.head).map((s) => `:root:has(dialog.rr[open])${s.trim()}`).join(',') } : r;
  const used = (r) => { const name = /^@keyframes\s+([\w-]+)/.exec(r.head)?.[1]; return !name || new RegExp(`animation(-name)?\\s*:[^;}]*(?<![\\w-])${name}(?![\\w-])`).test(all); };
  const moving = (rules) => rules.flatMap((r) => { if (!WITHIN.test(r.head)) return used(r) ? [r] : []; const inside = moving(rulesOf(r.body)); return inside.length ? [{ ...r, body: `${written(inside)}\n` }] : []; });
  return `${written(moving(rulesOf(all).map(inRide)))}\n`;
}

/* ---- a file in its pieces ---- */
/** Everything from one line that begins in the first column to the next that does, but for one that only closes what was open. A comment goes with what's under it. */
export function pieces(text) {
  const all = [[]], opens = (l) => /^[^\s})\]`]/.test(l), note = (l) => l.startsWith('//') || l.startsWith('/*');
  for (const line of text.split('\n')) if (opens(line) && all.at(-1).length && !all.at(-1).every(note)) all.push([line]); else all.at(-1).push(line);
  return all.map((lines) => ({ name: named(lines.filter((l) => !note(l)).join('\n')), text: lines.join('\n') }));
}
/** What a piece declares; or, of a test, what it's called; or, of an import, where from. */
const named = (s) => (/^(?:export\s+)?(?:async\s+)?(?:function\s*\*?|const|let|class)\s+([\w$]+)/.exec(s) ?? /^test\(\s*(["'`])(.+?)\1/.exec(s)?.slice(1) ?? /^import\b[^;]*?["']([^"']+)["']/.exec(s))?.[1];
function take(text, { from, only, without }) {
  if (!only && !without) return text;
  const all = pieces(text), gone = (only ?? without).filter((n) => !all.some((p) => p.name === n)); if (gone.length) throw new Error(`${from} has no ${gone.join(', ')} now: put the list in tools/bring-astra.mjs right.`);
  return all.filter((p) => only ? only.includes(p.name) : !without.includes(p.name)).map((p) => p.text).join('\n').trimEnd() + '\n';
}

/* ---- bringing it ---- */
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const bytes = (cwd, ...a) => execFileSync('git', a, { cwd, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const put = (dir, all) => { for (const [f, text] of Object.entries(all)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); } };
const scratch = (then) => { const dir = mkdtempSync(join(tmpdir(), 'astra-')); try { return then(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
/** A patch in two: what it says of itself, and the change. */
const split = (text) => { const at = text.search(/^diff --git /m); return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)]; };
const patchOf = (f) => `patches/${f}.patch`, readIf = (f) => existsSync(f) ? readFileSync(f, 'utf8') : undefined;
const inTests = (text) => text.replaceAll('../../../fitness/', '../../engine/').replace(/\.\.\/\.\.\/astra-mac\/Web\/(\w+)\.js/g, (all, f) => MAC.includes(f) ? `./mac/${f}.js` : all);
/** What a test in part had from a server, or anywhere else that hasn't come. */
const elsewhere = (text) => pieces(text).filter((p) => !(/^import\b/m.test(p.text) && /^\.\.?\/.*(functions|fixtures|astra-mac|workers)\//.test(p.name))).map((p) => p.text).join('\n');

/** Everything as it'd be here: { 'engine/alpine.js': text }, and what each came from, before any patch. (A picture is its bytes.) */
export function bring({ from = OLDER, at = 'HEAD', here = HERE, engine = ENGINE, tests = TESTS, part = PART, mac = MAC, sheet = engine === ENGINE ? SHEET : {}, pictures = engine === ENGINE ? PICTURES : {} } = {}) {
  const commit = git(from, 'rev-parse', `${at}^{commit}`).trim(), older = (f) => { try { return git(from, 'show', `${commit}:${f}`); } catch { throw new Error(`${f} isn’t in the first generation at ${commit.slice(0, 8)}.`); } };
  const /* (cut here: git's own short names are longer the more there is in a copy) */ last = (f) => git(from, 'log', '-1', '--format=%H', commit, '--', f).trim().slice(0, 8), base = {}, says = {}, rows = [], misfits = [];
  for (const [f, how] of Object.entries(engine)) if (how.says) says[f] = `// The first generation’s ${f.split('/').at(-1)}, kept in one place.\n${how.says}\n`; else if (how.ours) says[f] = `${how.ours}\n`; else base[f] = how.picture ? `export default ${JSON.stringify(`data:image/svg+xml,${encodeURIComponent(older(how.from).trim().replace(/>\s+</g, '><'))}`)};\n` : take(older(how.from), how);
  const patches = Object.fromEntries(Object.keys(base).map((f) => [f, readIf(join(here, patchOf(f)))]).filter(([, p]) => p));
  const patched = scratch((dir) => {
    put(dir, base); const env = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir) };
    for (const [f, p] of Object.entries(patches)) if (split(p)[1]) { const r = spawnSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: dir, env, input: split(p)[1], encoding: 'utf8' }); if (r.status !== 0) misfits.push(`${patchOf(f)} no longer fits:\n${r.stderr.trim()}`); }
    if (misfits.length) throw new Error(`${misfits.join('\n')}\nNothing was changed. Run it again with --merge.`);
    return Object.fromEntries(Object.keys(base).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  });
  const files = { ...says, ...patched };
  for (const [f, how] of Object.entries(engine)) if (how.ours) rows.push([f, '', '', 'New: what the host says its files’ addresses are.']); else rows.push(how.says ? [f, '', '', how.says.includes('@inflite/fit') ? 'Not here: `packages/fit` has it.' : 'Not here: `rules/` has it.'] : [f, how.from, last(how.from), [how.only ? `Only ${how.only.map((n) => `\`${n}\``).join(', ')}.` : '', how.without ? `Without ${how.without.map((n) => `\`${n}\``).join(', ')}.` : '', split(patches[f] ?? '')[0].trim().replace(/^# ?/gm, '').replaceAll('\n', ' ')].filter(Boolean).join(' ') || 'Nothing.']);
  for (const [f, all] of Object.entries(sheet)) { files[f] = look(all.map(older), Object.keys(engine).filter((x) => x.startsWith('engine/')).map((x) => files[x])); rows.push([f, all.join('`, `'), all.map(last).join('`, `'), 'Only the rules for what the engine draws, and a change of view is only its own in a ride. How it differs here is `css/bridge.css`, which is ours.']); }
  for (const [f, was] of Object.entries(pictures)) { older(was); files[f] = bytes(from, 'show', `${commit}:${was}`); rows.push([f, was, last(was), 'Nothing.']); }
  const from1 = (f) => `.tools/tests/unit/${f}.test.mjs`, into = (f) => `test/engine/${f}.test.mjs`, some = [];
  for (const f of tests) files[into(f)] = inTests(older(from1(f)));
  for (const f of mac) files[`test/engine/mac/${f}.js`] = older(`.tools/astra-mac/Web/${f}.js`).replaceAll('../../../fitness/', '../../../engine/');
  for (const [f, { without, why, through }] of Object.entries(part)) { let t = inTests(take(older(from1(f)), { from: from1(f), without })); for (const [a, b] of through ?? []) { if (!t.includes(a)) throw new Error(`${f} has no ${a} now: put the list in tools/bring-astra.mjs right.`); t = t.replaceAll(a, () => b); } files[into(f)] = elsewhere(t); if (without.length) some.push([f, without, why]); }
  return { commit, base, files, rows, tests: [...tests, ...Object.keys(part).filter((f) => !part[f].without.length)].sort(), some };
}
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
export const moved = ({ commit, rows, tests, some }) => `# Where Astra’s engine is from

The first generation’s Astra, brought over whole by \`tools/bring-astra.mjs\` from its commit \`${commit.slice(0, 12)}\`. This file is written by it too. Everything in \`engine/\` has the name it had there, and nothing in it has been changed but what’s said here: each change is a patch in \`patches/\`, so that a newer engine can be brought over while there’s still one there. To change something in \`engine/\`, change it, then run \`node tools/bring-astra.mjs --keep\`. To change how it looks, change \`css/bridge.css\`.

${table(['Here', 'From', 'Its last change there', 'What was changed'], rows.map(([f, a, c, w]) => [`\`${f}\``, a && `\`${a}\``, c && `\`${c}\``, w]))}

## Its tests

In \`test/engine/\`, from \`.tools/tests/unit/\`. Where they look for a file is all that’s changed in them. If one fails, it’s the engine that’s wrong.

${tests.map((f) => `\`${f}\``).join(', ')}.

These came in part, the rest being about something that isn’t the engine’s now:

${table(['Test', 'Left behind', 'What it’s about'], some.map(([f, w, why]) => [`\`${f}\``, w.filter((n) => !/^\w+$/.test(n)).map((n) => `“${n}”`).join('; ') || 'Nothing.', why]))}

And these stayed: ${AWAY.map((f) => `\`${f}\``).join(', ')}. \`mac/\` is what Astra for Mac puts between the engine and its own Bluetooth and screen, for the tests that ride through it.
`;

/** Makes each patch again, from what's here now. What it says of itself stays. */
export function keep({ base, here = HERE }) {
  return scratch((dir) => {
    const now = Object.fromEntries(Object.keys(base).map((f) => [f, readIf(join(here, f)) ?? base[f]])), done = [], torn = Object.keys(now).filter((f) => /^(<{7}|>{7}) /m.test(now[f])); if (torn.length) throw new Error(`Settle what’s marked first in ${torn.join(', ')}.`); put(join(dir, 'a'), base); put(join(dir, 'b'), now);
    for (const f of Object.keys(base)) {
      const to = join(here, patchOf(f)), was = readIf(to); if (base[f] === now[f]) { if (was) rmSync(to); continue; }
      const { stdout } = spawnSync('git', ['diff', '--no-index', '--no-color', '--no-prefix', '-U2', `a/${f}`, `b/${f}`], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 });
      const text = `${split(was ?? `# (say here what was changed, and why)\n`)[0]}${stdout.replace(/^index .*\n/m, '')}`; if (text !== was) { put(here, { [patchOf(f)]: text }); done.push(patchOf(f)); }
    }
    return done;
  });
}

/** What's new there since `old`, put into what's here. Gives the files it couldn't settle, with both sides marked in them. */
export function merge({ old, base, here = HERE }) {
  return scratch((dir) => Object.keys(base).filter((f) => {
    if (old[f] === undefined || old[f] === base[f] || !existsSync(join(here, f))) return false; put(dir, { here: readFileSync(join(here, f), 'utf8'), old: old[f], new: base[f] });
    const { status, stdout } = spawnSync('git', ['merge-file', '-p', '-L', 'here', '-L', 'before', '-L', 'there', 'here', 'old', 'new'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 }); put(here, { [f]: stdout }); return status !== 0;
  }));
}

if (import.meta.main) try {
  const { values: o } = parseArgs({ options: { from: { type: 'string' }, at: { type: 'string' }, check: { type: 'boolean' }, keep: { type: 'boolean' }, merge: { type: 'boolean' } } }), from = o.from ? resolve(o.from) : OLDER;
  if (!existsSync(from)) throw new Error(`There’s no first generation at ${from}. Say where it is with --from.`);
  const was = readIf(join(HERE, 'MOVED.md')) ?? '', since = /from its commit `(\w+)`/.exec(was)?.[1], plain = (at) => bring({ from, at, here: '/nowhere' });
  if (o.merge) { const now = plain(o.at), left = merge({ old: plain(since).base, base: now.base }); console.log(`${left.length ? `Settle what’s marked in:\n  ${left.join('\n  ')}\nThen` : 'It all went in. Look it over, then'}: node tools/bring-astra.mjs --keep --at ${now.commit.slice(0, 12)}`); process.exit(left.length ? 1 : 0); }
  // (the patches are of the commit it was brought from, however far the first generation has gone since: of a later one, they'd undo what's new in it)
  const at = o.keep ? o.at ?? since : o.at;
  if (o.keep) { const done = keep({ base: plain(at).base }); console.log(done.length ? done.join('\n') : 'Every patch says what’s here already.'); }
  const got = bring({ from, at }), all = { ...got.files, 'MOVED.md': moved(got) }, change = Object.keys(all).filter((f) => !existsSync(join(HERE, f)) || !readFileSync(join(HERE, f)).equals(Buffer.from(all[f])));
  // (one that came before and doesn't now goes. Nothing else is ever taken away)
  const gone = [...[...was.matchAll(/^\| `((?:engine|rules)\/[^`]+)`/gm)].map((m) => m[1]), ...readdirSync(join(HERE, 'test/engine')).filter((f) => was.includes(`\`${f.replace('.test.mjs', '')}\``)).map((f) => `test/engine/${f}`)].filter((f) => !all[f] && existsSync(join(HERE, f)));
  if (o.check) { console.log([...change.map((f) => `would change ${f}`), ...gone.map((f) => `would take away ${f}`)].join('\n') || `As it came from ${got.commit.slice(0, 12)}.`); process.exitCode = change.length || gone.length ? 1 : 0; }
  else { put(HERE, Object.fromEntries(change.map((f) => [f, all[f]]))); for (const f of gone) rmSync(join(HERE, f)); console.log(`Astra’s engine, from ${got.commit.slice(0, 12)}: ${change.length} changed, ${gone.length} taken away.`); }
} catch (e) { console.error(e.message); process.exitCode = 1; }
