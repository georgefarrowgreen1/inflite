// What's still missing before InFlite 2 can go live:  node tools/ready.mjs [next|live]
//   It only reads: nothing is made, changed or sent. Secrets are looked for by name, and never read or shown.
//   --only status: before the status page can be sent, which goes out by itself
//   --count: how many accounts and devices there are instead, to write down before a release and compare after it. They're counts of real people, so they're for whoever runs InFlite and nowhere public.
import { resolveMx } from 'node:dns/promises'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { accounts, ALONE, chatHere, jsonIn, notThere, SERVICES, siteOf, wrangler } from './cloud.mjs'; import { says } from './floor.mjs'; import { jsonc, root } from './source.mjs';

/** What each kind of thing found stands in the way of. A release stops for the first, and only the first. */
export const KINDS = { release: 'Before a release can go out', open: 'Before people come in', later: 'Can wait', unsure: 'Couldn’t be checked', done: 'Done' };
const ALONE_KINDS = { release: 'Before it can be sent', open: 'Before it can be relied on' };
const PAIRS = { GOOGLE: 'Google', MICROSOFT: 'Microsoft', STRAVA: 'Strava', WAHOO: 'Wahoo' }, ZONE = 'inflite.ai', OLDER = 'georgefarrowgreen.com', HUBS = ['wrangler.worker.jsonc', 'wrangler.gfg.jsonc'];
// (a key the first generation makes and shares out itself, and nobody ever sees)
export const list = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
export const migrations = (service, at = join(root, 'services', service, 'migrations')) => existsSync(at) ? readdirSync(at).filter((f) => f.endsWith('.sql')).sort() : [];
const listed = (at) => { try { return jsonc(readFileSync(at, 'utf8')).vars.HUB_ORIGINS.split(',').map((o) => o.trim()); } catch { return null; } };
const quiet = async (p) => { try { return await p; } catch { return null; } };
const asker = (get) => (url, o) => quiet(get(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), ...o }));
const inShell = (site) => site.env ? ` --env ${site.env}` : ' --env=""';
/** Whether Email Sending's list has this very name, and turned on. */
const canSend = (list, domain) => list.split('\n').some((l) => { const [, name, on] = l.split('│').map((x) => x.trim()); return name === domain && on === 'yes'; });
/** Whether someone's signed in to Cloudflare here. */
const signedIn = async (site, run, say) => { if (jsonIn((await run(site, 'web', ['whoami', '--json'])).out)?.loggedIn) return true; say('release', 'You aren’t signed in to Cloudflare here.', 'npx wrangler login, or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.'); return false; };
/** The databases of these services. Returns those that the next release gives something new. */
async function databases(site, which, run, say) {
  const got = await run(site, which === ALONE ? 'status' : 'core', ['d1', 'list', '--json']), names = got.ok ? jsonIn(got.out)?.map((d) => d.name) : null, news = [];
  for (const s of which) for (const { database_name: db } of site.services[s].d1_databases ?? []) {
    if (!names) { say('unsure', `The database ${db}.`); continue; }
    if (!names.includes(db)) { say('release', `The database ${db} isn’t there.`, `npx wrangler d1 create ${db}`); continue; }
    const r = await run(site, s, ['d1', 'execute', db, '--remote', '--json', '--command', 'SELECT name FROM d1_migrations']), had = r.ok ? jsonIn(r.out)?.[0]?.results?.map((x) => x.name) : /no such table/i.test(r.out + r.err) ? [] : null;
    if (!had) { say('unsure', `What the database ${db} has been given.`); continue; }
    // (a first release has nobody using it yet)
    const left = migrations(s).filter((f) => !had.includes(f)); if (left.length && had.length) news.push(s); say('done', left.length ? `The database ${db} is there. The next release adds ${list(left)} to it.` : `The database ${db} is there and up to date.`);
  }
  return news;
}
/** The names of a service's secrets, or null if that couldn't be asked. */
async function secrets(site, s, run) { const r = await run(site, s, ['secret', 'list', '--format', 'json']); return r.ok ? jsonIn(r.out)?.map((x) => x.name) ?? null : notThere(r) ? [] : null; }
/** One number a database is asked for, or null if it couldn't be. */
async function number(site, s, sql, run) { const r = await run(site, s, ['d1', 'execute', site.services[s].d1_databases[0].database_name, '--remote', '--json', '--command', sql]), n = r.ok ? jsonIn(r.out)?.[0]?.results?.[0]?.n : null; return typeof n === 'number' ? n : null; }
/** Whether the status page has been sent. (Its secrets come first and make an empty Worker of that name, which nothing can be joined to: only one that was sent carries a release's number.) */
async function pageThere(site, run) { const r = await run(site, 'status', ['versions', 'list', '--json']); return r.ok ? jsonIn(r.out)?.some((v) => v.annotations?.['workers/tag']) ?? null : notThere(r) ? false : null; }
/** Whether the front door is bound to it, and so can't be sent before it. */
const joined = (site) => (site.services.web.services ?? []).some((b) => b.service === site.services.status.name);

/** Everything there is to say about one site, in the order it's worth doing, as { kind, what, how? }. */
export async function look(site, { run = wrangler, fetch: get = fetch, mx = resolveMx, repo = accounts(), chat = chatHere(repo) } = {}) {
  const found = [], say = (kind, what, how) => found.push({ kind, what, how }), env = inShell(site), S = site.services, ask = asker(get);

  /* ---- here ---- */
  chat ? say('done', 'Chat’s own client is beside this repository, to be built in.') : say('release', 'Chat’s own client isn’t beside this repository, so the app would be built without it.', 'Clone the accounts repository beside this one, or say where it is with GF_ROOT.');
  const app = S.web.vars.APPLE_APP ?? '', push = S.live.vars.APPLE_APP ?? '';
  if (app !== push) say('release', 'APPLE_APP isn’t the same in web’s settings and live’s.', 'Make them match in both wrangler.jsonc files.');
  else if (!app) say('later', 'The iPhone app isn’t named yet, so it can’t use passkeys or be notified.', 'Set APPLE_APP in web’s and live’s wrangler.jsonc: the Apple team id, a dot, and the bundle id.');
  else if (!/^[A-Z0-9]{10}\.[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(app)) say('release', 'APPLE_APP isn’t a team id, a dot and a bundle id.', 'A team id is ten capitals and digits.');
  else say('done', 'The iPhone app is named.');

  /* ---- Cloudflare ---- */
  if (!await signedIn(site, run, say)) { say('unsure', 'Queues, databases, secrets and mail rules, until you’re signed in.'); } else {
    const jobs = [...new Set(S.live.queues.consumers.flatMap((c) => [c.queue, c.dead_letter_queue]))].filter(Boolean);
    for (const q of jobs) { const r = await run(site, 'live', ['queues', 'info', q]); r.ok ? say('done', `The queue ${q} is there.`) : notThere(r) ? say('release', `The queue ${q} isn’t there.`, `npx wrangler queues create ${q}`) : say('unsure', `The queue ${q}.`); }

    const news = await databases(site, SERVICES, run, say);

    // (it's sent by itself, and needed here only once the front door is joined to it)
    const page = await pageThere(site, run), how = `node tools/ready.mjs ${site.name} --only status says what it needs. Then: node tools/release.mjs ${site.name} --only status --go`;
    if (page) {
      say('done', 'The status page is there.'); const plans = news.length ? await ask(`${site.status}/now.json`) : null;
      // (nothing's planned for anyone: whether a release will stop anything is for whoever sends it to say)
      if (news.length) (await quiet(plans?.json()))?.works ? say('done', 'Work’s planned on the status page.') : found.push({ kind: 'later', what: `The next release gives ${list(news)} something new, and no work’s planned on the status page.`, how: `If anything may stop while it goes out, say so first: sign in at ${site.status} and choose Plan some work.`, plan: true });
    } else if (page === false) joined(site) ? say('release', `The status page isn’t on ${site.called} yet, and the front door is joined to it.`, how) : say('later', `The status page isn’t on ${site.called} yet. It shows ninety days, so the sooner it’s there the more it has to show.`, how); else say('unsure', 'Whether the status page is there.');

    // (what stands in for the first generation on staging is tools/older, sent by itself. Most of the services are bound to it, so they can't be sent before it. Its key comes first and makes an empty Worker of that name, so it's looked for by what practice.mjs sends it as)
    if (site.env === 'next') { const r = await run({ env: '' }, '../tools/older', ['versions', 'list', '--json']), sent = r.ok ? jsonIn(r.out)?.some((v) => /stand-in/i.test(v.annotations?.['workers/message'])) : notThere(r) ? false : null; sent ? say('done', 'The stand-in for the first generation is on staging.') : sent === false ? say('release', 'The stand-in for the first generation isn’t on staging, and InFlite 2 there is joined to it.', 'node tools/practice.mjs send --env next says how to put it there.') : say('unsure', 'Whether the stand-in for the first generation is on staging.'); }

    for (const s of SERVICES) {
      const need = S[s].secrets?.required ?? []; if (!need.length && s !== 'live') continue;
      const had = await secrets(site, s, run);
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
    // (until people can choose an address here, nothing should come: it would only be turned away)
    const domain = S.mail.vars.MAIL_DOMAIN, chosen = S.mail.vars.CHOOSE_ADDRESS === '1', to = S.mail.name, r = await run(site, 'mail', ['email', 'routing', 'rules', 'list', ZONE]);
    if (!r.ok) say('unsure', `Where mail for ${domain} goes.`); else {
      const here = r.out.split(/^(?=Rule: )/m).filter((x) => x.startsWith('Rule: ') && new RegExp(`worker:${to}(?![\\w-])`).test(x) && /Enabled: +true/.test(x)), ours = here.filter((x) => new RegExp(`\\bto:[^\\s,]+@${domain.replaceAll('.', '\\.')}(?![\\w.-])`).test(x)).length, all = new RegExp(`^Catch-all rule:.*worker:${to}\\b`, 'm').test(r.out);
      if (!chosen) { if (here.length) say('open', `Mail for ${here.length === 1 ? 'one address' : `${here.length} addresses`} is sent to InFlite, where nobody has an address yet, so it’s turned away.`, `In Email Routing, take away each rule that sends to the Worker ${to}.`); else if (!all) say('done', 'Nobody has an InFlite address yet, and no mail is sent here.'); } else ours ? say('done', `Mail for ${ours === 1 ? 'one address' : `${ours} addresses`} at ${domain} comes to InFlite. Each new address needs a rule of its own.`) : say('open', `No address at ${domain} has mail sent to InFlite yet.`, `In Email Routing, add a rule for each address, sent to the Worker ${to}.`);
      if (all) say('open', `Every other address at ${ZONE} is sent here too, so the first generation’s Mail gets nothing.`, 'In Email Routing, send the catch-all back to the Worker inflite-email.');
    }
    const sends = await run(site, 'mail', ['email', 'sending', 'list', ZONE]);
    if (!sends.ok) say('unsure', `Whether mail can be sent from ${domain}.`); else canSend(sends.out, domain) ? say('done', `Mail can be sent from ${domain}.`) : say('open', `Mail can’t be sent from ${domain} yet.`, `In Email Sending, add ${domain}.`);
  }

  /* ---- outside ---- */
  const domain = S.mail.vars.MAIL_DOMAIN, whole = domain === ZONE, servers = await mx(domain).catch((e) => ['ENODATA', 'ENOTFOUND'].includes(e.code) ? [] : null);
  if (!servers) say('unsure', `Whether ${domain} can be sent mail.`); else servers.some((m) => /\.mx\.cloudflare\.net\.?$/i.test(m.exchange)) ? say('done', `${domain} can be sent mail.`) : say(S.mail.vars.CHOOSE_ADDRESS === '1' || whole ? 'open' : 'later', `${domain} can’t be sent mail yet.`, whole ? `In Email Routing, turn it on for ${ZONE}.` : `In Email Routing for ${ZONE}, open Settings and add the subdomain ${domain}. It’s only needed once people have addresses there.`);
  const page = await ask(site.origin); page?.ok ? say('done', `${site.origin} answers.`) : say('open', `${site.origin} doesn’t answer yet.`, 'The first release makes the address. It can take a few minutes.');
  if (site.first) {
    if (app) { const r = await ask(`https://${ZONE}/.well-known/apple-app-site-association`), text = r?.ok ? await quiet(r.text()) : ''; text?.includes(app) ? say('done', `${ZONE} says the iPhone app may use its passkeys.`) : say('open', `${ZONE} doesn’t say yet that the iPhone app may use its passkeys.`, 'A release with APPLE_APP set does it.'); }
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
/** The same for the status page, which goes out by itself. What `release` stops for is what it can't be sent without; `open`, what it can't tell anyone without. */
export async function lookAlone(site, { run = wrangler, fetch: get = fetch } = {}) {
  const found = [], say = (kind, what, how) => found.push({ kind, what, how }), S = site.services.status, env = inShell(site), at = new URL(site.status).host, from = S.vars.FROM, domain = from.split('@')[1], ask = asker(get);
  if (!await signedIn(site, run, say)) { say('unsure', 'Its database, secrets and owner, until you’re signed in.'); return found; }
  await databases(site, ALONE, run, say); const there = await pageThere(site, run), had = await secrets(site, 'status', run);
  if (!had) say('unsure', 'The secrets of status.'); else for (const n of S.secrets.required) had.includes(n) ? say('done', `${n} is set for status.`) : say('release', `${n} isn’t set for status.`, `In services/status: ${n === 'KEEP_KEY' ? 'openssl rand -base64 48 | ' : ''}npx wrangler secret put ${n}${env}${n === 'OWNER_EMAIL' ? ', and give it the address that’s told when something breaks' : ''}`);
  const page = await ask(`${site.status}/now.json`), ours = page?.ok ? Array.isArray((await quiet(page.json()))?.parts) : false;
  if (ours) say('done', `${site.status} answers.`); else if (page && there === false) say('open', `Something else answers at ${at}.`, `If ${at} has a record of its own in Cloudflare’s DNS, take it away first. Sending the page makes the right one.`); else say('open', `${site.status} doesn’t answer yet.`, there ? 'It was sent, so its address or certificate may still be on the way.' : 'Sending it makes the address.');
  const sends = await run(site, 'status', ['email', 'sending', 'list', ZONE]); if (!sends.ok) say('unsure', `Whether it can send email from ${domain}.`); else canSend(sends.out, domain) ? say('done', `It can send email from ${from}.`) : say('open', `It can’t send email from ${domain} yet, so the owner wouldn’t hear by email.`, `In Email Sending, add ${domain}.`);
  // (what's sent from it would look like theirs, and answers would go to them)
  const taken = await number(site, 'mail', `SELECT count(*) AS n FROM addresses WHERE lower(address) = '${from}'`, run); taken === null ? say('unsure', `Whether anyone has the address ${from}.`) : taken ? say('release', `Someone has the address ${from}, which its emails come from.`, 'Give FROM another name in services/status/wrangler.jsonc, and add that name to RESERVED in services/mail/src/handlers.ts.') : say('done', `Nobody has the address ${from}.`);
  // (counted, and never named)
  const owners = await number(site, 'identity', "SELECT count(*) AS n FROM accounts WHERE role = 'owner' AND gone IS NULL", run); if (owners === null) say('unsure', 'Whether InFlite has one owner.'); else if (owners !== 1) say('open', owners ? 'InFlite has more than one owner, and the page tells one and believes any of them.' : 'InFlite has no owner yet, so nobody could sign in to the page.', owners ? 'Make all but one of them a member first.' : 'docs/going-live.md, section 4, says how the owner first gets in.'); else {
    const keys = await number(site, 'identity', `SELECT count(*) AS n FROM passkeys p JOIN accounts a ON a.id = p.account WHERE a.role = 'owner' AND a.gone IS NULL AND p.rp = '${S.vars.RP_ID}'`, run); keys === null ? say('unsure', 'Whether the owner has a passkey they can use there.') : keys ? say('done', 'The owner has a passkey they can use there.') : say('open', `The owner has no passkey made for ${S.vars.RP_ID}, so they couldn’t sign in there.`, `In InFlite, Settings, add a passkey at ${site.origin}.`);
  }
  if (there) {
    const [knows, tells] = await Promise.all(['SELECT count(*) AS n FROM owners', 'SELECT count(*) AS n FROM subs WHERE own = 1'].map((sql) => number(site, 'status', sql, run)));
    knows === null ? say('unsure', 'Whether it knows its owner.') : knows ? say('done', 'It knows its owner’s passkeys.') : say('open', 'It hasn’t been told who the owner is.', joined(site) ? 'InFlite tells it each night, and whenever the owner opens How InFlite is running in Settings. Open that once.' : 'InFlite tells it from 2.2.1 on.');
    if (knows) tells === null ? say('unsure', 'Whether the owner is told by notification.') : tells ? say('done', 'The owner is told first, by notification.') : say('open', 'None of the owner’s browsers has asked to be told first.', `Sign in at ${site.status}, on the phone that should be told, and choose Tell me first.`);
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
export function words(site, found, only) {
  const part = (k) => { const some = found.filter((f) => f.kind === k); return some.length ? [`\n${only && ALONE_KINDS[k] || KINDS[k]}:`, ...some.flatMap((f) => [`  - ${f.what}`, ...f.how ? [`    ${f.how}`] : []])] : []; }, stops = found.filter((f) => f.kind === 'release').length, open = found.filter((f) => f.kind === 'open').length, unsure = found.some((f) => f.kind === 'unsure');
  const sum = stops ? `${stops} ${stops === 1 ? 'thing' : 'things'} to do before a release can go out.` : open ? `A release can go out. ${open} ${open === 1 ? 'thing' : 'things'} to do before people come in.` : unsure ? 'Nothing is known to be missing, but not everything could be checked.' : 'Nothing’s missing.';
  const own = stops ? `${stops} ${stops === 1 ? 'thing' : 'things'} to do before it can be sent.` : open ? `It can be sent. ${open} ${open === 1 ? 'thing' : 'things'} to do before it can be relied on.` : sum;
  return [only ? `The status page, ${site.called}: ${site.status}` : `InFlite 2, ${site.called}: ${site.origin}`, ...Object.keys(KINDS).flatMap(part), '', only ? own : sum].join('\n');
}
if (import.meta.main) {
  const args = process.argv.slice(2), at = args.indexOf('--only'), only = at < 0 ? null : args.splice(at, 2)[1] ?? '', named = args.find((a) => !a.startsWith('--')) ?? 'live'; let site; if (only !== null && !ALONE.includes(only)) { console.error('Only the status page is ever looked at by itself: --only status'); process.exit(2); } try { site = siteOf(named); } catch (e) { console.error(e.message); process.exit(2); }
  if (args.includes('--count')) {
    const all = await counts(site), now = await says(site); console.log(`InFlite ${now ?? '2'}, ${site.called}: ${site.origin}\n${new Date().toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC\n\n${table(all)}`);
    if (all.some((c) => c.n === null)) { console.log('\nSome couldn’t be counted (?). npm run ready says what’s wrong.'); process.exitCode = 1; }
  } else { const found = await (only ? lookAlone : look)(site); console.log(words(site, found, only)); process.exitCode = found.some((f) => f.kind === 'release' || f.kind === 'open') ? 1 : 0; }
}
