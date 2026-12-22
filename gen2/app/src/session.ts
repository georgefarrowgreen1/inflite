// Getting in, staying in and getting back in; the account key; and notifications. Only loaded when one of them's wanted.
// What a passkey's PRF gives, the account key and a recovery key are never sent, never logged and never written down here:
// a device keeps the account key locked to a private key that this browser won't give up (see packages/crypto/docs/keys.md).
//
//   join({ invite, name })        → { me, recovery? }    recovery: this device's passkey can't hold the key, so this code is the only way
//                                                         back in. Show it, and don't go on until it's been written down
//   signIn()                      → { me, key }          with a passkey
//   carryOn()                     → { me, key, first }   with the InFlite account this browser is already signed in to
//   askPhone(told)                → { url, number, expires, done, stop }     shows a QR code here; `done` settles once the phone agrees
//   lookQr(id, key) / answerQr()  the phone's side
//   recoverWith(code) / askForHelp(name) / asksForHelp() / helpThem(ask)      getting back in, and letting someone back in
//   `key` says how the account key stands on this device: 'open', 'locked' (openKey() asks for the passkey, openWith() takes a recovery
//   key) or 'none' (setUpKey() makes one, and brings the first generation's Chat key with it)
//   confirm()                     asks for the passkey, to show it's you. data.ts's confirmThen does this for you
//   addPasskey(), newRecovery(), trust(), sealNote(), openSealed(), account(), signOut(), notify()
// Everything here throws CallFailed, whose message can be shown as it is.
import { effect, signal } from '@preact/signals';
import type { AnswerOf, Item } from '@inflite/contract';
import { LockError, askWords, gen1, lockChat, lockNote, lockSecret, newAccountKey, newKeys, newRecoveryKey, oneTimePair, openKeys, openNote, openPasskey, openRecovery, openSecret, openTo, proveOpened, recoveryHint, recoveryProof, wrapPasskey, wrapRecovery, wrapTo, type NewWrap, type Note, type Sealed, type Wrap } from '@inflite/crypto';
import { CallFailed, call, confirmThen, failed, flush, kept, me, newId, signedIn, signedOut, waiting, type Me } from './data.ts';

const no = (message: string, field?: string) => new CallFailed('cannot', message, { field });
/** What went wrong with a lock, said as everything else is. */
const plainly = async <T>(go: Promise<T>): Promise<T> => { try { return await go; } catch (e) { if (e instanceof LockError) throw no(e.message); throw e; } };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';
/** What this device is called in the list of what can get in. */
export function deviceName(ua = navigator.userAgent, touch = navigator.maxTouchPoints): string {
  const on = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux computer' : 'Browser';
  const by = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''; return by ? `${on}, ${by}` : on;
}

/* ---- passkeys ---- */
type Bytes = Uint8Array<ArrayBuffer>;
const un = (s: string): Bytes => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const en = (b: ArrayBuffer | null | undefined) => { if (!b) return undefined; let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
interface Proof { credential: Record<string, unknown>; id: string; /** opens this passkey's copy of the account key; null when this passkey can't do that */ prf: Bytes | null }
interface Listed { id: string; type: 'public-key' }
interface OptionsJson { challenge: string; rpId?: string; rp?: { id: string; name: string }; user?: { id: string; name: string; displayName: string }; allowCredentials?: Listed[]; excludeCredentials?: Listed[]; extensions?: { prf?: { eval?: { first: string } } } }
const listed = (l?: Listed[]) => (l ?? []).map((x) => ({ type: x.type, id: un(x.id) }));
const evaluated = (o: OptionsJson) => { const first = o.extensions?.prf?.eval?.first; return first ? { prf: { eval: { first: un(first) } } } : undefined; };
/** Whether this browser can make and use passkeys at all. */
export const canPasskey = () => 'PublicKeyCredential' in globalThis && !!navigator.credentials;
async function asked(go: () => Promise<Credential | null>, making: boolean, site?: string): Promise<PublicKeyCredential> {
  if (!canPasskey()) throw no('This browser can’t use passkeys. Open InFlite in Safari, Chrome, Edge or Firefox, or sign in with your phone.', 'passkey');
  try { const c = await go(); if (c) return c as PublicKeyCredential; throw no('No passkey was used. Try again.', 'passkey'); }
  catch (e) {
    if (e instanceof CallFailed) throw e; const name = (e as Error).name;
    if (name === 'InvalidStateError' && making) throw no('This device already has a passkey for InFlite. Sign in with that one.', 'passkey');
    // (one made at the first generation's old address works here only in a browser that lets the two be one)
    if (name === 'SecurityError' && site && site !== location.hostname && !location.hostname.endsWith(`.${site}`)) throw no('Your passkey is from InFlite’s old address, and this browser can’t use it here. Sign in to your InFlite account again, then come back.', 'gen1');
    if (name === 'SecurityError') throw no('Passkeys don’t work at this address. Open InFlite at its own address.', 'passkey');
    if (name === 'NotSupportedError' || name === 'ConstraintError') throw no('This device can’t make that kind of passkey. Try your phone.', 'passkey');
    throw no('That was cancelled, or took too long. Try again.', 'passkey');
  }
}
// Written out by hand: toJSON() would put what the passkey's PRF gave into what's sent, and that opens the account key.
const outside = (c: PublicKeyCredential, response: Record<string, unknown>) => ({ id: c.id, rawId: en(c.rawId), type: c.type, authenticatorAttachment: c.authenticatorAttachment ?? undefined, clientExtensionResults: {}, response });
const prfOf = (c: PublicKeyCredential) => { const r = c.getClientExtensionResults().prf, f = r?.results?.first; return { can: r?.enabled === true, got: f ? new Uint8Array(f instanceof ArrayBuffer ? f : (f as Uint8Array).slice()) as Bytes : null }; };
async function use(o: OptionsJson): Promise<Proof> {
  const { extensions: _, ...plain } = o, c = await asked(() => navigator.credentials.get({ publicKey: { ...plain as object, challenge: un(o.challenge), allowCredentials: listed(o.allowCredentials), extensions: evaluated(o) } as PublicKeyCredentialRequestOptions }), false, o.rpId), r = c.response as AuthenticatorAssertionResponse;
  return { id: c.id, prf: prfOf(c).got, credential: outside(c, { clientDataJSON: en(r.clientDataJSON), authenticatorData: en(r.authenticatorData), signature: en(r.signature), userHandle: en(r.userHandle) }) };
}
async function make(o: OptionsJson): Promise<Proof> {
  const { extensions: _, ...plain } = o, c = await asked(() => navigator.credentials.create({ publicKey: { ...plain as object, challenge: un(o.challenge), user: { ...o.user!, id: un(o.user!.id) }, excludeCredentials: listed(o.excludeCredentials), extensions: evaluated(o) } as unknown as PublicKeyCredentialCreationOptions }), true), r = c.response as AuthenticatorAttestationResponse;
  const { can, got } = prfOf(c); let prf = got;
  // (many only give it once the passkey is used: a second ask, answered here and sent nowhere)
  if (!prf && can) prf = (await use({ challenge: en(crypto.getRandomValues(new Uint8Array(32)).buffer)!, rpId: o.rp!.id, allowCredentials: [{ id: c.id, type: 'public-key' }], extensions: o.extensions, ...{ userVerification: 'required' } }).catch(() => null))?.prf ?? null;
  return { id: c.id, prf, credential: outside(c, { clientDataJSON: en(r.clientDataJSON), attestationObject: en(r.attestationObject), transports: r.getTransports?.() ?? [] }) };
}
const options = (o: Record<string, unknown>) => o as unknown as OptionsJson;

/* ---- the account key, on this device ---- */
interface Key { ak: Uint8Array; epoch: number; sealed: Sealed[] }
interface Here { wrap: NewWrap; privateKey: CryptoKey; sealed: Sealed[] }
export type KeyState = 'open' | 'locked' | 'none';
let key: Key | null = null;
/** How the account key stands here; null until it's been looked for. */
export const keyState = signal<KeyState | null>(null);
effect(() => { if (!me.value) { key?.ak.fill(0); key = null; keyState.value = null; } });
/** Kept for as long as someone's signed in here, locked to a private key that can't be taken out of this browser. */
async function keep(k: Key) {
  const { key: pub, privateKey } = await oneTimePair(), wrap = await wrapTo(k.ak, k.epoch, 'device', newId('key'), pub);
  await kept.set('device', { wrap, privateKey, sealed: k.sealed } satisfies Here); key = k; keyState.value = 'open';
}
/** Opens nothing it can't check: the account's own sealed keys have to open with it too. */
const checked = async (ak: Uint8Array, epoch: number, sealed: Sealed[]): Promise<Key> => { await openKeys(ak, sealed); return { ak, epoch, sealed }; };
/** The account key if this device has it open, without asking for anything. */
async function held(): Promise<Key | null> {
  if (key) return key; if (!me.peek()) return null;
  const here = await kept.get<Here>('device'); if (here) try { const k = await checked(await openTo(here.wrap, here.privateKey), here.wrap.epoch, here.sealed); key = k; keyState.value = 'open'; return k; } catch { /* made for a key that's been replaced */ }
  return null;
}
/** Looks for the account key on this device, and says how it stands. */
export async function lookForKey(): Promise<KeyState> { if (await held()) return 'open'; const { epoch } = await call('keys.get'); return keyState.value = epoch ? 'locked' : 'none'; }
async function opened(): Promise<Key> { const k = await held(); if (!k) throw no('Your account key isn’t open on this device yet. Confirm it’s you to open it.', 'key'); return k; }

type Entered = { me: Me; key: KeyState };
async function entered(who: Me, sealed: Sealed[], k: Key | null): Promise<Entered> { await signedIn(who); if (k) await keep(k); else keyState.value = sealed.length ? 'locked' : 'none'; return { me: who, key: keyState.peek()! }; }
async function withPasskey(p: Proof, wraps: Wrap[], sealed: Sealed[]): Promise<Key | null> {
  const w = p.prf && wraps.find((x) => x.kind === 'passkey' && x.for === p.id); if (!w) return null;
  try { return await checked(await openPasskey(w, p.prf!), w.epoch, sealed); } catch (e) { if (e instanceof LockError) return null; throw e; }
}

/* ---- in ---- */
export async function join({ invite, name }: { invite: string; name: string }): Promise<Entered & { recovery?: string }> {
  const start = await call('join.start', { body: { invite, name } }), p = await make(options(start.options)), ak = newAccountKey(), k = await newKeys(ak, 1);
  const code = p.prf ? null : (await newRecoveryKey()).code, wrap = p.prf ? await wrapPasskey(ak, 1, p.id, p.prf) : await wrapRecovery(ak, 1, code!);
  const { me: who } = await call('join.finish', { body: { ceremony: start.ceremony, credential: p.credential, wraps: [wrap], keys: k.keys, sealed: k.sealed, zone: zone(), device: deviceName() } });
  return { ...await entered(who, k.sealed, { ak, epoch: 1, sealed: k.sealed }), ...(code ? { recovery: code } : {}) };
}
export async function signIn(): Promise<Entered> {
  const start = await call('signin.start', { body: { purpose: 'signin' } }), p = await use(options(start.options));
  const r = await call('signin.finish', { body: { ceremony: start.ceremony, credential: p.credential, device: deviceName() } });
  const e = await entered(r.me, r.sealed, await withPasskey(p, r.wraps, r.sealed)); remember(p);
  // (a passkey from the first generation: the one tap is enough to set the account key up too)
  return e.key === 'none' && p.prf ? { ...e, key: (await setUpKey().catch(() => null)) ? 'open' : 'none' } : e;
}
export async function carryOn(): Promise<Entered & { first: boolean }> {
  const r = await call('signin.gen1', { body: { device: deviceName(), zone: zone() } }); return { ...await entered(r.me, r.sealed, null), first: r.first };
}
/** The last passkey used here, for the moment it takes to set up a key with it. */
let last: Proof | null = null, forgetting: ReturnType<typeof setTimeout> | undefined;
const remember = (p: Proof) => { last = p; clearTimeout(forgetting); forgetting = setTimeout(() => { last?.prf?.fill(0); last = null; }, 5 * 60e3); };
let confirming: Promise<void> | null = null;
/** Asks for a passkey, and opens the account key with it if it's locked here. Two askers share one ask. */
export function confirm(): Promise<void> {
  return confirming ??= (async () => {
    const start = await call('signin.start', { body: { purpose: 'confirm' } }), p = await use(options(start.options));
    const r = await call('signin.finish', { body: { ceremony: start.ceremony, credential: p.credential, device: deviceName() } }); remember(p);
    if (!await held()) { const k = await withPasskey(p, r.wraps, r.sealed); if (k) await keep(k); else keyState.value = r.sealed.length ? 'locked' : 'none'; } await signedIn(r.me);
  })().finally(() => { confirming = null; });
}
/** Opens the account key here with a passkey. False: that passkey can't, so it takes the recovery key. */
export async function openKey(): Promise<boolean> { if (await held()) return true; await confirm(); return !!await held(); }
/** Opens the account key here with the recovery key, when no passkey can. */
export async function openWith(code: string): Promise<void> {
  await plainly((async () => {
    const hint = await recoveryHint(code), { wraps, sealed } = await call('keys.get'), w = wraps.find((x) => x.kind === 'recovery'); if (!w || w.for !== hint) throw no('That isn’t the recovery key in use. A newer one may have been made.', 'code');
    await keep(await checked(await openRecovery(w, code), w.epoch, sealed));
  })());
}

/** Makes the account key for an account that has none. The first generation's Chat key comes with it when it can be opened:
 *  `chat` is 'locked' when that takes the old password (bringChat), and 'none' when there wasn't one. */
export async function setUpKey(password?: string): Promise<{ chat: 'brought' | 'locked' | 'none'; recovery?: string }> {
  return plainly(confirmThen(async () => {
    const had = await call('keys.get'); if (had.epoch) { if (!await openKey()) throw no('Your account key was set up on another device. Open it with your recovery key.', 'key'); return { chat: 'none' as const }; }
    const p = last ?? (await confirm(), last!), old = had.old ?? (await call('keys.get')).old, jwk = await oldChat(old, p, password), ak = newAccountKey(), k = await newKeys(ak, 1, jwk ?? undefined);
    const code = p.prf ? null : (await newRecoveryKey()).code, wrap = p.prf ? await wrapPasskey(ak, 1, p.id, p.prf) : await wrapRecovery(ak, 1, code!);
    await call('keys.start', { body: { keys: k.keys, wraps: [wrap], sealed: k.sealed } }); await keep({ ak, epoch: 1, sealed: k.sealed });
    return { chat: jwk ? 'brought' as const : old && (old.vault || old.passkeys.some((x) => x.vault)) ? 'locked' as const : 'none' as const, ...(code ? { recovery: code } : {}) };
  }));
}
async function oldChat(old: AnswerOf<'keys.get'>['old'], p: Proof | null, password?: string) {
  const mine = p?.prf && old?.passkeys.find((x) => x.id === p.id)?.vault;
  if (mine) try { return await gen1.openVault({ vault: mine, prf: p.prf! }); } catch (e) { if (!(e instanceof LockError)) throw e; }
  if (!password || !old?.vault || !old.salt) return null;
  try { return await gen1.openVault({ vault: old.vault, salt: old.salt, password }); } catch (e) { throw e instanceof LockError && e.code === 'wrong_key' ? no('That isn’t the password. It’s the one you had for InFlite before.', 'password') : e; }
}
/** Old conversations, brought across later with the first generation's password. */
export async function bringChat(password: string): Promise<void> {
  await plainly(confirmThen(async () => {
    const k = await opened(); let { old } = await call('keys.get'); if (!old) { await confirm(); old = (await call('keys.get')).old; } if (!old?.vault) throw no('There aren’t any older conversations to bring.');
    const { sealed, pub } = await lockChat(k.ak, k.epoch, (await oldChat(old, null, password))!); const { name: _, ...rest } = sealed;
    await call('keys.seal', { params: { name: 'chat' }, body: { ...rest, pub } }); await keep({ ...k, sealed: [...k.sealed.filter((s) => s.name !== 'chat'), sealed] });
  }));
}

/* ---- with a phone ---- */
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const RAN_OUT = 'That ran out. Start again.', STOPPED = 'Stopped.';
/** Asks again and again until it has settled. A dropped connection isn't an answer. */
async function until<T extends { state: string }>(ask: () => Promise<T>, waiting: string[], told: (state: T['state']) => void, stop: AbortSignal): Promise<T> {
  let was = ''; for (;;) {
    if (stop.aborted) throw no(STOPPED); let r: T | null = null; try { r = await ask(); } catch (e) { const f = failed(e); if (!['offline', 'busy', 'slow_down'].includes(f.code)) throw e; await pause((f.retry ?? 3) * 1000, stop); continue; }
    if (r.state !== was) told(was = r.state); if (!waiting.includes(r.state)) return r; await pause(2000, stop);
  }
}
/** Sign in here with a device that's already in. Show `url` as a QR code, and `number`, which is picked out on the phone. */
export async function askPhone(told: (state: string) => void = () => {}): Promise<{ url: string; number: string; expires: string; done: Promise<Entered>; stop(): void }> {
  const pair = await oneTimePair(), q = await call('signin.qr.start', { body: { device: deviceName(), key: pair.key } }), stop = new AbortController();
  const done = plainly((async () => {
    const r = await until(() => call('signin.qr.wait', { params: { id: q.id }, body: { secret: q.secret } }), ['waiting', 'seen'], told, stop.signal);
    if (r.state !== 'approved' || !r.me) throw no(r.state === 'refused' ? 'The phone said no. Start again if that wasn’t meant.' : RAN_OUT);
    const w = r.wrap, sealed = r.sealed ?? []; let k: Key | null = null; if (w && w.kind === 'device' && w.for === q.id) try { k = await checked(await openTo(w, pair.privateKey), w.epoch, sealed); } catch (e) { if (!(e instanceof LockError)) throw e; }
    return entered(r.me, sealed, k);
  })()); done.catch(() => {});
  return { url: q.url, number: q.number, expires: q.expires, done, stop: () => stop.abort() };
}
/** On the phone: what's asking. `key` is the part of the address after the #, which no server has seen. */
export async function lookQr(id: string, key: string) {
  const r = await call('signin.qr.look', { params: { id } }); if (!key || r.key !== key) throw no('That code doesn’t match the device that’s asking, so don’t let it in. Start again on that device.', 'key'); return r;
}
/** On the phone: the number that's on the other screen, or null to say no. */
export async function answerQr(id: string, key: string, number: string | null): Promise<void> {
  if (number === null) { await confirmThen(() => call('signin.qr.answer', { params: { id }, body: { yes: false } })); return; }
  await plainly(confirmThen(async () => { await lookQr(id, key); const k = await held(); return call('signin.qr.answer', { params: { id }, body: { yes: true, number, wrap: k ? await wrapTo(k.ak, k.epoch, 'device', id, key) : undefined } }); }));
}

/* ---- back in ---- */
async function backIn(id: string, secret: string, k: Key): Promise<Entered> {
  const { sign } = await openKeys(k.ak, k.sealed), start = await call('recover.passkey', { params: { id }, body: { secret, proof: await proveOpened(sign, id) } }), p = await make(options(start.options));
  if (!p.prf) throw no('That passkey can’t hold your account key. Do this on a phone or computer whose passkeys can, such as one with a fingerprint or face.', 'passkey');
  const { me: who } = await call('recover.finish', { params: { id }, body: { secret, ceremony: start.ceremony, credential: p.credential, wrap: await wrapPasskey(k.ak, k.epoch, p.id, p.prf), device: deviceName() } });
  return entered(who, k.sealed, k);
}
export const recoverWith = (code: string): Promise<Entered> => plainly((async () => {
  const [account, proof] = await Promise.all([recoveryHint(code), recoveryProof(code)]), r = await call('recover.start', { body: { account, by: 'recovery', proof } }); if (!r.wrap) throw no(RAN_OUT);
  return backIn(r.id, r.secret, await checked(await openRecovery(r.wrap, code), r.wrap.epoch, r.sealed ?? []));
})());
/** Asks the people `name` trusts. `words` are to be read to one of them, on the phone or in person: they're worked out here. */
export async function askForHelp(name: string, told: (state: string) => void = () => {}): Promise<{ words: string; expires: string; done: Promise<Entered>; /** once they've helped and only the passkey went wrong: another go at that */ again(): Promise<Entered>; stop(): void }> {
  const pair = await oneTimePair(), r = await call('recover.start', { body: { account: name, by: 'trusted', key: pair.key } }), words = await askWords(r.id, pair.key), stop = new AbortController(); let ready: Key | null = null;
  const again = () => plainly((async () => { if (!ready) throw no(RAN_OUT); return backIn(r.id, r.secret, ready); })());
  const done = plainly((async () => {
    const a = await until(() => call('recover.wait', { params: { id: r.id }, body: { secret: r.secret } }), ['waiting'], told, stop.signal);
    if (a.state !== 'ready' || !a.wrap || a.wrap.for !== r.id) throw no(a.state === 'refused' ? 'They said no. Call them, then start again.' : RAN_OUT);
    ready = await checked(await openTo(a.wrap, pair.privateKey), a.wrap.epoch, a.sealed ?? []); return again();
  })()); done.catch(() => {});
  return { words, expires: r.expires, done, again, stop: () => stop.abort() };
}
export type AskedForHelp = AnswerOf<'recover.asks'>['asks'][number];
/** People asking this person to let them back in, with the two words each should have, worked out on this device. */
export async function asksForHelp(): Promise<(AskedForHelp & { words: string })[]> { const { asks } = await call('recover.asks'); return Promise.all(asks.map(async (a) => ({ ...a, words: await askWords(a.id, a.key) }))); }
/** Lets them back in, once they've been called and have read out the two words; or doesn't. Their key passes through and isn't kept. */
export async function helpThem(ask: AskedForHelp, yes: boolean): Promise<void> {
  if (!yes) { await confirmThen(() => call('recover.help', { params: { id: ask.id }, body: { yes: false } })); return; }
  await plainly(confirmThen(async () => {
    const k = await opened(), mine = await openKeys(k.ak, k.sealed), theirs = await openTo(ask.wrap, mine.box.privateKey);
    try { return await call('recover.help', { params: { id: ask.id }, body: { yes: true, code: await askWords(ask.id, ask.key), wrap: await wrapTo(theirs, ask.wrap.epoch, 'device', ask.id, ask.key) } }); } finally { theirs.fill(0); }
  }));
}

/* ---- more ways in ---- */
/** Another passkey, or one in place of `replaces`. Each holds its own copy of the account key. `opens`: whether this one can. */
export async function addPasskey(replaces?: string): Promise<{ id: string; opens: boolean }> {
  return plainly((async () => {
    const start = await confirmThen(() => call('passkey.start')), p = await make(options(start.options)), k = await held(); if (!k) remember(p); // (so that one tap is enough to set the account key up as well)
    const wrap = k && p.prf ? await wrapPasskey(k.ak, k.epoch, p.id, p.prf) : undefined, { id } = await call('passkey.finish', { body: { ceremony: start.ceremony, credential: p.credential, wrap, replaces } }); return { id, opens: !!wrap };
  })());
}
/** A new recovery key. Show `code` once; the old one still works until `save()`, after it's been written down. */
export async function newRecovery(): Promise<{ code: string; save(): Promise<void> }> {
  const k = await opened(), { code } = await newRecoveryKey();
  return { code, save: async () => { const wrap = await wrapRecovery(k.ak, k.epoch, code); await confirmThen(() => call('keys.wrap', { params: { id: wrap.id }, body: wrap })); } };
}
/** Someone who can let this person back in. `known` is their key as Chat already has it, when it does: a changed one is refused. */
export async function trust(account: string, known?: string): Promise<void> {
  const k = await opened(), them = await call('keys.of', { params: { account } });
  if (known && known !== them.keys.box) throw no(`${them.name}’s key isn’t the one you’ve been talking to. Check with them before you do this.`, 'key');
  await plainly(confirmThen(async () => { const wrap = await wrapTo(k.ak, k.epoch, 'trusted', account, them.keys.box); return call('keys.wrap', { params: { id: wrap.id }, body: wrap }); }));
}

/* ---- what the account key is for ---- */
/** The account's own key pairs, and the Chat key as the first generation's client takes it. Never store these. */
export const account = () => plainly((async () => { const k = await opened(); return { epoch: k.epoch, ...await openKeys(k.ak, k.sealed) }; })());
/** 32 bytes that only this person's devices have, for what Ask remembers. Made the first time it's wanted. */
export async function askKey(): Promise<Uint8Array> {
  return plainly((async () => {
    const k = await opened(), find = async (all: Sealed[]) => { const s = all.find((x) => x.name === 'ask'); return s && openSecret(k.ak, s); };
    const had = await find(k.sealed); if (had) return had; const { sealed } = await call('keys.get'), there = await find(sealed); if (there) { await keep({ ...k, sealed }); return there; }
    const fresh = crypto.getRandomValues(new Uint8Array(32)), mine = await lockSecret(k.ak, k.epoch, 'ask', fresh), { name: _, ...body } = mine;
    try { await call('keys.seal', { params: { name: 'ask' }, body }); } catch (e) { if (failed(e).code !== 'confirm' && failed(e).code !== 'changed_elsewhere') throw e; const now = (await call('keys.get')).sealed, theirs = await find(now); if (!theirs) throw e; await keep({ ...k, sealed: now }); return theirs; }
    await keep({ ...k, sealed: [...k.sealed, mine] }); return fresh;
  })());
}
/** A note only this person's devices can read: what goes in `data.sealed`. Its title on the item should be left empty. */
export async function sealNote(note: Note): Promise<string> { const k = await opened(); return plainly(lockNote(k.ak, k.epoch, note)); }
export async function openSealed(item: Item): Promise<Note> { const s = item.type === 'document' ? item.data.sealed : undefined; if (!s) throw no('There’s nothing sealed here.'); const k = await opened(); return plainly(openNote(k.ak, s, item.id)); }

/* ---- out ---- */
/** Signs this device out and empties it. When changes haven't been sent it gives how many and does nothing, unless `anyway`. */
export async function signOut(anyway = false): Promise<number> {
  if (waiting.peek()) { await Promise.race([flush(), pause(5000)]); if (waiting.peek() && !anyway) return waiting.peek(); }
  await stopNotifying().catch(() => {}); await call('signout'); last = null; await signedOut(); return 0;
}

/* ---- notifications ---- */
export type Notifying = 'on' | 'off' | /** turned down before: only the browser's own settings can change it */ 'blocked' | /** an iPhone or iPad: InFlite has to be on the Home Screen first */ 'install' | 'cannot';
const worker = async () => { const r = await navigator.serviceWorker?.getRegistration(); return r?.active ? r : null; };
export async function notifying(): Promise<Notifying> {
  if (!('Notification' in globalThis) || !('PushManager' in globalThis)) return /iPhone|iPad/.test(deviceName()) && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'cannot';
  if (Notification.permission === 'denied') return 'blocked'; return Notification.permission === 'granted' && await (await worker())?.pushManager.getSubscription() ? 'on' : 'off';
}
/** Asks the browser, then InFlite. Call it from a tap: a browser won't ask otherwise. */
export async function notify(): Promise<Notifying> {
  const now = await notifying(); if (now === 'install' || now === 'cannot' || now === 'blocked') return now;
  if (await Notification.requestPermission() !== 'granted') return notifying();
  const { key: pub } = await call('push.key'), r = await worker(); if (!pub || !r) throw no('Notifications can’t be turned on just now. Try again in a minute.');
  // (one made for an older key is no use, and stands in the way of a new one)
  const had = await r.pushManager.getSubscription(); if (had && en(had.options.applicationServerKey) !== pub) await had.unsubscribe();
  const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: un(pub) }).catch(() => { throw no('This browser wouldn’t turn notifications on. Check its settings.'); });
  await call('push.on', { body: { endpoint: s.endpoint, keys: { p256dh: en(s.getKey('p256dh'))!, auth: en(s.getKey('auth'))! }, device: deviceName() } }); return 'on';
}
export async function stopNotifying(): Promise<void> {
  const s = await (await worker())?.pushManager.getSubscription(); if (!s) return; await call('push.off', { body: { endpoint: s.endpoint } }); await s.unsubscribe();
}
