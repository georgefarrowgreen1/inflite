// The talk that's going on, held on this phone for when iOS shuts InFlite: locked with Ask's own key, as what it remembers is (../memory.ts), and nowhere where that isn't open. When the talk ends it goes. Nothing of it
// is sent anywhere, nothing sealed is ever in it, and nothing that was about to go to somebody goes by itself once it's brought back.
import type { Item } from '@inflite/contract';
import type { Block } from '../../../native/parts-mind.ts';
import { load } from '../../../load.ts';
import type { Step } from '../records.ts';
import type { Clock } from '../when.ts';
import { actOf, movedSince, wordsIn } from './change.ts';
import { MEMORY, remembering } from './looks-own.ts';
import { account, every, lay, minded, whenOut } from './store.ts';
import { locks } from '../../../native/locks.ts';
import { afterOf } from './talk-after.ts';
import { DAYS, HOURS, TALK, isOver, rests, talkOf, waitsIn } from './talk-now.ts';
import { sending } from './talk-wait.ts';
import { WHOLE } from '../next/whole.ts';
import type { Change, Did, Minded, Reply } from './types.ts';

/** `write`: how long after the last of it changes. `most`: bytes it may take once it's written, which is under what the vault holds. `whole`: pages with everything on them; the rest are only what was asked and its title. */
export const KEEPS = { write: 400, most: 45_000, whole: 12, /** the longest anything they've asked for waits on it */ slow: 1500 };
/** A message that's on its way: from just before it goes until it has. */
interface Goes { id: string; act: string; to: string; mail: boolean; /** the chat it's going to */ chat?: string }
type Doing = 'steps' | 'wait' | 'back' | 'gone';
/** A page as it's held. What does anything isn't, as it can't be: it's made again from what it was made of. */
export interface HeldPage extends Omit<Minded, 'undo' | 'change' | 'once' | 'part' | 'pic' | 'account'> { change?: Omit<Change, 'acts'> & { /** the names of what it does besides its steps, in order */ does?: string[] }; /** there was more to what it'd do than can be brought back */ lost?: true; part?: { went: string[]; told: string[]; did: string[]; plan?: string }; /** what it did can be put back by its plan */ back?: true; doing?: Doing; to?: string; /** what it was about to tell them by */ goes?: Goes }
export interface Held { v: 1; account: string; epoch: number; at: number; pages: HeldPage[] }

/* ---- what may be held ---- */
const SHUT = /\bsomething sealed\b|\bsomething that[’']s sealed\b|\bonly your devices can open this\b|(?:\b(?:is|are|was|were|stays?)|[’']s) sealed\b/i, CHAT = /^\/(?:people\/)?chat(?:\/|$)/;
const written = (m: Minded): string => JSON.stringify([m.asked, m.reply, m.finds, m.picture, m.facts, m.change && { ...m.change, acts: m.change.acts?.map((a) => a.say) }, m.after, m.day, m.sheet, m.built]) ?? '';
/** Whether what's sealed is named in it, by its id or what it's called. A short name has to be a word by itself, as "GP" is in "GPS" too. */
const names = (all: string, sealed: ReadonlySet<string>): boolean => { const low = all.toLowerCase(); return [...sealed].some((s) => { const n = s.trim().toLowerCase(); return n.length > 3 ? low.includes(n) : n.length > 1 && new RegExp(`(?<![\\p{L}\\d])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(low); }); };
/** Only their words are left of it, or are all there is yet: it's held as those. */
const onlySaid = (m: Minded): boolean => !!m.asked && !m.first && (m.state === 'look' || !!m.heard);
/** What may be: nothing that came from something sealed, nor from what was said in a chat, which only Chat keeps, and nothing still being worked out. `sealed`: the ids of what's sealed, and what it's called where this device has opened it. Pure. */
export const mayKeep = (m: Minded, sealed: ReadonlySet<string>): boolean => {
  if (!m.reply && !m.wrong || m.state === 'look' || m.first) return false; if (m.change?.from?.some((i) => i.sealed || sealed.has(i.id))) return false;
  if ([...m.finds, ...(m.reply?.blocks ?? []).flatMap((b) => b.b === 'finds' || b.b === 'rows' ? b.items : b.b === 'source' ? [b as { href?: string }] : [])].some((x) => 'href' in x && !!x.href && CHAT.test(x.href))) return false;
  const all = written(m); return !SHUT.test(all) && !names(all, sealed);
};

/* ---- as it's written ---- */
type WithId = { id?: string }; const nameOf = (a: NonNullable<Change['acts']>[number]) => (a as WithId).id ?? a.say, facts = (x: Pick<Change, 'parts' | 'blocks'>) => { const ids = x.blocks.filter((b) => b.id.startsWith(MEMORY)).map((b) => b.id.slice(MEMORY.length)); return (x.parts ?? []).filter((p): p is { is: 'memory'; do: 'keep'; text: string } => (p as { is?: string; do?: string } | null)?.is === 'memory' && (p as { do?: string }).do === 'keep').map((p, i) => remembering(p.text, ids[i]).acts![0]!); };
/** What it does, made again from its parts. Null where any of it can't be: then none of it's offered, as some of it isn't what they said yes to. */
function actsOf(x: Omit<Change, 'acts'>, does: readonly string[]): NonNullable<Change['acts']> | null { const by = new Map([...wordsIn(x).map(actOf), ...facts(x)].map((a) => [nameOf(a), a])), all = does.map((n) => by.get(n)); return all.every((a) => !!a) ? all as NonNullable<Change['acts']> : null; }
const light = (m: HeldPage): HeldPage => ({ id: m.id, asked: m.asked, on: m.on, at: m.at, state: m.state, finds: [], ...(m.of ? { of: m.of } : {}), ...(m.locked ? { locked: m.locked } : {}), ...(m.sort ? { sort: m.sort } : {}), ...(m.pressed ? { pressed: m.pressed } : {}), ...(m.wrong ? { wrong: m.wrong } : {}), ...(m.heard ? { heard: m.heard } : {}), ...(m.after ? { after: m.after } : {}), ...(m.reply ? { reply: { title: m.reply.title, ...(m.reply.figure ? { figure: m.reply.figure } : {}), blocks: [], next: [] } } : {}) });
function packed(m: Minded, now: { sending?: { id: string; to: string } | null; goes?: Goes | null }): HeldPage {
  const { undo, change, part, pic: _, account: __, once: ____, picture, ...x } = m, acts = change?.acts ?? [], does = acts.map(nameOf), lost = !!change && !!acts.length && !actsOf(change, does), steps = part?.left.some((d) => d.what === 'steps') || m.state === 'done' && !!change?.steps.length, plan = part?.plan ?? m.plan, doing: Doing | undefined = m.state !== 'busy' ? undefined : now.goes?.id === m.id ? 'gone' : now.sending?.id === m.id ? 'wait' : undo && !m.unsent ? 'back' : part || m.unsent ? 'wait' : 'steps';
  const its = change && (({ acts: ___, ...c }) => c)(change); return { ...x, ...(picture && picture.p !== 'photo' ? { picture } : {}), ...(its && !lost ? { change: { ...its, ...(does.length ? { does } : {}) } } : {}), ...(lost ? { lost: true as const } : {}), ...(part ? { part: { went: part.went, told: part.told, did: part.left.map((d) => d.what), ...(part.plan ? { plan: part.plan } : {}) } } : {}),
    ...(plan && steps && (part ? part.left.every((d) => d.what === 'steps') && !part.told.length : undo && !acts.length) ? { back: true as const } : {}), ...(doing ? { doing } : {}), ...(doing === 'gone' ? { goes: now.goes! } : doing === 'wait' ? { to: now.sending?.to ?? m.unsent?.to ?? '' } : {}) };
}
const saidOnly = (m: Minded): HeldPage => ({ id: m.id, asked: m.asked, on: m.on, at: m.at, finds: [], ...(m.of ? { of: m.of } : {}), ...(m.locked ? { locked: m.locked } : {}), ...(m.heard ? { state: 'wrong', heard: true as const } : { state: 'look' }) });
const bytes = (h: Held): number => new TextEncoder().encode(JSON.stringify([{ id: 'talk', text: JSON.stringify(h), until: Date.now() }])).byteLength;
/** All of it that there's room for: what waits is always whole, and the newest go last. */
export function heldOf(all: readonly Minded[], o: { sealed: ReadonlySet<string>; account: string; epoch: number; now: number; sending?: { id: string; to: string } | null; goes?: Goes | null }): Held | null {
  const ok = all.filter((m) => onlySaid(m) ? !SHUT.test(m.asked) && !names(m.asked, o.sealed) : mayKeep(m, o.sealed)); if (!ok.some((m) => !m.heard)) return null; const waits = waitsIn(ok), its = (m: { id: string; state: string }) => m.id === waits?.id || m.state === 'busy'; let pages = ok.map((m, i) => { const p = onlySaid(m) ? saidOnly(m) : packed(m, o); return i < ok.length - KEEPS.whole && !its(p) && !p.unsent ? light(p) : p; }); const h = (): Held => ({ v: 1, account: o.account, epoch: o.epoch, at: o.now, pages });
  const until = (f: (p: HeldPage, i: number) => HeldPage | null) => { for (let i = 0; i < pages.length && bytes(h()) > KEEPS.most;) { const p = f(pages[i]!, i); if (p) { pages[i] = p; i++; } else pages.splice(i, 1); } };
  until((p, i) => i === pages.length - 1 || its(p) || p.unsent ? p : light(p)); until((p) => { const { facts: _, built: __, ...x } = p; return x; }); until((p, i) => i === pages.length - 1 || its(p) || p.unsent ? p : null); return bytes(h()) > KEEPS.most ? null : h();
}

/* ---- as it's brought back ---- */
const FALSE = () => Promise.resolve(false), NOTHING = 'Nothing’s been changed or sent.', bare = (r: Reply | undefined, c?: { blocks: Block[] }): Reply | undefined => { if (!r) return undefined; const { keep: _, ...x } = r, off = new Set((c?.blocks ?? []).map((b) => b.id)); return { ...x, blocks: r.blocks.filter((b) => b.id !== 'notes' && !off.has(b.id)) }; };
/** Its way back, by its plan in InFlite. */
const backBy = (plan: string) => async (): Promise<unknown> => { if (!await (await load.quietly(() => import('../talk.ts'))).undonePlan(plan)) throw new Error('That couldn’t be put back just now. It’s in Settings, under Changes.'); return {}; };
const same = (a: unknown, b: unknown): boolean => a === b || (a ?? null) === (b ?? null) || typeof a === 'string' && typeof b === 'string' && Date.parse(a) === Date.parse(b) || JSON.stringify(a) === JSON.stringify(b);
/** Whether InFlite is already as a step would have it: it was done, and InFlite was shut before that was written here. */
function isSo(s: Step, things: ReadonlyMap<string, Item>): boolean {
  if (s.do === 'create') return !!s.item?.id && things.has(s.item.id); if (s.do === 'remove') return !!s.target && !things.has(s.target); const i = s.do === 'change' && s.target ? things.get(s.target) as unknown as Record<string, unknown> | undefined : undefined, p = s.patch as Record<string, unknown> | undefined; if (!i || !p) return false;
  return Object.entries(p).every(([k, v]) => /* (which one it was a change to, and not what it'd be) */ k === 'version' || k === 'data' && v && typeof v === 'object' ? Object.entries(v as object).every(([d, y]) => same((i['data'] as Record<string, unknown> | undefined)?.[d], y)) : same(i[k], v));
}
/** One page, as it was, with whatever it was in the middle of said plainly. Pure, but for what its buttons do. */
export function broughtBack(p: HeldPage, things: ReadonlyMap<string, Item> | null, clock?: Clock): Minded {
  /* (on a later day its words stay, and nothing in them is a fact any more: what was “tomorrow” isn't) */ if (p.built && p.built.day !== clock?.today) { const { built: _, ...was } = p; p = was; }
  if (p.state === 'look') return { ...p, state: 'wrong', wrong: 'InFlite was shut before that was answered.' } as Minded; if (p.heard) return p as Minded;
  const { change: c, lost, part, back, doing, to, goes, state, ...x } = p, acts = c?.does ? actsOf(c, c.does) : undefined, change: Change | undefined = !c || lost || acts === null ? undefined : (({ does: _, ...y }) => ({ ...y, ...(acts ? { acts } : {}) }))(c), plan = part?.plan ?? p.plan, undo = back && plan ? backBy(plan) : undefined, left: Did[] = (part?.did ?? []).map((what) => ({ what, undo: what === 'steps' && plan ? async () => { await backBy(plan)(); } : FALSE })), its = part ? { part: { went: part.went, told: part.told, left, ...(plan ? { plan } : {}) } } : {}, none = { ...x, ...(x.reply ? { reply: bare(x.reply, c)! } : {}) };
  /** With nothing left to press, as what it'd do can't be brought back. */ const empty = (more: Partial<Minded>): Minded => ({ ...none, state: 'made', unsent: undefined, ...more } as Minded), kept = !!part?.did.length;
  const lookIn = (g: Pick<Goes, 'mail' | 'chat' | 'to'>): Block => ({ id: 'look', b: 'finds', items: [{ id: 'look', glyph: g.mail ? 'mail' : 'chat', tone: 'calm', title: g.mail ? 'Sent mail' : 'Chat', detail: `See whether ${g.to} has it`, href: g.mail ? '/mail' : g.chat ? `/people/chat/${encodeURIComponent(g.chat)}` : '/people' }] });
  if (doing === 'gone' && goes) { const at = lookIn(goes), r = none.reply; return empty({ wrong: `InFlite was shut as that was going to ${goes.to}. Look in ${goes.mail ? 'Mail' : 'Chat'} before you send it again.`, ...(r ? { reply: { ...r, blocks: [at, ...r.blocks], next: [] } } : {}), ...(kept && undo ? { state: 'done', undo } : {}) }); }
  // (all it makes or changes is so already. So it was kept, and only the note of it wasn't: gold would do it twice. A message in it hadn't gone, as nothing goes until that's been written here)
  const words = change ? wordsIn(change) : [], tells = words.flatMap((w) => w.to.map((s) => s.name.split(' ')[0]!)).join(' and '); if ((doing === 'steps' || state === 'made' && !doing) && !part && change?.steps.length && things && change.steps.every((s) => isSo(s, things)) && (change.acts?.length ?? 0) === words.length && (doing || !words.length || change.steps.some((s) => s.do === 'create'))) {
    const did: Did[] = [{ what: 'steps', undo: plan ? async () => { await backBy(plan)(); } : FALSE }]; return { ...x, state: 'done', change, wrong: tells ? `InFlite was shut before that went to ${tells}, so it wasn’t sent.` : undefined, ...(tells ? { unsent: { to: tells, why: 'shut' }, part: { went: [], told: [], left: did, ...(plan ? { plan } : {}) } } : {}), ...(plan ? { undo: backBy(plan) } : {}), ...(clock ? { after: afterOf(change, { clock, did, told: [], ...(tells ? { unsent: tells } : {}), next: x.reply?.next ?? [] }) } : {}) } as Minded;
  }
  if (doing === 'back') return { ...x, state: 'done', ...(change ? { change } : {}), ...(undo ? { undo } : {}), wrong: 'InFlite was shut as that was being put back. Look at your day to see how it is.' } as Minded;
  // (shut inside its ten seconds: it never went, and it never goes by itself)
  if (doing === 'wait') { const who = to || tells || 'them', wrong = `InFlite was shut before that went to ${who}, so it wasn’t sent.`; if (!change) return empty({ wrong, ...(kept ? { state: 'done', ...(undo ? { undo } : {}) } : {}) }); return { ...x, state: kept ? 'done' : 'made', change, ...its, wrong, unsent: { to: who, why: 'shut' }, ...(kept && undo ? { undo } : {}) } as Minded; }
  if (doing === 'steps') { const there = !!change?.steps.some((s) => s.do === 'create' && !!s.item?.id && things?.has(s.item.id)), wrong = 'InFlite was shut as that was being done. Look at your day before you do it again.'; if (there || !change) return empty({ wrong }); const w = words[0]; /* (and with a message in it, there's somewhere to see that it hasn't gone) */ return { ...x, state: 'made', change, ...its, wrong, ...(w && x.reply ? { reply: { ...x.reply, blocks: [lookIn({ mail: w.via === 'mail', to: tells, ...(w.to[0]?.chat ? { chat: w.to[0].chat } : {}) }), ...x.reply.blocks] } } : {}) } as Minded; }
  if (state === 'done') return { ...x, state, ...(change ? { change } : {}), ...its, ...(undo ? { undo } : {}), ...(x.unsent && !change ? { unsent: undefined } : {}) } as Minded;
  if (c && !change || lost) return empty({ wrong: `What this would do couldn’t be brought back, so ask for it again. ${NOTHING}` });
  // (the things it's about may have moved while InFlite was shut: that's said before anything's sent)
  const moved = change && things && !x.told && change.from?.length ? movedSince(change, (id) => things.get(id)) : null; return { ...x, state, ...(change ? { change: moved?.change ?? change } : {}), ...(moved ? { told: true as const, wrong: moved.says } : {}), ...its } as Minded;
}

/* ---- keeping it ---- */
type Rows = { edit(change?: { clear?: boolean; mutate?: (rows: Row[]) => Row[] }): Promise<Row[]> }; interface Row { id: string; text: string; until: number }
/** Which time round this is: what was being written for one that's over isn't. */
let life = 0, bringing: Promise<boolean> | null = null, here = false, timer: ReturnType<typeof setTimeout> | undefined, writing: Promise<unknown> = Promise.resolve(), going: Goes | null = null, held = false, under = 0, whose: { account: string; epoch: number } | null = null, no = 0, off: (() => void)[] = [];
/** Not looked for again for this long where the key isn't open. */
const AGAIN = 60_000;
export const isBrought = (): boolean => here;
const page = () => load.quietly(() => import('../../../data.ts'));
async function vault(of: string, mine: number): Promise<Rows | null> { const [box, { keyFor }] = await Promise.all([load.quietly(() => import('../hive.ts')).then((h) => h.hive('private')), load.quietly(() => import('../memory.ts'))]); return box?.encryptedRows ? box.encryptedRows(TALK, of, () => mine === life && (!account() || account() === of), keyFor, localStorage) : null; }
const isOpen = async (): Promise<boolean> => { if (no && Date.now() - no < AGAIN) return false; const ok = await load.quietly(() => import('../../../session.ts')).then((s) => s.lookForKey(), () => 'locked').catch(() => 'locked') === 'open'; no = ok ? 0 : Date.now(); return ok; };
/** Takes away whatever's here by this name: it needs no key, and no page of InFlite's to have come. */
function swept(): void { held = false; try { for (const k of Object.keys(localStorage)) if (k.startsWith(TALK)) localStorage.removeItem(k); } catch { /* storage is off, so there was none */ } }
const any = (): boolean => { try { return Object.keys(localStorage).some((k) => k.startsWith(TALK)); } catch { return false; } };
/** Writes it as it is now. False: it isn't held. */
async function write(): Promise<boolean> {
  clearTimeout(timer); timer = undefined; under++; const mine = life, turn = writing.then(async () => {
    if (mine !== life || !here || !whose) return false; const { items, me } = await page(), all = every().filter((m) => !m.account || m.account === whose!.account); if (me.peek()?.account !== whose.account) return false; const sealed = new Set((await items.all()).flatMap((i) => i.sealed ? [i.id, ...(i.title ? [i.title] : [])] : [])); if (mine !== life) return false;
    const h = heldOf(all, { sealed, ...whose, now: Date.now(), sending: sending.peek(), goes: going }); if (!h) { swept(); return false; } if (!await isOpen() || mine !== life) return false; const box = await vault(whose.account, mine); if (!box || mine !== life) return false;
    const last = Math.max(...h.pages.map((p) => p.at)), until = last + (waitsIn(all) || h.pages.some((p) => p.doing || p.unsent) ? DAYS : HOURS); await box.edit({ mutate: () => [{ id: 'talk', text: JSON.stringify(h), until }] }); if (mine !== life) { swept(); return false; } return held = true;
  }).catch(() => { if (mine === life) swept(); return false; }).finally(() => { under--; }); writing = turn; return turn;
}
/** Those still being answered, or done, when this was last asked. */
let unfinished = new Set<string>();
/** Holds it as it is now. Asked as anything of it changes; it writes a moment after the last, and at once when something's been answered or done: InFlite may be shut in that very moment, and it would come back as if it never had been. */
export function holdTalk(all: readonly Minded[]): void {
  if (!here) return; const was = unfinished; unfinished = new Set(all.flatMap((m) => m.state === 'look' || m.state === 'busy' ? [m.id] : [])); const over = WHOLE.on && all.some((m) => was.has(m.id) && !unfinished.has(m.id)); if (!talkOf(all).length && !all.some((m) => m.state === 'look' && m.asked)) { if (held && !all.some((m) => m.state === 'look' || m.state === 'busy')) { clearTimeout(timer); void write(); } return; }
  clearTimeout(timer); if (over) { void write(); return; } timer = setTimeout(() => void write(), KEEPS.write);
}
/** Null: it's taking too long. */
const within = async (g: Promise<boolean>): Promise<boolean | null> => { let t: ReturnType<typeof setTimeout>; try { return await Promise.race([g, new Promise<null>((ok) => { t = setTimeout(() => ok(null), KEEPS.slow); })]); } finally { clearTimeout(t!); } };
/** At once, and waited for, but not for long: something's about to be done that it has to know of. */
export const holdNow = async (): Promise<void> => { if (here) await within(write()); };
/** Said just before each message goes, and again once it has. Where that can't be noted, nothing's held at all, and nothing still being written is, as it'd say that a message hadn't gone when it had. */
export async function goesNow(g: Goes | null): Promise<void> { going = g; if (!here || !held && !under) return; const ok = await within(write()); if (g && ok !== true) { life++; swept(); } }
/** They're looking at something else, which may be the last that this page hears. */
const unseen = () => { if (document.visibilityState === 'hidden' && timer) void write(); };
/** Brings back the one that was going on, if there is one, it's theirs and it isn't over. True: it did. Once for each time InFlite's opened. */
export function bringTalk(): Promise<boolean> {
  return bringing ??= (async () => {
    const mine = life; try {
      const { me, items } = await page(), who = me.peek(); if (!who?.account) return false; whose = { account: who.account, epoch: who.epoch ?? 0 };
      // (a new account key may be because somebody else had the last one: what that opened goes)
      off.push(me.subscribe((m) => { if (whose && m && (m.account !== whose.account || (m.epoch ?? 0) !== whose.epoch)) { const same = m.account === whose.account; whose = same ? { account: m.account, epoch: m.epoch ?? 0 } : null; void dropTalk(); } }));
      if (!any() || !await isOpen()) return false; const box = await vault(who.account, mine), row = box && (await box.edit()).find((r) => r.id === 'talk'); if (!row || mine !== life) return false; held = true; const h = JSON.parse(row.text) as Held; if (h.v !== 1 || h.account !== whose.account || h.epoch !== whose.epoch || !Array.isArray(h.pages)) { swept(); return false; }
      const [all, { nowHere }] = await Promise.all([items.all().catch(() => null), load.quietly(() => import('../../../parts/now.ts'))]), things = all && new Map(all.map((i) => [i.id, i])), pages = h.pages.map((p) => ({ /* (what's locked isn't among the things there are, and that isn't to say that it's been done) */ ...broughtBack(p, p.locked?.some((a) => locks.peek()?.shut.includes(a)) ? null : things, nowHere()), account: h.account })), now = every(), had = new Set(now.map((m) => m.id)); if (mine !== life) return false;
      if (isOver(pages, Date.now(), nowHere().today)) { swept(); return false; } const more = pages.filter((m) => !had.has(m.id)); if (!more.length) return false; const fresh = !now.some((m) => !m.first); lay([...more, ...now]); if (fresh) rests.value = true; return true;
    } catch { if (mine === life) swept(); return false; } finally {
      // (nobody's known yet: it's looked for again the next time it's asked)
      if (mine === life && !whose) bringing = null; else if (mine === life) { here = true; off.push(minded.subscribe((m) => holdTalk(m))); document.addEventListener('visibilitychange', unseen); off.push(() => document.removeEventListener('visibilitychange', unseen)); }
    }
  })();
}
/** What's held of it goes. */
export async function dropTalk(): Promise<void> { life++; clearTimeout(timer); timer = undefined; going = null; swept(); if (bringing && !here) { bringing = null; for (const f of off) f(); off = []; } }
/** They've gone, or somebody else is here: none of it's left, and the next to come is looked for afresh. */
whenOut(() => { void dropTalk(); bringing = null; here = false; whose = null; no = 0; for (const f of off) f(); off = []; });
