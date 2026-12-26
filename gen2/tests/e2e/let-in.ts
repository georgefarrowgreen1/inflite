// An assistant, let in and asking for things the way one does: registered, allowed by the person, and given its token.
import type { Scope } from '@inflite/contract';
import type { Someone } from './scene.ts'; import type { Stack } from './stack.ts';

/** An assistant that's been let in, the way one is, and what it's told of each thing it asks for. */
export async function letIn(on: Stack, who: Someone, name = 'Claude') {
  const back = 'https://assistant.example/back', post = async (path: string, type: string, body: string, more: object = {}) => (await fetch(`${on.url}${path}`, { method: 'POST', headers: { 'content-type': type, accept: 'application/json, text/event-stream', ...more }, body })).json() as Promise<any>, json = 'application/json';
  const { client_id } = await post('/oauth/register', json, JSON.stringify({ client_name: name, redirect_uris: [back], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] })), scopes: Scope[] = ['items:read', 'plans:write'], request = new URLSearchParams({ response_type: 'code', client_id, redirect_uri: back, scope: scopes.join(' '), state: 'st', code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', code_challenge_method: 'S256', resource: `${on.url}/mcp` }).toString();
  const { url } = await who.ok('app.allow', '/v2/apps/allow', { method: 'POST', body: { request, yes: true, scopes } }), code = new URL(url).searchParams.get('code')!, { access_token } = await post('/oauth/token', 'application/x-www-form-urlencoded', new URLSearchParams({ grant_type: 'authorization_code', client_id, redirect_uri: back, code, code_verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk' }).toString());
  return async (tool: string, args: object) => (await post('/mcp', json, JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }), { authorization: `Bearer ${access_token}` })).result.structuredContent as { state: string; change: string; open?: string };
}
