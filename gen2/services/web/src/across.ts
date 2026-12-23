// Work that spans services. A service never calls another, so what needs several is done here.
import { Refused, type Access, type Actor, type BodyOf, type Connection, type Missing, type Space } from '@inflite/contract';
import type { z } from 'zod';
import { endApp, endApps } from './apps.ts';
import { asSystem, callOf, itself, letter, post, say, send, serviceOf, sendRaw, trouble as troubled, within } from './calls.ts';
import type { Special, World } from './env.ts';
type Conn = z.infer<typeof Connection>; type Gone = z.infer<typeof Missing>; type Way = z.infer<typeof Access>;

/** Tries now, before the answer, and if it can't, twice more after it. */
async function surely(w: World, what: string, go: () => Promise<unknown>) {
  try { await go(); } catch {
    w.wait((async () => { for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 500 * 6 ** i)); try { await go(); return; } catch (e) { if (i) say(what, { request: w.request, code: (e as Refused).code }); } } })());
  }
}
/** Closes the streams of sign-ins that have ended: these, or all of them, or all but the one that asked. */
const endStreams = (w: World, a: Actor, which: { access?: string[]; keep?: string } = {}) => surely(w, 'streams weren’t closed', () => send(w, 'live.end', asSystem(a), { body: which }));

/* ---- spaces ---- */
async function runs(w: World, a: Actor, id: string): Promise<z.infer<typeof Space>> {
  const s = (await send(w, 'spaces.list', a)).spaces.find((x) => x.id === id && x.kind !== 'private');
  if (!s) throw new Refused('not_found', 'That space isn’t here any more.');
  if (s.role !== 'owner') throw new Refused('not_allowed', 'Only the person who runs a space can invite people to it.');
  return s;
}
/** The invitation was good when it was sent. The person who sent it may have left the space since. */
async function enter(w: World, who: { account: string; name: string }, to: { space: string; role: 'edit' | 'view'; by: string }, again = false) {
  // (as themselves: core keeps the name it's given beside their membership)
  const { actor } = await send(w, 'actor.of', itself(to.by), { params: { account: to.by } }); if (!actor) return;
  const by = asSystem(actor); let into; try { into = await runs(w, by, to.space); } catch (e) { if (e instanceof Refused && ['not_found', 'not_allowed'].includes(e.code)) return; throw e; }
  // (taken a second time by someone who's in: what they may do there may have been changed since the first)
  if (again && into.members.some((m) => m.account === who.account)) return;
  await send(w, 'spaces.enter', by, { params: { id: to.space }, body: { account: who.account, name: who.name, role: to.role } });
}

/* ---- everything about someone ---- */
const PARTS = [['identity.export', 'account'], ['core.export', 'items'], ['mail.export', 'mail'], ['live.export', 'connections']] as const;
const WORDS = { account: 'your account', items: 'your items', mail: 'your mail', connections: 'your connections' };
/** Lets bytes through, and remembers the last few. */
function ending() { let tail = new Uint8Array(); return Object.assign(new TransformStream<Uint8Array, Uint8Array>({ transform(x, c) { const all = new Uint8Array(tail.length + x.length); all.set(tail); all.set(x, tail.length); tail = all.slice(-500); c.enqueue(x); } }), { said: () => new TextDecoder().decode(tail) }); }
/** One file, written as it arrives. All of it or none: half an export would look like all of it. */
async function exported(w: World, a: Actor): Promise<Response> {
  const ask = (n: (typeof PARTS)[number][0], cursor?: string) => within(sendRaw(w, n, asSystem(a), { params: {}, query: { cursor }, body: undefined }), 60e3).catch(() => null);
  const got = await Promise.all(PARTS.map(async ([n, name]) => {
    const r = await ask(n);
    if (!r?.ok || !r.body) { await r?.body?.cancel().catch(() => {}); return { name, body: null }; }
    return { name, body: r.body };
  }));
  const short = got.find((g) => !g.body);
  if (short) { for (const g of got) g.body?.cancel().catch(() => {}); throw new Refused('source_down', `Couldn’t gather ${WORDS[short.name]} just now, so no file was made. Try again in a few minutes.`); }
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), enc = new TextEncoder(), at = new Date().toISOString();
  w.wait((async () => {
    const put = async (s: string) => { const o = writable.getWriter(); await o.write(enc.encode(s)); o.releaseLock(); };
    try {
      await put(`{"inflite":2,"made":${JSON.stringify(at)}`);
      for (const g of got) {
        await put(`,"${g.name}":`); if (g.name !== 'mail') { await g.body!.pipeTo(writable, { preventClose: true }); continue; }
        // (a large mailbox comes in parts, each saying at its end where the next begins)
        await put('['); for (let body = g.body!, n = 0; ; n++) {
          const end = ending(); await body.pipeThrough(end).pipeTo(writable, { preventClose: true }); const next = /"next":"([\w-]{1,400})"\}\s*$/.exec(end.said())?.[1]; if (!next) break;
          const r = n < 1000 ? await ask('mail.export', next) : null; if (!r?.ok || !r.body) { await r?.body?.cancel().catch(() => {}); throw new Refused('source_down'); } body = r.body; await put(',');
        }
        await put(']');
      }
      await put('}\n'); await writable.close();
    } catch (e) { await writable.abort(e).catch(() => {}); for (const g of got) if (!g.body!.locked) g.body!.cancel().catch(() => {}); }
  })());
  return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="inflite-${at.slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
}
/** The account itself goes last: if a service can't do its part, the person is still signed in and can try again. */
async function removeFrom(w: World, a: Actor) {
  for (const n of ['live.remove', 'mail.remove', 'core.remove'] as const) await send(w, n, asSystem(a), {});
  await endApps(w, a.account);
}

/* ---- what can reach an account ---- */
const held = (c: Conn) => c.kind !== 'inflite' && !['off', 'soon'].includes(c.state);
/** Connections and webhooks live with the live service, but they're ways in, or out, like the rest. */
async function outside(w: World, a: Actor): Promise<Way[]> {
  const [{ connections }, { hooks }] = await Promise.all([send(w, 'connections.list', a), send(w, 'hooks.list', a)]), now = new Date().toISOString();
  return [
    ...connections.filter(held).map((c): Way => ({ id: `connection:${c.id}`, kind: c.signIn === 'key' ? 'key' : 'connection', name: c.name, detail: c.account ?? c.gives, created: c.connected ?? c.lastSync ?? now, used: c.lastSync, here: false })),
    ...hooks.map((h): Way => ({ id: `hook:${h.id}`, kind: 'connection', name: new URL(h.url).hostname, detail: 'Told when something changes', created: h.made ?? h.last ?? now, used: h.last, here: false })),
  ];
}
/** Sources that couldn't be read, for the day to say so. The day itself never waits long for this. */
async function trouble(w: World, a: Actor): Promise<Gone[]> {
  try {
    const r = await within(serviceOf(w.env, 'live').call(callOf(w, 'connections.list', a, {})), 800); if (!r.ok) return [];
    return (r.body as { connections: Conn[] }).connections.filter((c) => c.state === 'signed-out' || c.state === 'failing').map((c) => ({ source: c.id, label: c.name, since: c.lastSync, message: c.state === 'signed-out' ? `${c.name} needs you to sign in again.` : c.note ?? `${c.name} isn’t answering.` }));
  } catch { return []; }
}

/* ---- someone is looking ---- */
const looked = new Map<string, number>();
/** Connections catch up when someone opens InFlite, not on every request they make. */
function looking(w: World, a: Actor) {
  // (nothing of someone's who's leaving is brought up to date)
  if (a.via !== 'session' || a.leaving) return; const now = Date.now(); if (now - (looked.get(a.account) ?? 0) < 60e3) return;
  if (looked.size > 5000) looked.clear(); looked.set(a.account, now);
  w.wait(send(w, 'live.sync', asSystem(a)).catch(() => {}));
}
export const forgetLooked = () => looked.clear();

export const across: Special = {
  'me.get': (w, a) => { looking(w, a); return send(w, 'me.get', a); },
  'day.get': async (w, a, i) => {
    looking(w, a); const [day, more] = await Promise.all([send(w, 'day.get', a, i), trouble(w, a)]), had = new Set((day.missing ?? []).map((m) => m.source));
    return { ...day, missing: [...(day.missing ?? []), ...more.filter((m) => !had.has(m.source))] };
  },
  'invite.make': async (w, a, i) => {
    const { spaceName: _, spaceKind: __, ...b } = i.body; if (!b.space) return send(w, 'invite.make', a, { body: b, key: w.key });
    if (b.space === 'me') throw new Refused('bad_request', 'Your own space is only yours. Choose one you share.', { field: 'space' });
    const s = await runs(w, a, b.space); return send(w, 'invite.make', a, { body: { ...b, spaceName: s.name, spaceKind: s.kind as 'household' | 'group' }, key: w.key });
  },
  'join.finish': async (w, a, i) => {
    const { enter: to, ...r } = await send(w, 'join.finish', a, { body: i.body, key: w.key });
    if (to) await surely(w, 'someone who joined isn’t in their space', () => enter(w, r.me, to));
    return r;
  },
  'invite.accept': async (w, a, i) => {
    const r = await send(w, 'invite.accept', a, { body: i.body, key: w.key });
    if (r.enter) { const to = r.enter; await surely(w, 'someone who accepted an invitation isn’t in its space', () => enter(w, a, to, r.already)); } return r;
  },
  // (someone locked out checks whose account it is before they go on, and its spaces say that best)
  'recover.wait': async (w, a, i) => {
    const r = await send(w, 'recover.wait', a, { params: i.params, body: i.body, key: w.key }); if (!r.whose) return r; const { account, name } = r.whose;
    const spaces = await within(send(w, 'spaces.list', { ...itself(account), name }), 3000).then((x) => x.spaces.filter((s) => s.kind !== 'private').map((s) => s.name), () => undefined); return { ...r, whose: { ...r.whose, ...(spaces ? { spaces } : {}) } };
  },
  'me.change': async (w, a, i) => {
    const r = await send(w, 'me.change', a, { body: i.body, key: w.key });
    // (core keeps a name beside each membership, and takes the one it's asked with)
    if (i.body.name !== undefined && r.name !== a.name) await surely(w, 'a new name isn’t in their spaces yet', () => send(w, 'spaces.list', { ...a, name: r.name })); return r;
  },
  // (the one letter that's waited for, since without it there's nothing they can do next)
  'email.change': async (w, a, i) => {
    const { post: code, ...r } = await send(w, 'email.change', a, { body: i.body, key: w.key });
    if (code) try { await letter(w, code); } catch (e) { const { code: why, message, extra } = e as Refused; throw new Refused(why, why === 'source_down' ? 'InFlite can’t send email yet, so your address can’t be changed.' : message, { ...extra, ...(extra.field ? { field: 'email' } : {}) }); }
    return r;
  },
  // (whoever opens that link needn't be signed in, so only identity knows whose sign-ins it ended)
  'email.undo': async (w, _, i) => {
    const r = await send(w, 'email.undo', null, { body: i.body, key: w.key }), { signedOut } = r as { signedOut?: string };
    if (signedOut) await Promise.all([endStreams(w, itself(signedOut)), surely(w, 'apps’ sign-ins weren’t ended', () => endApps(w, signedOut))]); return r;
  },
  // (they're signed out by now, and aren't kept waiting for long to hear it: the rest goes on)
  'signout': async (w, a) => { const r = await send(w, 'signout', a, { key: w.key }), rest = endStreams(w, a, { access: [a.access] }); w.wait(rest); await Promise.race([rest, new Promise((ok) => setTimeout(ok, 1000))]); return r; },
  'signout.others': async (w, a) => { const r = await send(w, 'signout.others', a, { key: w.key }); await endStreams(w, a, { keep: a.access }); return r; },
  'access.list': async (w, a) => {
    const [r, more] = await Promise.all([send(w, 'access.list', a), outside(w, a).catch(() => null)]);
    return more ? { ...r, access: [...r.access, ...more] } : { ...r, recent: [{ at: new Date().toISOString(), say: 'Your connections couldn’t be checked just now, so they aren’t listed.', where: null }, ...r.recent] };
  },
  'access.end': async (w, a, i) => {
    const [, kind, id] = /^(connection|hook):(.+)$/.exec(i.params.id) ?? [];
    if (kind === 'connection') return send(w, 'connections.end', a, { params: { id: id! }, key: w.key });
    if (kind === 'hook') return send(w, 'hooks.remove', a, { params: { id: id! }, key: w.key });
    const r = await send(w, 'access.end', a, { params: i.params, key: w.key });
    await Promise.all([endStreams(w, a, { access: [i.params.id] }), surely(w, 'an app’s sign-in wasn’t ended', () => endApp(w, a.account, i.params.id))]); return r;
  },
  'access.notme': async (w, a) => {
    const r = await send(w, 'access.notme', a, { key: w.key });
    // (so do the apps let in, the webhooks and the connections, made by whoever it was or not. What a connection brought stays)
    const over = new Set<string>();
    await Promise.all([endStreams(w, a, { keep: a.access }), surely(w, 'apps’ sign-ins weren’t ended', () => endApps(w, a.account)), surely(w, 'connections and webhooks weren’t ended', async () => {
      // (one that can't be ended just now doesn't keep the others)
      const all = await Promise.allSettled((await outside(w, a)).map(async (x) => { const id = x.id.replace(/^\w+:/, ''); await (x.id.startsWith('hook:') ? send(w, 'hooks.remove', a, { params: { id } }) : send(w, 'connections.end', a, { params: { id }, query: { keep: true } })); over.add(x.id); })), bad = all.find((x) => x.status === 'rejected'); if (bad) throw bad.reason;
    })]);
    return { ...r, ended: r.ended + over.size };
  },
  'me.export': (w, a) => exported(w, a),
  'me.delete': async (w, a, i) => {
    const ask = () => send(w, 'me.delete', a, { body: i.body as BodyOf<'me.delete'>, key: w.key });
    if (i.body.now) { await removeFrom(w, a); const r = await ask(); await endStreams(w, a); return r; }
    const r = await ask();
    // (no date: an identity from before there was one has deleted it already, and nothing of theirs may be left behind)
    if (!r.leaves) { await surely(w, 'someone who’s gone wasn’t removed everywhere', () => removeFrom(w, a)); await endStreams(w, a); return r; }
    // (this device's own sign-in goes on, so that they can see what happened, and change their mind)
    await Promise.all([endStreams(w, a, { keep: a.access }), surely(w, 'apps’ sign-ins weren’t ended', () => endApps(w, a.account))]); return r;
  },
  'me.keep': async (w, a) => {
    const r = await send(w, 'me.keep', a, { key: w.key }), { leaving: _, ...back } = a;
    await surely(w, 'what stopped hasn’t started again', () => send(w, 'live.sync', asSystem(back))); return r;
  },
};

/** Once a day: those who asked to leave, and whose time is up, are removed. One that stops halfway is finished the next day, since identity goes last and goes on naming them until then. */
export async function sweep(w: World): Promise<{ removed: number; failed: number }> {
  let removed = 0, failed = 0; const { accounts } = await send(w, 'identity.gone', itself('acc_inflite'));
  for (const id of accounts) try {
    // (their address goes with the rest, so it's asked for first. One that can't be read just now doesn't keep them here)
    const to = await send(w, 'identity.reach', itself(id)).then((x) => x.email, () => null);
    await removeFrom(w, itself(id)); await send(w, 'identity.remove', itself(id)); await endStreams(w, itself(id)); removed++; if (to) post(w, { to, kind: 'left', values: {} });
  } catch (e) { failed++; say('an account wasn’t removed', { code: (e as Refused).code }); troubled(w, 'web', 'leaving', 'Someone whose time was up couldn’t be removed everywhere. It’s tried again tomorrow.'); }
  return { removed, failed };
}
