// Getting in, staying in and getting back in; and the account key. Only loaded when one of them's wanted.
// What a passkey's PRF gives, the account key and a recovery key are never sent, never logged and never written down here:
// a device keeps the account key locked to a private key that this browser won't give up (see packages/crypto/docs/keys.md).
//
//   join({ invite, name })        → { me, recovery? }    recovery: this device's passkey can't hold the key, so this code is the only way
//                                                         back in. Show it, and don't go on until it's been written down
//   signIn(told)                  → { me, key }          with a passkey. `told` hears as soon as they're in
//   carryOn(as?)                  → { me, key, first }   with the InFlite account this browser is already signed in to. `as`: only if it's this person's
//   askPhone(told)                → { url, expires, type, done, stop }       shows a QR code here; once the phone agrees, `type` the code it shows
//   lookQr(id, key) / answerQr()  the phone's side
//   recoverWith(code)             back in with the recovery key
//   askForHelp(name) / askedBefore() / stillAsking()    asks the people `name` trusts; it's kept here, so it can be gone on with after this page is closed
//   answerThem(account) → helpThem(account, words) / turnAway(ask)      the other side: they're on the phone, and these are the words they said
//   `key` says how the account key stands on this device: 'open', 'locked' (openKey() asks for the passkey, openWith() takes a recovery
//   key) or 'none' (setUpKey() makes one, and brings the first generation's Chat key with it)
//   confirm()                     asks for the passkey, to show it's you. data.ts's confirmThen does this for you. When this browser can't use
//                                 theirs it opens ./parts/older.tsx and waits for that, whose own ways are carryOn(as), showMe() and showWith(code)
//   keyOf(account) / trust(account, box)   someone who can let this person back in, once it's sure the key's theirs; myWords() is what they compare
//   newKey(others)                replaces the account key; renewing follows the notes being sealed again
//   startAgain()                  back in with nothing that opens the key: a new one, and the earlier's put aside. It may have to wait a day
//   earlierKey() → openEarlier(code?) → joinEarlier() / overEarlier()   the one that was put aside: it was me, or it wasn't
//   addPasskey(), newRecovery(), sealNote(), openSealed(), account(), signOut(), leave()
//   notifying(), notify(), stopNotifying()   this device's notifications: ./notices.ts, which can be loaded without all of this
// Everything here throws CallFailed, whose message can be shown as it is.
import { effect, signal, type Signal } from '@preact/signals';
import type { AnswerOf, Item } from '@inflite/contract';
import { LockError, PRF_SALT, askCommit, askWords, gen1, keptTo, keyWords, lockChat, lockNote, lockSecond, secondText, lockSecret, mineOf, newAccountKey, newKeys, newPart, newRecoveryKey, newSeed, noteEpoch, oneTimePair, openKeys, openPasskey, openRecovery, openSecret, openTo, openWas, proveOpened, recoveryHint, recoveryProof, secondOf, wrapPasskey, wrapRecovery, wrapTo, type Note, type Sealed, type Seed, type Wrap } from '@inflite/crypto';
import { CallFailed, call, confirmThen, failed, flush, half, items, kept, load, lock, me, newId, online, refresh, signedIn, signedOut, unsent, waiting, type Me } from './data.ts';
import { home } from './chat/home.ts';
import { deviceName, en, un, type Bytes } from './parts/browser.ts';
import { lostOf, type Lost } from './parts/half.ts';
import { setUnwritten } from './parts/unwritten.ts';
import { holding } from './parts/hold.ts';
import { dropCopy, earlierCopy, joined, letGo as letEarlierGo, openCopy, putBy, tidy, type Here } from './parts/earlier.ts';
import { inApp } from './parts/in-app.ts';
import { forgetRides, hasDb, ridesHere, unsaved } from './parts/ride/db.ts';
import { loadWaits } from './parts/waits.ts';
import { openWithKey, renewNotes, renewal, type Key } from './parts/renew.ts';
import { stillYou } from './parts/still-you.ts';
import { forgotten, letGoHere, stayOn } from './notices.ts';
import { askOlder, older, type OlderAsk } from './older.ts';
export { keepNotified, notify, notifying, stopNotifying, type Notifying } from './notices.ts';

const no = (message: string, field?: string) => new CallFailed('cannot', message, { field });
/** What went wrong with a lock, said as everything else is. */
const plainly = async <T>(go: Promise<T>): Promise<T> => { try { return await go; } catch (e) { if (e instanceof LockError) throw no(e.message); throw e; } };
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London';

/* ---- passkeys ---- */
interface Proof { credential: Record<string, unknown>; id: string; /** opens this passkey's copy of the account key; null when this passkey can't do that */ prf: Bytes | null }
interface Listed { id: string; type: 'public-key' }
interface OptionsJson { challenge: string; rpId?: string; rp?: { id: string; name: string }; user?: { id: string; name: string; displayName: string }; allowCredentials?: Listed[]; excludeCredentials?: Listed[]; extensions?: { prf?: { eval?: { first: string } } } }
const listed = (l?: Listed[]) => (l ?? []).map((x) => ({ type: x.type, id: un(x.id) }));
const evaluated = (o: OptionsJson) => { const first = o.extensions?.prf?.eval?.first; return first ? { prf: { eval: { first: un(first) } } } : undefined; };
/** Whether this browser can make and use passkeys at all. */
export const canPasskey = () => 'PublicKeyCredential' in globalThis && !!navigator.credentials;
/** One more press, for a phone or a browser that only asks for a passkey while something's being pressed: `go` is done in that same moment.
 *  It goes with whoever it was asked of, and before what it's for has run out: the browser has two minutes after it, and the server five in all. */
function askPress<T>(go: () => Promise<T>, making: boolean): Promise<T> {
  return new Promise<T>((ok, no) => {
    // (the other sheet may be what asked: it stays under this one, as it was)
    const was = older.peek(), who = me.peek()?.account, end = () => { if (older.peek() !== ask) return false; older.value = was; clearTimeout(late); stop(); return true; };
    const ask: OlderAsk = { why: 'press', making, over: was, done() { if (older.peek() !== ask) return; const p = go(); end(); p.then(ok, no); }, no() { if (end()) no(new Error('Not now')); } }, late = setTimeout(() => ask.no(), 170e3); older.value = ask;
    const stop = effect(() => { if (me.value?.account !== who) queueMicrotask(() => ask.no()); });
  });
}
/** Safari and the iPhone app only ask for a passkey while something's being pressed, and once for nothing on each page. After that it's refused at once, with nothing shown,
 *  and in the words of a sheet that was cancelled: nobody's as quick as this. */
const strict = () => inApp() || 'GestureEvent' in globalThis, AT_ONCE = 600;
/** `again`: what's done when it's refused at once. `ask` asks for one more press, and carries on; `say` leaves that to the page it was pressed on. */
async function asked(go: () => Promise<Credential | null>, making: boolean, site?: string, again: 'ask' | 'say' | 'no' = 'ask'): Promise<PublicKeyCredential> {
  if (!canPasskey()) throw no('This browser can’t use passkeys. Open InFlite in Safari, Chrome, Edge or Firefox, or sign in with your phone.', 'passkey');
  // (nothing may be waited for before this: what's pressed only counts until then)
  const from = performance.now();
  try { const c = await go(); if (c) return c as PublicKeyCredential; throw no('No passkey was used. Try again.', 'passkey'); }
  catch (e) {
    if (again !== 'no' && strict() && (e as Error).name === 'NotAllowedError' && performance.now() - from < AT_ONCE) {
      if (again === 'say') throw no(ONCE_MORE, 'press'); let pressed = false;
      return askPress(() => { pressed = true; return asked(go, making, site, 'no'); }, making).catch((x: unknown) => { if (pressed) throw x; const e = no(CANCELLED, 'passkey'); notNow.add(e); throw e; });
    }
    if (e instanceof CallFailed) throw e; const name = (e as Error).name;
    if (name === 'InvalidStateError' && making) throw no('This device already has a passkey for InFlite. Sign in with that one.', 'passkey');
    // (one made at the first generation's old address works here only in a browser that lets the two be one)
    if (name === 'SecurityError' && site && site !== location.hostname && !location.hostname.endsWith(`.${site}`)) throw no('Your passkey is from InFlite’s old address, and this browser can’t use it here.', 'gen1');
    if (name === 'SecurityError') throw no('Passkeys don’t work at this address. Open InFlite at its own address.', 'passkey');
    if (name === 'NotSupportedError' || name === 'ConstraintError') throw no('This device can’t make that kind of passkey. Try your phone.', 'passkey');
    throw no(CANCELLED, 'passkey');
  }
}
/** Those who said "Not now" aren't asked again for the same thing. */
const notNow = new WeakSet<object>();
const CANCELLED = 'That was cancelled, or took too long. Try again.', ONCE_MORE = 'Your passkey is ready now. Press that once more.';
// Written out by hand: toJSON() would put what the passkey's PRF gave into what's sent, and that opens the account key.
const outside = (c: PublicKeyCredential, response: Record<string, unknown>) => ({ id: c.id, rawId: en(c.rawId), type: c.type, authenticatorAttachment: c.authenticatorAttachment ?? undefined, clientExtensionResults: {}, response });
const prfOf = (c: PublicKeyCredential) => { const r = c.getClientExtensionResults().prf, f = r?.results?.first; return { can: r?.enabled === true, got: f ? new Uint8Array(f instanceof ArrayBuffer ? f : (f as Uint8Array).slice()) as Bytes : null }; };
async function use(o: OptionsJson, again?: 'say' | 'no'): Promise<Proof> {
  const { extensions: _, ...plain } = o, c = await asked(() => navigator.credentials.get({ publicKey: { ...plain as object, challenge: un(o.challenge), allowCredentials: listed(o.allowCredentials), extensions: evaluated(o) } as PublicKeyCredentialRequestOptions }), false, o.rpId, again), r = c.response as AuthenticatorAssertionResponse;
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
/** What asking for a passkey takes, got before it's pressed, so that nothing's waited for once it is. It's good for five minutes, two of which are the browser's, and until it's been used: one that was cancelled does again. */
type Start = AnswerOf<'signin.start'>; let readied: { start: Start; at: number } | null = null, readying: Promise<void> | null = null; const LASTS = 3 * 60e3;
export function readySignIn(): Promise<void> {
  if (!strict() || !canPasskey() || readied && Date.now() - readied.at < LASTS - 30e3) return Promise.resolve();
  return readying ??= (async () => { const at = Date.now(), start = await call('signin.start', { body: { purpose: 'signin' } }); readied = { start, at }; })().catch(() => { /* (it's asked for as it's pressed, then) */ }).finally(() => { readying = null; });
}
const isReady = (): boolean => !!readied && Date.now() - readied.at < LASTS;

/* ---- the account key, on this device ---- */
export type KeyState = 'open' | 'locked' | 'none';
/** `then`: an earlier one, once it's been opened here. */
let key: Key | null = null, then: Key | null = null, waits = false;
let begun: { k: Key; box: string; code: string | null } | null = null;
/** How the account key stands here; null until it's been looked for. */
export const keyState = signal<KeyState | null>(null);
/** Another device has put a new one in this one's place: nothing more is sealed with it. */
const replaced = (epoch: number) => (me.peek()?.epoch ?? 0) > epoch;
const forgetKey = () => { key?.ak.fill(0); key = null; }, forgetThen = () => { then?.ak.fill(0); then = null; };
/** Goes up as they go. A key that was asked for before then isn't for whoever's here now: `keep` is told which it was. */
let stay = 0;
/** The last passkey used here, for the moment it takes to set up a key with it: it goes with whoever used it. */
let last: Proof | null = null, forgetting: ReturnType<typeof setTimeout> | undefined; const forgetProof = () => { clearTimeout(forgetting); last?.prf?.fill(0); last = null; };
effect(() => { if (!me.value) { stay++; forgetProof(); forgetKey(); forgetThen(); begun = null; waits = false; keyState.value = null; } else if (key && replaced(key.epoch)) { forgetKey(); void held().then((k) => { if (!k && me.peek()) keyState.value = 'locked'; }); } });
// (its own copy of an earlier key is put by for as long as there's one to bring back. Once there isn't, another device may have brought it back: what it opens is in the present key's own)
effect(() => {
  const who = me.value; if (!who) return; const had = waits; waits = !!who.has.earlier; void tidy(kept, who).catch(() => {});
  if (had && !waits) { forgetThen(); if (key && !replaced(key.epoch)) void fresher(key, true).catch(() => {}); }
});
const copyOf = async (k: Key): Promise<Here> => { const { key: pub, privateKey } = await oneTimePair(); return { wrap: await wrapTo(k.ak, k.epoch, 'device', newId('key'), pub), privateKey, sealed: k.sealed }; };
/** The second key (packages/crypto/docs/keys.md, “The second lock”), put beside an account key that was there before there was one, by whichever of their devices opens it first. */
const kemOf = (all: Sealed[]) => all.find((s) => s.name === 'kem'), adding = new WeakMap<Uint8Array, Promise<Sealed | null>>();
async function seconded(k: Key): Promise<Key> {
  if (kemOf(k.sealed)) return k; const mine = stay; let go = adding.get(k.ak);
  if (!go) { go = (async () => {
    const now = await call('keys.get'); if (now.epoch !== k.epoch) return null; const there = kemOf(now.sealed); if (there) return there;
    const { sealed, pub } = await lockSecond(k.ak, k.epoch, true), proof = await proveOpened((await openKeys(k.ak, k.sealed)).sign, await secondText(sealed, pub)), { name: _, ...body } = sealed;
    // (somebody else is here now)
    if (mine !== stay) return null; try { await call('keys.seal', { params: { name: 'kem' }, body: { ...body, pub, proof } }); return sealed; } catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; const s = kemOf((await call('keys.get')).sealed); if (!s) throw e; return s; }
  })(); adding.set(k.ak, go); go.catch(() => adding.delete(k.ak)); }
  // (nothing else that's new is taken in here: `fresher` has more to do about that)
  const s = await go, at = key?.ak === k.ak ? key : k; if (!s || kemOf(at.sealed)) return at; const n = await checked(at.ak, at.epoch, [...at.sealed, s]); await keep(n, mine); return n;
}
/** Which account key's open here, and which second key goes with it: Chat takes the ones it uses again when either's another (chat/index.ts). */
export const keyIs = signal('');
/** It's open. What they'd left here, if somebody else has been in since, opens with it (parts/left-unsent-here.ts). */
const isOpen = (k: Key) => { key = k; keyState.value = 'open'; keyIs.value = `${k.epoch} ${kemOf(k.sealed)?.box ?? ''}`; renewSoon(); if (!kemOf(k.sealed)) void seconded(k).catch(() => {}); const who = me.peek()?.account; if (who) void load.quietly(() => import('./parts/left-unsent-here.ts')).then((m) => m.keyOpen(who, k)).catch(() => {}); };
/** Kept for as long as someone's signed in here, locked to a private key that can't be taken out of this browser. */
async function keep(k: Key, mine: number) {
  // (one that was read before the second key was put beside it, and is kept after, doesn't put that away)
  const had = key?.ak === k.ak && !kemOf(k.sealed) ? kemOf(key.sealed) : undefined; if (had) k = { ...k, sealed: [...k.sealed, had] };
  const here = await copyOf(k);
  // (they've gone meanwhile: it's never the next person's)
  if (mine !== stay) return; await kept.set('device', here); if (mine !== stay) return; isOpen(k);
}
/** Opens nothing it can't check: the account's own sealed keys have to open with it too. */
const checked = async (ak: Uint8Array, epoch: number, sealed: Sealed[]): Promise<Key> => { await openKeys(ak, sealed); return { ak, epoch, sealed }; };
/** The account key if this device has it open, without asking for anything. */
async function held(): Promise<Key | null> {
  if (key && !replaced(key.epoch)) return key; const who = me.peek()?.account; if (!who) return null;
  const here = await kept.get<Here>('device'); if (me.peek()?.account !== who) return null; if (here && replaced(here.wrap.epoch)) { await tidy(kept, me.peek()!); return null; }
  // (one that won't open: the passkey will do it)
  const k = here && await openCopy(here); if (me.peek()?.account !== who) return null; if (k) { isOpen(k); return k; }
  if (here) await dropCopy(kept, here); return null;
}
/** The key that's open here, with what another device has since put beside it: an earlier one brought back. Null: there's nothing newer. It's asked once for each, unless it's known to have changed. */
const looked = new WeakMap<Key, Promise<Key | null>>();
function fresher(k: Key, anew = false): Promise<Key | null> {
  const had = anew ? undefined : looked.get(k); if (had) return had;
  const mine = stay, go = (async () => {
    const { epoch, sealed } = await call('keys.get'), was = (all: Sealed[]) => all.find((s) => s.name === 'was')?.box; if (epoch !== k.epoch || was(sealed) === was(k.sealed)) return null;
    // (what it opens now hasn't been sealed again yet, and that isn't somebody's late change)
    const n = await checked(k.ak, k.epoch, sealed); if (mine === stay) await kept.set('renewed', undefined); await keep(n, mine); return n;
  })(); looked.set(k, go); go.catch(() => looked.delete(k)); return go;
}
/** Looks for the account key on this device, and says how it stands. */
export async function lookForKey(): Promise<KeyState> { if (await held()) return 'open'; const { epoch } = await call('keys.get'); /* (it may have been opened, or made, while that was asked) */ return keyState.value = await held() ? 'open' : epoch ? 'locked' : 'none'; }
const NOT_OPEN = 'Your account key isn’t open on this device yet. Confirm it’s you to open it.';
async function opened(): Promise<Key> { const k = await held(); if (!k) throw no(NOT_OPEN, 'key'); return k; }

type Entered = { me: Me; key: KeyState; /** they've come from the older InFlite, and this is the first time */ first?: boolean };
/** What's asked for a new sign-in. The one it takes the place of is over as soon as it's made, and the stream says so, which can be before its
 *  answer has come: whoever looks at who's signed in (the store's `check`) waits for that, or it would find nobody and shut everything. */
export const anew = <T>(ask: () => Promise<T>): Promise<T> => lock('inflite:who', ask);
async function entered(who: Me, sealed: Sealed[], k: Key | null): Promise<Entered> {
  // (the same person again, on a page that's open: what they had open stays open, and this device goes on being told things, though it's a new sign-in)
  const again = me.peek()?.account === who.account, then = !!k && k.epoch < (who.epoch ?? 0); await signedIn(who); const mine = me.peek()?.account === who.account ? stay : -1;
  // (an earlier key is put beside theirs, and opens only what's from before)
  if (then) await keepThen(k!, mine); if (k && !then) await keep(k, mine); else if (!again || !await held()) keyState.value = then || sealed.length ? 'locked' : 'none';
  if (again) void stayOn().catch(() => {}); return { me: who, key: keyState.peek()! };
}
async function withPasskey(p: Proof, wraps: Wrap[], sealed: Sealed[]): Promise<Key | null> {
  const w = p.prf && wraps.find((x) => x.kind === 'passkey' && x.for === p.id); if (!w) return null;
  try { return await checked(await openPasskey(w, p.prf!), w.epoch, sealed); } catch (e) { if (e instanceof LockError) return null; throw e; }
}

const NOT_IN_USE = 'That isn’t the recovery key in use. A newer one may have been made.';

/* ---- in ---- */
export async function join({ invite, name }: { invite: string; name: string }): Promise<Entered & { recovery?: string }> {
  const start = await call('join.start', { body: { invite, name } }), p = await make(options(start.options)), ak = newAccountKey(), k = await newKeys(ak, 1);
  const spare = p.prf ? null : await newRecoveryKey(), wrap = p.prf ? await wrapPasskey(ak, 1, p.id, p.prf) : await wrapRecovery(ak, 1, spare!.code);
  const { me: who } = await anew(() => call('join.finish', { body: { ceremony: start.ceremony, credential: p.credential, wraps: [wrap], keys: k.keys, sealed: k.sealed, zone: zone(), device: deviceName() } }));
  const r = await entered(who, k.sealed, { ak, epoch: 1, sealed: k.sealed }); if (!spare) return r; await setUnwritten(spare.hint); return { ...r, recovery: spare.code };
}
export async function signIn(/** they're in: their key may still take a moment */ told?: (r: Entered) => void): Promise<Entered> {
  // (with one that's ready it's asked for in the very moment it's pressed: even an `await` of nothing would be too late)
  if (!isReady() || !strict()) { await readying; if (!isReady() || !strict()) readied = { at: Date.now(), start: await call('signin.start', { body: { purpose: 'signin' } }) }; }
  const { start } = readied!, p = await use(options(start.options), 'say'); if (readied?.start === start) readied = null;
  const r = await anew(() => call('signin.finish', { body: { ceremony: start.ceremony, credential: p.credential, device: deviceName(), zone: zone() } })).catch((e: unknown) => { void readySignIn(); throw e; });
  const e = { ...await entered(r.me, r.sealed, await withPasskey(p, r.wraps, r.sealed)), first: r.first }; remember(p); told?.(e);
  // (a passkey from the first generation: the one tap is enough to set the account key up too)
  return e.key === 'none' && p.prf ? { ...e, key: (await setUpKey().catch(() => null)) ? 'open' : 'none' } : e;
}
/** `as`: whoever is in here already. They've looked at whose it is, but it could have changed since, and nobody carries on as somebody else. `out`: told why, before they're signed out for it, which can take a while and be heard of first. */
export async function carryOn(as?: string, out?: (why: string) => void): Promise<Entered & { first: boolean }> {
  let not = ''; const r = await anew(async () => { const r = await call('signin.gen1', { body: { device: deviceName(), zone: zone() } }); if (!as || r.me.account === as) return r; const why = 'Somebody else is signed in to the older InFlite in this browser now, so you’ve been signed out here.'; not = why; out?.(why); /* (before anybody can sign in again: an answer to this that came after would put them out) */ await call('signout').catch(() => {}); return r; }); if (not) { void refresh(() => true); throw no(not, 'account'); }
  return { ...await entered(r.me, r.sealed, null), first: r.first };
}
const remember = (p: Proof) => { last = p; clearTimeout(forgetting); forgetting = setTimeout(forgetProof, 5 * 60e3); };
let confirming: Promise<void> | null = null;
/** Asks for a passkey, and opens the account key with it if it's locked here. Two askers share one ask. One that this browser can't use, or
 *  that they haven't got, is put right in a sheet of its own, and whatever asked carries on once that's done. */
export function confirm(): Promise<void> {
  return confirming ??= (async () => {
    let why: 'address' | 'none' = 'none';
    try { await showMe(() => { why = 'address'; }); } catch (e) { if (failed(e).field !== 'gen1') throw e; await askOlder(why).catch(() => { throw no('InFlite couldn’t check that it’s you, so nothing was changed. Try again when you’re ready.', 'gen1'); }); }
  })().finally(() => { confirming = null; });
}
/** With a passkey, or not at all. `began`: they have one, and it's being asked for. */
export async function showMe(began?: () => void): Promise<void> {
  const mine = stay, start = await call('signin.start', { body: { purpose: 'confirm' } }); began?.();
  const p = await use(options(start.options)).catch(async (e: unknown) => { throw failed(e).field !== 'gen1' && key && (await otherWays().catch(() => null))?.passkey === 'gone' ? no('That was cancelled, or took too long. If this device has no passkey of its own yet, add one first, in Settings, under Ways back in.', 'passkey') : e; });
  const r = await anew(() => call('signin.finish', { body: { ceremony: start.ceremony, credential: p.credential, device: deviceName(), zone: zone() } })); remember(p);
  if (!await held()) { const k = await withPasskey(p, r.wraps, r.sealed); if (k) await keep(k, mine); else keyState.value = r.sealed.length ? 'locked' : 'none'; } await signedIn(r.me);
}
/** With their recovery key, which makes a passkey that works here. One that's somebody else's would sign them in as that person, so it's looked at first. */
export async function showWith(code: string): Promise<void> {
  await plainly((async () => { const hint = await recoveryHint(code), { wraps } = await call('keys.get'); if (!wraps.some((w) => w.kind === 'recovery' && w.for === hint)) throw no(NOT_IN_USE, 'code'); })()); await recoverWith(code);
}
/** Opens the account key here with a passkey. False: that passkey can't, so it takes the recovery key. */
export async function openKey(): Promise<boolean> { if (await held() || await openLeft()) return true; await confirm(); return !!await held(); }
/** A copy for a passkey that was taken off in the first generation, kept because nothing else opens the key. The passkey may still be
 *  on this device, so it's asked for here: what it says is used here and sent nowhere, as it signs nobody in. */
async function openLeft(): Promise<boolean> {
  const mine = stay, { wraps, sealed } = await call('keys.get'), k = await byLeft([{ wraps, sealed }]); if (!k) return false; await keep(k, mine); await mend(k, wraps); return true;
}
type Locked = { wraps: Wrap[]; sealed: Sealed[] };
async function anyWith(p: Proof | null, all: Locked[]): Promise<Key | null> { for (const x of p ? all : []) { const k = await withPasskey(p!, x.wraps, x.sealed); if (k) return k; } return null; }
async function byLeft(all: Locked[]): Promise<Key | null> {
  const left = all.flatMap((x) => x.wraps).filter((w) => w.left && w.kind === 'passkey'); if (!left.length) return null;
  for (const rpId of new Set([/(^|\.)inflite\.ai$/.test(location.hostname) ? 'inflite.ai' : location.hostname, 'georgefarrowgreen.com'])) {
    const p = await use({ challenge: en(crypto.getRandomValues(new Uint8Array(32)).buffer)!, rpId, allowCredentials: left.map((w) => ({ id: w.for, type: 'public-key' as const })), extensions: { prf: { eval: { first: en(PRF_SALT.buffer)! } } }, ...{ userVerification: 'required' } }).catch((e: unknown) => { if (notNow.has(e as object)) throw e; return null; }), k = await anyWith(p, all); if (k) return k;
  }
  return null;
}
/** Once the key's open here some other way: the passkey just used gets a copy of its own, so that next time it's enough. */
async function mend(k: Key, wraps: Wrap[]) { const p = last; if (p?.prf && !wraps.some((w) => w.kind === 'passkey' && w.for === p.id)) try { const wrap = await wrapPasskey(k.ak, k.epoch, p.id, p.prf); await call('keys.wrap', { params: { id: wrap.id }, body: wrap }); } catch { /* the recovery key still does */ } }
/** Opens the account key here with the recovery key, when no passkey can. */
export async function openWith(code: string): Promise<void> {
  await plainly((async () => {
    const mine = stay, hint = await recoveryHint(code), { wraps, sealed } = await call('keys.get'), w = wraps.find((x) => x.kind === 'recovery'); if (!w || w.for !== hint) throw no(NOT_IN_USE, 'code');
    const k = await checked(await openRecovery(w, code), w.epoch, sealed); await keep(k, mine); void mend(k, wraps);
  })());
}

/** What else could open it, once the passkey here can't: `passkey` is one on another device, 'gone' when it's been taken off the account since. */
export async function otherWays(): Promise<{ recovery: boolean; trusted: boolean; passkey: 'gone' | 'on' | null }> {
  const { wraps } = await call('keys.get'), of = (kind: Wrap['kind']) => wraps.filter((w) => w.kind === kind), keys = of('passkey'); return { recovery: of('recovery').length > 0, trusted: of('trusted').some((w) => !w.left), passkey: !keys.length ? null : keys.every((w) => w.left) ? 'gone' : 'on' };
}

/** Makes the account key for an account that has none. The first generation's Chat key comes with it when it can be opened:
 *  `chat` is 'locked' when that takes the old password (bringChat), and 'none' when there wasn't one. */
export async function setUpKey(password?: string): Promise<{ chat: 'brought' | 'locked' | 'none'; recovery?: string }> {
  return plainly(confirmThen(async () => {
    const mine = stay, had = await call('keys.get'); if (had.epoch) { if (!await openKey()) throw no('Your account key was set up on another device. Open it with your recovery key.', 'key'); return { chat: 'none' as const }; }
    // (somebody who showed it's them by way of the older InFlite used no passkey, so there's none to lock it with)
    const p = last ?? (await confirm(), last), old = had.old ?? (await call('keys.get')).old, jwk = await oldChat(old, p, password), ak = newAccountKey(), k = await newKeys(ak, 1, jwk ?? undefined);
    const spare = p?.prf ? null : await newRecoveryKey(), wrap = p?.prf ? await wrapPasskey(ak, 1, p.id, p.prf) : await wrapRecovery(ak, 1, spare!.code);
    await call('keys.start', { body: { keys: k.keys, wraps: [wrap], sealed: k.sealed } }); if (spare) await setUnwritten(spare.hint); await keep({ ak, epoch: 1, sealed: k.sealed }, mine);
    return { chat: jwk ? 'brought' as const : old && (old.vault || old.passkeys.some((x) => x.vault)) ? 'locked' as const : 'none' as const, ...(spare ? { recovery: spare.code } : {}) };
  }));
}
async function oldChat(old: AnswerOf<'keys.get'>['old'], p: Proof | null, password?: string) {
  const mine = p?.prf && old?.passkeys.find((x) => x.id === p.id)?.vault;
  if (mine) try { return await gen1.openVault({ vault: mine, prf: p.prf! }); } catch (e) { if (!(e instanceof LockError)) throw e; }
  if (!password || !old?.vault || !old.salt) return null;
  await load(() => gen1.ready(old.salt)); try { return await gen1.openVault({ vault: old.vault, salt: old.salt, password }); } catch (e) { throw e instanceof LockError && e.code === 'wrong_key' ? no('That isn’t the password. It’s the one you had for InFlite before.', 'password') : e; }
}
/** Old conversations, brought across later with the first generation's password. */
export async function bringChat(password: string): Promise<void> {
  await plainly(confirmThen(async () => {
    const mine = stay, k = await opened(), look = async () => (await call('keys.get', { query: { old: 'yes' } })).old; let old = await look(); if (!old) { await confirm(); old = await look(); } if (!old?.vault) throw no('There aren’t any older conversations to bring.');
    const { sealed, pub } = await lockChat(k.ak, k.epoch, (await oldChat(old, null, password))!), proof = await proveOpened((await openKeys(k.ak, k.sealed)).sign, `chat:${await secondText(sealed, pub)}`); const { name: _, ...rest } = sealed;
    await call('keys.seal', { params: { name: 'chat' }, body: { ...rest, pub, proof } }); await keep({ ...k, sealed: [...k.sealed.filter((s) => s.name !== 'chat'), sealed] }, mine);
  }));
}

/* ---- with a phone ---- */
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const RAN_OUT = 'That ran out. Start again.', STOPPED = 'Stopped.';
/** Asks again and again until it has settled. A dropped connection isn't an answer. */
async function until<T extends { state: string }>(ask: () => Promise<T>, waiting: string[], told: (state: T['state']) => void, stop: AbortSignal, every: (r: T) => number = () => 2000): Promise<T> {
  let was = ''; for (;;) {
    if (stop.aborted) throw no(STOPPED); let r: T | null = null; try { r = await ask(); } catch (e) { const f = failed(e); if (!['offline', 'busy', 'slow_down'].includes(f.code)) throw e; await pause((f.retry ?? 3) * 1000, stop); continue; }
    if (r.state !== was) told(was = r.state); if (!waiting.includes(r.state)) return r; await pause(every(r), stop);
  }
}
/** Sign in here with a device that's already in. Show `url` as a QR code. Told 'approved', the phone is showing a code, and typing that here is what signs in. */
export async function askPhone(told: (state: string) => void = () => {}): Promise<{ url: string; expires: string; type(code: string): Promise<void>; done: Promise<Entered>; stop(): void }> {
  const pair = await oneTimePair(), seed = newSeed(), q = await call('signin.qr.start', { body: { device: deviceName(), key: pair.key, kem: await secondOf(seed) } }), stop = new AbortController();
  const over = (state: string) => no(state === 'refused' ? 'It wasn’t let in. Start again if that wasn’t meant.' : RAN_OUT);
  let came!: (e: Entered) => void, failedBy!: (e: unknown) => void, typing: Promise<boolean> = Promise.resolve(false); const done = plainly(new Promise<Entered>((yes, not) => { came = yes; failedBy = not; })); done.catch(() => {});
  const type = (code: string) => {
    const p = plainly((async () => {
      const r = await call('signin.qr.wait', { params: { id: q.id }, body: { secret: q.secret, code } }); if (r.state !== 'approved' || !r.me) throw over(r.state);
      const w = r.wrap, sealed = r.sealed ?? []; let k: Key | null = null; if (w && w.kind === 'device' && w.for === q.id) try { k = await checked(await openTo(w, pair.privateKey, { key: pair.key, kems: [seed] }), w.epoch, sealed); } catch (e) { if (!(e instanceof LockError)) throw e; }
      came(await entered(r.me, sealed, k));
    })()); typing = p.then(() => true, () => false); return p;
  };
  // (asked all the while, so a no is heard here too. Typed right, it's over there before it's heard here, so what's been typed is waited for)
  until(() => call('signin.qr.wait', { params: { id: q.id }, body: { secret: q.secret } }), ['waiting', 'seen', 'approved'], told, stop.signal).then((r) => { throw over(r.state); }).catch(async (e: unknown) => { if (!await typing) failedBy(e); });
  // (what's after the # is this device's own key, put there here: it's how the phone knows that nobody's in between, InFlite included)
  const to = new URL(q.url); to.hash = pair.key; return { url: to.href, expires: q.expires, type, done, stop: () => stop.abort() };
}
/** On the phone: what's asking. `key` is the part of the address after the #, which no server has seen. */
export async function lookQr(id: string, key: string) {
  const r = await call('signin.qr.look', { params: { id } }); if (!key || r.key !== key) throw no('That code doesn’t match the device that’s asking, so don’t let it in. Start again on that device.', 'key'); return r;
}
/** On the phone: yes. Answers with the code to type on the other device. */
export async function answerQr(id: string, key: string): Promise<string> {
  return plainly(confirmThen(async () => { const { kem } = await lookQr(id, key), k = await held(); return call('signin.qr.answer', { params: { id }, body: { yes: true, wrap: k ? await wrapTo(k.ak, k.epoch, 'device', id, key, kem) : undefined } }); }).then((r) => r.code!));
}

/* ---- back in ---- */
async function backIn(id: string, secret: string, k: Key): Promise<Entered> {
  const { sign } = await openKeys(k.ak, k.sealed), start = await call('recover.passkey', { params: { id }, body: { secret, proof: await proveOpened(sign, id) } }), p = await make(options(start.options));
  if (!p.prf) throw no('That passkey can’t hold your account key. Do this on a phone or computer whose passkeys can, such as one with a fingerprint or face.', 'passkey');
  const wrap = await wrapPasskey(k.ak, k.epoch, p.id, p.prf), { me: who } = await anew(() => call('recover.finish', { params: { id }, body: { secret, ceremony: start.ceremony, credential: p.credential, wrap, device: deviceName() } }));
  return entered(who, k.sealed, k);
}
export const recoverWith = (code: string): Promise<Entered> => plainly((async () => {
  const [account, proof] = await Promise.all([recoveryHint(code), recoveryProof(code)]), r = await call('recover.start', { body: { account, by: 'recovery', proof } }); if (!r.wrap) throw no(RAN_OUT);
  return backIn(r.id, r.secret, await checked(await openRecovery(r.wrap, code), r.wrap.epoch, r.sealed ?? []));
})());
/** A place of its own on this device, as nobody's signed in yet: only what's being asked, and only until it's over. */
async function asks<T = void>(go: (s: IDBObjectStore, give: (x: T) => void) => void): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open('inflite2-asking', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  try { return await new Promise((ok, bad) => { const t = db.transaction('kv', 'readwrite'); let got: T | undefined; t.oncomplete = () => ok(got); t.onerror = t.onabort = () => bad(t.error); go(t.objectStore('kv'), (x) => { got = x; }); }); } finally { db.close(); }
}
/** Whether it could be. Where a browser won't keep it, it still works for as long as the page is open. */
const keepAsking = (a: Asking) => asks((s) => { s.put(a, 'now'); }).then(() => true, () => false);
/** This one's over. Another tab may have asked again since, and that one's still kept. */
const letGo = (id: string) => asks((s) => { const r = s.get('now') as IDBRequest<Asking | undefined>; r.onsuccess = () => { if (r.result?.id === id) s.delete('now'); }; }).catch(() => {});
/** Every tab goes on with the one that's kept: the first part any of them is given stays, and what's over in one is over in all. */
const addToAsking = (id: string, more: Partial<Asking>) => asks<Asking>((s, give) => { const r = s.get('now') as IDBRequest<Asking | undefined>; r.onsuccess = () => { const had = r.result; if (had?.id !== id) return; const now = { ...had, ...more, ...(had.part ? { part: had.part } : {}) }; s.put(now, 'now'); give(now); }; });
/** Kept on this device, since it can take a day. The private half can't be taken out of this browser. */
interface Asking { id: string; secret: string; name: string; helper?: string; key: string; privateKey: CryptoKey; /** its second key. None: it was asked before there was one */ seed?: Seed; nonce: string; part?: string; expires: string }
/** Who said yes, and whose account it opens: for whoever's asking to check before they go on. */
export interface LetIn { by: string; whose: NonNullable<AnswerOf<'recover.wait'>['whose']> | null }
export interface AskingNow {
  name: string; /** whom they said they're asking */ helper?: string; /** who's answered, by the name they have here */ by: Signal<string | null>; /** to be read to them: worked out here, once their device has answered */ words: Signal<string | null>; /** when this can be finished, if it has to wait */ from: Signal<string | null>; expires: Signal<string>;
  /** once they've said yes, and it can be finished */ done: Promise<LetIn>; /** after that: makes the passkey, and they're in. It can be tried again */ enter(): Promise<Entered>; /** asks again, in this one's place. `wrong`: whoever answered isn't who they're talking to, so without them. Leave this one once that's under way */ instead(wrong: boolean): Promise<AskingNow>; /** gives up on it */ stop(): void; /** stops looking, and it can be gone on with */ leave(): void;
}
/** Asks the people `name` trusts, or only those of them called `helper`. This device's key is settled, unseen, before theirs says anything (packages/crypto/docs/keys.md, “The two words”). */
export async function askForHelp(name: string, helper?: string, instead?: { id: string; secret: string; wrong?: boolean }): Promise<AskingNow> {
  const pair = await oneTimePair(), nonce = newPart(), r = await call('recover.start', { body: { account: name, by: 'trusted', commit: await askCommit(pair.key, nonce), ...(helper ? { helper } : {}), ...(instead ? { instead } : {}) } }), a: Asking = { id: r.id, secret: r.secret, name, helper, ...pair, seed: newSeed(), nonce, expires: r.expires }; return follow(a, await keepAsking(a));
}
/** The one this browser was asking for when it was last here, if it's still going on. */
export async function askedBefore(): Promise<AskingNow | null> { const a = await keptAsking(); return a && follow(a); }
/** Whether there is one, without looking how it's going. */
export const stillAsking = async () => !!await keptAsking();
async function keptAsking(): Promise<Asking | null> { const a = await asks<Asking>((s, give) => { const r = s.get('now'); r.onsuccess = () => { give(r.result as Asking); }; }).catch(() => undefined); if (a && Date.parse(a.expires) > Date.now()) return a; if (a) await letGo(a.id); return null; }
async function follow(a: Asking, isKept = true): Promise<AskingNow> {
  const stop = new AbortController(), words = signal<string | null>(null), by = signal<string | null>(null), from = signal<string | null>(null), expires = signal(a.expires), wordsNow = async () => { if (a.part) words.value = await askWords(a.key, a.nonce, a.part); }, over = () => letGo(a.id); let ready: Key | null = null; await wordsNow();
  const add = async (more: Partial<Asking>) => { const now = isKept ? await addToAsking(a.id, more).catch(() => undefined) : { ...a, ...more }; if (!now) throw no(RAN_OUT); Object.assign(a, now); };
  // (the key's only shown once there's a part, and only the first part is ever taken)
  const ask = async () => call('recover.wait', { params: { id: a.id }, body: { secret: a.secret, ...(a.part ? { key: a.key, nonce: a.nonce, ...(a.seed ? { kem: await secondOf(a.seed) } : {}) } : {}) } });
  const look = async () => {
    let r = await ask(); if (r.by) by.value = r.by; if (r.state === 'answered' && r.part && !a.part) { await add({ part: r.part }); r = await ask(); await wordsNow(); }
    from.value = r.state === 'held' ? r.from ?? null : null; if (r.expires && r.expires !== a.expires) { await add({ expires: r.expires }); expires.value = a.expires; } return r;
  };
  const enter = () => plainly((async () => { if (!ready) throw no(RAN_OUT); const e = await backIn(a.id, a.secret, ready); await over(); return e; })());
  const done = plainly((async () => {
    const r = await until(look, ['waiting', 'answered', 'held'], () => {}, stop.signal, (r) => r.state === 'held' ? 30e3 : 2000); if (stop.signal.aborted) throw no(STOPPED);
    if (r.state !== 'ready' || !r.wrap || r.wrap.for !== a.id) { await over(); throw no(r.state === 'refused' ? 'Someone said no, or it was stopped from one of your devices. Call the person you trust, then start again.' : RAN_OUT); }
    ready = await checked(await openTo(r.wrap, a.privateKey, { key: a.key, kems: a.seed ? [a.seed] : [] }), r.wrap.epoch, r.sealed ?? []); return { by: r.by ?? '', whose: r.whose ?? null };
  })()); done.catch(() => {});
  return { name: a.name, helper: a.helper, by, words, from, expires, done, enter, instead: (wrong) => askForHelp(a.name, a.helper, { id: a.id, secret: a.secret, ...(wrong ? { wrong } : {}) }), stop: () => { stop.abort(); void over(); }, leave: () => stop.abort() };
}

export type AskedForHelp = AnswerOf<'recover.asks'>['asks'][number];
/** What this device had when it gave its part: which requests there were, and what each had settled. Only those are believed. */
interface Helping { account: string; part: string; held: Record<string, string>; wrap: Wrap }
const MOST_ASKS = 50;
const helping = () => kept.get<Helping>('helping').catch(() => undefined);
/** Who this device is part way through helping. With who's asking now, only while it's one of those it gave its part for. */
export async function helpingNow(asks?: AskedForHelp[]): Promise<string | null> { const h = await helping(); return h && (!asks || asks.some((a) => a.account === h.account && a.requests.some((r) => Object.hasOwn(h.held, r.id)))) ? h.account : null; }
/** They're on the phone, or here. Their screen gets two words once this has gone. */
export async function answerThem(account: string): Promise<void> {
  const ask = (await call('recover.asks', { query: { waiting: 'yes' } })).asks.find((x) => x.account === account); if (!ask?.requests.length) throw no('They aren’t asking any more, or someone else is helping them. If you’re talking to them, ask them to start again.');
  // (there's a most that are held at once: docs/keys.md, “The two words”)
  if (ask.requests.length > MOST_ASKS) throw no('Who’s asking can’t be checked just now. Try again in a few minutes.'); const all = new Map(ask.requests.map((x) => [x.id, x.commit])), part = newPart(), { ids, wrap } = await confirmThen(() => call('recover.answer', { body: { account, ids: [...all.keys()], part } }));
  await kept.set('helping', { account, part, wrap, held: Object.fromEntries(ids.flatMap((id) => all.has(id) ? [[id, all.get(id)!]] : [])) } satisfies Helping);
}
/** Lets them back in, if one of those asking has the words they've said. Gives when they can get in, or null for now. Their key passes through and isn't kept. */
export async function helpThem(account: string, said: string): Promise<string | null> {
  const h = await helping(); if (h?.account !== account) throw no('Start again on this device, and ask them for their new words.'); const words = said.trim().toLowerCase().split(/[\s,]+/).filter((w) => w !== 'and').join(' ');
  const now = (await call('recover.asks')).asks.find((x) => x.account === account)?.requests ?? []; let it: { id: string; key: string; kem?: string } | null = null;
  for (const r of now) if (r.key && r.nonce && Object.hasOwn(h.held, r.id) && await keptTo(h.held[r.id]!, r.key, r.nonce) && await askWords(r.key, r.nonce, h.part) === words) it = { id: r.id, key: r.key, kem: r.kem };
  if (!it) throw no(now.length ? 'Those aren’t the two words on their screen. Ask them to read them again, or to start again.' : 'They aren’t asking any more. Ask them to start again.', 'code'); const { id, key: theirKey, kem } = it;
  const { from } = await plainly(confirmThen(async () => {
    const k = await opened(), theirs = await openTheirs(k, h.wrap); try { return await call('recover.help', { params: { id }, body: { yes: true, account, code: words, wrap: await wrapTo(theirs, h.wrap.epoch, 'device', id, theirKey, kem) } }); } finally { theirs.fill(0); }
  })); await kept.set('helping', undefined); return from;
}
/** What was locked for this person, with the key they have now or one they had when it was. */
const secondsOf = (now: { second: { seed: Seed } | null }, before: { kem: Seed[] }): Seed[] => [...(now.second ? [now.second.seed] : []), ...before.kem];
async function openTheirs(k: Key, w: Wrap): Promise<Uint8Array> {
  k = await seconded(k).catch(() => k); const now = await openKeys(k.ak, k.sealed), before = await openWas(k.ak, k.sealed), kems = secondsOf(now, before); let why: unknown; for (const b of [now.box, ...before.box]) try { return await openTo(w, b.privateKey, { key: (await mineOf(b)).key, kems }); } catch (e) { why = e; }
  const n = await fresher(k).catch(() => null); if (n) return openTheirs(n, w); throw why;
}
/** It isn't them. */
export async function turnAway(ask: AskedForHelp): Promise<void> { const id = ask.requests[0]?.id; if (id) await confirmThen(() => call('recover.help', { params: { id }, body: { yes: false, account: ask.account } })); await kept.set('helping', undefined); }

/* ---- more ways in ---- */
/** Shows that the account key's open on this device, when the only passkey that could open it is off the account and so none here can confirm. */
async function shown(): Promise<string | undefined> {
  const k = await held(); if (!k || (await otherWays()).passkey !== 'gone') return; const here = (await call('access.list')).access.find((x) => x.here); return here && proveOpened((await openKeys(k.ak, k.sealed)).sign, `passkey:${here.id}`);
}
/** Another passkey, or one in place of `replaces`. Each holds its own copy of the account key. `opens`: whether this one can. */
export async function addPasskey(replaces?: string): Promise<{ id: string; opens: boolean }> {
  return plainly((async () => {
    const proof = await shown(), start = await (proof ? call('passkey.start', { body: { proof } }).catch((e: unknown) => { if (failed(e).code !== 'confirm') throw e; }) : null) ?? await confirmThen(() => call('passkey.start', { body: {} })), p = await make(options(start.options)), k = await held(); if (!k) remember(p); // (so that one tap is enough to set the account key up as well)
    const wrap = k && p.prf ? await wrapPasskey(k.ak, k.epoch, p.id, p.prf) : undefined, { id } = await call('passkey.finish', { body: { ceremony: start.ceremony, credential: p.credential, wrap, replaces } }); return { id, opens: !!wrap };
  })());
}
/** A new recovery key. Show `code` once; the old one still works until `save()`, after it's been written down. */
export async function newRecovery(): Promise<{ code: string; save(): Promise<void> }> {
  const k = await opened(), { code } = await newRecoveryKey();
  return { code, save: async () => { const wrap = await wrapRecovery(k.ak, k.epoch, code); await confirmThen(() => call('keys.wrap', { params: { id: wrap.id }, body: wrap })); } };
}
/** Someone's public key, and whether it's surely theirs: `known` when Chat has had the same one for them all along. If not, the two of
 *  them compare `words` with what myWords() gives on the other's screen. It can differ honestly, as after a new account key. */
export async function keyOf(account: string): Promise<{ name: string; box: string; kem?: string; words: string; known: boolean }> {
  const them = await call('keys.of', { params: { account }, query: me.peek()?.has.gen1 ? { chat: 'yes' } : {} }).catch((e: unknown) => { if (failed(e).code !== 'source_down') throw e; return call('keys.of', { params: { account } }); });
  return { name: them.name, box: them.keys.box, kem: them.keys.kem, words: await plainly(keyWords(account, them.keys.box)), known: await chatKnows(account, them).catch(() => false) };
}
/** Here, Chat says whether it's the key it trusts for them. The older Chat's client never gives out a key, but it does give the number two people compare, which is made from both. */
async function chatKnows(account: string, { name, chat: handle, keys: { box } }: AnswerOf<'keys.of'>): Promise<boolean> {
  if (home.peek() === 'here') return (await load.quietly(() => import('./chat/index.ts'))).isTheirs(account, box); if (!handle) return false;
  const chat = await load.quietly(() => import('./chat.ts')); for (let i = 0; i < 20 && !chat.live.peek() && chat.standing.peek() === 'opening'; i++) await pause(150); const f = chat.friends.peek().find((x) => x.handle === handle && x.name === name), mine = chat.mine.peek(); if (!f || !mine || f.keyChanged) return false;
  const { digits, keyChanged } = await chat.ask<{ digits: string; keyChanged: boolean }>('safety', f.id), k = await opened(), { chatJwk } = await openKeys(k.ak, k.sealed), both = [{ id: mine.id, k: chatJwk }, { id: f.id, k: gen1.toJwk(box) }].sort((a, b) => a.id < b.id ? -1 : 1);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-512', new TextEncoder().encode(both.map((x) => `${x.k.x}.${x.k.y}`).join('|')))); return !keyChanged && digits === Array.from({ length: 12 }, (_, i) => String([0, 1, 2, 3, 4].reduce((v, j) => (v * 256 + h[i * 5 + j]!) % 100000, 0)).padStart(5, '0')).join('');
}
/** The six words for this person's own key, worked out from the key itself. */
export const myWords = () => plainly((async () => { const k = await opened(); return keyWords(me.peek()!.account, (await openKeys(k.ak, k.sealed)).keys.box); })());
/** Someone who can let this person back in. `box` is the very key that's been checked (keyOf), so that nothing else can be put in its place. */
export async function trust(account: string, { box, kem }: { box: string; kem?: string }): Promise<void> {
  const k = await opened(); await plainly(confirmThen(async () => { const wrap = await wrapTo(k.ak, k.epoch, 'trusted', account, box, kem); return call('keys.wrap', { params: { id: wrap.id }, body: wrap }); }));
}

/** Whether their account key is from before the second lock, so that a copy which was passed on then had only the first. A new one is the way to be rid of that. */
export const isOlderKey = async (): Promise<boolean> => { let k = await held(); if (!k) return false; k = await seconded(k).catch(() => k!); return !!(await openKeys(k.ak, k.sealed)).second?.late; };

/* ---- a new account key ---- */
/** A new account key, for when someone else may have had this one (`others`). Show `code`, the new recovery key, first: it's worth nothing until
 *  `save()`, and nothing has changed until then. After that every other way in is over and the notes are sealed again (renewing). */
export async function newKey(others: boolean): Promise<{ code: string; save(): Promise<void> }> {
  const { code } = await newRecoveryKey();
  return { code, save: () => plainly((async () => {
    const mine = stay; let k = await opened(); if (!last) await confirm(); const now = await call('keys.get'); if (now.epoch !== k.epoch) throw no('Your key was replaced on another device just now. Open it here with your passkey or your recovery key.', 'key'); k = await checked(k.ak, k.epoch, now.sealed);
    if ((await openKeys(k.ak, k.sealed)).chatShut) throw no('Your older messages have to be brought here again first. It’s in Settings, under Ways back in.', 'chat');
    const next = (await sendRenewal(k, code, others).catch(async (e: unknown) => {
      // (the passkey used here a moment ago has been taken off the account since: another one, then)
      if (failed(e).field !== 'wraps') throw e; last = null; await confirm(); return sendRenewal(k, code, others);
    }));
    await keep(next, mine); await stillYou(await call('me.get'));
  })()) };
}
async function sendRenewal(k: Key, code: string, others: boolean, over?: number): Promise<Key> {
  const p = last?.prf ? { id: last.id, prf: last.prf } : null, { next, body } = await renewal(k, p, code, others, over), id = newId('key');
  try { await confirmThen(() => call('keys.replace', { body, key: id })); }
  // (it may have been done though the answer never came)
  catch (e) { const f = failed(e); if (!['offline', 'busy', 'broken', 'changed_elsewhere', 'already_done'].includes(f.code)) throw e; const is = await call('keys.get').catch(() => null); if (!is?.sealed.some((s) => s.name === 'box' && s.box === body.sealed.find((x) => x.name === 'box')!.box)) throw f.code === 'changed_elsewhere' ? no('Your key was replaced on another device just now. Open it here with your passkey or your recovery key.', 'key') : e; }
  return next;
}

/* ---- starting again, and the earlier key ---- */
/** A new key when nothing opens the one there is, for a sign-in a code or a link has just made. The earlier one's put aside for thirty days. If anybody else has
 *  been about it takes a day, and this throws `busy` (field 'ready') with when: press again then. `recovery`: as when joining. */
export const startAgain = (): Promise<{ recovery?: string }> => plainly(confirmThen(async () => {
  const mine = stay, done = async (k: Key, code: string | null) => { if (code) await setUnwritten(await recoveryHint(code)); await keep(k, mine); await stillYou(await call('me.get')); begun = null; return code ? { recovery: code } : {}; };
  // (pressed again when the last answer never came, and it had been done: a second new key would put that one aside as well)
  const p = last ?? (await confirm(), last!), is = await call('keys.get'); if (begun && is.keys?.box === begun.box) return done(begun.k, begun.code); const epoch = is.epoch + 1, ak = newAccountKey(), k = await newKeys(ak, epoch), code = p.prf ? null : (await newRecoveryKey()).code;
  const body = { again: true as const, keys: k.keys, wraps: [p.prf ? await wrapPasskey(ak, epoch, p.id, p.prf) : await wrapRecovery(ak, epoch, code!)], sealed: k.sealed };
  begun = { k: { ak, epoch, sealed: k.sealed }, box: k.keys.box, code };
  try { await call('keys.start', { body, key: newId('key') }); } catch (e) { if (!['offline', 'broken', 'changed_elsewhere'].includes(failed(e).code) || (await call('keys.get').catch(() => null))?.keys?.box !== k.keys.box) throw e; }
  return done(begun.k, code);
}));
type Kept = NonNullable<AnswerOf<'keys.earlier'>['earlier']>;
/** All that are kept: anybody who starts again twice has two. */
const allEarlier = async (): Promise<Kept[]> => { const { earlier, others } = await call('keys.earlier'); return earlier ? [earlier, ...(others ?? [])] : []; };
/** The one to go by: whichever's open on this device, or else the first of them. */
async function firstOf(all: Kept[]): Promise<Kept | undefined> { for (const e of all) if (await heldThen(e)) return e; return all[0]; }
const theEarlier = async (all?: Kept[]): Promise<Kept> => { const e = await firstOf(all ?? await allEarlier()); if (!e) throw no('Your earlier key isn’t here any more.', 'earlier'); return e; };
const keepThen = async (k: Key, mine: number) => { const here = await copyOf(k); if (mine !== stay) return; await putBy(kept, here); if (mine === stay) then = k; };
/** The earlier key, if this device has it open. What it locks is as InFlite has it, since another device may have put more beside it than was here: a second key, that others have locked things to. */
async function heldThen(e: Kept): Promise<Key | null> {
  const h = then?.epoch === e.epoch ? null : await earlierCopy(kept, e.epoch), k = h === null ? then : h ? await openCopy(h) : null; if (!k) return null;
  const mine = stay, now = await checked(k.ak, k.epoch, e.sealed).catch(() => k); /* (it was let go of meanwhile, which leaves nothing in it) */ if (mine !== stay || !k.ak.some(Boolean)) return null; return then = now;
}
export interface EarlierKey { epoch: number; until: string; /** what could open it: a recovery key that was written down, a passkey */ recovery: boolean; passkey: boolean; /** it's open on this device */ open: boolean }
/** The key they had before somebody started again, for as long as it's kept. With none of the three it's one that nobody here can use: whoever's it was has been put out. */
export async function earlierKey(): Promise<EarlierKey | null> {
  const e = await firstOf(await allEarlier()); if (!e) return null; const can = (kind: Wrap['kind']) => e.wraps.some((w) => w.kind === kind && !w.left); return { epoch: e.epoch, until: e.until, recovery: can('recovery'), passkey: can('passkey'), open: !!await heldThen(e) };
}
/** Opens it here: with this device's own copy or a passkey, or with its recovery key when that's given. False: that passkey can't. */
export const openEarlier = (code?: string): Promise<boolean> => plainly((async () => {
  const mine = stay, all = await allEarlier(), e = await theEarlier(all); if (code) {
    const hint = await recoveryHint(code), w = all.flatMap((x) => x.wraps).find((x) => x.kind === 'recovery' && x.for === hint); if (!w) throw no('That isn’t the recovery key for your earlier key. It’s the one you had before you started again.', 'code');
    await keepThen(await checked(await openRecovery(w, code), w.epoch, all.find((x) => x.wraps.includes(w))!.sealed), mine); return true;
  }
  if (await heldThen(e)) return true; let k = await anyWith(last, all);
  if (!k && all.some((x) => x.wraps.some((w) => w.kind === 'passkey' && !w.left))) { await confirm(); k = await anyWith(last, all); }
  k ??= await byLeft(all); if (k) await keepThen(k, mine); return !!k;
})());
const NOT_OPENED = 'Your earlier key isn’t open on this device yet. Open it first.';
/** It was me: what the earlier key opens, the present one does too, here and on every other device. Nothing made since is lost. */
export const joinEarlier = (): Promise<void> => plainly(confirmThen(async () => {
  const mine = stay, e = await theEarlier(), b = await heldThen(e); if (!b) throw no(NOT_OPENED, 'earlier');
  for (let tries = 0; ; tries++) {
    const k = await opened(), now = await call('keys.get'); if (now.epoch !== k.epoch) throw no('Your key was replaced on another device just now. Open it here with your passkey or your recovery key.', 'key');
    const { next, body } = await joined(await checked(k.ak, k.epoch, now.sealed), b);
    try { await call('keys.join', { body, key: newId('key') }); }
    catch (x) {
      // (it may have been done though the answer never came; or another device changed something as this was being made, so it's made again)
      const f = failed(x), is = ['offline', 'busy', 'broken', 'not_found', 'already_done'].includes(f.code) ? await call('keys.get').catch(() => null) : null; if (!is?.sealed.some((s) => s.name === 'was' && s.box === body.was.box)) { if (!tries && (f.code === 'changed_elsewhere' || f.field === 'proofs')) continue; throw x; }
    }
    if (mine !== stay) return; await kept.set('renewed', undefined); await keep(next, mine); await letEarlierGo(kept, e.epoch); then = null; await stillYou(await call('me.get')); return;
  }
}));
/** It wasn't me: a new key made from the earlier one takes the place of the one somebody else made. Show `code`, its recovery key, first. `save()` asks for the
 *  passkey, ends every other sign-in, and then puts it there; until then nothing has changed. */
export async function overEarlier(): Promise<{ code: string; save(): Promise<void> }> {
  const { code } = await newRecoveryKey(), hint = await recoveryHint(code); let sent = 0;
  const mine = stay, done = async (k: Key) => { if (mine !== stay) return; await kept.set('renewed', undefined); await keep(k, mine); await letEarlierGo(kept, sent); then = null; await stillYou(await call('me.get')); };
  return { code, save: () => plainly((async () => {
    // (pressed again when the last answer never came, and it had been done: the recovery key that's on the screen opens it)
    if (sent) { const is = await call('keys.get'), w = is.wraps.find((x) => x.kind === 'recovery' && x.for === hint); if (w) return done(await checked(await openRecovery(w, code), w.epoch, is.sealed)); }
    const e = await theEarlier(), b = await heldThen(e); if (!b) throw no(NOT_OPENED, 'earlier'); await confirm();
    // (they go first: ending them would take the new recovery key too, and whoever it is mustn't be here to answer it with another)
    await call('access.notme'); const { epoch } = await call('keys.get'); sent = e.epoch; return done(await sendRenewal(b, code, false, epoch));
  })()) };
}

/** How sealing the notes again is going: how many are left, or null when there's nothing to do. `late`: ones that were changed with an older
 *  key after they'd all been done, which is a device that's been away, or whoever else had it. */
export const renewing = signal<{ left: number; stopped?: boolean } | null>(null), late = signal<string[]>([]);
let soon: ReturnType<typeof setTimeout> | undefined, busy = false;
function renewSoon(ms = 1500) { if (!key?.sealed.some((s) => s.name === 'was') || busy) return; clearTimeout(soon); soon = setTimeout(() => { void renewAll(); }, ms); }
/** Seals again whatever still takes an older key. One tab at a time; it runs by itself whenever the key's open, so it can be stopped by anything. */
export async function renewAll(): Promise<void> {
  const k = await held(), who = me.peek()?.account; if (!k || !who || busy) return; busy = true; const on = () => key === k && me.peek()?.account === who && !replaced(k.epoch); late.value = await kept.get<string[]>('late') ?? [];
  const go = async () => {
    const all = await kept.get<number>('renewed') === k.epoch, r = await renewNotes(k, {
      on, pause: () => pause(250), told: (left) => { renewing.value = left ? { left } : null; },
      // (what's still to be sent goes first: it was written by them, here)
      async fetch() { if (waiting.peek()) await Promise.race([flush(), pause(5000)]); await items.fetch(); },
      async all() { return waiting.peek() ? [] : (await items.all((i) => i.type === 'document' && !!i.data.sealed)).map((i) => ({ id: i.id, version: i.version, sealed: (i.data as { sealed: string }).sealed })); },
      async change(id, version, sealed) { try { await call('items.change', { params: { id }, body: { version, data: { sealed } } }); return 'done'; } catch (e) { const f = failed(e); if (f.code === 'slow_down' || f.code === 'busy') await pause((f.retry ?? 5) * 1000); else if (f.code !== 'changed_elsewhere' && f.code !== 'not_found') throw e; return 'moved'; } },
    });
    if (!on()) return; if (all && r.done.length) { late.value = [...new Set([...late.peek(), ...r.done])]; await kept.set('late', late.peek()); } if (!r.left && !waiting.peek()) await kept.set('renewed', k.epoch); if (r.done.length) await items.fetch(); renewing.value = r.left ? { left: r.left } : null;
  };
  try { if (navigator.locks) await navigator.locks.request('inflite:reseal', { ifAvailable: true }, async (l) => { if (l) await go(); }); else await go(); }
  catch { if (renewing.peek()) renewing.value = { ...renewing.peek()!, stopped: true }; } finally { busy = false; /* (something was put beside the key meanwhile, and that ended this) */ if (key && key !== k) renewSoon(); }
}
/** They've looked at them. */
export const seenLate = async () => { late.value = []; await kept.set('late', undefined); };

/* ---- what the account key is for ---- */
/** How long Chat waits for a second key to be made, the once. */
const SECOND_IN = 5000;
/** The account's own key pairs, and the Chat key as the first generation's client takes it. Never store these. */
export const account = (anew = false) => plainly((async () => {
  const mine = stay; let k = await opened(); if (anew) { const now = await call('keys.get'); /* (what's here isn't what's used now, and saying it was would be taken as there being nothing newer) */ if (now.epoch !== k.epoch) throw no(NOT_OPEN, 'key'); k = await checked(k.ak, k.epoch, now.sealed); await keep(k, mine); }
  // (Chat opens with it from the start where it can. When that can't be asked now it opens all the same)
  k = await Promise.race([seconded(k), pause(SECOND_IN).then(() => k)]).catch(() => k);
  const now = await openKeys(k.ak, k.sealed), before = await openWas(k.ak, k.sealed); return { epoch: k.epoch, ...now, was: before.box, kems: secondsOf(now, before) };
})());
/** 32 bytes that only this person's devices have, for what Ask remembers. Made the first time it's wanted. */
export async function askKey(): Promise<Uint8Array> {
  return plainly((async () => {
    // (one that won't open never held anything, so a new one takes its place)
    const from = stay, k = await opened(), find = async (all: Sealed[]) => { const s = all.find((x) => x.name === 'ask'); return s && openSecret(k.ak, s).catch((e: unknown) => { if (e instanceof LockError) return undefined; throw e; }); };
    const had = await find(k.sealed); if (had) return had; const { sealed } = await call('keys.get'), there = await find(sealed); if (there) { await keep({ ...k, sealed }, from); return there; }
    const fresh = crypto.getRandomValues(new Uint8Array(32)), mine = await lockSecret(k.ak, k.epoch, 'ask', fresh), { name: _, ...body } = mine;
    try { await call('keys.seal', { params: { name: 'ask' }, body }); } catch (e) { if (failed(e).code !== 'confirm' && failed(e).code !== 'changed_elsewhere') throw e; const now = (await call('keys.get')).sealed, theirs = await find(now); if (theirs) { await keep({ ...k, sealed: now }, from); return theirs; } if (failed(e).code !== 'confirm') throw e; await confirmThen(() => call('keys.seal', { params: { name: 'ask' }, body })); }
    await keep({ ...k, sealed: [...k.sealed.filter((x) => x.name !== 'ask'), mine] }, from); return fresh;
  })());
}
/** Ask's keys from before, newest first: what it remembered on this device before they started again takes one of these. */
export const askBefore = (): Promise<Uint8Array[]> => plainly((async () => { const k = await opened(), n = await fresher(k).catch(() => null) ?? k; return (await openWas(n.ak, n.sealed)).ask; })());
/** A note only this person's devices can read: what goes in `data.sealed`. Its title on the item should be left empty. */
export async function sealNote(note: Note): Promise<string> { const k = await opened(); return plainly(lockNote(k.ak, k.epoch, note)); }
/** The same words, locked with the key in use now: for the same note, or for a copy, which doesn't open with what was locked for the first. */
export async function reseal(sealed: string, from: string, to: string): Promise<string> { const k = await opened(); return plainly((async () => lockNote(k.ak, k.epoch, { ...await openWithKey(k, sealed, from), id: to }))()); }
export async function openSealed(item: Item): Promise<Note> { const s = item.type === 'document' ? item.data.sealed : undefined; if (!s) throw no('There’s nothing sealed here.'); const k = await opened(), words = await openOlder(k, s, item.id); if (noteEpoch(s) < k.epoch) renewSoon(); return words; }
/** One that takes a key this device doesn't know of may take one that's been brought back since, on another. */
const openOlder = (k: Key, s: string, id: string): Promise<Note> => plainly(openWithKey(k, s, id).catch(async (e: unknown) => {
  if (!(e instanceof LockError) || noteEpoch(s) >= k.epoch) throw e; const n = await fresher(k).catch(() => null); if (n) return openWithKey(n, s, id);
  // (not when all that's kept is of no use to them, as somebody else's is once they've been put out. When it can't be asked, it's said)
  throw me.peek()?.has.earlier && await earlierKey().then((x) => !!x && (x.open || x.recovery || x.passkey), () => true) ? no('This is sealed with your earlier key. Bring that back in Settings, under Ways back in, to read it.', 'earlier') : e;
}));

/* ---- out ---- */
/** What's kept outside the device's own store, for whoever's signed in: rides, what Astra hasn't sent, and what the older Fitness left. Each is only
 *  opened where there is one, and none of it goes when a sign-in just runs out. A part that doesn't arrive never keeps them in: they're asked, as with one that can't be read, and what it looks after stays here under
 *  their account, for when they're back. */
async function elsewhere(account: string): Promise<{ count(): Promise<number>; /** whether a ride by that id is one of those */ has(ride: string): Promise<boolean>; send(): Promise<void>; forget(): Promise<unknown> }> {
  const orOne = (p: Promise<number>) => p.catch(() => 1), lost = () => 'lost' as const, there = <T>(m: T | 'lost' | null) => m && m !== 'lost' ? m : null;
  const [rides, astra, older] = await Promise.all([ridesHere(), hasDb('inflite2-astra').then((x) => x ? load.quietly(() => import('./screens/astra/left.ts')).catch(lost) : null), hasDb('fitness').then((x) => x ? load.quietly(() => import('./parts/fit/older.ts')).catch(lost) : null)]);
  return {
    // (one that can't be read may have something in it: they're asked, and can still go)
    async count() { return (await Promise.all([...rides.map((db) => orOne(unsaved(db, account))), astra === 'lost' ? 1 : astra ? orOne(astra.left(account)) : 0, older === 'lost' ? 1 : older ? orOne(older.leftHere().then((l) => Number(!!l.changes) + Number(!!l.ride))) : 0])).reduce((a, n) => a + n, 0); },
    async has(id) { return (await Promise.all(rides.map(async (db) => [...await db.rides(account), ...await db.waiting(account)].some((r) => r.id === id)).map((p) => p.catch(() => false)))).includes(true); },
    async send() { if (rides.length) await (await load(() => import('./parts/rides.ts'))).flush(); },
    forget: () => Promise.allSettled([...rides.map((db) => forgetRides(db, account)), there(astra)?.forget(account), there(older)?.forgetOlder(), 'caches' in globalThis && load.quietly(() => import('./parts/map/kept.ts')).then((m) => m.forgetMaps())]),
  };
}
/** For as long as someone would wait without wondering. What isn't done by then goes on by itself. */
const moment = (...going: (Promise<unknown> | undefined)[]) => Promise.race([Promise.allSettled(going), pause(700)]);
/** All that's on this device of whoever's signed in, for when they go from it. Asked for while they still are: afterwards nobody can say whose it was. */
export async function leaving(): Promise<{ /** what's here and not in InFlite */ left(): Promise<number>; /** which of that nothing can send, as it's only half written: parts/half.ts */ half(): Promise<string[]>; /** tries, for five seconds at most */ send(): Promise<void>; /** once InFlite has let them go */ empty(): Promise<void> }> {
  // (in the iPhone app, what's been shared and hasn't got here yet would go too)
  const app = inApp() ? await load(() => import('./native.ts')) : null, more = await elsewhere(me.peek()?.account ?? ''), known = () => { rode = app?.ride.peek()?.id; return app?.lastHere() ?? 0; }; let rode: string | undefined, shared = app ? await Promise.race([app.stillHere().then(known), pause(5000).then(known)]) : 0;
  return {
    // (a ride the app has and this page keeps a line of is one ride; and one that's being recorded is asked about even when nothing of it could be written down)
    async left() { return Math.max(await unsent() + shared + await more.count() - Number(!!rode && await more.has(rode)), Number(!!holding.peek())); }, half,
    async send() { await Promise.race([Promise.all([flush(), online.peek() && loadWaits().then(flush), load.quietly(() => import('./parts/post.ts')).then((p) => p.flush()), more.send()]).catch(() => {}), pause(5000)]); shared = known(); },
    // (nothing of theirs holds anything up after it, and that's how a ride that never got to the disk hears that they've gone)
    async empty() {
      last = null; const rest = moment(letGoHere(), app?.ask('out', {})); await moment(more.forget()); holding.value = null;
      // (emptied without waiting for those: this page may hear it's out before they answer, and it'd be whoever has signed in since who was emptied)
      await signedOut(); await rest;
    },
  };
}
/** What signing out would lose, as things are now. */
export const stillHere = async (): Promise<Lost> => { const all = await leaving(); return lostOf(await all.left(), await all.half()); };
/** Signs this device out and empties it. When something here hasn't been sent, or is waiting for an answer, it gives how many and does nothing, unless `anyway`. */
export async function signOut(anyway = false): Promise<number> {
  // (what the first generation hadn't sent from here gets a last try, and first, as some of it goes with what's sent below. Nothing left of it is lost: it
  //  stays for when they're back, and the way in says so)
  const on = await load.quietly(() => import('./left/find.ts')).then(async (f) => { if (f.early()) return; await f.begin(); return f.found.peek() ? (await load.quietly(() => import('./left/go.ts'))).lastGo(anyway) : undefined; }).catch(() => {}); try { return await out(anyway); } finally { on?.(); }
}
/** The same, saying which of what's here is waiting to be sent and which is only half written, for whoever asks them (`lostBy`, parts/getting-in.ts). Null once they're out. */
export async function leave(anyway = false): Promise<Lost | null> { const n = await signOut(anyway); return n ? lostOf(n, await half()) : null; }
async function out(anyway: boolean): Promise<number> {
  const all = await leaving(); if (await all.left()) { await all.send(); const left = anyway ? 0 : await all.left(); if (left) return left; }
  // (InFlite ends this sign-in's notifications with it. The rest waits for the browser's push company, the app or another tab, and they aren't kept signed in for that: it goes on by itself, or the next page does it)
  const off = forgotten().catch(() => {}); await moment(off);
  // (one that had ended already, or whose answer was lost, is what they asked for. If they're still in, they're told things here again, once it's done being forgotten)
  await call('signout').catch((e: unknown) => { if (failed(e).code === 'signed_out') return; void off.then(stayOn).catch(() => {}); throw e; }); await all.empty(); return 0;
}
