// What's still missing before InFlite 2 can go live:  node tools/ready.mjs [next|live]
//   --switch STEP: before one of the first InFlite's addresses is given to this one (tools/doors.mjs). --older: what's still only there, counted
//   It only reads: nothing is made, changed or sent. Secrets are looked for by name, and never read or shown.
//   --count: how many accounts and devices there are instead, to write down before a release and compare after it. They're counts of real people, so they're for whoever runs InFlite and nowhere public.
import { resolveMx } from 'node:dns/promises'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { accounts, chatHere, jsonIn, notThere, SERVICES, siteOf, wrangler } from './cloud.mjs'; import { says } from './floor.mjs'; import { jsonc, root } from './source.mjs'; import { before, older, table as counted } from './across.mjs';

/** What each kind of thing found stands in the way of. A release stops for the first, and only the first. */
export const KINDS = { release: 'Before a release can go out', switch: 'Before that address can change', open: 'Before people come in', owner: 'Yours to do, when you’re ready', later: 'Can wait', unsure: 'Couldn’t be checked', done: 'Done' };
const PAIRS = { GOOGLE: 'Google', MICROSOFT: 'Microsoft', STRAVA: 'Strava', WAHOO: 'Wahoo' }, ZONE = 'inflite.ai', OLDER = 'georgefarrowgreen.com', HUBS = ['wrangler.worker.jsonc', 'wrangler.gfg.jsonc'];
// (a key the first generation makes and shares out itself, and nobody ever sees)
export const list = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
export const migrations = (service, at = join(root, 'services', service, 'migrations')) => existsSync(at) ? readdirSync(at).filter((f) => f.endsWith('.sql')).sort() : [];
const listed = (at) => { try { return jsonc(readFileSync(at, 'utf8')).vars.HUB_ORIGINS.split(',').map((o) => o.trim()); } catch { return null; } };
const quiet = async (p) => { try { return await p; } catch { return null; } };

/** Everything there is to say about one site, in the order it's worth doing, as { kind, what, how? }. */
export async function look(site, { run = wrangler, fetch: get = fetch, mx = resolveMx, repo = accounts(), chat = chatHere(repo) } = {}) {
  const found = [], say = (kind, what, how) => found.push({ kind, what, how }), env = site.env ? ` --env ${site.env}` : ' --env=""', S = site.services;
  const ask = (url, o) => quiet(get(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), ...o }));

  /* ---- here ---- */
  chat ? say('done', 'Chat’s own client is beside this repository, to be built in.') : say('release', 'Chat’s own client isn’t beside this repository, so the app would be built without it.', 'Clone the accounts repository beside this one, or say where it is with GF_ROOT.');
  const app = S.web.vars.APPLE_APP ?? '', push = S.live.vars.APPLE_APP ?? '';
  if (app !== push) say('release', 'APPLE_APP isn’t the same in web’s settings and live’s.', 'Make them match in both wrangler.jsonc files.');
  else if (!app) say('later', 'The iPhone app isn’t named yet, so it can’t use passkeys or be notified.', 'Set APPLE_APP in web’s and live’s wrangler.jsonc: the Apple team id, a dot, and the bundle id.');
  else if (!/^[A-Z0-9]{10}\.[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(app)) say('release', 'APPLE_APP isn’t a team id, a dot and a bundle id.', 'A team id is ten capitals and digits.');
  else say('done', 'The iPhone app is named.');

  /* ---- Cloudflare ---- */
  const me = jsonIn((await run(site, 'web', ['whoami', '--json'])).out);
  if (!me?.loggedIn) { say('release', 'You aren’t signed in to Cloudflare here.', 'npx wrangler login, or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.'); say('unsure', 'Queues, databases, secrets and mail rules, until you’re signed in.'); } else {
    const jobs = [...new Set(S.live.queues.consumers.flatMap((c) => [c.queue, c.dead_letter_queue]))].filter(Boolean);
    for (const q of jobs) { const r = await run(site, 'live', ['queues', 'info', q]); r.ok ? say('done', `The queue ${q} is there.`) : notThere(r) ? say('release', `The queue ${q} isn’t there.`, `npx wrangler queues create ${q}`) : say('unsure', `The queue ${q}.`); }

    const got = await run(site, 'core', ['d1', 'list', '--json']), all = got.ok ? jsonIn(got.out) : null, names = all?.map((d) => d.name);
    for (const s of SERVICES) for (const { binding, database_name: db, database_id: id, migrations_dir: ours } of S[s].d1_databases ?? []) {
      // (kept by the first generation. With only a name, one that isn't found would be made, and moving from an empty one would lose what's in the real one)
      if (!ours && site.first && !id) { say('release', `${binding} has no id, so an empty one could be made.`, `npx wrangler d1 info ${db}, then put its id in services/${s}/wrangler.jsonc as database_id.`); continue; }
      if (!names) { say('unsure', `The database ${db}.`); continue; }
      if (!ours && site.first) {
        const real = all.find((d) => d.name === db); real?.uuid && real.uuid !== id ? say('release', `The id ${binding} has isn’t ${db}’s.`, `npx wrangler d1 info ${db}, then put its id in services/${s}/wrangler.jsonc as database_id.`)
          : real ? say('done', `The database ${db} is there.`) : say('release', `The database ${db} isn’t there.`, `It’s the first generation’s, so don’t make one: check its name and id in services/${s}/wrangler.jsonc.`); continue;
      }
      if (!names.includes(db)) { say('release', `The database ${db} isn’t there.`, `npx wrangler d1 create ${db}`); continue; }
      if (!ours) { say('done', `The database ${db} is there.`); continue; }
      const r = await run(site, s, ['d1', 'execute', db, '--remote', '--json', '--command', 'SELECT name FROM d1_migrations']), had = r.ok ? jsonIn(r.out)?.[0]?.results?.map((x) => x.name) : /no such table/i.test(r.out + r.err) ? [] : null;
      if (!had) { say('unsure', `What the database ${db} has been given.`); continue; }
      const left = migrations(s).filter((f) => !had.includes(f)); say('done', left.length ? `The database ${db} is there. The next release adds ${list(left)} to it.` : `The database ${db} is there and up to date.`);
    }

    // (what stands in for the first generation on staging is tools/older, sent by itself. Most of the services are bound to it, so they can't be sent before it. Its key comes first and makes an empty Worker of that name, so it's looked for by what practice.mjs sends it as)
    if (site.env === 'next') { const r = await run({ env: '' }, '../tools/older', ['versions', 'list', '--json']), sent = r.ok ? jsonIn(r.out)?.some((v) => /stand-in/i.test(v.annotations?.['workers/message'])) : notThere(r) ? false : null; sent ? say('done', 'The stand-in for the first generation is on staging.') : sent === false ? say('release', 'The stand-in for the first generation isn’t on staging, and InFlite 2 there is joined to it.', 'node tools/practice.mjs send --env next says how to put it there.') : say('unsure', 'Whether the stand-in for the first generation is on staging.'); }

    for (const s of SERVICES) {
      const need = S[s].secrets?.required ?? []; if (!need.length && s !== 'live') continue;
      const r = await run(site, s, ['secret', 'list', '--format', 'json']), had = r.ok ? jsonIn(r.out)?.map((x) => x.name) : notThere(r) ? [] : null;
      if (!had) { say('unsure', `The secrets of ${s}.`); continue; }
      // (staging's GEN2_KEY is shared with what stands in for the first generation there, so one made for a single service opens nothing)
      for (const n of need) had.includes(n) ? say('done', `${n} is set for ${s}.`) : say('release', `${n} isn’t set for ${s}.`, n === 'GEN2_KEY' && site.env === 'next' ? 'node tools/practice.mjs send --env next says how to give it to everything that shares it.' : `In services/${s}: npx wrangler secret put ${n}${env}`);
      if (s === 'live') {
        const pair = (a, b, does) => { const n = [a, b].filter((x) => had.includes(x)); n.length === 2 ? say('done', `${does} is set up.`) : say('later', n.length ? `${does} is only half set up: ${n[0] === a ? b : a} isn’t set.` : `${does} isn’t set up.`, `In services/live: npx wrangler secret put ${a}${env}, then ${b}`); };
        for (const [k, name] of Object.entries(PAIRS)) pair(`${k}_ID`, `${k}_SECRET`, `Connecting to ${name}`);
        pair('APNS_KEY_ID', 'APNS_KEY', 'Notifying the iPhone app');
      }
    }

    // (only a whole domain can have a rule for every address, and this one's belongs to the first generation's Mail)
    const domain = S.mail.vars.MAIL_DOMAIN, home = S.mail.vars.HOME_DOMAIN, to = S.mail.name, r = await run(site, 'mail', ['email', 'routing', 'rules', 'list', ZONE]);
    if (!r.ok) say('unsure', `Where mail for ${domain} goes.`); else {
      const rules = r.out.split(/^(?=Rule: )/m).filter((x) => x.startsWith('Rule: ')), ours = rules.filter((x) => new RegExp(`\\bto:[^\\s,]+@${domain.replaceAll('.', '\\.')}(?![\\w.-])`).test(x) && x.includes(`worker:${to}`) && /Enabled: +true/.test(x)).length;
      ours ? say('done', `Mail for ${ours === 1 ? 'one address' : `${ours} addresses`} at ${domain} comes to InFlite. Each new address needs a rule of its own.`) : say('open', `No address at ${domain} has mail sent to InFlite yet.`, `In Email Routing, add a rule for each address, sent to the Worker ${to}.`);
      const all = /^Catch-all rule: enabled\b.*worker:([\w-]+)/m.exec(r.out)?.[1], back = 'In Email Routing, send the catch-all to the Worker inflite-email.';
      const q = home === ZONE ? await run(site, 'mail', ['d1', 'execute', S.mail.d1_databases[0].database_name, '--remote', '--json', '--command', "SELECT state, direct, old FROM crossings WHERE area = 'mail'"]) : null, moved = q?.ok ? jsonIn(q.out)?.[0]?.results?.find((x) => x.state === 'on') : null;
      if (home !== ZONE) { if (all === to) say('open', `Every other address at ${ZONE} is sent here, which is only for practice.`, back); }
      // (it's only taken here once the mailbox has moved)
      else if (all === to) q?.ok ? moved ? say('done', `Mail at ${ZONE} comes straight here.`) : say('open', `Mail at ${ZONE} is sent here, and nothing here takes it yet, so it’s turned away.`, back) : say('unsure', `Whether mail at ${ZONE} is taken here, where it’s sent.`);
      else if (all !== 'inflite-email') say('open', `Mail at ${ZONE} goes nowhere.`, back);
      else say('done', `Mail at ${ZONE} goes to the first InFlite, and is fetched across.`);
      if (moved) {
        // (mail isn't lost either way, but only the owner can move the rule. Until it's moved, and for 30 days after the last by the old way, what's there is still being fetched)
        if (all === 'inflite-email') say('owner', 'The catch-all has still to move.', `In Email Routing, Catch-all address: Edit, Send to a Worker, ${to}. Until then, mail comes here a minute or so later.`);
        const until = moved.direct ? Math.max(moved.direct, moved.old ?? 0) + 30 * 864e5 : null, first = 'The first InFlite’s Mail is still needed';
        !until ? say('later', `${first}: none has come straight here yet.`) : until > Date.now() ? say('later', `${first} until ${new Date(until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' })}: some may still come by it.`) : say('done', 'Nothing has come by the first InFlite’s Mail for 30 days, so inflite-email isn’t needed for mail any more.');
      }
    }
    const sends = await run(site, 'mail', ['email', 'sending', 'list', ZONE]);
    for (const d of [domain, home].filter(Boolean)) if (!sends.ok) say('unsure', `Whether mail can be sent from ${d}.`); else new RegExp(`(?<![\\w.-])${d.replaceAll('.', '\\.')}(?![\\w.-])`).test(sends.out) ? say('done', `Mail can be sent from ${d}.`) : say('open', `Mail can’t be sent from ${d} yet.`, `In Email Sending, add ${d}.`);
  }

  /* ---- outside ---- */
  const domain = S.mail.vars.MAIL_DOMAIN, servers = await mx(domain).catch((e) => ['ENODATA', 'ENOTFOUND'].includes(e.code) ? [] : null);
  if (!servers) say('unsure', `Whether ${domain} can be sent mail.`); else servers.some((m) => /\.mx\.cloudflare\.net\.?$/i.test(m.exchange)) ? say('done', `${domain} can be sent mail.`) : say('open', `${domain} can’t be sent mail yet.`, `In Email Routing for ${ZONE}, open Settings and add the subdomain ${domain}.`);
  const page = await ask(site.origin); page?.ok ? say('done', `${site.origin} answers.`) : say('open', `${site.origin} doesn’t answer yet.`, 'The first release makes the address. It can take a few minutes.');
  if (site.first) {
    if (app) { const r = await ask(`https://${ZONE}/.well-known/apple-app-site-association`), text = r?.ok ? await quiet(r.text()) : ''; text?.includes(app) ? say('done', `${ZONE} says the iPhone app may use its passkeys.`) : say('open', `${ZONE} doesn’t say yet that the iPhone app may use its passkeys.`, 'It comes with inflite.ai itself: lay the step called home in tools/doors.mjs, with APPLE_APP set.'); }
    // (asked with no key at all: it refuses if it's listening, and isn't there if it's not)
    const b = await ask(`https://account.${ZONE}/api/account/gen2/adopt`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    b?.status === 401 ? say('done', 'The first generation answers InFlite 2.') : b?.status === 404 ? say('open', 'The first generation doesn’t answer InFlite 2 yet, so nobody can carry on with the account they have.', 'Put functions/_gen2.js live in the accounts repository, and give its Worker the same GEN2_KEY.') : say('unsure', 'Whether the first generation answers InFlite 2.');
    // (passkeys made at the older address are used here only if that address says so, which is the list browsers read. Two Workers there have one each)
    const r = await ask(`https://${OLDER}/.well-known/webauthn`), said = r?.ok ? (await quiet(r.json()))?.origins : null, lists = HUBS.map((f) => [f, listed(join(repo, f))]), lacks = lists.filter(([, l]) => l && !l.includes(site.origin)).map(([f]) => f);
    if (lacks.length || Array.isArray(said) && !said.includes(site.origin)) say('open', `Passkeys made at ${OLDER} can’t be used at ${site.origin} yet, to confirm it’s someone or to open their key.`, `In the accounts repository, add ${site.origin} to HUB_ORIGINS in ${list(lacks.length ? lacks : HUBS)}, and put that live.`);
    else if (Array.isArray(said) || lists.every(([, l]) => l)) say('done', `Passkeys made at ${OLDER} can be used at ${site.origin}.`); else say('unsure', `Whether passkeys made at ${OLDER} can be used at ${site.origin}.`);
  }
  return found;
}
/** How many there are of what a release mustn't change, as { what, n, say? }. n is null for what couldn't be counted. */
export async function counts(site, { run = wrangler } = {}) {
  // (the second question is for a site from before 2.1, where nobody could ask to go and wait)
  const ask = async (s, ...ways) => { for (const sql of ways) { const r = await run(site, s, ['d1', 'execute', site.services[s].d1_databases[0].database_name, '--remote', '--json', '--command', sql]); if (r.ok) return jsonIn(r.out)?.[0]?.results?.[0] ?? {}; if (!/no such column/i.test(r.out + r.err)) break; } return {}; };
  const who = 'count(*) AS accounts, count(gen1) AS older, count(gone) AS gone', p = await ask('identity', `SELECT ${who}, count(leaves) AS leaves, count(CASE WHEN gone IS NOT NULL AND leaves IS NULL THEN 1 END) AS unasked FROM accounts`, `SELECT ${who}, 0 AS leaves, count(gone) AS unasked FROM accounts`), d = await ask('live', 'SELECT count(*) AS devices FROM devices');
  return [
    { what: 'Accounts', n: p.accounts ?? null, say: 'The same before and after' }, { what: 'Of those, from the first generation', n: p.older ?? null }, { what: 'Asked to be deleted', n: p.leaves ?? null }, { what: 'Being removed', n: p.gone ?? null },
    { what: 'Being removed without having asked', n: p.unasked ?? null, say: p.unasked ? 'After 2.1’s first night, this has to be 0' : undefined }, { what: 'Devices that are notified', n: d.devices ?? null },
  ];
}
/** The counts, in words. */
export const table = (all) => all.map((c) => `  ${c.what.padEnd(36)}${(c.n === null ? '?' : String(c.n)).padStart(6)}${c.say ? `   ${c.say}` : ''}`).join('\n');
/** It all in words. */
export function words(site, found) {
  const part = (k) => { const some = found.filter((f) => f.kind === k); return some.length ? [`\n${KINDS[k]}:`, ...some.flatMap((f) => [`  - ${f.what}`, ...f.how ? [`    ${f.how}`] : []])] : []; }, stops = found.filter((f) => f.kind === 'release').length, open = found.filter((f) => f.kind === 'open').length, unsure = found.some((f) => f.kind === 'unsure');
  const turns = found.filter((f) => f.kind === 'switch').length, sum = turns ? `${turns} ${turns === 1 ? 'thing' : 'things'} to do before that address can change.` : stops ? `${stops} ${stops === 1 ? 'thing' : 'things'} to do before a release can go out.` : open ? `A release can go out. ${open} ${open === 1 ? 'thing' : 'things'} to do before people come in.` : unsure ? 'Nothing is known to be missing, but not everything could be checked.' : 'Nothing’s missing.';
  return [`InFlite 2, ${site.called}: ${site.origin}`, ...Object.keys(KINDS).flatMap(part), '', sum].join('\n');
}
if (import.meta.main) {
  const args = process.argv.slice(2), step = args.includes('--switch') ? args[args.indexOf('--switch') + 1] ?? '' : null, named = args.find((a) => !a.startsWith('--') && a !== step) ?? 'live'; let site; try { site = siteOf(named); } catch (e) { console.error(e.message); process.exit(2); }
  if (step !== null || args.includes('--older')) try {
    if (step === null) { const all = await older(site); console.log(counted(all)); process.exitCode = all.some((r) => r.ok === false) ? 1 : 0; }
    else { const found = await before(site, step, { returns: args.includes('--returns-done'), mac: args.includes('--mac-done') }); console.log(words(site, found)); process.exitCode = found.some((f) => f.kind === 'switch') ? 1 : 0; }
  } catch (e) { console.error(e.message); process.exitCode = 2; }
  else if (args.includes('--count')) {
    const all = await counts(site), now = await says(site); console.log(`InFlite ${now ?? '2'}, ${site.called}: ${site.origin}\n${new Date().toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC\n\n${table(all)}`);
    if (all.some((c) => c.n === null)) { console.log('\nSome couldn’t be counted (?). npm run ready says what’s wrong.'); process.exitCode = 1; }
  } else { const found = await look(site); console.log(words(site, found)); process.exitCode = found.some((f) => f.kind === 'release' || f.kind === 'open') ? 1 : 0; }
}
