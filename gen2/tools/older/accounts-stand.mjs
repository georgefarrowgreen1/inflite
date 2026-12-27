// Who's in the stand-in, and InFlite 2's own way in to them: what 1.0's functions/_gen2.js answers at /api/account/gen2/, in its shapes (the
// tests of identity have the same in memory, services/identity/test/support/gen1.ts). It's part of the stand-in whatever else is: everything
// there is somebody's. Until it's filled there are three plain people, Maya, Tom and Ada. Filled, each is a different kind of person to bring across:
//   Maya  a passkey that works here, and an address she's proved       Tom   a password and a proved address, and no passkey
//   Ada   a passkey for the older address, and nobody proved hers      Bea   a passkey, and one of a kind no browser uses here
//   Kit   asks to be deleted there, later, and then is                 Sam   made from here, for Chat, so there's nobody to bring
//   Noor  joins later, so nobody has looked for her yet
// Someone who joins staging with one of those names is them, and is left as they are when it's filled again.
import { json } from './index.mjs';

const BRIDGE = '/api/account/gen2/', TRIO = ['maya', 'tom', 'ada'], ALL = [...TRIO, 'sam', 'kit', 'noor', 'bea'], HERE = '2-next.inflite.ai', OLDER = 'georgefarrowgreen.com', DAY = 864e5;
export const invented = (who) => ({ id: `${String(ALL.indexOf(who) + 1).repeat(8)}-0000-4000-8000-000000000000`, who, name: who[0].toUpperCase() + who.slice(1), handle: who, email: `${who}@home.example`, made: false, pub: null, joined: false, authAt: 0, cookie: null, bearer: null });
/** The three there are before it's filled. */
export const three = () => TRIO.map(invented);
const url64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''), some = (n) => crypto.getRandomValues(new Uint8Array(n));
export const token = () => url64(some(32));

/* ---- old Chat keys ---- */
// Tom's, as the first InFlite's own app locked it with each of his two passwords: that takes seconds and a file of its own, so it was done once, by hand. (Everyone else's is new each time)
export const PASSWORDS = ['kites on saturday', 'kites on sunday'];
const TOMS = { kty: 'EC', crv: 'P-256', x: 'y-tFVBmf1Sx6pmUnR624HxunZJp2UeH5XTXX1oTuNwQ', y: '7wE4AFJCyWFavTFOSa7Aot_eRmO1DQUB0DhcUEyPAmw', d: 'Oj2tuDucUf0fWsKhPlO8uNOYFXHuXf-95cr1i-SrCL0' };
const LOCKED = [
  { salt: 'a2:0KV4nj4Ee3ERXIDoKJBASg', vault: '{"v":1,"iv":"iCi/oJBeVEOWpeXs","d":"okXIjXdjmE0Ytu3/0Xl9ODz68kV1px9TPMNLoRIwhOidp/MHBvYSVkv941tT3UkS7qY5394b37v5+CRgpi95kO3lbOSlrjie2OAWEGD2lTduT5xIla7Jtz8ebTfGwnjCaw8jZZNQyWnQ6zAgiUKvXA8bQg0d/mPa8Sbqsd/8bTvzRXa5ds85XOGMN47FASPtk1Wk9zT3pAd7p2Z/G+qxlnIP2T80xOAUrX3Rlhk2WLiYoUzn7SAN7M+75BvOzuiyyg0DDTRdXA+wITVHYM8O7va5moTXcqwMUVyk1prcdfpvMbW1mb4YRT7UZFjA"}' },
  { salt: 'a2:mXNgz1i_zAAibj8HFSZA6g', vault: '{"v":1,"iv":"PIjGiABpX7DOm8Ml","d":"vaBoU4RnAZue9/kLp+NhpIiKTX8vPme/6aAktS0uGrQM5YZcfo9tx1X2GEx61OQaid6IGoNn4zZBwcnIPmbYeqdpRacanXtwzDZ1XO20kiOosyFoUjZumwfKNOzEdOtx/oWrlkBYa/dEv+EiW7kDIcTGlbTBVhHVVUkzKuHWF+TGoyVUUEsoQ83F0uV/13ngy7ahjq6IbpO5y7hzkg8TyZSEvkhkE+lNBJZvL4E1H/YAI9LeweZ+adqBMfJhnCEz1xnB9q6EajyKihw9WzrGYlpeOOMFE97xL7+kdZ1AUqnQoEAY1GdHyJkdwl4B"}' },
];
const pubOf = ({ kty, crv, x, y }) => ({ kty, crv, x, y }), kindOf = (name) => [{ name, namedCurve: 'P-256' }, true, name === 'ECDH' ? ['deriveBits'] : ['sign', 'verify']];
const newKey = async () => { const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(...kindOf('ECDH'))).privateKey); return { kty, crv, x, y, d }; };
/** A passkey, with the Chat key locked by it. Whatever it's a key to is thrown away at once, so nobody can sign in with one: a test gives someone one it holds. */
async function passkey(chat, now, rp = HERE, alg = -7) {
  const iv = some(12), lock = await crypto.subtle.importKey('raw', some(32), 'AES-GCM', false, ['encrypt']), d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('inflight/vault/v1') }, lock, new TextEncoder().encode(JSON.stringify({ ecdh: chat })));
  return { id: url64(some(20)), publicKey: url64(await crypto.subtle.exportKey('spki', (await crypto.subtle.generateKey(...kindOf('ECDSA'))).publicKey)), alg, count: 0, rp, label: 'iPhone', createdAt: now - 90 * DAY, vault: JSON.stringify({ v: 1, iv: btoa(String.fromCharCode(...iv)), d: btoa(String.fromCharCode(...new Uint8Array(d))) }) };
}

/* ---- its answers ---- */
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64, passkeysOf = (p) => (p.passkeys ?? []).map((k) => k.id);
const gone = () => json({ error: 'That account isn’t here any more.', field: 'account' }, 404), deleting = () => json({ error: 'This account is being deleted.', field: 'deleting' }, 403), unread = () => json({ error: 'That isn’t something this can read.' }, 400);
/** What's this file's to answer. Another part may have something of its own there (where a calendar's kept is the diary's). */
const ASKED = ['adopt', 'create', 'session', 'rename', 'alive', 'end', 'remove'];
/** Someone with that first name whom nobody has joined as. */
const free = (all, name) => all.find((p) => !p.joined && p.who === name.trim().split(/\s+/)[0].toLowerCase());
/** Only what everyone has: what somebody had there goes when they're made afresh from here. */
const plain = ({ id, who, name, handle, email, made, pub, joined, authAt, cookie, bearer, browser }) => ({ id, who, name, handle, email, made, pub, joined, authAt, cookie, bearer, browser });
/** (`state.all` and `state.keep` are everyone, with their sign-ins, for this part alone: index.mjs) */
export async function answers(request, state) {
  const at = new URL(request.url).pathname, path = at.startsWith(BRIDGE) && at.slice(BRIDGE.length); if (!ASKED.includes(path) || request.method !== 'POST') return null; const b = await request.json().catch(() => null), all = state.all(), a = all.find((p) => p.id === b?.id), keep = (list = all) => state.keep(list);
  if (!b || path !== 'adopt' && path !== 'alive' && !isId(b.id) || (path === 'create' || path === 'rename') && typeof b.name !== 'string') return unread();
  switch (path) {
    // (by a passkey: InFlite 2 hasn't seen it used yet, so nothing that's locked is given)
    case 'adopt': {
      const by = b.passkey ? all.find((p) => !p.deleting && passkeysOf(p).includes(b.passkey)) : state.who(request), p = by && all.find((x) => x.id === by.id), v = b.vaults && !b.passkey; if (!p) return json({ signedIn: false });
      return json({ signedIn: true, id: p.id, name: p.name, handle: p.handle, email: p.proved === false ? null : p.email, authAt: b.passkey ? 0 : p.authAt, pub: p.pub ?? (p.chat ? pubOf(p.chat) : null), made: p.made, password: p.password ?? !p.made, salt: v ? p.salt ?? null : null, vault: v ? p.vault ?? (p.made ? '' : null) : null, passkeys: (p.passkeys ?? []).map((k) => ({ ...k, vault: v ? k.vault : null })) });
    }
    case 'create': {
      if (a) return a.made && JSON.stringify(a.pub) === JSON.stringify(b.pub) ? json({ id: a.id, handle: a.handle }) : json({ error: 'That account already exists.', field: 'account' }, 409);
      const as = free(all, b.name), base = b.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 15), taken = (h) => all.some((p) => p.handle === h); let n = 1000, handle = as?.handle ?? base; if (!as && (base.length < 3 || taken(base))) do handle = `member_${n++}`; while (taken(handle));
      const p = { ...as ? plain(as) : { who: b.id, handle, authAt: 0, cookie: null, bearer: null }, id: b.id, name: b.name, email: null, made: true, pub: b.pub, joined: true }; keep(as ? all.map((x) => x === as ? p : x) : [...all, p]); return json({ id: p.id, handle }, 201);
    }
    case 'session': {
      if (!a) return gone(); if (a.deleting) return deleting(); const passkeys = passkeysOf(a); if (b.had) { if (b.had !== a.bearer) return json({ ended: true, passkeys }); if (b.proved) { a.authAt = state.now(); keep(); } return json({ same: true, passkeys }); }
      Object.assign(a, { cookie: token(), bearer: token(), authAt: b.proved ? state.now() : 0 }); keep(); return json({ cookie: a.cookie, bearer: a.bearer, passkeys });
    }
    // (someone who's nobody yet, and is called Maya from now on, has her things from now on)
    case 'rename': { if (!a) return gone(); if (a.deleting) return deleting(); const as = a.who === a.id && free(all, b.name); keep(as ? all.flatMap((p) => p === a ? [] : p === as ? [{ ...plain(a), who: as.who, handle: as.handle, name: b.name }] : [p]) : all.map((p) => p === a ? { ...a, name: b.name } : p)); return json({ ok: true, name: b.name }); }
    // (one id that isn't one, and it answers for none of them, as the first InFlite does)
    case 'alive': { if (!Array.isArray(b.ids) || b.ids.length > 200 || !b.ids.every(isId)) return unread(); const how = new Map(all.map((p) => [p.id, p.deleting ? 'deleting' : 'alive'])), of = (x) => [...new Set(b.ids)].filter((id) => how.get(id) === x); return json({ alive: of('alive'), deleting: of('deleting'), gone: of(undefined) }); }
    // (only InFlite 2's own sign-in there, unless it's all of them: a browser's is another)
    case 'end': if (a) { a.cookie = a.bearer = null; if (b.all) a.browser = null; keep(); } return json({ ok: true });
    case 'remove': { if (!a?.made) return json({ removed: false }); const as = a.joined && (state.get('cast') ?? three()).find((p) => p.who === a.who); keep(all.flatMap((p) => p !== a ? [p] : as ? [beside(as, all)] : [])); return json({ removed: true }); }
  }
}

/* ---- who's in it ---- */
/** Those who could be brought, as the first InFlite's own database is asked for them: not one made from here, nor one being deleted. */
export const there = (all) => all.filter((p) => !p.made && !p.deleting).map((p) => p.id);
/** One of them beside everyone else there. Somebody may have joined and gone by that name in Chat before there was a part for them. */
const beside = (p, all) => all.some((x) => x.who !== p.who && x.handle === p.handle) ? { ...p, handle: `${p.handle}_there` } : p;
/** Changes who's there, and who each would be again if whoever joined as them were removed. `f` never sees anyone who's joined. */
const change = (state, f) => { state.keep(state.all().flatMap((p) => p.joined ? [p] : f(p))); state.put('cast', state.get('cast').flatMap(f)); };
const join = (all, and = 'and') => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} ${and} ${all.at(-1)}`;

export async function seed(state) {
  const t = state.now(), was = state.all(), keys = Object.fromEntries(await Promise.all(ALL.map(async (who) => [who, who === 'tom' ? TOMS : await newKey()]))), lock = (who, ...o) => passkey(keys[who], t, ...o), one = (who, o) => ({ ...invented(who), password: false, chat: keys[who], ...o });
  const cast = [
    one('maya', { passkeys: [await lock('maya')] }), one('tom', { password: true, ...LOCKED[0] }), one('ada', { proved: false, passkeys: [await lock('ada', OLDER)] }), { ...invented('sam'), email: null, made: true, pub: pubOf(keys.sam) },
    one('kit', { passkeys: [await lock('kit')] }), one('bea', { passkeys: [await lock('bea'), await lock('bea', OLDER, -8)] }),
  ];
  // (their sign-ins go on: ended here, InFlite 2 would take it for their own doing and sign them out)
  const had = new Map(was.map((p) => [p.who, p])), still = (p) => { const x = had.get(p.who); return x?.joined ? x : x?.id === p.id ? { ...p, authAt: x.authAt, cookie: x.cookie, bearer: x.bearer, ...(x.browser ? { browser: x.browser } : {}) } : p; };
  state.put('cast', cast); const others = was.filter((p) => p.joined && !cast.some((x) => x.who === p.who)); state.keep([...cast.map((p) => beside(still(p), others)), ...others]); const here = cast.filter((p) => had.get(p.who)?.joined).map((p) => p.name), out = cast.filter((p) => !p.made && !here.includes(p.name)).map((p) => p.name);
  return `${out.length ? `${join(out)} ${out.length === 1 ? 'has an account' : 'have accounts'} there, and nobody here has their things yet. ` : ''}${here.length ? `${join(here)} joined here, so ${here.length === 1 ? 'is' : 'are'} as they were. ` : ''}${here.includes('Tom') ? '' : `Tom’s password there is “${PASSWORDS[0]}”.`}`.trim();
}
/** What happens there afterwards, a step at a time. */
export async function later(state) {
  const n = state.get('later') ?? 0, been = state.all(), can = (who) => been.some((p) => p.who === who && !p.joined), did = []; state.put('later', n + 1);
  if (n === 0) {
    const key = await newKey(), noor = { ...invented('noor'), password: false, chat: key, passkeys: [await passkey(key, state.now())] }; state.put('cast', [...state.get('cast'), noor]); if (!been.some((p) => p.who === 'noor')) { state.keep([...been, beside(noor, been)]); did.push('Noor has joined the older InFlite, and nobody here has been told of her.'); }
    if (can('kit')) did.push('Kit has asked to be deleted there.'); if (can('tom')) did.push(`Tom has changed his password there to “${PASSWORDS[1]}”: a copy of his old Chat key made before now still opens with the one before.`);
    change(state, (p) => p.who === 'kit' ? [{ ...p, deleting: true, cookie: null, bearer: null, browser: null }] : p.who === 'tom' ? [{ ...p, ...LOCKED[1] }] : [p]);
  } else if (n === 1) { if (can('kit')) did.push('Kit’s account there has gone.'); change(state, (p) => p.who === 'kit' ? [] : [p]); }
  return did.join(' ') || 'nothing more happens there. Fill it again to start afresh.';
}
export function holds(state) {
  const all = state.all(), n = (f) => all.filter(f).length;
  return { 'Accounts there': there(all).length, 'Being deleted': n((p) => p.deleting), 'Made from here': n((p) => p.made), Passkeys: all.reduce((x, p) => x + passkeysOf(p).length, 0), 'Old Chat keys': n((p) => p.vault || p.passkeys?.some((k) => k.vault)) };
}
