// Asking a sender's site to stop: one POST to the address its own message gives, as a webhook is sent (./hooks.ts), and
// nothing in it about who's asking. The address is asked of mail, which alone decides whether it may be pressed.
import { Refused, TryLater, type StopJob } from '@inflite/contract';
import { after, checkHost, publicUrl, reach } from './safe.ts';
import { tellAll } from './tell.ts';
import { asking, broke, system, type Deps, type Env } from './types.ts';

/** How one try went: yes; it's for the person to do; it won't work; or not yet, and how many seconds to leave it. */
async function ask(d: Deps, url: string): Promise<{ ok: boolean; page?: boolean } | { wait: number }> {
  try {
    const r = await reach(d, publicUrl(url).href, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click', redirect: 'manual' }, { check: (u) => checkHost(d, u.hostname), wait: 10_000, most: Infinity });
    // (what it says is all in the number: the page that comes with it isn't read, however long it is)
    r.body?.cancel().catch(() => {}); if (r.ok) return { ok: true };
    return r.status >= 500 || [408, 425, 429].includes(r.status) ? { wait: after(r, d.now(), 0) } : { ok: false, page: true };
  } catch (e) {
    // (somewhere that may not be reached, now or later)
    if (e instanceof Refused) return { ok: false }; if (!(e instanceof TryLater)) broke('stop', e); return { wait: e instanceof TryLater ? e.seconds : 0 };
  }
}
/** Throws TryLater while it's worth another go. `last`: it isn't, so mail is told that it didn't work. */
export async function stop(env: Env, d: Deps, j: StopJob, last: boolean): Promise<void> {
  const mail = env.MAIL!, me = system(j.account), params = { id: j.id }; let url: string;
  // (settled already, or whoever asked has gone)
  try { url = (await asking(mail, me, 'mail.stopping', { params })).body.url; } catch (e) { if (e instanceof Refused && e.code === 'not_found') return; throw e; }
  const how = await ask(d, url); if ('wait' in how && !last) throw new TryLater(how.wait, 'their site isn’t answering');
  // (tried a few times over here: trying the whole job again would ask them again)
  const said = () => asking(mail, me, 'mail.stopped', { params, body: 'wait' in how ? { ok: false } : how }), { touched, tell } = await said().catch(said).catch(said); await tellAll(env, touched, tell, { now: d.now() });
}
