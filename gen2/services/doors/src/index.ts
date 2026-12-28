// The first generation's old addresses, once they're opened here: chat.inflite.ai and the rest. A page there looks, on the device, for anything
// the older app hadn't sent (look.ts), and goes on to where that app is now. Everything else is passed on to the first generation just as it
// came, its /api above all: links in emails, a phone's Health, and what's still waiting to be sent all end there.
import { count } from './count.ts';
import { appAt, behind, type Env } from './env.ts';
import { LOOK } from './look.ts';
import { OURS, page } from './pages.ts';
import { standin } from './standin.ts';
import { place } from './where.ts';

const OLDER = '__Host-older', ON = new RegExp(`(?:^|;)\\s*${OLDER}=1\\s*(?:;|$)`), cookie = (seconds: number) => `${OLDER}=${seconds ? 1 : ''}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}`;
const none = (status: number) => new Response(null, { status, headers: OURS }), script = (js: string, more: Record<string, string> = {}) => new Response(js, { headers: { ...OURS, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', ...more } });
/** Only ever for now: a browser keeps a permanent one, and would go on following it after the address was given back. */
const go = (to: string, set?: string) => new Response(null, { status: 302, headers: { ...OURS, location: to, ...(set ? { 'set-cookie': set } : {}) } });
/** Something someone opened, rather than something a page asked for. (A file isn't, though it can be opened by itself; nor is the /api, where links in emails lead) */
const opened = (r: Request, path: string) => r.method === 'GET' && !/^\/api(\/|$)/.test(path) && !/\.(?!html$)\w{1,12}$/.test(path) && (r.headers.get('sec-fetch-dest') ?? (/\btext\/html\b/.test(r.headers.get('accept') ?? '') ? 'document' : '')) === 'document';

/** The older Mail sends whoever opens its own address on to inflite.ai, where there's soon no older Mail, and what it kept at this address could never be sent. It gives the page itself to InFlite's own frame, so it's asked as that is. */
const framed = (r: Request) => { const headers = new Headers(r.headers); headers.set('sec-fetch-dest', 'iframe'); return new Request(r, { headers }); };

/** What the page says happened: only from this address, and only two things. */
async function seen(r: Request, env: Env, u: URL): Promise<Response> {
  if (r.method !== 'POST') return none(405); if (r.headers.get('origin') !== u.origin) return none(403); if (Number(r.headers.get('content-length') ?? 0) > 100) return none(413);
  // (one that doesn't say how long it is is read no further than it could be)
  let said = ''; try { const from = r.body?.pipeThrough(new TextDecoderStream()).getReader(); for (let x; from && !(x = await from.read()).done;) { said += x.value; if (said.length > 100) { await from.cancel(); return none(413); } } } catch { return none(400); }
  let what: unknown; try { what = (JSON.parse(said) as { what?: unknown } | null)?.what; } catch { /* nothing it could be */ }
  if (what !== 'on' && what !== 'waiting') return none(400); await count(env, u.hostname, what); return none(204);
}

export default {
  async fetch(r: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
    const u = new URL(r.url), { hostname: host, pathname: path } = u, app = appAt(env, host), get = r.method === 'GET'; if (!app) return none(404);
    const mark = (what: Parameters<typeof count>[2]) => { ctx.waitUntil(count(env, host, what)); };
    // (a worker is held to the policy it came with, and it fetches its notifications' icon)
    if (get && /^\/(\w+\/)?sw\.js$/.test(path)) { mark('worker'); return script(standin(app, env.HOME), { 'content-security-policy': `default-src 'none'; img-src ${env.HOME}` }); }
    if (path.startsWith('/~/')) switch (path) {
      case '/~/look.js': return script(LOOK);
      case '/~/seen': return seen(r, env, u);
      // (for an hour, this address is the older app's again. What's after the # follows by itself)
      case '/~/older': return go('/', cookie(3600));
      case '/~/stop': return go('/', cookie(0));
      // (a notification that was tapped: the stand-in can't tell where things are now)
      case '/~/to': { const at = new URL(`${u.origin}/${u.searchParams.get('at')?.replace(/^[\\/]+/, '') ?? ''}`); return go(env.HOME + place(app, at.pathname, at.search)); }
      default: return none(404);
    }
    const looked = opened(r, path), older = ON.test(r.headers.get('cookie') ?? ''), to = place(app, path, u.search);
    if (looked && !older) { mark('opened'); return page(app, env.HOME, to); }
    if (looked) mark('older'); else if (/^\/api(\/|$)/.test(path)) mark('call');
    try { return await behind(env, app, host).fetch(looked && app === 'mail' ? framed(r) : r); } catch (e) {
      console.error(JSON.stringify({ where: 'doors', app, why: (e as Error | null)?.name ?? 'unknown' }));
      // (the older app is gone, so asking for it is over too: next time, this address looks and goes on)
      if (looked) { const gone = await page(app, env.HOME, to, true); gone.headers.append('set-cookie', cookie(0)); return gone; }
      // (never that they're signed out, nor that it isn't there: a page that's still open would throw away what it was keeping)
      return new Response(JSON.stringify({ error: 'The older InFlite isn’t answering. Try again later.' }), { status: 503, headers: { ...OURS, 'content-type': 'application/json; charset=utf-8', 'retry-after': '3600' } });
    }
  },
};
