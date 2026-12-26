// The status page has to know InFlite's owner when nothing here answers, so it's told beforehand: the public halves of their own
// passkeys, and nothing else of theirs. It's told again when they change, when the owner opens InFlite, and once a day.
import type { Actor } from '@inflite/contract';
import { faultOf } from '@inflite/server';
import { itself, say, send } from './calls.ts';
import type { Env, Input, Special, World } from './env.ts';

/** Nobody waits for it. A passkey that's been taken off shouldn't go on working there, so it's tried three times, and asked again once it's told:
 *  two at once could have left it with the older answer. */
export async function handOver(w: World): Promise<void> {
  if (!w.env.STATUS) return;
  let told: string | undefined;
  for (let i = 0; ; i++) try { for (;;) {
    const body = await send(w, 'identity.owners', itself('acc_inflite')), now = body.keys.map((k) => k.id).join(' '); if (now === told) return;
    await send(w, 'status.owners', itself('acc_inflite'), { body }); told = now;
  } } catch (e) { if (i === 2) return say('the status page wasn’t told who the owner is', { request: w.request, ...faultOf(e) }); await new Promise((r) => setTimeout(r, 500 * 6 ** i)); }
}
/** Signed out of InFlite, they're signed out there too. Tried as often. */
async function outThere(w: World): Promise<void> {
  if (!w.env.STATUS) return;
  for (let i = 0; ; i++) try { await send(w, 'status.out', itself('acc_inflite')); return; }
  catch (e) { if (i === 2) return say('the status page’s sign-ins weren’t ended', { request: w.request, ...faultOf(e) }); await new Promise((r) => setTimeout(r, 500 * 6 ** i)); }
}
/** What ends a sign-in, here or on another device. */
const OUT = ['signout', 'signout.others', 'access.end', 'access.notme', 'email.undo', 'recover.finish'] as const;
/** What can add or take off a passkey, a link that puts an address back and takes off those made since, a new one that came with signing in too, the owner's page, and opening InFlite, which is what the status page asks for when it doesn't know them. */
const AFTER = ['passkey.finish', 'passkey.remove', 'access.end', 'access.notme', 'email.undo', 'recover.finish', 'signin.finish', 'owner.look', 'me.get'] as const;
const has = (all: readonly string[], n: string) => all.includes(n);
const opened = new WeakMap<Env, number>();
/** (once an hour is plenty: nothing has changed) */
const opens = (w: World, a: Actor | null) => { const now = Date.now(); if (a?.via !== 'session' || now - (opened.get(w.env) ?? 0) < 3600e3) return false; opened.set(w.env, now); return true; };
/** The front door's own routes, with the status page told after these when it's the owner who did them. */
export function handing(all: Special): Special {
  type Way = (w: World, a: Parameters<typeof send>[2], i: Input) => Promise<unknown>; const out = { ...all } as Record<string, Way | undefined>;
  for (const n of new Set([...AFTER, ...OUT])) { const own = out[n]; out[n] = async (w, a, i) => {
    const r = await (own ? own(w, a, i) : send(w, n, a, { ...i, key: w.key } as Parameters<typeof send>[3])); /* (whoever follows that link needn't be signed in, and whose it was isn't said here) */ const whose = n === 'email.undo' ? !!(r as { signedOut?: string }).signedOut : ((r as { me?: { role: string } }).me ?? a)?.role === 'owner';
    // (what's connected is ended in the same way, and that's no sign-in)
    if (whose && has(OUT, n) && !/^(connection|hook):/.test((i.params as { id?: string } | undefined)?.id ?? '')) w.wait(outThere(w));
    if (whose && has(AFTER, n) && (n !== 'me.get' || opens(w, a))) w.wait(handOver(w)); return r;
  }; }
  return out as Special;
}
