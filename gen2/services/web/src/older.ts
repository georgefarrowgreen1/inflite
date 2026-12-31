// What still lives only in the first generation, asked of every service at once: for the owner's page, and every ten minutes
// for the tools, which can't ask as the owner but can read a database. A service that doesn't answer counts as everything left.
import { PARTS, Part, Refused, stillThere, whoseThere, type AnswerOf, type Rest, type Standing } from '@inflite/contract';
import { itself, say, send } from './calls.ts';
import type { World } from './env.ts';
import { homeNow } from './old.ts';

export type Older = ReturnType<typeof stillThere>;
type First = NonNullable<AnswerOf<'identity.older'>['first']>;
type Service = (typeof PARTS)[keyof typeof PARTS];
const US = itself('acc_inflite'), LOT = 500, MONTH = 30 * 864e5, SERVICES = [...new Set(Object.values(PARTS))], NAMED: Record<Service | 'live', string> = { core: 'Your day, files and Fitness', chat: 'Chat', mail: 'Mail', live: 'Connections' };
const everyone = (w: World) => send(w, 'identity.older', US);
/** Null when it couldn't say, which is written down, by its name alone. */
const heard = <T>(w: World, service: string, p: Promise<T>): Promise<T | null> => p.catch((e: unknown) => { say('couldn’t say what’s left', { request: w.request, service, code: e instanceof Refused ? e.code : 'broken' }); return null; });

/** How these accounts stand, part by part. `silent`: services that couldn't say, whose rows aren't here at all: some of an answer could pass for the whole. `owner`: whose InFlite this is, without which mail can't say that anyone had none. `guests`: those with nothing there but their chats. */
export async function standings(w: World, accounts: string[], owner: string | null = null, guests: string[] = []): Promise<{ rows: Standing[]; rest: Rest[]; silent: Service[] }> {
  const lots = Array.from({ length: Math.ceil(accounts.length / LOT) }, (_, i) => accounts.slice(i * LOT, (i + 1) * LOT)), as = owner ? { ...itself(owner), role: 'owner' as const } : US;
  const ask = (service: Service): Promise<{ rows: Standing[]; rest?: Rest[] }[]> => Promise.all(lots.map((lot) => send(w, `${service}.stands`, as, { body: { accounts: lot } })));
  const said = await Promise.all(SERVICES.map(async (service) => ({ service, all: await heard(w, service, ask(service)) })));
  // (nobody answers for a part that isn't theirs)
  const only = guests.flatMap((account) => Part.options.flatMap((part): Standing[] => part === 'chat' ? [] : [{ account, part, is: 'none', chose: false }]));
  return { rows: [...only, ...said.flatMap(({ service, all }) => (all ?? []).flatMap((a) => a.rows.filter((r) => PARTS[r.part] === service)))], rest: said.flatMap(({ all }) => (all ?? []).flatMap((a) => a.rest ?? [])), silent: said.filter((s) => !s.all).map((s) => s.service) };
}
/** Asks identity for the accounts, then each service about them. Afresh every time: nothing here is remembered. If identity can't say who there is, there's no answer. */
export async function stillOlder(w: World): Promise<Older> { const { accounts, owner = null, guests } = await everyone(w); return stillThere(accounts, (await standings(w, accounts, owner, guests)).rows); }
/** All that still leans on the first one, for whoever decides whether its address may move or it may be stopped. One that couldn't say is itself something left. `quiet`: thirty days after the address moved or the last late thing came, whichever's later; null until it has moved, and while live can't say. While the owner has let that month by (NO_MONTH), it's when the address moved. */
export async function leansOn(w: World): Promise<{ parts: Older; whose: ReturnType<typeof whoseThere>; rest: Rest[]; asleep: number; quiet: string | null; first: First | null; moves?: boolean }> {
  const { accounts, rest, owner = null, first = null, guests } = await everyone(w), [s, live] = await Promise.all([standings(w, accounts, owner, guests), heard(w, 'live', send(w, 'live.older', US))]), silent = [...s.silent, ...live ? [] : ['live' as const]];
  return { parts: stillThere(accounts, s.rows), whose: whoseThere(accounts, s.rows), first, asleep: live?.asleep ?? 0, ...(live?.moves === undefined ? {} : { moves: live.moves }), quiet: live && first?.moved ? Date.parse(w.env.NO_MONTH ?? '') > Date.now() ? first.moved : new Date(Math.max(Date.parse(first.moved) + MONTH, live.quiet ? Date.parse(live.quiet) : 0)).toISOString() : null,
    rest: [...rest, ...live?.rest ?? [], ...s.rest, ...silent.map((x): Rest => ({ what: `silent-${x}`, n: 1, stops: 'both', say: `${NAMED[x]} couldn’t say what’s left just now. Try again in a minute.` }))] };
}
/** The same, and after it how many people that is: each once, however many parts of theirs are left. The tools hold it to how many the owner has said may be (tools/across.mjs). */
async function countedOlder(w: World): Promise<{ part: string; n: number; chose: number; say: string }[]> {
  const { accounts, owner = null, guests } = await everyone(w), { rows } = await standings(w, accounts, owner, guests), n = new Set(Object.values(whoseThere(accounts, rows)).flat()).size; return [...stillThere(accounts, rows), { part: 'anyone', n, chose: 0, say: `${n === 1 ? '1 person has' : `${n} people have`} something only in the older InFlite.` }];
}
/** What it said is kept by live, where the tools can read it, and after it where InFlite is just now, for the emails live sends by itself (services/live/src/notices.ts). Nothing's kept when it couldn't be asked, so the last answer grows old, and they stop at an old one. */
export async function keepOlder(w: World, ask: (w: World) => ReturnType<typeof countedOlder> = countedOlder): Promise<void> { await send(w, 'older.keep', itself('acc_inflite'), { body: { parts: [...await ask(w), { part: 'home', n: 0, chose: 0, say: await homeNow(w.env) }] } }); }
