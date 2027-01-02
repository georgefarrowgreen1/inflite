// The Bin through InFlite's own routes: reading it, core's part and mail's as one, and putting back what a plan says. It's
// this device that does it, as no one service has both. What can't be is said, and the rest still is. With no connection it's
// what this device has kept, with what's been removed here since, which can come back there and then.
import type { AnswerOf } from '@inflite/contract';
import { sifted } from '@inflite/client';
import { overlay } from '@inflite/client/overlay.ts';
import { CallFailed, answer, call, changes, failed, items, refresh } from '../../data.ts';
import { calledIn, inTurn, itsKind, looksFor, type Gone } from '../../parts/bin.ts';
import { mayMail } from '../../parts/mail-access.ts';
import { putBack as restore } from '../../parts/put-back.ts';
import { dayAt } from '../../parts/words.ts';
import { goneAt, type Bin, type Wanted } from './bin.ts';
import type { Step } from './records.ts';
import type { Clock } from './when.ts';

/** The most that's read of each part: a question is about what went lately, and the Bin's own page has the rest. */
const PAGES = 5;
type Things = AnswerOf<'bin.list'>; interface Page { all: Gone[]; next: string | null }
const off = (e: unknown) => failed(e).code === 'offline', letters = (rows: AnswerOf<'mail.list'>['threads']): Gone[] => rows.map((row) => ({ of: 'letter', row }));
/** Core's rows as they are now: what's been removed here is among them before it's sent, and what's been put back isn't. */
const now = (a: Things, query: Record<string, unknown>): Gone[] => sifted('bin.list', overlay('bin.list', { query }, a, changes.peek())).items.map((row) => ({ of: 'thing', row, ...(changes.peek().get(row.id)?.item === null ? { here: true } : {}) }));
export async function readBin(w: Wanted, c: Clock, short: Set<string>, offline = false): Promise<Bin> {
  const mails = await mayMail();
  const early = (at?: string) => !!w.since && !!at && dayAt(c.zone, at) < w.since, finds = w.q ? looksFor(w.q) : () => true; let more = false;
  /** Page after page until there's no more, or it went before the day that's asked about. What this device has kept of it, when it can't be reached. */
  async function pages(page: (cursor?: string) => Promise<Page>, kept: () => Promise<Page>): Promise<Gone[]> {
    const out: Gone[] = [], here = async () => { const p = await kept(); if (p.next) more = true; return p.all.filter((g) => (!w.sort || itsKind(g) === w.sort) && finds(g)); }; if (offline) return here(); let next: string | undefined;
    for (let i = 0; ; i++) {
      if (i === PAGES) { more = true; break; } let p: Page; try { p = await page(next); } catch (e) { if (!off(e)) throw e; const had = await here().catch(() => { throw e; }); short.add('InFlite can’t be reached, so this is only what this device has kept of the Bin.'); return had; }
      out.push(...p.all); if (!p.next || early(p.all.length ? goneAt(p.all.at(-1)!) : undefined)) break; next = p.next;
    }
    return out;
  }
  const things = w.sort === 'mail' ? null : pages(async (cursor) => { const query = { limit: 100, ...(w.q ? { q: w.q } : {}), ...(w.sort && w.sort !== 'mail' ? { kind: w.sort } : {}), ...(cursor ? { cursor } : {}) }, p = await call('bin.list', { query }); return { all: now(p, query), next: p.next }; }, async () => {
    const a = await answer('bin.list', { query: {} }).then((x) => x.data, (e: unknown): Things => { if (off(e) && [...changes.peek().values()].some((x) => !x.item && !x.made)) return { items: [], next: null, kinds: [], now: '' }; throw e; }); return { all: now(a, {}), next: a.next };
  });
  const mail = (w.sort && w.sort !== 'mail') || !mails ? null : pages(async (cursor) => { const p = await call('mail.list', { query: { box: 'bin', limit: 100, ...(w.q ? { q: w.q } : {}), ...(cursor ? { cursor } : {}) } }); for (const m of p.missing) short.add(m.message); return { all: letters(p.threads), next: p.next }; }, async () => { const { data } = await answer('mail.list', { query: { box: 'bin' } }); return { all: letters(data.threads), next: data.next }; });
  const [a, b] = await Promise.allSettled([things ?? [], mail ?? []]);
  // (one part that can't be read is said beside what the other has. With neither, there's no answer)
  if (a.status === 'rejected' && (!mail || b.status === 'rejected')) throw a.reason; if (b.status === 'rejected' && !things) throw b.reason;
  if (a.status === 'rejected') short.add('Only mail could be looked at in the Bin just now.'); if (b.status === 'rejected') short.add('Mail in the Bin couldn’t be looked at just now.');
  const all = [...(a.status === 'fulfilled' ? a.value : []), ...(b.status === 'fulfilled' ? b.value : [])], at = (g: Gone) => goneAt(g) ?? ''; return { all: all.filter((g) => !early(goneAt(g))).sort((x, y) => at(x) > at(y) ? -1 : at(x) < at(y) ? 1 : 0), more };
}

const again = async (all: Step[]) => { const mail = all.some((s) => s.gone?.of === 'letter'), core = all.some((s) => s.gone?.of === 'thing'); await Promise.all([core && items.fetch().catch(() => {}), refresh((_, s) => (core && s === 'core') || (mail && s === 'mail'))]); };
const within = (g: Gone, folder: Gone) => g !== folder && g.of === 'thing' && folder.of === 'thing' && g.row.type === 'document' && folder.row.inside > 0 && g.row.space === folder.row.space && g.row.removed === folder.row.removed;
/** Puts each back. `done` are those this did, with where they went; `was` names what somebody else had put back already, which isn't this plan's to undo;
 *  `left` says why any isn't. */
export async function putBack(steps: Step[]): Promise<{ done: Step[]; was: string[]; left: string[] }> {
  const all = new Map((await restore(steps.map((s) => s.gone!))).map((x) => [x.g, x])), done: Step[] = [], was: string[] = [], left: string[] = []; let far = '';
  for (const s of steps) {
    const { got, error } = all.get(s.gone!)!, name = calledIn(s.gone!); if (got && Object.keys(got).length) done.push({ ...s, back: got });
    // (what went with a folder has its time, and comes back with it)
    else if (!error) { if (!steps.some((x) => within(s.gone!, x.gone!) && all.get(x.gone!)!.got)) was.push(`${name} had been put back already.`); }
    else { if (error.code === 'offline') far ||= error.message; left.push(`${name} wasn’t put back. ${error.code === 'not_found' ? 'It isn’t in the Bin any more.' : error.message}`); }
  }
  if (done.length || was.length) await again(steps); return { done, was, left: far && left.length === steps.length ? [far] : left };
}
/** Puts them in the Bin again, a folder after what was put back into it by itself, and with what came back in it. Says which wouldn't go. */
export async function binAgain(steps: Step[]): Promise<string[]> {
  const left: string[] = [], own = steps.filter((s) => s.gone!.of === 'thing').map((s) => s.target!), look = async () => { const ids = new Set(own); return new Set((await items.all((i) => ids.has(i.id))).map((i) => i.id)); };
  for (const id of own) items.now(id); let here = await look(); if (own.some((id) => !here.has(id))) { await items.fetch(); here = await look(); }
  const by = new Map(steps.map((s) => [s.gone!, s])); for (const s of inTurn([...by.keys()]).flat().reverse().map((g) => by.get(g)!)) try {
    if (s.gone!.of === 'letter') { await call('mail.change', { params: { id: s.target! }, body: { box: 'bin' } }); continue; }
    // (as anything's removed: at once, and sent when it can be. If this device hasn't got it, core says whether it's there at all)
    const id = s.target!; if (!here.has(id)) { await call('items.get', { params: { id } }); throw new CallFailed('busy', 'It hasn’t reached this device yet. Try again in a moment.'); } for (let n = 0; items.now(id) === undefined && n < 50; n++) await new Promise((r) => setTimeout(r, 20));
    const all = ((s.back as { count?: number }).count ?? 1) > 1; if (!all && (await items.all((i) => i.type === 'document' && i.data.folder === id)).length) throw new CallFailed('cannot', 'There’s something else in it now.');
    await items.remove(id, { all }).kept;
  } catch (e) { const f = failed(e); if (f.code !== 'not_found') left.push(`${calledIn(s.gone!)} couldn’t be put in the Bin again. ${f.message}`); }
  await again(steps); return left;
}
