// The first generation, as far as identity can tell: what its functions/_gen2.js answers, from a table in memory.
// (interop.test.ts asks the real one, where its repository is beside this one.)
import { b64, bytes, type Authenticator } from './authenticator.ts';
export const GEN2_KEY = 'gen2-key-for-tests-0123456789abcdef';
export interface Theirs { id: string; name: string; email: string | null; made: boolean; pub?: unknown; handle?: string; salt?: string; vault?: string; deleting?: boolean; authAt: number; cookies: Set<string>; bearer: string | null; passkeys: { id: string; publicKey: string; alg: number; count: number; rp: string; label: string | null; createdAt: number; vault: string | null }[] }
export class Gen1 {
  all = new Map<string, Theirs>(); asked: { path: string; body: Record<string, unknown> }[] = []; down = false; #n = 0;
  add(o: Partial<Theirs> = {}): Theirs & { cookie: string } { const cookie = `cookie-${'x'.repeat(20)}-${++this.#n}`, a: Theirs = { id: crypto.randomUUID(), name: 'Maya', email: 'maya@home.example', made: false, authAt: Date.now() - 3600e3, bearer: null, passkeys: [], cookies: new Set([cookie]), ...o }; this.all.set(a.id, a); return Object.assign(a, { cookie }); }
  /** One of their passkeys, made at the first generation. */
  async passkey(a: Theirs, on: Authenticator, rp = 'inflite.ai', alg: -7 | -257 = -7) { const c = await on.make({ challenge: 'x', rp: { id: rp }, user: { id: b64(new TextEncoder().encode(a.id)) } }, alg), id = c.id as string; a.passkeys.push({ id, publicKey: await on.spki(id), alg, count: 0, rp, label: 'iPhone', createdAt: Date.now() - 864e5, vault: `vault-of-${id}` }); return id; }
  /** Signed out of from its own list of devices. */
  end(a: Theirs) { a.bearer = null; }
  asks = (path: string) => this.asked.filter((x) => x.path === path);
  fetch = async (at: Request | string, init: RequestInit = {}): Promise<Response> => {
    const r = new Request(at, init), u = new URL(r.url), path = u.pathname.replace('/api/account/gen2/', ''), b = await r.json() as Record<string, string & boolean> & { ids?: string[] };
    this.asked.push({ path, body: b }); if (this.down) throw new Error('unreachable');
    if (u.host !== 'account.inflite.ai' || r.headers.get('x-gen2-key') !== GEN2_KEY) return Response.json({ error: 'Not allowed.' }, { status: 401 });
    const a = this.all.get(b.id!), gone = () => Response.json({ error: 'That account isn’t here any more.', field: 'account' }, { status: 404 });
    switch (path) {
      case 'adopt': {
        const cookie = /__Secure-account=([\w-]+)/.exec(r.headers.get('cookie') ?? '')?.[1], who = [...this.all.values()].find((x) => !x.deleting && (b.passkey ? x.passkeys.some((p) => p.id === b.passkey) : cookie && (x.cookies.has(cookie) || x.bearer === `bearer-of-${cookie}`)));
        if (!who) return Response.json({ signedIn: false }); const v = b.vaults && !b.passkey;
        return Response.json({ signedIn: true, id: who.id, name: who.name, handle: who.handle ?? 'maya', email: who.email, authAt: b.passkey ? 0 : who.authAt, pub: who.pub, made: who.made, password: !who.made, salt: v ? who.salt ?? 'a2:salt' : null, vault: v ? who.vault ?? 'the-vault' : null, passkeys: who.passkeys.map((p) => ({ ...p, vault: v ? p.vault : null })) });
      }
      case 'session': {
        if (!a) return gone(); if (a.deleting) return Response.json({ error: 'This account is being deleted.', field: 'deleting' }, { status: 403 }); const passkeys = a.passkeys.map((p) => p.id);
        if (b.had) return Response.json(b.had === a.bearer ? { same: true, passkeys } : { ended: true, passkeys });
        const cookie = `kept-${'y'.repeat(20)}-${++this.#n}`; a.bearer = `bearer-of-${cookie}`; return Response.json({ cookie, bearer: a.bearer, passkeys });
      }
      case 'create': { const had = this.all.get(b.id!); if (had && JSON.stringify(had.pub) !== JSON.stringify(b.pub)) return Response.json({ error: 'That account already exists.', field: 'account' }, { status: 409 }); if (!had) this.add({ id: b.id, name: b.name, pub: b.pub, email: null, made: true, cookies: new Set() }); return Response.json({ id: b.id, handle: 'x' }, { status: 201 }); }
      case 'rename': if (!a) return gone(); a.name = b.name!; return Response.json({ ok: true, name: a.name });
      case 'end': if (a) { a.bearer = null; if (b.all) a.cookies.clear(); } return Response.json({ ok: true });
      case 'remove': return Response.json({ removed: !!a?.made && this.all.delete(a.id) });
      case 'alive': { const of = (f: (x: Theirs | undefined) => boolean) => b.ids!.filter((id) => f(this.all.get(id))); return Response.json({ alive: of((x) => !!x && !x.deleting), deleting: of((x) => !!x?.deleting), gone: of((x) => !x) }); }
      default: return new Response('Not found', { status: 404 });
    }
  };
}
export { bytes };
