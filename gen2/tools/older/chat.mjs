// The older Chat's part of the stand-in: a month of talk between invented people, sealed as its own app seals it, and answered in its
// shapes (functions/api/pigeon there). It has the keys of whoever nobody's joined as, and works out what two people share from
// those and the other's public one, so a tester's own key never leaves them. Two testers' talk with each other can't be sealed
// for them, so theirs comes and doesn't open. Everything's sealed when it's asked for, the same each time.
import { json, signedOut } from './index.mjs';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, KEEPS = 30 * DAY, TAKES = 300, AT = '/api/pigeon/', TRIO = ['maya', 'tom', 'ada'];
// (nine more, known by a number: Four never comes across)
const MORE = ['four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], ALL = [...TRIO, ...MORE], ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const ways = { words: 'answers with one message’s words changed' };

/* ---- sealing, as its app does ---- */
const te = new TextEncoder(), ECDH = { name: 'ECDH', namedCurve: 'P-256' }, uuid = () => crypto.randomUUID(), b64 = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, unb64 = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const sum = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))), some = async (n, ...of) => (await sum(of.join('|'))).slice(0, n), pub = ({ kty, crv, x, y }) => ({ kty, crv, x, y });
const gcm = async (raw, iv, aad, bytes) => crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), bytes);
const newKey = async () => { const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])).privateKey); return { kty, crv, x, y, d }; };
async function sealTo(base, m, what, v = 2) {
  const salt = await some(16, 'salt', m.type, m.id, m.to), iv = await some(12, 'iv', m.type, m.id, m.to), raw = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('inflight/msg/v1') }, base, 256));
  return JSON.stringify({ v, s: b64(salt), iv: b64(iv), d: b64(await gcm(raw, iv, v === 2 ? `inflight/v2|${m.type}|${m.id}|${m.from}|${m.to}` : `inflight/v1|${m.id}|${m.from}|${m.to}`, te.encode(JSON.stringify(what)))) });
}

/* ---- who there is ---- */
/** Everyone, by who they are and by their id there, with the key each has now. */
function cast(s) {
  // (whoever has an old key of their own there, in accounts-stand.mjs, wrote with that one)
  const keys = { ...s.get('keys'), ...Object.fromEntries(s.people().filter((p) => p.chat).map((p) => [p.who, p.chat])) }, all = new Map(s.people().filter((p) => TRIO.includes(p.who)).map((p) => [p.who, { who: p.who, id: p.id, name: p.name, handle: p.handle, pub: p.pub ?? (keys[p.who] ? pub(keys[p.who]) : null), mine: !p.pub }]));
  MORE.forEach((who, i) => all.set(who, { who, id: `${String(i + 4).padStart(8, '0')}-0000-4000-8000-000000000000`, name: who[0].toUpperCase() + who.slice(1), handle: who, pub: keys[who] ? pub(keys[who]) : null, mine: true }));
  const by = new Map([...all.values()].map((p) => [p.id, p])), bases = new Map();
  /** What two of them share, from the side that's invented. Null: neither is, so only they can know it. `old`: from before Ada's key changed. */
  const base = (a, b, old) => { const k = `${a} ${b} ${old}`; if (!bases.has(k)) bases.set(k, (async () => {
    const was = old && (a === 'ada' || b === 'ada') ? { priv: keys.ada0, other: a === 'ada' ? b : a } : all.get(a).mine ? { priv: keys[a], other: b } : all.get(b).mine ? { priv: keys[b], other: a } : null;
    const theirs = was && (old && was.other === 'ada' ? pub(keys.ada0) : all.get(was.other).pub), bits = was ? await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('jwk', pub(theirs), ECDH, false, []) }, await crypto.subtle.importKey('jwk', was.priv, ECDH, false, ['deriveBits']), 256) : await sum(`nobody ${k}`);
    return crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveBits']); })()); return bases.get(k); };
  return { all, by, base, of: (id) => by.get(id)?.who, id: (who) => all.get(who).id };
}
const pairOf = (a, b) => `u ${[a, b].sort().join(' ')}`, links = (s) => s.get('links') ?? [], between = (all, a, b) => all.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
const friendsOf = (all, me) => all.filter((l) => l.is === 'ok' && (l.a === me || l.b === me)).map((l) => l.a === me ? l.b : l.a), apart = (all, a, b) => between(all, a, b)?.is === 'blocked';
const groupsOf = (s, me) => (s.get('groups') ?? []).filter((g) => g.people.some((p) => p.who === me)), saidIn = (s, k) => s.get(`said/${k}`) ?? [], marksIn = (s, k) => s.get(`marks/${k}`) ?? [];

/* ---- what one person sees ---- */
const landed = (m, who) => m.lands?.[who] ?? m.land, isGone = (m, t) => m.land + KEEPS < t || !!m.fade && !!m.read && Object.keys(m.read).length > 0 && Math.max(...Object.values(m.read)) + m.fade < t;
/** What of a chat is there for them: nothing that's gone, nothing of someone else's that hasn't left yet, and the newest three hundred. */
const seen = (all, me, t) => all.filter((m) => !isGone(m, t) && (m.from === me || m.sent <= t && (!m.to || m.to.includes(me)))).sort((a, b) => a.sent - b.sent).slice(-TAKES);
const fileOf = (m, t) => m.file ? { photo: m.file.gone || m.land + DAY <= t || m.file.opened && m.file.opened + 5 * MIN < t ? 2 : 1, photoSize: m.file.size, once: !!m.file.once, viewedAt: m.file.opened ?? null } : { photo: 0, photoSize: null };
const payload = (m) => ({ t: m.text, ...(m.re ? { q: { id: m.re, from: m.from, t: 'Something that’s gone' } } : {}), ...(m.file ? { [m.file.kind === 'voice' ? 'v' : 'p']: { k: m.file.k, iv: m.file.iv, ...(m.file.kind === 'file' ? { f: 'route.gpx' } : {}) } } : {}) });
const spoilt = (sealed) => { const e = JSON.parse(sealed); return JSON.stringify({ ...e, d: `${e.d[0] === 'A' ? 'B' : 'A'}${e.d.slice(1)}` }); };
async function pairBody(c, m, to, type = 'msg', what = payload(m)) { if (m.ct) return m.ct; const s = await sealTo(await c.base(m.from, to, m.old), { type, id: m.id, from: c.id(m.from), to: c.id(to) }, what, m.v); return m.bad ? spoilt(s) : s; }
async function groupBody(c, m, g, me, type = 'msg', what = payload(m)) {
  if (m.body) return { body: m.body, key: m.keys[me] ?? null };
  const raw = await some(32, 'key', m.id, g.id), iv = await some(12, 'iv', m.id), body = JSON.stringify({ v: 2, iv: b64(iv), d: b64(await gcm(raw, iv, `inflight/group/v2|${type}|${m.id}|${c.id(m.from)}|${g.id}`, te.encode(JSON.stringify(what)))) });
  return { body, key: await sealTo(await c.base(m.from, me, m.old), { type: 'wrap', id: m.id, from: c.id(m.from), to: c.id(me) }, { k: b64(raw), h: b64(await sum(body)) }) };
}
async function pairView(c, m, me, them, t) {
  const other = m.from === me ? them : me, lost = !!m.lost && m.lost <= t, flying = !m.instant && !lost && t < m.land, read = m.read?.[other] ?? null, hidden = (flying || lost) && m.from !== me;
  return { id: m.id, from: c.id(m.from), to: c.id(other), km: 0, instant: !!m.instant, delivered: !flying && !lost && t >= m.sent, gotAt: null, pigeon: 'standard', swift: false, sentAt: m.sent, deliverAt: m.land, expiresAt: flying ? null : m.land + DAY, readAt: read, vanish: m.fade ?? null, waiting: !lost && t < m.sent, scheduled: !!m.booked, ...fileOf(m, t), flying, risky: false, lost, lostAt: lost ? m.lost : null, recalled: false, ct: hidden ? null : await pairBody(c, m, other) };
}
async function groupView(c, m, me, g, t) {
  const mine = m.from === me, on = (who) => t < landed(m, who), flying = mine ? m.to.some(on) : on(me), v = { id: m.id, gid: g.id, from: c.id(m.from), instant: !!m.instant, vanish: m.fade ?? null, pigeon: 'standard', ...fileOf(m, t), sentAt: m.sent, deliverAt: mine ? Math.max(m.sent, ...m.to.map((w) => landed(m, w))) : landed(m, me), flying, lost: false, recalled: false, expiresAt: flying ? null : m.land + DAY };
  const open = mine || !flying ? await groupBody(c, m, g, me) : { body: null, key: null };
  return mine ? { ...v, ...open, flock: m.to.map((w) => ({ to: c.id(w), deliverAt: landed(m, w), flying: on(w), lost: false, lostAt: null, delivered: !on(w), recalled: false, readAt: m.read?.[w] ?? null, viewedAt: null })) } : { ...v, ...open, readAt: m.read?.[me] ?? null };
}
async function markViews(c, s, k, shown, me, them, g) {
  const ids = new Set(shown.map((m) => m.id)), all = links(s), out = [];
  for (const x of marksIn(s, k)) {
    if (!ids.has(x.msg)) continue; const m = shown.find((y) => y.id === x.msg), to = m.from === x.from ? null : m.from; if (g && x.from !== me && (apart(all, me, x.from) || to && apart(all, me, to))) continue;
    const v = { id: x.id, msg: x.msg, from: c.id(x.from), to: to ? c.id(to) : null, sentAt: x.at, deliverAt: x.at, flying: false }, what = { r: x.mark, m: x.msg }; out.push({ ...v, ...(g ? await groupBody(c, x, g, me, 'react', what) : { ct: await pairBody(c, x, x.from === me ? them : me, 'react', what) }) });
  }
  return out;
}
const unreadIn = (shown, me, t) => shown.filter((m) => m.from !== me && !m.lost && landed(m, me) <= t && !m.read?.[me]).length;

async function syncFor(c, s, me, t) {
  const all = links(s), person = (who) => { const p = c.all.get(who); return { id: p.id, handle: p.handle, name: p.name, avatarAt: null }; }, fades = s.get('fades') ?? {}, friends = [], groups = [];
  for (const f of friendsOf(all, me)) { const k = pairOf(me, f), shown = seen(saidIn(s, k), me, t), last = shown.at(-1), v = fades[k]; friends.push({ ...person(f), pub: c.all.get(f).pub, seenAt: null, last: last ? await pairView(c, last, me, f, t) : null, unread: unreadIn(shown, me, t), vanish: v ? { ms: v.ms, by: c.id(v.by), at: v.at } : null, way: 'instant', theirWay: 'instant' }); }
  for (const g of groupsOf(s, me)) { const shown = seen(saidIn(s, `g ${g.id}`), me, t), last = shown.at(-1); groups.push({ id: g.id, name: g.name, createdAt: g.made, muted: g.quiet?.includes(me) ?? false, way: 'instant', members: g.people.map((p) => ({ ...person(p.who), pub: c.all.get(p.who).pub, friend: p.who === me || friendsOf(all, me).includes(p.who), addedBy: c.id(p.by) })), vanish: null, last: last ? await groupView(c, last, me, g, t) : null, unread: unreadIn(shown, me, t) }); }
  const mine = c.all.get(me), waits = all.filter((l) => l.is === 'asked');
  return { now: t, me: { ...person(me), pub: mine.pub, receipts: true, showOnline: true, showTyping: true, pigeons: false }, friends, groups, incoming: waits.filter((l) => l.b === me).map((l) => person(l.a)), outgoing: waits.filter((l) => l.a === me).map((l) => ({ ...person(l.b), name: null })), blocked: all.filter((l) => l.is === 'blocked' && l.a === me).map((l) => ({ id: c.id(l.b), handle: l.b, name: c.all.get(l.b).name })), passkeys: [] };
}
const no = (status, error) => json({ error }, status);

export async function answers(request, s) {
  const url = new URL(request.url); if (!url.pathname.startsWith(AT) || !s.get('links')) return null; const [what, one] = url.pathname.slice(AT.length).split('/'), q = url.searchParams, t = s.now(), { method } = request, does = `${method} ${what}`;
  if (!['GET sync', 'GET messages', 'GET group-messages', 'GET photo', 'GET group-photo', 'GET pins', 'POST pins', 'POST messages', 'POST group-messages', 'POST block', 'DELETE block', 'POST friends', 'POST friends-respond', 'DELETE friends', 'POST react', 'DELETE react'].includes(does)) return null;
  const p = s.who(request); if (!p) return signedOut(); const c = cast(s), me = p.who, all = links(s);
  if (['GET sync', 'GET messages', 'GET group-messages'].includes(does) && q.get('quiet') !== '1') s.note(`It was asked for ${what} without quiet=1, which marks someone as there`);
  if (!c.all.has(me)) return does === 'GET sync' ? json({ now: t, me: { id: p.id, handle: p.handle, name: p.name, avatarAt: null, pub: p.pub, receipts: true, showOnline: true, showTyping: true }, friends: [], groups: [], incoming: [], outgoing: [], blocked: [], passkeys: [] }) : no(403, 'You can only read scrolls from your flock.');
  if (does === 'GET sync') return json(await syncFor(c, s, me, t));
  if (does === 'GET messages') {
    const them = c.of(q.get('with')), k = them && pairOf(me, them); if (!them || !friendsOf(all, me).includes(them)) return no(403, 'You can only read scrolls from your flock.');
    const shown = seen(saidIn(s, k), me, t), other = shown.find((m) => m.land <= t && !m.lost), odd = other && s.wrong('words'); return json({ now: t, tag: 'x', messages: await Promise.all(shown.map((m) => pairView(c, odd && m === other ? { ...m, ct: undefined, text: `${m.text} (changed)` } : m, me, them, t))), fly: [], reacts: await markViews(c, s, k, shown, me, them), lines: [], way: 'instant', theirWay: 'instant' });
  }
  if (does === 'GET group-messages') {
    const g = groupsOf(s, me).find((x) => x.id === q.get('id')); if (!g) return no(404, 'That group isn’t there any more.'); const k = `g ${g.id}`, shown = seen(saidIn(s, k), me, t), since = g.people.find((x) => x.who === me).at, who = (w) => ({ id: c.id(w), name: c.all.get(w).name });
    return json({ now: t, tag: 'x', messages: await Promise.all(shown.map((m) => groupView(c, m, me, g, t))), events: (s.get(`events/${g.id}`) ?? []).filter((e) => e.at >= since).map((e) => ({ at: e.at, kind: e.kind, by: who(e.by), ...(e.name ? { name: e.name } : {}), ...(e.who ? { who: who(e.who) } : {}) })), reacts: await markViews(c, s, k, shown, me, null, g) });
  }
  if (what === 'photo' || what === 'group-photo') {
    const keys = what === 'photo' ? friendsOf(all, me).map((f) => pairOf(me, f)) : groupsOf(s, me).map((g) => `g ${g.id}`), k = keys.find((x) => saidIn(s, x).some((m) => m.id === one)), m = k && saidIn(s, k).find((x) => x.id === one); if (!m?.file || m.from !== me && m.to && !m.to.includes(me)) return no(404, 'No such photo.');
    if (fileOf(m, t).photo !== 1) return no(410, 'This photo has flown away.'); if (m.from !== me && t < landed(m, me)) return no(425, 'This photo is still in flight.');
    if (m.file.once) { s.note('It was asked for a photo that’s to be seen once, which opens it'); if (m.from === me) return no(403, 'A view-once photo can only be opened by who it was sent to.'); s.put(`said/${k}`, saidIn(s, k).map((x) => x.id === one ? { ...x, file: { ...x.file, opened: x.file.opened ?? t } } : x)); }
    return new Response(s.get(`file/${one}`) ? unb64(s.get(`file/${one}`)) : await fileBytes(m), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, no-store' } });
  }
  if (does === 'GET pins') return json({ pins: s.get(`pins/${me}`) ?? null });
  let b, photo = null; try { if ((request.headers.get('content-type') ?? '').startsWith('multipart/form-data')) { const f = await request.formData(); b = JSON.parse(f.get('meta')); photo = new Uint8Array(await f.get('photo').arrayBuffer()); } else b = await request.json(); } catch { return no(400, 'That was malformed.'); }
  if (does === 'POST pins') { s.put(`pins/${me}`, String(b.pins ?? '')); return json({ ok: true }); }
  if (does === 'POST friends') { const x = [...c.all.values()].find((y) => y.handle === String(b.handle ?? '').replace(/^@/, '').toLowerCase()); if (!x || x.who === me) return json({ message: 'No one has that handle. Check the spelling.' }); if (!between(all, me, x.who)) s.put('links', [...all, { a: me, b: x.who, is: 'asked' }]); return json({ message: `Request sent to @${x.handle}.` }); }
  if (what === 'messages' || what === 'group-messages') return say(c, s, me, b, photo, what === 'group-messages', t);
  if (what === 'react') return react(c, s, me, b, method, t);
  const them = c.of(b.id); if (!them || them === me) return no(404, 'There’s no one like that to block.');
  if (does === 'POST friends-respond') { s.put('links', all.flatMap((l) => l.a === them && l.b === me && l.is === 'asked' ? b.accept ? [{ ...l, is: 'ok' }] : [] : [l])); return json({ ok: true }); }
  const l = between(all, me, them), rest = all.filter((x) => x !== l);
  if (does === 'POST block') s.put('links', l?.is === 'blocked' && l.a === them ? all : [...rest, { a: me, b: them, is: 'blocked' }]); else if (does === 'DELETE block') { if (l?.is === 'blocked' && l.a === me) s.put('links', rest); } else if (l && l.is !== 'blocked') s.put('links', rest);
  return json({ ok: true });
}
/** Every id there is, so that nothing's sent twice. */
const taken = (s, id) => s.list('said/').some(([, l]) => l.some((m) => m.id === id)) || s.list('marks/').some(([, l]) => l.some((m) => m.id === id));
async function say(c, s, me, b, photo, group, t) {
  if (!ID.test(b.id ?? '')) return no(400, 'That scroll was malformed.'); const sealed = String(group ? b.body ?? '' : b.ct ?? ''); if (sealed.length < 20 || sealed.length > 70_000) return no(400, 'That scroll is too long.'); if (b.instant !== true) return no(409, 'Set your location in Account before sending pigeons.');
  const at = b.landAt == null ? null : Number(b.landAt); if (group && at !== null) return no(400, 'Pick when it arrives in a chat with one friend.'); if (at !== null && !(at > t && at <= t + 30 * DAY)) return no(400, 'Pick a time in the next 30 days.'); if (taken(s, b.id)) return no(409, group ? 'That message was already sent.' : 'That scroll was already sent.');
  const g = group ? groupsOf(s, me).find((x) => x.id === b.group) : null, them = group ? null : c.of(b.to), all = links(s), when = at ?? t; if (group ? !g : !them || !friendsOf(all, me).includes(them)) return group ? no(404, 'That group isn’t there any more.') : no(403, 'You can only send messages to friends.');
  const keys = b.keys ?? {}; if (g && (Object.keys(keys).length !== g.people.length || g.people.some((p) => typeof keys[c.id(p.who)] !== 'string'))) return no(409, 'Someone joined or left the group. Try again.');
  const k = g ? `g ${g.id}` : pairOf(me, them), m = { id: b.id, from: me, sent: when, land: when, instant: true, ...(at === null ? {} : { booked: true }), ...(g ? { body: sealed, keys: Object.fromEntries(Object.entries(keys).map(([id, w]) => [c.of(id), w])), to: g.people.map((p) => p.who).filter((w) => w !== me && !apart(all, me, w)) } : { ct: sealed }), ...(photo ? { file: { kind: 'photo', size: photo.length, once: b.once !== false } } : {}), ...(!g && s.get('fades')?.[k] ? { fade: s.get('fades')[k].ms } : {}) };
  // (as many bytes as it keeps under one name)
  if (photo && photo.length < 1_300_000) s.put(`file/${m.id}`, b64(photo)); s.put(`said/${k}`, [...saidIn(s, k), m]); return json({ message: g ? await groupView(c, m, me, g, t) : await pairView(c, m, me, them, t) });
}
async function react(c, s, me, b, method, t) {
  const k = [...friendsOf(links(s), me).map((f) => pairOf(me, f)), ...groupsOf(s, me).map((g) => `g ${g.id}`)].find((x) => saidIn(s, x).some((m) => m.id === b.msg)); if (!k) return no(404, 'That message isn’t there any more.'); const rest = marksIn(s, k).filter((x) => !(x.msg === b.msg && x.from === me));
  if (method === 'DELETE') { s.put(`marks/${k}`, rest); return json({ ok: true }); } if (!ID.test(b.id ?? '') || taken(s, b.id)) return no(409, 'That reaction was already sent.');
  s.put(`marks/${k}`, [...rest, { id: b.id, msg: b.msg, from: me, at: t, ...(b.group ? { body: b.body, keys: Object.fromEntries(Object.entries(b.keys ?? {}).map(([id, w]) => [c.of(id), w])) } : { ct: b.ct }) }]); return json({ ok: true });
}

/* ---- what's in it ---- */
const SIZE = 24_000;
/** The same bytes each time, for one message. A real one would be a picture: this is only to see that every byte comes. */
const plainOf = (id) => { const b = new Uint8Array(SIZE); for (let i = 0; i < SIZE; i++) b[i] = (id.charCodeAt(i % 36) * 31 + i) & 255; return b; };
const fileBytes = async (m) => new Uint8Array(await gcm(unb64(m.file.k), unb64(m.file.iv), `inflight/${m.file.kind === 'voice' ? 'voice' : 'photo'}/v1|${m.id}`, plainOf(m.id)));
const file = (kind, more = {}) => ({ kind, size: SIZE + 16, once: false, k: b64(crypto.getRandomValues(new Uint8Array(32))), iv: b64(crypto.getRandomValues(new Uint8Array(12))), ...more });
const LINES = ['Are you about on Saturday?', 'Yes, from ten', 'I’ll bring the map', 'It rained the whole way', 'See you there', 'Running ten minutes late', '<b>not bold</b> & not a link', 'Grüße, 你好, مرحبا, 👋🏽'];

/** A month of it, from nothing: twelve hundred messages, and one of everything that's hard to bring across. */
export async function seed(s) {
  const t = s.now(), keys = {}; for (const who of [...ALL, 'ada0']) keys[who] = await newKey(); s.put('keys', keys);
  const joined = new Set(s.people().filter((p) => p.pub).map((p) => p.who)), c = cast(s), add = (k, all) => s.put(`said/${k}`, all), marks = new Map(), mark = (k, m, from, at, text) => { marks.set(k, [...marks.get(k) ?? [], { id: uuid(), msg: m.id, from, at, mark: text }]); };
  s.put('links', [['maya', 'tom'], ['maya', 'ada'], ['maya', 'four'], ['tom', 'ada'], ['tom', 'five']].map(([a, b]) => ({ a, b, is: 'ok' })).concat([{ a: 'seven', b: 'maya', is: 'asked' }, { a: 'maya', b: 'eight', is: 'asked' }, { a: 'maya', b: 'nine', is: 'blocked' }]));
  /** So many between these, evenly from a month ago to an hour ago, taking turns. */
  const talk = (n, from, to) => Array.from({ length: n }, (_, i) => { const sent = Math.floor(t - 29 * DAY + i * ((29 * DAY - 6 * HOUR) / n)), by = from[(i * 7 + (i >> 2)) % from.length]; return { id: uuid(), from: by, sent, land: sent, instant: true, text: LINES[i % LINES.length], read: Object.fromEntries(to(by).map((w) => [w, sent + 5 * MIN])), ...(from.length > 2 || to.group ? { to: to(by) } : {}) }; });
  const other = (a, b) => (by) => [by === a ? b : a], k1 = pairOf('maya', 'tom'), k2 = pairOf('maya', 'ada'), k3 = pairOf('maya', 'four'), k4 = pairOf('tom', 'ada'), one = (from, back, o = {}) => ({ id: uuid(), from, sent: Math.floor(t - back), land: Math.floor(t - back), instant: true, text: 'One more thing', ...o });

  // Maya and Tom: more than it gives at once, the first few sealed as they once were, and near the end one of each kind.
  const mt = talk(400, ['maya', 'tom'], other('maya', 'tom')); for (const m of mt.slice(100, 105)) m.v = 1; mt[210].re = uuid(); mt[220].bad = true; mt[230].file = file('photo', { gone: true });
  mt.push(one('tom', 5 * HOUR, { file: file('photo'), read: { maya: t - 4 * HOUR } }), one('maya', 4.8 * HOUR, { file: file('file'), read: { tom: t - 4 * HOUR } }), one('tom', 4.6 * HOUR, { file: file('voice'), read: { maya: t - 4 * HOUR } }), one('tom', 4.4 * HOUR, { file: file('photo', { once: true }), read: { maya: t - 4 * HOUR } }), one('maya', 4.2 * HOUR, { file: file('photo', { once: true }) }),
    // (a letter that came after something newer had been read; one that never arrived; and two still on their way, with one booked for the day after tomorrow)
    one('tom', 6 * HOUR, { instant: false, land: Math.floor(t - 20 * MIN), text: 'By the slow way' }), one('maya', 3.9 * HOUR, { instant: false, land: Math.floor(t - 2 * HOUR), lost: Math.floor(t - 3 * HOUR) }), one('tom', 2 * HOUR, { instant: false, land: t + HOUR, text: 'Landing in an hour' }), one('maya', 1.9 * HOUR, { instant: false, land: t + HOUR, text: 'So is this' }), one('maya', -2 * DAY, { booked: true, text: 'For Friday' }),
    one('tom', 50 * MIN, { text: 'You there?' }), one('tom', 49 * MIN, { text: 'Hello?' }), one('tom', 48 * MIN)); add(k1, mt);
  mark(k1, mt[390], 'maya', t - 3 * HOUR, '❤️'); mark(k1, mt[391], 'tom', t - 3 * HOUR, '😂'); mark(k1, mt[392], 'tom', t - 3 * HOUR, '👍');
  // Maya and Ada: Ada's key changed halfway, and what's been said these three days goes a week after it's read.
  const ma = talk(260, ['ada', 'maya'], other('maya', 'ada')); ma.slice(0, 130).forEach((m) => { m.old = true; }); for (const m of ma) if (m.sent > t - 3 * DAY) m.fade = 7 * DAY; add(k2, ma); s.put('fades', { [k2]: { ms: 7 * DAY, by: 'ada', at: t - 3 * DAY } }); mark(k2, ma[250], 'ada', t - 5 * HOUR, '🎉');
  add(k3, talk(80, ['four', 'maya'], other('maya', 'four'))); add(k4, talk(110, ['tom', 'ada'], other('tom', 'ada')));
  // The walk, which is everyone, and one of two. (What a tester says to a group is locked with their own key for themselves as well, so the others do the talking there)
  const talkers = (all) => all.filter((w) => !joined.has(w)), made = Math.floor(t - 29 * DAY - HOUR), walk = { id: uuid(), name: 'Saturday walk', made, quiet: ['ada'], people: ALL.map((who) => ({ who, by: who === 'four' || who === 'five' ? 'tom' : 'maya', at: made })) }, two = { id: uuid(), name: 'The shed', made, people: ['four', 'maya'].map((who) => ({ who, by: 'four', at: made })) }; s.put('groups', [walk, two]);
  const rest = (g) => Object.assign((by) => g.people.map((p) => p.who).filter((w) => w !== by && !apart(links(s), by, w)), { group: true }), gw = talk(290, talkers(ALL), rest(walk)), g2 = talk(47, talkers(['four', 'maya']), rest(two)); for (const m of gw.slice(-2)) m.read = {}; gw[288].from === 'maya' && (gw[288].from = 'four'); gw[280].from = 'five'; gw[280].to = rest(walk)('five'); add(`g ${walk.id}`, gw); add(`g ${two.id}`, g2);
  s.put(`events/${walk.id}`, [{ at: made, kind: 'create', by: 'maya' }, ...walk.people.filter((p) => p.who !== 'maya').map((p) => ({ at: made, kind: 'add', by: p.by, who: p.who })), { at: t - 10 * DAY, kind: 'rename', by: 'tom', name: 'Saturday walk' }, { at: t - 9 * DAY, kind: 'way', by: 'tom', name: 'instant' }]); s.put(`events/${two.id}`, [{ at: made, kind: 'create', by: 'four' }, { at: made, kind: 'add', by: 'four', who: 'maya' }]);
  // (Maya's blocked Nine, so she isn't shown Nine's mark, and everyone else is)
  mark(`g ${walk.id}`, gw[280], 'nine', t - 5 * HOUR, '👍'); mark(`g ${walk.id}`, gw[280], 'ten', t - 5 * HOUR, '😮'); if (!joined.has('maya')) mark(`g ${walk.id}`, gw[280], 'maya', t - 5 * HOUR, '❤️'); for (const [k, all] of marks) s.put(`marks/${k}`, all);
  const both = TRIO.filter((w) => joined.has(w)).map((w) => c.all.get(w).name); return `1,200 messages over 30 days between Maya, Tom, Ada and nine more, who go by numbers. Four never comes across. Ada’s key changed halfway, so what she and Maya said before then opens only on a device that knew the one before, and one of Tom’s and Maya’s never opens.${both.length > 1 ? ` ${both.slice(0, -1).join(', ')} and ${both.at(-1)} have all joined, and only they have their keys: what they’d said to each other comes across and won’t open.` : ''}`;
}

/** What people who still have only the older Chat do next. */
export async function later(s) {
  const t = s.now(), k1 = pairOf('maya', 'tom'), k2 = pairOf('maya', 'ada'), put = (k, all) => s.put(`said/${k}`, [...saidIn(s, k), ...all]), one = (from, i, text, o = {}) => ({ id: uuid(), from, sent: t - 10 + i, land: t - 10 + i, instant: true, text, ...o }), walk = (s.get('groups') ?? []).find((g) => g.name === 'Saturday walk');
  put(k1, [one('tom', 0, 'Still in the old one'), one('tom', 1, 'Are you getting these?'), one('tom', 2, 'Never mind')]); put(k2, [one('ada', 0, 'Me too')]);
  const m = marksIn(s, k1), kept = m.filter((x, i) => i !== 2 && x.from !== 'tom'), changed = m.find((x) => x.from === 'tom'); s.put(`marks/${k1}`, [...kept, ...(changed ? [{ ...changed, id: uuid(), at: t, mark: '🙏' }] : [])]);
  if (walk) put(`g ${walk.id}`, [one('four', 0, 'Who’s in for Saturday?', { to: walk.people.map((p) => p.who).filter((w) => w !== 'four') })]);
  return 'Tom sent Maya three more and changed a mark of his to another, and took one off. Ada sent Maya one, and Four asked the walkers something.';
}

/** What each of the three would find there now. */
export function holds(s) {
  const t = s.now(), c = cast(s), out = {}; for (const me of TRIO) { const talks = [...friendsOf(links(s), me).map((f) => pairOf(me, f)), ...groupsOf(s, me).map((g) => `g ${g.id}`)], all = talks.map((k) => [k, seen(saidIn(s, k), me, t)]), n = c.all.get(me).name; out[`${n}’s chats`] = talks.length; out[`${n}’s messages`] = all.reduce((x, [, l]) => x + l.length, 0); out[`${n}’s waiting to go`] = all.reduce((x, [, l]) => x + l.filter((m) => m.booked && m.from === me && m.sent > t).length, 0); }
  out.Marks = s.list('marks/').reduce((x, [, l]) => x + l.length, 0); return out;
}
