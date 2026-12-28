// Outside apps: OAuth 2.1 with PKCE. The library keeps clients, codes and tokens; who allowed what is identity's, so
// ending an app in the list of access stops it at once. The page that asks is the app's own screen, /apps/allow.
import { DIRECT, Refused, indirect, listed, routes, scopes, type Actor, type RouteName, type RouteSpec, type Scope } from '@inflite/contract';
import { secret } from '@inflite/server';
import type * as Library from '@cloudflare/workers-oauth-provider';
import { asSystem, itself, say, send, within } from './calls.ts';
import type { Env, Special, World } from './env.ts';
import { FORWARD, readUpTo, specOf, stopped } from './guard.ts';
import { backJobs, stopJobs, stopIfOver, withJobs } from './jobs.ts';
import { knownAs } from './known.ts';
import type { About } from './lean.ts';

export const ALLOW = '/apps/allow', TOKEN = '/oauth/token', REGISTER = '/oauth/register', DAY = 86400;
interface Props { grant: string }
interface Kept { access: string }
export interface OAuth {
  fetch(r: Request, env: Env, ctx: ExecutionContext): Promise<Response>;
  api(env: Env): Library.OAuthHelpers;
  check(resource: string, token: string, env: Env): Promise<Library.ValidatedAccessToken<Props> | null>;
  tidy(env: Env): Promise<{ done: boolean }>;
  deniedTo(r: Library.AuthRequest): string;
}
/** What an app may ask for when it doesn't say: what the tools over MCP use. */
export const usual = [...new Set((Object.values(routes) as RouteSpec[]).filter((r) => r.tool).flatMap((r) => listed(r.scope)))];
export const resourcesOf = (own: string) => ({ mcp: `${own}/mcp`, api: `${own}/v2` });

/** Whether an app is still allowed. later: not just now, as whoever runs InFlite has turned them all off. What it signs in with is kept, and works again once they're back on: told `no`, the library would let go of it for good. */
export type Stands = 'yes' | 'later' | 'no';
export const standsBy = (a: Actor | null): Stands => !a ? 'no' : a.held === 'owner' ? 'later' : 'yes';
/** The library is handed in because it can only be imported inside a Worker. `stands` says whether an app is still allowed. */
export function provider(lib: Pick<typeof Library, 'OAuthAuthorizationServer' | 'OAuthError' | 'authorizationErrorRedirect'>, own: string, stands: (env: Env, grant: string) => Promise<Stands>): OAuth {
  const { mcp, api } = resourcesOf(own);
  // (PKCE by S256 alone, which is all this library takes; and `asked` refuses a request that has none)
  const server = new lib.OAuthAuthorizationServer<Env>({
    issuer: own, authorizeEndpoint: ALLOW, tokenEndpoint: TOKEN, clientRegistrationEndpoint: REGISTER,
    // (an MCP client from before resources were named leaves it out; anything else calling the API is told to name it)
    resources: [mcp, api], defaultResource: mcp, scopesSupported: indirect(Object.keys(scopes) as Scope[]),
    clientIdMetadataDocumentEnabled: true, accessTokenTTL: 3600, refreshTokenTTL: 90 * DAY, refreshTokenIdleTTL: 90 * DAY,
    tokenExchangeCallback: async ({ grantType, props, env }) => {
      if (grantType !== 'refresh_token') return;
      const later = (description: string, wait: number) => new lib.OAuthError('temporarily_unavailable', { description, statusCode: 503, headers: { 'Retry-After': String(wait) } });
      let is: Stands; try { is = await stands(env, (props as Props).grant); } catch { throw later('Try again in a moment.', 10); }
      if (is === 'later') throw later(OFF, 3600); if (is === 'no') throw new lib.OAuthError('invalid_grant', { description: 'This app is no longer allowed.' });
    },
    onError: (e) => { if (e.status >= 500) say('oauth', { code: e.code }); },
  });
  return { fetch: (r, env, ctx) => server.fetch(r, env, ctx), api: (env) => server.getOAuthApi(env), check: (r, t, env) => server.validateToken<Props>(r, t, env), tidy: (env) => server.purgeExpiredData(env, { batchSize: 50 }), deniedTo: (r) => lib.authorizationErrorRedirect(r, 'access_denied') };
}
/** Said wherever one would be connected, or go on, while they're all off. */
const OFF = stopped({ held: 'owner', name: '' });
/** Which may be connected here, as whoever runs InFlite says now: asked each time, and never kept. */
const allowsNow = async (w: World) => (await send(w, 'assistants.get', { ...itself('acc_inflite'), role: 'owner' })).who;
const need = (w: World): OAuth => { if (!w.oauth || !w.env.OAUTH_KV) throw new Refused('busy', 'Connecting outside apps isn’t set up here yet.'); return w.oauth; };

/** An app's token: allowed for this address, and still in the person's list. It only says which app it is: what that may do is what identity says now, so a change
 *  to it holds on the next request. What changes things directly is left out here too, whatever identity says: one from another release might not. */
export async function appActor(w: World, token: string, resources: string[]): Promise<Actor | null> {
  if (!w.oauth || !w.env.OAUTH_KV) return null;
  for (const r of resources) {
    const v = await w.oauth.check(r, token, w.env); if (!v) continue;
    const { actor } = await send(w, 'actor.resolve', null, { body: { token: v.props.grant } });
    if (!actor || actor.account !== v.userId) return null;
    // (an identity from before, for the few minutes of a release or of going back, doesn't say how an app may act, nor would it say that one's been stopped or is only given some spaces: so nothing's done on its word)
    if (actor.via !== 'app' || actor.acts === undefined) throw new Refused('busy', 'InFlite’s being updated. Try again in a few minutes.', { retry: 60 });
    return { ...actor, via: 'app', fresh: false, scopes: actor.scopes === '*' ? [] : indirect(actor.scopes) };
  }
  return null;
}

/** An app or a token is about to be given what it asked for. Which route it was is counted, with which things those were, so that whoever let it in can see what it's used for: never what was in it. For an app that's
 *  before it's handed over, as identity stops one that's reading far too much, and it isn't given the one that was too many, nor any that came at the same moment: so wait for this first,
 *  and what it throws is the answer. If it can't be counted it isn't handed over either. What's changed is changed, though, and it's always told of that. Nothing waits for a token, which is never stopped. */
export async function used(w: World, a: Actor | null, route: RouteName, what: About = {}): Promise<void> {
  if (a?.via !== 'app' && a?.via !== 'token') return;
  const count = send(w, 'access.used', asSystem(a), { body: { access: a.access, route, ...(Object.keys(what).length ? { about: what } : {}) } }), lost = (e: unknown) => say('a use wasn’t counted', { request: w.request, code: (e as Refused).code }); w.wait(count.catch(lost)); if (a.via === 'token') return;
  // (starting a job changes nothing of theirs, and hands over what to do, what's changed and how they like things: that's reading)
  const reads = specOf(route).method === 'GET' || ['jobs.start', 'routes.plan', 'plans.wish'].includes(route); let held = false; try { held = (await within(count, 10e3)).held === true; } catch { if (reads) throw new Refused('busy', undefined, { retry: 5 }); }
  // (held from now on, if it is: it's here that the front door first knows. So its jobs stop too, if it was paused)
  if (held) w.wait(stopIfOver(w, a.account, [a.access]));
  if (held && reads) throw new Refused('not_allowed', stopped({ ...a, held: 'person' }));
}

/** What an app calls itself, on one line, with nothing in it that can't be seen or that ends the quotes it's shown in: the same where it's asked about as in the list after. */
const called = (name: string) => name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]+/gu, ' ').replace(/[“”"]/g, (q) => q === '“' ? '‘' : '’').replace(/\s+/g, ' ').trim().slice(0, 80) || 'An app';
/** The request as the library sees it, checked again each time: it's never taken on trust from the page. */
async function asked(w: World, a: Actor, request: string) {
  const api = need(w).api(w.env); let r: Library.AuthRequest, about: Library.ConsentDescription;
  try { r = await api.parseAuthRequest(new Request(`${w.own}${ALLOW}?${request.replace(/^\?/, '')}`)); about = await api.describeConsent(r); }
  catch (e) { const n = (e as Error).name; if (n !== 'AuthorizationError' && n !== 'CimdFetchError') throw e; throw new Refused('cannot', 'That app’s request isn’t right, so nothing was connected. Start again from the app.'); }
  if (!r.codeChallenge || r.codeChallengeMethod !== 'S256') throw new Refused('cannot', 'That app doesn’t connect safely enough, so nothing was connected.');
  const named = r.scope.filter((s): s is Scope => s in scopes);
  if (!named.length && r.scope.some((s) => s !== 'offline_access')) throw new Refused('cannot', 'That app asked for something InFlite doesn’t have.');
  // (nor is what would change things without them: it's never offered, whatever's asked for)
  if (named.length && named.every((s) => DIRECT.includes(s))) throw new Refused('cannot', `That app only asked to change things by itself, and no app may. ${FORWARD}`);
  // (nothing of Mail's is offered to an app by someone who hasn't got Mail)
  const all = named.length ? [...new Set(indirect(named))] : usual, mail = (s: Scope) => s.startsWith('mail:'), wants = !all.some(mail) || (await send(w, 'mail.access', { ...a, via: 'system' })).on ? all : all.filter((s) => !mail(s));
  if (!wants.length) throw new Refused('cannot', 'That app only works with Mail, which you don’t have here. The owner of this InFlite can turn it on for you.');
  // (by where it's sent back to, as the library has just checked it. What isn't known goes by what it calls itself, and is said to)
  const known = knownAs(r.redirectUri, about.redirectIsLoopback), who = await allowsNow(w);
  if (who === 'off') throw new Refused('cannot', `${OFF} Nothing was connected.`); if (who === 'checked' && known === null) throw new Refused('cannot', `${stopped({ held: 'unchecked', name: '' })} Nothing was connected.`);
  return { api, r, about, wants, known: known !== null, name: known ?? called(about.clientName), site: known !== null ? new URL(r.redirectUri).origin : about.clientDomain ? `https://${about.clientDomain}` : null };
}
export const allow: Special = {
  'app.ask': async (w, a, i) => {
    const { about, wants, known, name, site } = await asked(w, a, i.query.request);
    return { name, site, scopes: wants, to: about.redirectHost, local: about.redirectIsLoopback, known };
  },
  'app.allow': async (w, a, i) => {
    const { api, r, wants, known, name } = await asked(w, a, i.body.request), { spaces, acts, until } = i.body;
    if (!i.body.yes) return { url: need(w).deniedTo(r) };
    // (a page a device had kept from an earlier release says nothing of this: it had every tick on already, and no words for what's new. What was agreed to there isn't known)
    if (!acts) throw new Refused('cannot', 'InFlite has a new version, and this page is from the one before. Close it, and start again from the app.');
    const agreed = [...new Set(i.body.scopes)]; if (!agreed.length) throw new Refused('bad_request', 'Choose at least one thing it may do.', { field: 'scopes' });
    if (agreed.some((s) => !wants.includes(s))) throw new Refused('bad_request', 'That’s more than the app asked for.', { field: 'scopes' });
    if (acts !== 'ask' && agreed.includes('mail:read')) throw new Refused('cannot', 'It can read Mail, so it always asks first. An email could hold words meant to steer it.', { field: 'acts' });
    if (acts === 'chat' && !known) throw new Refused('cannot', 'InFlite can’t check who made it, so it can’t take its word for your yes. It asks you in InFlite.', { field: 'acts' });
    if (until !== null && Date.parse(until) <= Date.now()) throw new Refused('bad_request', 'Choose a time that’s still to come.', { field: 'until' });
    // (the scopes are in `reach` alone. An identity from before would keep only what's beside it, and for good, in every space: so there it's given nothing)
    const before = (await grants(w, a.account)).filter((g) => g.clientId === r.clientId && g.resource === r.resource);
    const grant = `if2g_${secret()}`, { access } = await send(w, 'app.grant', { ...a, via: 'system' }, { body: { grant, name, scopes: [], site: w.own, reach: { scopes: agreed, spaces, acts, until }, asked: wants, known } });
    let url: string;
    try { url = (await api.completeAuthorization({ request: r, userId: a.account, metadata: { access } satisfies Kept, scope: agreed, props: { grant } satisfies Props, revokeExistingGrants: false })).redirectTo; }
    catch (e) { await send(w, 'access.end', a, { params: { id: access } }).catch(() => {}); throw e; }
    // (an app connecting again takes the place of its last time; one known only by its site may be on several devices)
    // (its jobs stop with the last one, and only then is this one asked about: nothing starts)
    w.wait((async () => { if (!r.clientId.startsWith('https://')) await Promise.allSettled(before.map(async (g) => { await stopJobs(w, a.account, g.access); await api.revokeGrant(g.id, a.account); await send(w, 'access.end', a, { params: { id: g.access } }); })); await backJobs(w, a.account, { access, client: r.clientId.slice(0, 500), name, known }); })());
    return { url };
  },
};

interface Grant { id: string; access: string; clientId: string; resource?: string }
export async function grants(w: World, account: string): Promise<Grant[]> {
  if (!w.oauth || !w.env.OAUTH_KV) return [];
  const api = w.oauth.api(w.env), all: Grant[] = []; let cursor: string | undefined;
  do { const r = await api.listUserGrants(account, { cursor, limit: 100 }); for (const g of r.items) all.push({ id: g.id, clientId: g.clientId, resource: Array.isArray(g.resource) ? g.resource[0] : g.resource, access: (g.metadata as Kept | null)?.access ?? '' }); cursor = r.cursor; } while (cursor);
  return all;
}
export async function endApp(w: World, account: string, access: string) { await withJobs(w, account, access, async () => { for (const g of await grants(w, account)) if (g.access === access) await w.oauth!.api(w.env).revokeGrant(g.id, account); }); }
export async function endApps(w: World, account: string) { await withJobs(w, account, undefined, async () => { for (const g of await grants(w, account)) await w.oauth!.api(w.env).revokeGrant(g.id, account); }); }

/** One nobody's used for ninety days has ended by itself, and so has one that was let in and never came for its token. The library lets go of both without a word,
 *  so what's in each person's list is held against what it still has, and the rest leave the list. One that can't just now is still there to be found the next night. */
export async function ranOut(w: World, now = Date.now()): Promise<number> {
  if (!w.oauth || !w.env.OAUTH_KV) return 0; let n = 0;
  const { people } = await send(w, 'people.all', { ...itself('acc_inflite'), role: 'owner' });
  for (const { account } of people.filter((p) => p.apps)) try {
    const { access } = await send(w, 'access.list', itself(account)), on = new Set((await grants(w, account)).map((g) => g.access));
    // (one let in today may not be in the library's list yet)
    for (const x of access) if (x.kind === 'app' && !on.has(x.id) && Date.parse(x.created) <= now - DAY * 1e3) { await stopJobs(w, account, x.id); await send(w, 'access.end', itself(account), { params: { id: x.id } }); n++; }
  } catch (e) { say('apps that ran out are still listed', { code: (e as { code?: string }).code ?? 'broken' }); }
  return n;
}

/** The library's own addresses. An app that signs itself out leaves the person's list too. */
export const isOAuth = (path: string) => path === TOKEN || path === REGISTER || path === '/.well-known/oauth-authorization-server';
export async function oauth(w: World, sent: Request, ctx: ExecutionContext): Promise<Response> {
  const o = need(w), at = new URL(sent.url).pathname; if (at === REGISTER && sent.method === 'POST' && await allowsNow(w) === 'off') { sent.body?.cancel().catch(() => {}); return Response.json({ error: 'access_denied', error_description: OFF }, { status: 403, headers: { 'cache-control': 'no-store' } }); }
  let leaving: { account: string; grant: Grant } | undefined; const { pathname, search } = new URL(sent.url), url = w.own + pathname + search;
  // (the library only knows itself at its own address, so what's asked for anywhere else is put to it there)
  let r = sent.method === 'POST' || url === sent.url ? sent : new Request(url, sent);
  if (sent.method === 'POST') {
    const b = await readUpTo(sent, 64 << 10); r = new Request(url, { method: 'POST', headers: sent.headers, body: b });
    const f = new URLSearchParams(pathname === TOKEN ? new TextDecoder().decode(b) : ''), [account, id] = (f.get('token') ?? '').split(':');
    if ([...f.values()].some((v) => v.length > 8192)) return Response.json({ error: 'invalid_request' }, { status: 400, headers: { 'cache-control': 'no-store' } });
    if (!f.has('grant_type') && account && id && /^[\w-]{1,100}$/.test(account) && /^[\w-]{1,100}$/.test(id)) { const grant = (await grants(w, account)).find((g) => g.id === id); if (grant) leaving = { account, grant }; }
  }
  const res = await o.fetch(r, w.env, ctx);
  if (leaving && res.ok) { const { account, grant } = leaving; w.wait((async () => { if (!(await grants(w, account)).some((g) => g.id === grant.id)) { await stopJobs(w, account, grant.access); await send(w, 'access.end', itself(account), { params: { id: grant.access } }); } })().catch(() => {})); }
  return res;
}
/** How an app that got a 401 finds out where to sign in. */
export const resourceInfo = (own: string, resource: string) => ({ resource, authorization_servers: [own], scopes_supported: usual, bearer_methods_supported: ['header'], resource_name: 'InFlite' });
export const challenge = (own: string, resource: string, bad: boolean) => `Bearer realm="InFlite", ${bad ? 'error="invalid_token", ' : ''}resource_metadata="${own}/.well-known/oauth-protected-resource${new URL(resource).pathname}", scope="${usual.join(' ')}"`;
