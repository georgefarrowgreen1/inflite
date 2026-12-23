// The owner's side: signing in with their own passkey when nothing else answers, and saying what's happening. InFlite's front door
// tells this page beforehand which passkeys are theirs, so nothing of InFlite's is asked while they use it.
import { Refused, statusOf, statusRoutes, StatusPart, type StatusRoute, type StatusRoutes } from '@inflite/contract';
import { hashText, newId, secret, unb64u, type Handlers } from '@inflite/server';
import { checkUsed, idOf, toProve, type Algorithm, type Credential } from '@inflite/server/webauthn.ts';
import { broke, DAY, HOUR, MIN, type Env } from './env.ts';
import { partOf } from './list.ts';
import { add, begin, incidentOf, must, seen, sure, type Update } from './save.ts';
import { first, unfirst } from './subs.ts';
import { say, test, type Note } from './tell.ts';
import { STAGES } from './words.ts';

const ok = { ok: true as const };

/* ---- whose it is ---- */
/** What only InFlite's front door may ask. The whole list each time: a passkey that isn't in it any more is let go, and since a sign-in
 *  here doesn't say which it was made with, all of them end with it. (How often each has been used is counted here by itself: InFlite's
 *  uses and this page's aren't the same ones, so only a new one starts from InFlite's) */
export const inside: Handlers<'status', Env> = {
  async 'status.owners'({ env: { DB: db }, body }) {
    const keys = JSON.stringify(body.keys), theirs = "SELECT value ->> 'id' FROM json_each(?1)";
    await db.batch([
      db.prepare(`DELETE FROM seats WHERE EXISTS (SELECT 1 FROM owners WHERE id NOT IN (${theirs}))`).bind(keys), db.prepare(`DELETE FROM owners WHERE id NOT IN (${theirs})`).bind(keys),
      db.prepare("INSERT INTO owners (id, key, alg, count) SELECT value ->> 'id', value ->> 'key', value ->> 'alg', value ->> 'count' FROM json_each(?1) WHERE true ON CONFLICT (id) DO UPDATE SET key = excluded.key, alg = excluded.alg").bind(keys),
    ]); return ok;
  },
};
const SEAT = '__Host-status', SITS = 12 * HOUR, ASKED = 5 * MIN;
/** (two of one name could be another site's doing, so they count as none) */
function seatOf(r: Request): string | null { const all = (r.headers.get('cookie') ?? '').split(';').map((x) => x.trim()).filter((x) => x.startsWith(`${SEAT}=`)); return all.length === 1 ? all[0]!.slice(SEAT.length + 1) || null : null; }
async function sits(r: Request, env: Env, now: number): Promise<boolean> { const had = seatOf(r); return !!had && !!await env.DB.prepare('SELECT 1 FROM seats WHERE hash = ?1 AND expires > ?2').bind(await hashText(had), now).first(); }
/** Whether it's the owner who's looking, for the page to draw their part. Never a page that fails: if it can't be told, it isn't. */
export const signedIn = (r: Request, env: Env): Promise<boolean> => sits(r, env, Date.now()).catch((e) => { broke('seat', e); return false; });
/** Only this page's own script may change anything here. Another address on inflite.ai is another site. */
function ownPage(r: Request, env: Pick<Env, 'ORIGINS'>): void {
  const from = r.headers.get('origin'); if (from !== new URL(r.url).origin || !originsOf(env).includes(from)) throw new Refused('not_allowed', 'That didn’t come from this page.');
}
const originsOf = (env: Pick<Env, 'ORIGINS'>) => env.ORIGINS.split(',').map((x) => x.trim()).filter(Boolean);
/** The address someone asks from, for counting. One IPv6 home is a /64. */
function from(r: Request): string {
  const ip = r.headers.get('cf-connecting-ip') ?? 'local'; if (!ip.includes(':')) return ip;
  const [a = '', b] = ip.split('::'), head = a.split(':').filter(Boolean), tail = b?.split(':').filter(Boolean) ?? []; return [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':');
}
/** What the browser says it was asked. It's only believed once the passkey has signed it (`checkUsed`). */
function challengeOf(c: Credential): string { try { const x = (JSON.parse(new TextDecoder().decode(unb64u((c.response as { clientDataJSON: string }).clientDataJSON))) as { challenge?: unknown }).challenge; return typeof x === 'string' ? x : ''; } catch { return ''; } }

/* ---- what they say ---- */
/** The same thing said again this soon is one press that was sent twice, on a bad connection. */
const TWICE = 10 * MIN, TRIES = 3;
const GONE = () => new Refused('not_found', 'That isn’t here any more.'), CHANGED = () => new Refused('changed_elsewhere', 'This has just changed. Look at it again.');
/** In the order they're listed, and each once. */
const inOrder = (parts: readonly StatusPart[]) => StatusPart.options.filter((p) => parts.includes(p));
/** (the owner's own browsers and everyone's, but no email: they've just written it) What was still to go about the same thing is left out, as this says more, but not what the clock says of several at once. */
const telling = (db: D1Database, about: string, now: number, n: Omit<Note, 'at' | 'tag'> & { at?: string }) => [
  db.prepare("DELETE FROM tell WHERE way IN ('own', 'subs') AND substr(id, 1, ?2) = ?1 AND note ->> 'of' IS NULL").bind(about, about.length), ...say(db, `${about}:${now}`, { at: `/i/${about}`, tag: about, ...n }, now, ['own', 'subs']),
];
const LONDON = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'long' }), CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
/** "Wed 23 December, 22:00 to 22:30". With its day, since a notice may be read much later. */
export function span(from: number, to: number): string { const day = (t: number) => LONDON.format(t).replace(',', ''), end = CLOCK.format(to); return `${day(from)}, ${CLOCK.format(from)} to ${day(from) === day(to) ? end : `${end} on ${day(to)}`}`; }

/* ---- its routes ---- */
export type OwnerRoute = Extract<StatusRoute, `owner.${string}`>;
type Body<N extends OwnerRoute> = StatusRoutes[N] extends { body: { _output: infer B } } ? B : undefined;
interface Asked<N extends OwnerRoute> { r: Request; env: Env; db: D1Database; now: number; id: string; body: Body<N>; cookie(value: string, lasts: number): void }
const did: { [N in OwnerRoute]: (c: Asked<N>) => Promise<StatusRoutes[N]['output']['_input']> } = {
  async 'owner.start'({ env, db, now }) {
    if (!await db.prepare('SELECT 1 FROM owners LIMIT 1').first()) throw new Refused('cannot', 'InFlite hasn’t told this page who you are yet. Open InFlite once, then come back.');
    const challenge = secret(); await db.batch([db.prepare('DELETE FROM asked WHERE expires <= ?1').bind(now), db.prepare('INSERT INTO asked (challenge, expires) VALUES (?1, ?2)').bind(challenge, now + ASKED)]);
    // (anyone can ask this, so it doesn't say which passkeys are the owner's: the browser offers those it has)
    return { options: toProve({ challenge, rp: env.RP_ID }) };
  },
  async 'owner.in'({ env, db, now, body, cookie }) {
    const c = body.credential as Credential, id = idOf(c), challenge = challengeOf(c);
    // (used up whatever comes of it, so that one's never tried twice)
    if (!await db.prepare('DELETE FROM asked WHERE challenge = ?1 AND expires > ?2 RETURNING 1').bind(challenge, now).first()) throw new Refused('bad_request', 'That took too long. Try again.', { field: 'passkey' });
    const p = await db.prepare('SELECT key, alg, count FROM owners WHERE id = ?1').bind(id).first<{ key: string; alg: Algorithm; count: number }>(); if (!p) throw new Refused('not_allowed', 'That passkey isn’t the owner’s. If you’ve only just made it, open InFlite once, then come back.', { field: 'passkey' });
    const { count } = await checkUsed({ id, ...p, rp: env.RP_ID }, c, { challenge, rp: env.RP_ID, origins: originsOf(env) }), seat = secret();
    // (still theirs, and still at the count it was checked against: two at once can't both be the next)
    if (!await sure(db, [must(db, 'SELECT 1 FROM owners WHERE id = ?1 AND count = ?2', id, p.count), db.prepare('UPDATE owners SET count = ?2 WHERE id = ?1').bind(id, count), db.prepare('DELETE FROM seats WHERE expires <= ?1').bind(now), db.prepare('INSERT INTO seats (hash, expires) VALUES (?1, ?2)').bind(await hashText(seat), now + SITS)])) throw new Refused('changed_elsewhere', 'That didn’t go through. Try again.');
    cookie(seat, SITS); return ok;
  },
  async 'owner.out'({ r, db, cookie }) { const had = seatOf(r); cookie('', 0); if (had) await db.prepare('DELETE FROM seats WHERE hash = ?1').bind(await hashText(had)).run(); return ok; },

  async 'owner.open'({ db, now, body: b }) {
    const id = newId('inc'), parts = inOrder(b.parts), kept = JSON.stringify(parts), twin = "SELECT i.id FROM incidents i JOIN updates u ON u.incident = i.id AND u.at = i.started WHERE i.kind = 'hand' AND i.ended IS NULL AND i.title = ?1 AND i.parts = ?2 AND u.words = ?3 AND i.started > ?4", v = [b.title, kept, b.words, now - TWICE];
    if (await sure(db, [must(db, `SELECT 1 WHERE NOT EXISTS (${twin})`, ...v), ...begin(db, { id, kind: 'hand', title: b.title, parts, started: now }, { at: now, kind: 'looking', words: b.words, own: true }), ...telling(db, id, now, { title: b.title, body: b.words, parts })])) return { id };
    const had = await db.prepare(twin).bind(...v).first<{ id: string }>(); if (!had) throw CHANGED(); return had;
  },
  async 'owner.say'({ db, now, id, body: { kind, words } }) {
    for (let i = 0; i < TRIES; i++) {
      const x = await incidentOf(db, id); if (!x) throw GONE(); const over = x.ended !== null, last = x.updates[0];
      if (last?.own && last.kind === kind && last.words === words && now - last.at < TWICE) return ok;
      if (over && kind === 'over') throw new Refused('already_done', 'It’s over already.'); if (over && kind !== 'update') throw new Refused('cannot', 'It’s over, so all that can be added is an update. If it’s happening again, say that something’s wrong.', { field: 'kind' });
      // (the clock would only open another, and tell everyone again)
      if (kind === 'over' && x.kind === 'auto') { const bad = (await seen(db)).filter((p) => p.bad > 0 && x.parts.includes(p.part)).map((p) => partOf(p.part).name); if (bad.length) throw new Refused('cannot', `The last look still found something wrong: ${bad.join(', ')}. It closes by itself once two looks in a row are fine.`, { field: 'kind' }); }
      const title = over || kind === 'over' ? `Over: ${x.title}` : x.title, body = kind === 'update' || kind === 'over' ? words : `${STAGES[kind]}. ${words}`;
      if (await sure(db, [must(db, `SELECT 1 FROM incidents i WHERE i.id = ?1 AND i.ended IS ${over ? 'NOT ' : ''}NULL AND (SELECT count(*) FROM updates WHERE incident = i.id) = ?2`, id, x.updates.length),
        add(db, id, { at: now, kind, words, own: true }), kind === 'over' && db.prepare('UPDATE incidents SET ended = ?2 WHERE id = ?1').bind(id, now), ...(x.real ? telling(db, id, now, { title, body, parts: x.parts }) : [])])) return ok;
    }
    throw CHANGED();
  },
  /** One of the owner's own ends with it. The clock's own is left for the clock, which would open another while its part's still bad: so put back before then, it's still going on, and they've been told it isn't. */
  async 'owner.real'({ db, now, id, body: { real } }) {
    for (let i = 0; i < TRIES; i++) {
      const x = await incidentOf(db, id); if (!x) throw GONE(); if (x.real === real) return ok; const open = x.ended === null, words = 'It wasn’t a real problem.';
      if (await sure(db, [must(db, `SELECT 1 FROM incidents WHERE id = ?1 AND real = ?2 AND ended IS ${open ? '' : 'NOT '}NULL`, id, Number(!real)), db.prepare('UPDATE incidents SET real = ?2 WHERE id = ?1').bind(id, Number(real)),
        ...(!real && open ? [db.prepare("DELETE FROM tell WHERE way = 'email' AND substr(id, 1, ?2) = ?1").bind(id, id.length), ...telling(db, id, now, { title: `Over: ${x.title}`, body: words, parts: x.parts })] : []),
        ...(real && open ? telling(db, id, now, { title: x.title, body: 'It’s still going on.', parts: x.parts }) : []),
        ...(!real && open && x.kind === 'hand' ? [add(db, id, { at: now, kind: 'over', words, own: true }), db.prepare('UPDATE incidents SET ended = ?2 WHERE id = ?1').bind(id, now)] : [])])) return ok;
    }
    throw CHANGED();
  },
  async 'owner.plan'({ db, now, body: b }) {
    const starts = Date.parse(b.from), ends = Date.parse(b.to), parts = inOrder(b.parts), id = newId('wrk'), no = (field: string, words: string) => new Refused('bad_request', words, { field });
    if (ends <= starts) throw no('to', 'It has to end after it starts.'); if (ends <= now) throw no('from', 'That time has gone. Choose one that’s still to come.');
    // (nothing that breaks during it is told to anyone or counted, so a slip of the finger mustn't hide a month)
    if (ends - starts > DAY) throw no('to', 'That’s longer than a day. Plan one day at a time.');
    const v = [b.title, JSON.stringify(parts), starts, ends, b.words ?? null], twin = 'SELECT id FROM works WHERE cancelled IS NULL AND title = ?1 AND parts = ?2 AND starts = ?3 AND ends = ?4 AND words IS ?5';
    if (await sure(db, [must(db, `SELECT 1 WHERE NOT EXISTS (${twin})`, ...v), db.prepare('INSERT INTO works (id, title, words, parts, starts, ends) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, b.title, b.words ?? null, v[1], starts, ends), ...telling(db, id, now, { title: `Planned: ${b.title}`, body: `${span(starts, ends)}.${b.words ? ` ${b.words}` : ''}`, at: '/', parts, works: true })])) return { id };
    const had = await db.prepare(twin).bind(...v).first<{ id: string }>(); if (!had) throw CHANGED(); return had;
  },
  /** Before it starts it's called off; once it has, it ends now, and what it covered stays covered. */
  async 'owner.unplan'({ db, now, id }) {
    const w = await db.prepare('SELECT title, parts, starts, ends, cancelled FROM works WHERE id = ?1').bind(id).first<{ title: string; parts: string; starts: number; ends: number; cancelled: number | null }>(); if (!w) throw GONE();
    if (w.cancelled !== null || w.ends <= now) return ok; const began = w.starts <= now, parts = JSON.parse(w.parts) as StatusPart[];
    await sure(db, [must(db, 'SELECT 1 FROM works WHERE id = ?1 AND cancelled IS NULL AND ends > ?2', id, now), db.prepare(`UPDATE works SET ${began ? 'ends' : 'cancelled'} = ?2 WHERE id = ?1`).bind(id, now), ...telling(db, id, now, { title: `${began ? 'Over' : 'Called off'}: ${w.title}`, body: began ? 'The planned work ended early.' : `It was planned for ${span(w.starts, w.ends)}.`, at: '/', parts, works: true })]); return ok;
  },

  async 'owner.first'({ env, now, body }) { await first(env, body, now); return ok; },
  async 'owner.unfirst'({ env, body }) { await unfirst(env, body.endpoint); return ok; },
  'owner.test': ({ env, now }) => test(env, now),
};

/* ---- asking ---- */
const ways = (Object.keys(statusRoutes) as StatusRoute[]).filter((n): n is OwnerRoute => n.startsWith('owner.')).map((name) => ({ name, parts: statusRoutes[name].path.split('/') }));
function find(r: Request): { name: OwnerRoute; id: string } | null {
  const parts = new URL(r.url).pathname.split('/'); for (const w of ways) { const at = w.parts.indexOf('{id}'); if (statusRoutes[w.name].method === r.method && w.parts.length === parts.length && w.parts.every((p, i) => i === at ? /^\w{1,80}$/.test(parts[i]!) : p === parts[i])) return { name: w.name, id: at < 0 ? '' : parts[at]! }; } return null;
}
const MOST = 64 * 1024;
async function bodyOf(r: Request): Promise<unknown> {
  if (!/^application\/json\s*(;|$)/i.test(r.headers.get('content-type') ?? '')) throw new Refused('bad_request', 'Send that as JSON.');
  let n = 0, text = ''; const dec = new TextDecoder(); for await (const x of (r.body ?? []) as AsyncIterable<Uint8Array>) { n += x.length; if (n > MOST) throw new Refused('too_big'); text += dec.decode(x, { stream: true }); }
  try { return JSON.parse(text + dec.decode()); } catch { throw new Refused('bad_request', 'That isn’t JSON.'); }
}
/** RATE counts to 60 a minute, so what may be asked `most` times counts for that many of them each time. A passkey can't be guessed, so when it can't count, everyone may. */
async function under(env: Env, key: string, most: number) {
  const { RATE } = env; if (RATE && (await Promise.all(Array.from({ length: Math.ceil(60 / most) }, () => RATE.limit({ key }))).catch(() => [])).some((x) => !x.success)) throw new Refused('slow_down', undefined, { retry: 60 });
}
/** What was refused, as this page's script is told it. Anything else that broke is for the log. */
function refusal(e: unknown): Response {
  if (!(e instanceof Refused)) { broke('owner', e); e = new Refused('busy', 'This page can’t do that just now. Try again in a minute.', { retry: 60 }); } const { code, message, extra: { field, retry } } = e as Refused;
  return Response.json({ error: { code, message, ...(field === undefined ? {} : { field }), ...(retry === undefined ? {} : { retry }) } }, { status: statusOf(code), headers: retry === undefined ? {} : { 'retry-after': String(retry) } });
}
/** Every address of the owner's, answered whole but for the headers every answer here has. Null: it isn't one of them. */
export async function owner(r: Request, env: Env, _ctx?: Pick<ExecutionContext, 'waitUntil'>, now = Date.now()): Promise<Response | null> {
  const f = find(r); if (!f) return null; const spec = statusRoutes[f.name] as { access: string; limit?: number; body?: { safeParse(x: unknown): { success: true; data: unknown } | { success: false; error: { issues: { path: PropertyKey[] }[] } } } }, lines: string[] = [];
  try {
    ownPage(r, env); await under(env, `${f.name}:${from(r)}`, spec.limit ?? 60);
    if (spec.access === 'owner' && !await sits(r, env, now)) throw new Refused('signed_out', 'Sign in with your passkey first.');
    let body: unknown; if (spec.body) { const x = spec.body.safeParse(await bodyOf(r)); if (!x.success) throw new Refused('bad_request', undefined, { field: String(x.error.issues[0]?.path[0] ?? '') }); body = x.data; }
    const cookie = (value: string, lasts: number) => { lines.push(`${SEAT}=${value}; Path=/; Max-Age=${lasts / 1000}; HttpOnly; Secure; SameSite=Strict`); }, out = Response.json(await (did[f.name] as (c: unknown) => Promise<unknown>)({ r, env, db: env.DB, now, id: f.id, body, cookie }));
    for (const l of lines) out.headers.append('set-cookie', l); return out;
  } catch (e) { return refusal(e); }
}
