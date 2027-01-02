// What the app has been handed, and whether a page of its own is over this one. Two things on this page can't be done from under there: something that opens
// over it (a sheet, a question, a passkey), and something said in passing. So while anything's open the app is told it has no page for here, which shows this
// one, and it's handed its page again as that shuts; and what's said in passing is said over the app's page. Only run.tsx uses it.
// In an app that draws every page (`never`) this one's never shown for want of a page, whatever's wrong with it: one that's too big goes in pieces, one the app won't have is said again more plainly, and after that there's
// a small page of the place's name and why (stand-in.ts). Each is tried once, and so it can't go round and round.
import { plainer, smaller } from './less.ts';
import { MOST, type Paper } from './paper.ts';
import { miss, standIn, standSheet, stands, type Reason } from './stand-in.ts';

export interface Told { paper: (p: Paper) => Promise<unknown>; none: (path: string) => Promise<unknown>; said: (text: string, act?: { label: string; does: () => unknown }) => void; /** Whether the app's page is over this one may be different now. */ changed?: () => void }
export interface Cover {
  /** What's on a path, or that there's nothing for it. The same again is nothing. */ put: (path: string, paper: Omit<Paper, 'at'> | null) => void;
  /** Something's open over this page, and can't be drawn by the app; or isn't any more. It settles once the app has heard. */ open: (yes: boolean) => Promise<unknown>;
  /** The app's page is over this one. */ on: () => boolean; /** It has moved to another path. */ moved: () => void; /** The app's own pages aren't used now. `back`: and what's on those it was given is taken back. */ clear: (back?: boolean) => void;
  /** What's there is only what stands in for a page (stand-in.ts). */ stood: (path: string) => boolean; /** The next piece of one that's too big to be given whole, or the one before. */ turn: (path: string, by: 1 | -1) => void;
  /** Something's to be said in passing. True: it was, over the app's page. */ say: (text: string, undo?: () => unknown, label?: string) => boolean;
}
/** Half an emoji, as words cut short may end in, which the app couldn’t read: JSON says one by its number, and nothing else so. */
const HALF = /\\ud[89a-f]/, whole = (s: string) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
/** One the app can be given: as it's said, with no half of an emoji in it. Null when it's too big. */
export function fitting(path: string, paper: Omit<Paper, 'at'>): { all: Paper; json: string } | null {
  let all: Paper = { at: path, ...paper }, json = JSON.stringify(all); if (HALF.test(json)) { all = JSON.parse(json, (_, v: unknown) => typeof v === 'string' ? whole(v) : v) as Paper; json = JSON.stringify(all); }
  return json.length * 2 > MOST && new TextEncoder().encode(json).length > MOST - 200 ? null : { all, json };
}
/** One that's too big, as much of it as the app would take. */
const piece = (path: string, page: Omit<Paper, 'at'>, nth = 0) => { const some = smaller(page, MOST - 800 - path.length, nth); return some && fitting(path, some); };
/** How many that are refused one after another before the next is said plainly from the start. */
const ENOUGH = 3;
/** What's open over the page, as the app has it, at the path `at`. */
export interface Sheet { /** What's on it now, or that nothing's open. The same again is nothing. */ put: (paper: Omit<Paper, 'at'> | null) => void; /** The app has put it away by itself, so whatever's there next is said, the same or not. */ again: () => void; /** The app wouldn't have it, so it's to be looked at here. */ refused: () => boolean; /** The next piece of one that's too big to be given whole, or the one before. */ turn: (path: string, by: 1 | -1) => void }
/** One the app won't take (it's from before some part of it, or it's too big) would be open here with the app's page over it, and nobody would see anything happen. So then the app has
 *  none, and this page is shown until it's shut or there's one the app will have. It stays refused while the next is asked about: something typed in it says it again at every letter.
 *  `changed`: `refused` is different now. `never`: that's never so, and it's said again more plainly instead, and then only that it can't be shown. `here`: the page it's over. */
export function sheetOf(to: Pick<Told, 'paper' | 'none'>, at: string, changed: () => void, never: () => boolean = () => false, here: () => string = () => at): Sheet {
  let said = '', no = false, times = 0, nth = 0, last: Omit<Paper, 'at'> | null = null; const refuse = (yes: boolean) => { if (yes === no) return; no = yes; changed(); }, none = () => { to.none(at).catch(() => {}); };
  const send = (page: Omit<Paper, 'at'>, step: 0 | 1 | 2, json: string): void => {
    const all = fitting(at, page), x = all ?? piece(at, page, nth); if (!all && !step) miss(here(), 'big', true);
    const next = () => { if (step === 2) return none(); const less = step ? null : plainer(page); if (less) send(less, 1, json); else send(standSheet(page.title), 2, json); }; if (!x) return next();
    void to.paper(x.all).then(() => { if (!step) times = 0; }, () => { if (said !== json) return; if (!step) { times++; miss(here(), 'refused', true); } next(); });
  };
  return {
    refused: () => no, again: () => { said = 'shut'; },
    turn(_, by) { if (!last) return; nth = Math.max(0, nth + by); send(last, 0, said); },
    put(paper) {
      const json = paper ? JSON.stringify(paper) : ''; if (json === said) return; said = json; last = paper; if (!paper) nth = 0; if (!paper) { times = 0; none(); return refuse(false); }
      if (never()) { refuse(false); const less = times >= ENOUGH ? plainer(paper) : null; return send(less ?? paper, less ? 1 : 0, json); }
      const x = fitting(at, paper); void (x ? to.paper(x.all) : Promise.reject(new Error('too big'))).then(() => { if (said === json) refuse(false); }, () => { if (said !== json) return; none(); refuse(true); });
    },
  };
}
/** `here`: the path this page is at. `seen`: whether that's still said on this page; `unsay` takes it down. What was said just as a sheet shut, or on the way to a page the app draws, would be covered before it was read, so it's said there instead. */
// (`never`: whether the app has no use for this page at a path now, and so is never told that there's none for it)
export function coverOf(to: Told, here: () => string, seen: (text: string) => boolean, unsay: () => void, soon = (f: () => void) => { setTimeout(f, 80); }, never: (path: string) => boolean = () => false): Cover {
  /** What the app's given for a path. `of`: what was to be there, which this may only stand in for. */
  interface Given { all: Paper; json: string; of: string; step: 0 | 1 | 2 }
  const papers = new Map<string, Given>(), sent = new Map<string, string>(), refused = new Map<string, { of: string; then: Given | null; times: number }>(), big = new Map<string, Omit<Paper, 'at'>>(), nth = new Map<string, number>(), counted = new Set<string>(); let open = false, last: { text: string; undo?: () => unknown; label?: string } | null = null;
  const on = () => !!sent.get(here()), once = (path: string, why: Reason) => { const key = `${path} ${why}`; if (counted.has(key)) return; counted.add(key); miss(path, why); };
  const pass = () => { if (last) soon(() => { const x = last; if (!x || !on()) return; last = null; if (!seen(x.text)) return; unsay(); to.said(x.text, x.undo && { label: x.label ?? 'Undo', does: x.undo }); }); };
  const stand = (path: string, why: 'waits' | 'cannot', of = ''): Given => ({ ...fitting(path, standIn(path, why))!, of, step: 2 });
  const plain = (path: string, page: Omit<Paper, 'at'>, of: string): Given => { const less = plainer(page), x = less && (fitting(path, less) ?? piece(path, less)); return x ? { ...x, of, step: 1 } : stand(path, 'cannot', of); };
  /** As much of a page as the app would take, or what stands in for it. */
  const given = (path: string, page: Omit<Paper, 'at'>): Given => {
    let x = fitting(path, page), of = x?.json ?? ''; if (x) big.delete(path); else { once(path, 'big'); big.set(path, page); x = piece(path, page, nth.get(path)); if (!x) return stand(path, 'cannot'); of = x.json; }
    // (the app's said already that it won't have this one)
    const no = refused.get(path); if (no?.of === of && no.then) return no.then; return no && no.times >= ENOUGH ? plain(path, page, of) : { ...x, of, step: stands(page) ? 2 : 0 };
  };
  const tell = (path: string): Promise<unknown> => {
    const over = open && path === here(); let p = over ? undefined : papers.get(path);
    // (nothing's known of it yet, and the app waits. Where it's been told there's none, as a passkey was asked for, it's told that there is)
    if (!p && !over && never(path)) { if (sent.get(path) !== '') return Promise.resolve(); papers.set(path, p = stand(path, 'waits')); }
    const json = p?.json ?? ''; if (sent.get(path) === json) return Promise.resolve(); sent.set(path, json); to.changed?.(); if (json && path === here()) pass(); if (!p) return to.none(path).catch(() => {}); const its = p;
    return to.paper(its.all).then(() => { if (!its.step) refused.delete(path); }, () => {
      if (papers.get(path) !== its) return; if (!never(path)) { papers.delete(path); return tell(path); } once(path, 'refused');
      const then = its.step === 2 ? null : its.step ? stand(path, 'cannot', its.of) : plain(path, its.all, its.of); refused.set(path, { of: its.of, then, times: (refused.get(path)?.times ?? 0) + (its.step ? 0 : 1) });
      // (not even that: there's nothing more to say, and it's for the app to wait)
      if (!then) { papers.delete(path); sent.delete(path); to.changed?.(); return; } papers.set(path, then); return tell(path);
    });
  };
  return {
    on, stood: (path) => papers.get(path)?.step === 2, moved: () => { const now = here(); for (const m of [refused, nth]) for (const path of [...m.keys()]) if (path !== now) m.delete(path); counted.clear(); to.changed?.(); if (open) void tell(now); else if (on()) pass(); },
    clear: (back) => { const given = back ? [...sent].flatMap(([path, json]) => json ? [path] : []) : []; for (const m of [papers, sent, refused, big, nth]) m.clear(); counted.clear(); for (const path of given) to.none(path).catch(() => {}); last = null; to.changed?.(); }, open: (yes) => { open = yes; /* (they may have gone on while it was open, and where they'd been was told there's none: that's put right before they go back to it) */ if (!yes) for (const [path, json] of [...sent]) if (!json && path !== here() && never(path)) void tell(path); return tell(here()); },
    turn(path, by) { const page = big.get(path); if (!page) return; nth.set(path, Math.max(0, (nth.get(path) ?? 0) + by)); papers.set(path, given(path, page)); void tell(path); },
    put(path, paper) {
      if (!paper && never(path)) { if (path !== here()) return; once(path, 'silent'); papers.set(path, stand(path, 'cannot')); return void tell(path); }
      const x = paper && (never(path) ? given(path, paper) : fitting(path, paper)); if (x) papers.set(path, { of: '', step: 0, ...x }); else papers.delete(path); void tell(path);
    },
    say(text, undo, label) { if (on()) { last = null; to.said(text, undo && { label: label ?? 'Undo', does: undo }); return true; } last = { text, undo, label }; return false; },
  };
}
