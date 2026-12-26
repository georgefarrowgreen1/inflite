// The API's own description, made from the same table it runs on.
import { DIRECT, ErrorBody, errors, indirect, listed, routes, scopes, type RouteName, type RouteSpec, type Scope } from '@inflite/contract';
import * as shapes from '@inflite/contract';
import { z } from 'zod';
import { ALLOW, TOKEN } from './apps.ts'; import { OURS } from './calls.ts';
type Json = { [k: string]: unknown };

/** Everything this address serves: nothing that's for the services alone. */
export const served = (Object.entries(routes) as [RouteName, RouteSpec][]).filter(([, r]) => r.access !== 'internal' && r.path.startsWith('/v2/'));

const NAMED = ['Item', 'NewItem', 'ItemPatch', 'Brief', 'Because', 'Repeat', 'Poll', 'Action', 'Hour', 'Moment', 'DayView', 'Missing', 'ThreadRow', 'Member', 'Space', 'Step', 'Plan', 'Entry', 'Rule', 'Connection', 'Reach', 'Access', 'Me', 'Wrap', 'Sealed', 'MailRow', 'MailMessage', 'Compose',
  'ChatRow', 'ChatPerson', 'ChatMe', 'Said', 'MarkRow', 'LaterRow', 'ChatAsk', 'ChatJoin'] as const;
const names = z.registry<{ id: string }>(); for (const n of NAMED) names.add(shapes[n], { id: n });
/** JSON Schema of a shape as it's sent, or as it's answered, with the shared ones named once in `$defs`. What only the front door is told isn't in an answer. */
export const schema = (s: z.ZodType, io: 'input' | 'output', shared = true): Json => { const { $schema: _, ...x } = z.toJSONSchema(s, { io, unrepresentable: 'any', ...(shared ? { metadata: names } : {}) }) as Json & { properties?: Json }; if (io === 'output' && x.properties) for (const k of OURS) delete x.properties[k]; return x; };
/** What's sent, without what isn't built yet. */
export const built = (s: z.ZodType | undefined, { soon }: Pick<RouteSpec, 'soon'>): z.ZodType | undefined => soon && s instanceof z.ZodObject ? z.object(Object.fromEntries(Object.entries(s.shape as Record<string, z.ZodType>).filter(([k]) => !soon.includes(k)))) : s;

/** Which release this is: package.json's own number, as the test 'the site says which release it is' holds it to. It's how a release tells it has arrived, and what may be gone back to. */
export const RELEASE = '3.19.1';
export function openapi(own: string): Json {
  const all: Json = {};
  // (what a shape has by default is optional to send and always there in an answer, so the two are named apart. A name given as `id` is the library’s; a property called `id` is a shape)
  const put = (s: z.ZodType, io: 'input' | 'output') => {
    const end = io === 'input' ? 'Sent' : '', rename = (x: unknown): unknown => Array.isArray(x) ? x.map(rename) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x as Json).filter(([k, v]) => !(k === 'additionalProperties' && v === false) && !(k === 'id' && typeof v === 'string')).map(([k, v]) => [k, k === '$ref' && typeof v === 'string' ? v.replace(/^#\/\$defs\/(.+)$/, `#/components/schemas/$1${end}`) : rename(v)])) : x;
    const { $defs, ...top } = schema(s, io); for (const [k, v] of Object.entries(($defs ?? {}) as Json)) all[k + end] ??= rename(v); return rename(top) as Json;
  };
  const fields = (s: z.ZodType | undefined, where: 'path' | 'query') => { if (!s) return []; const j = put(s, 'input') as { properties?: Json; required?: string[] }; return Object.entries(j.properties ?? {}).map(([name, x]) => ({ name, in: where, required: where === 'path' || !!j.required?.includes(name), schema: x })); };
  const paths: Record<string, Json> = {};
  for (const [name, r] of served) {
    // (any one permission of a list is enough, so each is a way of its own. An app never has what changes things directly)
    const keys = r.scope ? [{ token: [] }, ...indirect(listed(r.scope)).map((s) => ({ app: [s] }))] : [];
    const write = r.method !== 'GET', bytes = { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } };
    (paths[r.path] ??= {})[r.method.toLowerCase()] = {
      operationId: name, summary: r.summary, tags: [r.path.split('/')[2]],
      parameters: [...fields(r.params, 'path'), ...fields(built(r.query, r), 'query'), ...(write ? [{ $ref: '#/components/parameters/Once' }] : [])],
      ...(r.raw === 'in' ? { requestBody: { required: true, content: bytes } } : r.body ? { requestBody: { required: !r.body.safeParse(undefined).success, content: { 'application/json': { schema: put(built(r.body, r)!, 'input') } } } } : {}),
      responses: { '200': { description: 'Done', content: r.raw === 'out' ? bytes : { 'application/json': { schema: put(r.output, 'output') } } }, default: { $ref: '#/components/responses/Error' } },
      security: [r.access === 'public' ? {} : { session: [] }, ...keys],
      ...(r.access === 'fresh' ? { description: 'Needs a passkey confirmed in the last ten minutes.' } : {}), ...(r.limit ? { 'x-limit': r.limit } : {}), ...(r.guests === false ? { 'x-guests': false } : {}),
    };
  }
  return {
    openapi: '3.1.0', info: { title: 'InFlite', version: RELEASE, description: 'Everything InFlite’s own app does, it does through this. A write may carry an Idempotency-Key, so that sending it twice does it once. An edit carries the version it was looking at; one that’s out of date gets `changed_elsewhere` and the current version.' },
    servers: [{ url: own }], paths,
    components: {
      schemas: { ...all, ErrorBody: put(ErrorBody, 'output') },
      parameters: { Once: { name: 'Idempotency-Key', in: 'header', required: false, description: 'A new random value for each change, the same one each time it’s sent again.', schema: { type: 'string', pattern: '^[A-Za-z0-9_.:-]{8,100}$' } } },
      responses: { Error: { description: `It wasn’t done. The code is one of: ${Object.entries(errors).map(([k, [n]]) => `${k} (${n})`).join(', ')}.`, content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorBody' } } } } },
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: '__Host-inflite' }, token: { type: 'http', scheme: 'bearer', description: 'A personal token, made in Settings.' }, app: { type: 'oauth2', description: `OAuth 2.1 with PKCE. Ask for the resource ${own}/v2. An app can’t change things itself: it puts changes forward with \`plans.make\`, and whoever let it in approves them.`, flows: { authorizationCode: { authorizationUrl: own + ALLOW, tokenUrl: own + TOKEN, refreshUrl: own + TOKEN, scopes: Object.fromEntries(Object.entries(scopes).filter(([s]) => !DIRECT.includes(s as Scope))) } } } },
    },
  };
}
