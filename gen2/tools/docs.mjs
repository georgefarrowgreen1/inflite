// Writes the API's documentation from the contract: node tools/docs.mjs, or --check to see that what's written is what the contract says now.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { DIRECT, errors, listed, routes, scopes, statusRoutes } from '@inflite/contract'; import { built, openapi, schema } from '../services/web/src/openapi.ts';
const root = resolve(import.meta.dirname, '..'), ORIGIN = 'https://inflite.ai', STATUS = 'https://status.inflite.ai', HEAD = '<!-- Written by tools/docs.mjs from packages/contract. Change that, then run: npm run docs -->';

/** A JSON Schema said as briefly as a type is. */
export function brief(s) {
  if (s === true || !Object.keys(s ?? {}).length) return 'anything';
  if (s.$ref) return s.$ref.split('/').pop();
  if ('const' in s) return JSON.stringify(s.const);
  if (s.enum) return s.enum.map((x) => JSON.stringify(x)).join(' | ');
  const some = s.anyOf ?? s.oneOf; if (some) return [...new Set(some.map(brief))].join(' | ');
  if (s.allOf) return s.allOf.map(brief).join(' & ');
  if (s.type === 'array') { const of = brief(s.items ?? true); return /[|&]/.test(of) ? `(${of})[]` : `${of}[]`; }
  if (s.type === 'object') {
    if (!s.properties) return s.additionalProperties && s.additionalProperties !== true ? `{ [name]: ${brief(s.additionalProperties)} }` : 'object';
    return `{ ${Object.entries(s.properties).map(([k, v]) => `${k}${s.required?.includes(k) ? '' : '?'}: ${brief(v)}`).join(', ')} }`;
  }
  return Array.isArray(s.type) ? s.type.join(' | ') : s.type === 'integer' ? 'whole number' : s.type;
}
const told = (shape, io) => `\`${brief(schema(shape, io))}\``;
const WHO = { public: 'anyone', member: 'signed in', fresh: 'signed in, confirmed with a passkey in the last ten minutes', owner: 'InFlite’s owner', internal: 'services only' };
const PARTS = { identity: 'Accounts, keys and permissions', core: 'The day, items, people, the library, spaces, rules and plans', mail: 'Mail', chat: 'Chat', live: 'Live notes, connections, notifications and webhooks', routes: 'Routes', web: 'The front door itself' };

/** Both files, as { 'docs/api.md': text }. */
export function docs() {
  const all = Object.entries(routes), out = [HEAD, '# InFlite’s API', '', `Everything InFlite’s own app does, it does through these. They’re at ${ORIGIN}, and [openapi.json](openapi.json) says the same for programs.`, '',
    '- **Who may call.** Someone signed in, by the browser’s cookie. A personal token (made in Settings) or an outside app someone has allowed sends `Authorization: Bearer …`, and may call only what lists a permission it has.',
    '- **A change** may carry `Idempotency-Key`, a new random value for each change: sent twice with the same one, it’s done once.',
    '- **An edit** carries the `version` it was looking at. If that’s out of date the answer is `changed_elsewhere`, with the version there is now in `current`.',
    '- **An error** is always `{ error: { code, message } }`: the code is for programs, the message is for people.', '',
    '## Errors', '', '| Code | Status | What it says |', '| --- | --- | --- |', ...Object.entries(errors).map(([c, [n, say]]) => `| \`${c}\` | ${n} | ${say} |`), '',
    '## Permissions', '', '| Permission | What it allows |', '| --- | --- |', ...Object.entries(scopes).map(([s, say]) => `| \`${s}\` | ${say} |`), '',
    `Only a personal token can have ${DIRECT.map((s) => `\`${s}\``).join(', ').replace(/, (?=[^,]*$)/, ' or ')}. An outside app never does, whatever it asks for: it puts changes forward with \`plans.make\`, and whoever let it in approves them. What an app may reach can be changed at any time, and it holds from its next request.`, ''];
  const said = (name, r) => {
    const sent = [['in the address', r.params], ['in the query', built(r.query, r)], ['in the body', r.raw === 'in' ? null : built(r.body, r)]].filter(([, s]) => s).map(([where, s]) => `- Sent ${where}: ${told(s, 'input')}`);
    return [`### ${r.method} ${r.path}`, '', `${r.summary}. \`${name}\``, '',
      `- Who: ${WHO[r.access]}${r.guests === false ? ', not a guest' : ''}${listed(r.scope).map((s) => `, or \`${s}\``).join('')}${r.limit ? `. At most ${r.limit} a minute` : ''}`, ...sent, ...(r.raw === 'in' ? ['- Sent: bytes'] : []),
      `- Answer: ${r.raw === 'out' ? 'bytes' : told(r.output, 'output')}`, ...(r.tool ? [`- Ask’s tool: \`${r.tool}\``] : []), ''];
  };
  for (const [part, title] of Object.entries(PARTS)) { const own = all.filter(([, r]) => r.service === part && r.access !== 'internal' && r.path.startsWith('/v2/')); if (own.length) out.push(`## ${title}`, '', ...own.flatMap(([n, r]) => said(n, r))); }
  const inside = all.filter(([, r]) => r.access === 'internal' || !r.path.startsWith('/v2/'));
  out.push('## Between the services', '', 'Never served by the front door: only services bound to each other can call these.', '', '| Name | Service | What it does |', '| --- | --- | --- |', ...inside.map(([n, r]) => `| \`${n}\` | ${r.service} | ${r.summary} |`), '');
  // (at an address of its own, so that it answers when InFlite doesn't: nothing here is served by the front door)
  out.push('## The status page', '', `At ${STATUS}. How InFlite is, asked from outside it, and open to anyone but for what only its owner may do.`, '', '| Asked | What it does | Answer |', '| --- | --- | --- |',
    ...Object.values(statusRoutes).map((r) => `| ${r.method} ${r.path} | ${r.summary}${r.access === 'owner' ? '. Its owner only' : ''} | ${r.raw === 'out' ? 'bytes' : told(r.output, 'output').replaceAll('|', '\\|')} |`), '');
  const api = openapi(ORIGIN);
  out.push('## Shapes', '', ...Object.entries(api.components.schemas).filter(([n]) => !n.endsWith('Sent') && n !== 'ErrorBody').sort(([a], [b]) => a < b ? -1 : 1).flatMap(([n, s]) => [`- **${n}**${s.description ? ` (${s.description})` : ''}: \`${brief(s)}\``]), '');
  return { 'docs/api.md': out.join('\n'), 'docs/openapi.json': JSON.stringify(api, null, 1) + '\n' };
}

if (import.meta.main) {
  const now = docs(), check = process.argv.includes('--check'), old = [];
  for (const [name, text] of Object.entries(now)) { const at = `${root}/${name}`; let had = ''; try { had = readFileSync(at, 'utf8'); } catch { /* not written yet */ } if (had !== text) { old.push(name); if (!check) { mkdirSync(resolve(at, '..'), { recursive: true }); writeFileSync(at, text); } } }
  if (check && old.length) { console.log(`${old.join(' and ')} no longer say${old.length > 1 ? '' : 's'} what the contract does. Run: npm run docs`); process.exitCode = 1; } else console.log(old.length ? `Wrote ${old.join(' and ')}.` : 'The documentation is up to date.');
}
