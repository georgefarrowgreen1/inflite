// Work that spans services. A service never calls another, so what needs several is done here.
import { Refused, callThere, type Access, type Actor, type AnswerOf, type BodyOf, type Connection, type Missing, type RouteName, type Space } from '@inflite/contract';
import type { z } from 'zod';
import { endApp, endApps } from './apps.ts';
import { asSystem, callOf, itself, letter, post, say, send, serviceOf, sendRaw, trouble as troubled, within } from './calls.ts';
import type { Special, SpecialBytes, World } from './env.ts';
type Conn = z.infer<typeof Connection>; type Gone = z.infer<typeof Missing>; type Way = z.infer<typeof Access>;

/** Tries now, before the answer, and if it can't, twice more after it. `most`: how long the answer waits on it. */
async function surely(w: World, what: string, go: () => Promise<unknown>, most = 30e3) {
  try { await within(go(), most); } catch {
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
  await send(w, 'spaces.enter', by, { params: { id: to.space }, body: { account: who.account, name: who.name, role: to.role, ...(again ? { again } : {}) } });
}

/* ---- chat ---- */
/** How long someone who's joining, or has just been blocked, waits on Chat: it's done after that all the same. */
const PATIENCE = 5000;
/** When each was last given to Chat: it's asked for as often as the app's opened, which is oftener than anyone changes. */
const given = new Map<string, number>();
/** Chat hears who someone is from identity: their name, and the key others lock to. Never from a page, or one could give a key that isn't the account's. */
async function known(w: World, account: string) {
  // (what Chat doesn't hear now is given again the next time they open it, however soon that is)
  given.delete(account);
  const it = itself(account), who = await send(w, 'keys.chat', it, { params: { account } }), { changed } = await send(w, 'chat.enter', { ...it, name: who.name }, { body: who });
  // (someone with no key yet is looked at again each time: it's how others will write to them)
  if (given.size > 5000) given.clear(); if (who.key) given.set(account, Date.now()); return changed;
}
/** What core has still to hear of who's met and who's parted, in Chat: it's what decides whose photo, ride or outing someone may be in. And of a block identity hears too, as whoever's blocked could have let them back in. Chat
 *  keeps each until core has it, so what can't be told now is told at the next ten minutes, and `by` hears first what they've just done. */
export async function ties(w: World, by: Actor = itself('acc_inflite')) {
  let failed: unknown;
  for (let page = 0; page < 20; page++) {
    const { ties: all } = await send(w, 'chat.ties', by), told: BodyOf<'chat.ties.told'>['told'] = [], busy = () => failed instanceof Refused && failed.code === 'busy'; failed = undefined;
    // (one that core won't have doesn't keep the rest from it, and a core that isn't answering isn't asked a hundred times)
    for (let i = 0; i < all.length && !busy(); i += 10) await Promise.all(all.slice(i, i + 10).map(async ({ account, other, name, friends, blocked, at }) => {
      try { await (friends && !blocked ? send(w, 'people.met', itself(account), { body: { account, other, name, at } }) : send(w, 'people.parted', itself(account), { body: { account, other, blocked, at } })); if (blocked) await send(w, 'keys.parted', itself(account), { body: { account, other } }); told.push({ account, other, at }); } catch (e) { failed = e; }
    }));
    if (told.length) await send(w, 'chat.ties.told', by, { body: { told } });
    if (all.length < 100 || !told.length || busy()) break;
  }
  if (failed) throw failed;
}
const telling = (w: World, a: Actor) => surely(w, 'core hasn’t heard who’s met and who’s parted', () => ties(w, asSystem(a)), PATIENCE);
/** What starts or ends a friendship or a block, and core told of it before the answer: so a block holds everywhere by their next tap. */
const tying = <N extends 'chat.answer' | 'chat.ask' | 'chat.end' | 'chat.block' | 'chat.unblock'>(n: N, did: (r: AnswerOf<N>) => boolean = () => true) => async (w: World, a: Actor, i: { params: unknown; body: unknown }): Promise<AnswerOf<N>> => {
  const r = await send(w, n, a, { params: i.params, body: i.body, key: w.key } as Parameters<typeof send<N>>[3]); if (did(r)) await telling(w, a); return r;
};
/** Someone new, or their new key or name. `pal`: who asked them here as a friend, so the two can chat at once, though neither has opened Chat. */
const inChat = (w: World, account: string, pal?: string, again = false) => surely(w, pal ? 'two friends can’t chat yet' : 'chat hasn’t heard who someone is', async () => {
  await known(w, account); if (!pal) return;
  // (whoever asked them may have left since, or be someone they can't chat with)
  try { await known(w, pal); await send(w, 'chat.pair', itself(account), { body: { other: pal, ...(again ? { again } : {}) } }); } catch (e) { if (e instanceof Refused && (e.code === 'not_found' || e.code === 'cannot')) return; throw e; }
  await telling(w, itself(account));
}, PATIENCE);
/** Everyone whose photo someone may see because of Chat. Only for the person themselves: Chat has no permission a key or an app could be given. */
async function photosOfFriends(w: World, a: Actor): Promise<AnswerOf<'photo.list'>['photos']> {
  if (a.via !== 'session') return [];
  const { accounts } = await send(w, 'chat.known', asSystem(a)), all: AnswerOf<'photo.list'>['photos'] = [];
  for (let i = 0; i < accounts.length; i += 500) all.push(...(await send(w, 'photo.some', asSystem(a), { body: { accounts: accounts.slice(i, i + 500) } })).photos); return all;
}

/* ---- everything about someone ---- */
const PARTS = [['identity.export', 'account'], ['core.export', 'items'], ['mail.export', 'mail'], ['chat.export', 'chats'], ['live.export', 'connections']] as const;
const WORDS = { account: 'your account', items: 'your items', mail: 'your mail', chats: 'your chats', connections: 'your connections' };
/** Those that can be too long for one answer, and come in parts. */
const LONG = { mail: 'mail.export', chats: 'chat.export' } as const, longOf = (name: string) => LONG[name as keyof typeof LONG] as (typeof LONG)[keyof typeof LONG] | undefined;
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
        const long = longOf(g.name); await put(`,"${g.name}":`); if (!long) { await g.body!.pipeTo(writable, { preventClose: true }); continue; }
        // (a large mailbox, or years of chats, comes in parts, each saying at its end where the next begins)
        await put('['); for (let body = g.body!, n = 0; ; n++) {
          const end = ending(); await body.pipeThrough(end).pipeTo(writable, { preventClose: true }); const next = /"next":"([\w-]{1,400})"\}\s*$/.exec(end.said())?.[1]; if (!next) break;
          const r = n < 1000 ? await ask(long, next) : null; if (!r?.ok || !r.body) { await r?.body?.cancel().catch(() => {}); throw new Refused('source_down'); } body = r.body; await put(',');
        }
        await put(']');
      }
      await put('}\n'); await writable.close();
    } catch (e) { await writable.abort(e).catch(() => {}); for (const g of got) if (!g.body!.locked) g.body!.cancel().catch(() => {}); }
  })());
  return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="inflite-${at.slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
}
const outOfChat = (w: World, a: Actor, never: boolean) => send(w, 'chat.remove', asSystem(a), never ? { body: { never: true } } : {});
/** Once the account has gone. A page of theirs that was opening just then has given them to Chat again, where everyone's chats would wait for them for good, or begun something in Live that'd never be over. */
const reallyGone = async (w: World, a: Actor, never = false) => {
  await endStreams(w, a); given.delete(a.account);
  await Promise.all([surely(w, 'someone who’s gone may still be in Chat', () => outOfChat(w, a, never)), surely(w, 'something of someone who’s gone may still be in Live', () => send(w, 'live.remove', asSystem(a), {}))]);
};
/** The account itself goes last: if a service can't do its part, the person is still signed in and can try again. */
async function removeFrom(w: World, a: Actor, never = false) {
  // (files of theirs that others have too, and are in their Google Drive, come here while it can still be opened. If they can't, they stay in that Drive, which is theirs)
  await send(w, 'drive.leave', asSystem(a), {}).catch(() => {});
  for (const n of ['live.remove', 'mail.remove'] as const) await send(w, n, asSystem(a), {});
  // (years of chats may be more than one go can delete. Each goes on from where the last stopped. What someone who never came had said to friends in the older Chat stays with those friends)
  for (let i = 0; ; i++) try { await outOfChat(w, a, never); break; } catch (e) { if (i === 3 || !(e instanceof Refused) || e.code !== 'busy' && e.code !== 'broken') throw e; }
  given.delete(a.account);
  // (core hears who they've parted from first, and then forgets them. Told any later it would keep somebody who's gone, so nothing's left to be tried after)
  const parted = () => ties(w, asSystem(a)); await parted().catch(parted).catch(() => {}); await send(w, 'core.remove', asSystem(a), {});
  await endApps(w, a.account);
}
const appsOf = (w: World, account: string) => surely(w, 'apps’ sign-ins weren’t ended', () => endApps(w, account));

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
/** A guest may have no webhooks. (Live lets go of any it still finds, too) */
/** What they've connected goes too, whoever it was that connected it: what it brought stays. */
const linksOf = (w: World, account: string) => surely(w, 'connections weren’t ended', async () => {
  const it = itself(account), { connections } = await send(w, 'connections.list', it); await Promise.all(connections.filter(held).map((c) => send(w, 'connections.end', it, { params: { id: c.id }, query: { keep: true } }).catch((e: unknown) => { if (!(e instanceof Refused && e.code === 'not_found')) throw e; })));
});
const hooksOf = (w: World, account: string) => surely(w, 'webhooks weren’t ended', async () => {
  const it = itself(account), { hooks } = await send(w, 'hooks.list', it);
  await Promise.all(hooks.map((h) => send(w, 'hooks.remove', it, { params: { id: h.id } }).catch((e: unknown) => { if (!(e instanceof Refused && e.code === 'not_found')) throw e; })));
});
/** Ends whatever was connected since then: it may be somebody else's, and hears what's written here. What it brought stays. */
async function endSince(w: World, a: Actor, since: string) {
  const [{ connections }, { hooks }] = await Promise.all([send(w, 'connections.list', a), send(w, 'hooks.list', a)]), late = (at?: string) => !!at && Date.parse(at) >= Date.parse(since);
  const bad = (await Promise.allSettled([...connections.filter((c) => held(c) && late(c.connected)).map((c) => send(w, 'connections.end', a, { params: { id: c.id }, query: { keep: true } })), ...hooks.filter((h) => late(h.made)).map((h) => send(w, 'hooks.remove', a, { params: { id: h.id } }))])).find((x) => x.status === 'rejected'); if (bad) throw bad.reason;
}
/** Sources that couldn't be read, for the day to say so. The day itself never waits long for this. */
async function trouble(w: World, a: Actor): Promise<Gone[]> {
  try {
    const r = await within(serviceOf(w.env, 'live').call(callOf(w, 'connections.list', a, {})), 800); if (!r.ok) return [];
    return (r.body as { connections: Conn[] }).connections.filter((c) => c.state === 'signed-out' || c.state === 'failing').map((c) => { const label = callThere(c); return { source: c.id, label, since: c.lastSync, message: c.state === 'signed-out' ? `${label} needs you to sign in again.` : c.note?.replace(/^This (mailbox|calendar)\b/, () => label) ?? `${label} isn’t answering.` }; });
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
export const forgetLooked = () => { looked.clear(); given.clear(); };

/* ---- who has Mail ---- */
/** What the owner did, for the History: theirs, and the person's whose Mail it is. */
const inHistory = (w: World, a: Actor, who: { account: string; name: string }, on: boolean) => surely(w, 'who has Mail isn’t in the History', () => send(w, 'journal.say', asSystem(a), { body: { entries: [{ space: a.account, say: `Turned Mail ${on ? 'on' : 'off'} for ${who.name}` }, { space: who.account, say: `Turned Mail ${on ? 'on' : 'off'} for you` }] } }), PATIENCE);

export const across: Special = {
  'mail.people': async (w, a) => {
    const [{ people }, g] = await Promise.all([send(w, 'identity.people', asSystem(a)), send(w, 'mail.given', asSystem(a))]), by = new Map(g.people.map((p) => [p.account, p]));
    return { people: people.map((p) => ({ ...by.get(p.account) ?? { account: p.account, address: null, boxes: 0 }, mail: p.role === 'owner' || p.role !== 'guest' && !!by.get(p.account)?.mail, name: p.name, role: p.role })), domain: g.domain, wait: g.wait };
  },
  'mail.give': async (w, a, i) => {
    if (!a.fresh) throw new Refused('confirm');
    const [{ people }, had] = await Promise.all([send(w, 'identity.people', asSystem(a)), send(w, 'mail.given', asSystem(a))]), who = people.find((p) => p.account === i.params.id); if (!who) throw new Refused('not_found', 'They aren’t here any more.');
    if (who.role === 'guest' && i.body.mail) throw new Refused('cannot', 'A guest can’t have Mail. Make them a member first.'); if (who.leaving && i.body.mail) throw new Refused('cannot', 'They’ve asked for their account to be deleted, so nothing can be turned on for them.');
    const r = await send(w, 'mail.give', a, { params: i.params, body: i.body, key: w.key }); if ((had.people.find((p) => p.account === who.account)?.mail ?? false) !== r.mail) await inHistory(w, a, who, r.mail);
    // (their mailboxes are looked at again from now, not whenever they next would have been)
    if (r.mail && !who.leaving) w.wait(send(w, 'live.sync', { ...asSystem(a), account: who.account, name: who.name, role: who.role, gen1: undefined }).catch(() => {})); return r;
  },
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
    const { enter: to, pal, ...r } = await send(w, 'join.finish', a, { body: i.body, key: w.key });
    // (they're in, whether or not the rest can be done just now)
    await Promise.all([to && surely(w, 'someone who joined isn’t in their space', () => enter(w, r.me, to)), inChat(w, r.me.account, pal)]);
    return r;
  },
  'invite.accept': async (w, a, i) => {
    // (nobody comes in across a block, whichever of them made it. It's not used up, whoever sent it isn't told, and it's said as of any that can't be used)
    const { by } = await send(w, 'invite.whose', asSystem(a), { body: i.body });
    if (by && by !== a.account && (await send(w, 'people.apart', asSystem(a), { params: { account: by } })).apart) throw new Refused('not_found', 'That invitation has been used, taken back or run out. Ask for a new one.');
    const { enter: to, pal, ...r } = await send(w, 'invite.accept', a, { body: i.body, key: w.key });
    await Promise.all([to && surely(w, 'someone who accepted an invitation isn’t in its space', () => enter(w, a, to, r.already)), pal && inChat(w, a.account, pal, r.already)]);
    return r;
  },
  // (someone locked out checks whose account it is before they go on, and its spaces say that best)
  'recover.wait': async (w, a, i) => {
    const r = await send(w, 'recover.wait', a, { params: i.params, body: i.body, key: w.key }); if (!r.whose) return r; const { account, name } = r.whose;
    const spaces = await within(send(w, 'spaces.list', { ...itself(account), name }), 3000).then((x) => x.spaces.filter((s) => s.kind !== 'private').map((s) => s.name), () => undefined); return { ...r, whose: { ...r.whose, ...(spaces ? { spaces } : {}) } };
  },
  'me.change': async (w, a, i) => {
    const r = await send(w, 'me.change', a, { body: i.body, key: w.key });
    // (core keeps a name beside each membership, and takes the one it's asked with)
    if (i.body.name !== undefined && r.name !== a.name) await Promise.all([surely(w, 'a new name isn’t in their spaces yet', () => send(w, 'spaces.list', { ...a, name: r.name })), inChat(w, a.account)]); return r;
  },
  // (the account's own key is their Chat key, until an older one is brought)
  'keys.start': async (w, a, i) => { const r = await send(w, 'keys.start', a, { body: i.body, key: w.key }); await inChat(w, a.account); return r; },
  'keys.replace': async (w, a, i) => { const r = await send(w, 'keys.replace', a, { body: i.body, key: w.key }); await inChat(w, a.account); return r; },
  'keys.seal': async (w, a, i) => { const r = await send(w, 'keys.seal', a, { params: i.params, body: i.body, key: w.key }); if (i.params.name === 'chat' || i.params.name === 'kem') await inChat(w, a.account); return r; },
  'chat.start': async (w, a) => {
    // (someone whose chats were waiting under their older account has friends core hasn't heard of)
    if (Date.now() - (given.get(a.account) ?? 0) > 10 * 60e3 && await known(w, a.account)) w.wait(telling(w, a));
    return send(w, 'chat.start', a, { key: w.key });
  },
  'chat.answer': tying('chat.answer', (r) => !!r.chat), 'chat.ask': tying('chat.ask', (r) => r.state === 'friends'), 'chat.end': tying('chat.end'), 'chat.block': tying('chat.block'), 'chat.unblock': tying('chat.unblock'),
  'photo.list': async (w, a) => {
    const [{ photos }, more] = await Promise.all([send(w, 'photo.list', a), within(photosOfFriends(w, a), 3000).catch(() => [])]), had = new Set(photos.map((p) => p.account));
    return { photos: [...photos, ...more.filter((p) => !had.has(p.account))] };
  },
  // (the one letter that's waited for, since without it there's nothing they can do next)
  'email.change': async (w, a, i) => {
    const { post: code, ...r } = await send(w, 'email.change', a, { body: i.body, key: w.key });
    if (code) try { await letter(w, code); } catch (e) { const { code: why, message, extra } = e as Refused; throw new Refused(why, why === 'source_down' ? 'InFlite can’t send email yet, so your address can’t be changed.' : message, { ...extra, ...(extra.field ? { field: 'email' } : {}) }); }
    return r;
  },
  // (whoever opens that link needn't be signed in, so only identity knows whose sign-ins it ended)
  'email.undo': async (w, _, i) => {
    const r = await send(w, 'email.undo', null, { body: i.body, key: w.key }), { signedOut, since } = r as { signedOut?: string; since?: string };
    if (signedOut) await Promise.all([endStreams(w, itself(signedOut)), surely(w, 'apps’ sign-ins weren’t ended', () => endApps(w, signedOut)), since && surely(w, 'what was connected since wasn’t ended', () => endSince(w, itself(signedOut), since))]); return r;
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
    if (i.body.now) { await removeFrom(w, a); const r = await ask(); await reallyGone(w, a); return r; }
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
  // (how much each keeps is core's to say, and it's only a figure beside a name: nobody's list waits long for it)
  'people.all': async (w, a) => {
    const r = await send(w, 'people.all', a), room = await Promise.all(r.people.map((p) => within(send(w, 'files.room', itself(p.account)), 3e3).then((x) => ({ bytes: x.used }), () => ({}))));
    return { ...r, people: r.people.map((p, i) => ({ ...p, ...room[i] })) };
  },
  // (a guest may have no apps or webhooks, someone who's going may let none in, and signed out everywhere is out of those too. Identity has forgotten them; the sign-ins they hold are the library's)
  'people.role': async (w, a, i) => { const r = await send(w, 'people.role', a, { params: i.params, body: i.body, key: w.key }); if (i.body.role === 'guest') await Promise.all([appsOf(w, i.params.id), hooksOf(w, i.params.id)]); return r; },
  'people.end': async (w, a, i) => { const r = await send(w, 'people.end', a, { params: i.params, key: w.key }); await Promise.all([appsOf(w, i.params.id), hooksOf(w, i.params.id), linksOf(w, i.params.id)]); await endStreams(w, itself(i.params.id)); return r; },
  'people.remove': async (w, a, i) => {
    const r = await send(w, 'people.remove', a, { params: i.params, body: i.body, key: w.key }), { id } = i.params;
    // (no date: they'd never come, and go now. The nightly sweep finishes one that can't be finished here)
    if (r.leaves) await appsOf(w, id); else await surely(w, 'someone who’s gone wasn’t removed everywhere', async () => { await removeFrom(w, itself(id), true); await send(w, 'identity.remove', itself(id)); await reallyGone(w, itself(id), true); }); return r;
  },
  'people.keep': async (w, a, i) => { const r = await send(w, 'people.keep', a, { params: i.params, key: w.key }); await surely(w, 'what stopped hasn’t started again', () => send(w, 'live.sync', itself(i.params.id))); return r; },
};

/** The same for what's answered in bytes. */
export const acrossBytes: SpecialBytes = {
  // (core knows who shares a space with them. Whether they chat is Chat's to say, and then it's given as its owner would have it)
  'photo.get': async (w, a, i, go) => {
    const r = await go(a), { account } = i.params; if (r.status !== 404 || a.via !== 'session') return r;
    if (!await within(send(w, 'chat.knows', asSystem(a), { params: { account } }), 3000).then((x) => x.yes, () => false)) return r;
    await r.body?.cancel().catch(() => {}); return go(itself(account));
  },
};

/** Once a day: those who asked to leave, and whose time is up, are removed. One that stops halfway is finished the next day, since identity goes last and goes on naming them until then. */
export async function sweep(w: World): Promise<{ removed: number; failed: number }> {
  let removed = 0, failed = 0; const { accounts, never = [] } = await send(w, 'identity.gone', itself('acc_inflite'));
  for (const id of accounts) try {
    // (their address goes with the rest, so it's asked for first. One that can't be read just now doesn't keep them here)
    const to = await send(w, 'identity.reach', itself(id)).then((x) => x.email, () => null);
    await removeFrom(w, itself(id), never.includes(id)); await send(w, 'identity.remove', itself(id)); await reallyGone(w, itself(id), never.includes(id)); removed++; if (to) post(w, { to, kind: 'left', values: {} });
  } catch (e) { failed++; say('an account wasn’t removed', { code: (e as Refused).code }); troubled(w, 'web', 'leaving', 'Someone whose time was up couldn’t be removed everywhere. It’s tried again tomorrow.'); }
  return { removed, failed };
}
