// What the app has been handed, and whether a page of its own is over this one. Two things on this page can't be done from under there: something that opens
// over it (a sheet, a question, a passkey), and something said in passing. So while anything's open the app is told it has no page for here, which shows this
// one, and it's handed its page again as that shuts; and what's said in passing is said over the app's page. Only run.tsx uses it.
import { MOST, type Paper } from './paper.ts';

export interface Told { paper: (p: Paper) => Promise<unknown>; none: (path: string) => Promise<unknown>; said: (text: string, act?: { label: string; does: () => unknown }) => void; /** Whether the app's page is over this one may be different now. */ changed?: () => void }
export interface Cover {
  /** What's on a path, or that there's nothing for it. The same again is nothing. */ put: (path: string, paper: Omit<Paper, 'at'> | null) => void;
  /** Something's open over this page, and can't be drawn by the app; or isn't any more. It settles once the app has heard. */ open: (yes: boolean) => Promise<unknown>;
  /** The app's page is over this one. */ on: () => boolean; /** It has moved to another path. */ moved: () => void; /** The app's own pages aren't used now. `back`: and what's on those it was given is taken back. */ clear: (back?: boolean) => void;
  /** Something's to be said in passing. True: it was, over the app's page. */ say: (text: string, undo?: () => unknown, label?: string) => boolean;
}
/** Half an emoji, as words cut short may end in, which the app couldn’t read: JSON says one by its number, and nothing else so. */
const HALF = /\\ud[89a-f]/, whole = (s: string) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
/** One the app can be given: as it's said, with no half of an emoji in it. Null when it's too big. */
export function fitting(path: string, paper: Omit<Paper, 'at'>): { all: Paper; json: string } | null {
  let all: Paper = { at: path, ...paper }, json = JSON.stringify(all); if (HALF.test(json)) { all = JSON.parse(json, (_, v: unknown) => typeof v === 'string' ? whole(v) : v) as Paper; json = JSON.stringify(all); }
  return json.length * 2 > MOST && new TextEncoder().encode(json).length > MOST - 200 ? null : { all, json };
}
/** What's open over the page, as the app has it, at the path `at`. */
export interface Sheet { /** What's on it now, or that nothing's open. The same again is nothing. */ put: (paper: Omit<Paper, 'at'> | null) => void; /** The app has put it away by itself, so whatever's there next is said, the same or not. */ again: () => void; /** The app wouldn't have it, so it's to be looked at here. */ refused: () => boolean }
/** One the app won't take (it's from before some part of it, or it's too big) would be open here with the app's page over it, and nobody would see anything happen. So then the app has
 *  none, and this page is shown until it's shut or there's one the app will have. It stays refused while the next is asked about: something typed in it says it again at every letter.
 *  `changed`: `refused` is different now. */
export function sheetOf(to: Pick<Told, 'paper' | 'none'>, at: string, changed: () => void): Sheet {
  let said = '', no = false; const refuse = (yes: boolean) => { if (yes === no) return; no = yes; changed(); }, none = () => { to.none(at).catch(() => {}); };
  return {
    refused: () => no, again: () => { said = 'shut'; },
    put(paper) {
      const json = paper ? JSON.stringify(paper) : ''; if (json === said) return; said = json; if (!paper) { none(); return refuse(false); }
      const x = fitting(at, paper); void (x ? to.paper(x.all) : Promise.reject(new Error('too big'))).then(() => { if (said === json) refuse(false); }, () => { if (said !== json) return; none(); refuse(true); });
    },
  };
}
/** `here`: the path this page is at. `seen`: whether that's still said on this page; `unsay` takes it down. What was said just as a sheet shut, or on the way to a page the app draws, would be covered before it was read, so it's said there instead. */
export function coverOf(to: Told, here: () => string, seen: (text: string) => boolean, unsay: () => void, soon = (f: () => void) => { setTimeout(f, 80); }): Cover {
  const papers = new Map<string, { all: Paper; json: string }>(), sent = new Map<string, string>(); let open = false, last: { text: string; undo?: () => unknown; label?: string } | null = null;
  const on = () => !!sent.get(here());
  const pass = () => { if (last) soon(() => { const x = last; if (!x || !on()) return; last = null; if (!seen(x.text)) return; unsay(); to.said(x.text, x.undo && { label: x.label ?? 'Undo', does: x.undo }); }); };
  const tell = (path: string): Promise<unknown> => {
    const p = open && path === here() ? undefined : papers.get(path), json = p?.json ?? ''; if (sent.get(path) === json) return Promise.resolve(); sent.set(path, json); to.changed?.(); if (json && path === here()) pass();
    return p ? to.paper(p.all).catch(() => { if (papers.get(path) === p) { papers.delete(path); return tell(path); } }) : to.none(path).catch(() => {});
  };
  return {
    on, moved: () => { to.changed?.(); if (open) void tell(here()); else if (on()) pass(); }, clear: (back) => { const given = back ? [...sent].flatMap(([path, json]) => json ? [path] : []) : []; papers.clear(); sent.clear(); for (const path of given) to.none(path).catch(() => {}); last = null; to.changed?.(); }, open: (yes) => { open = yes; return tell(here()); },
    put(path, paper) {
      const x = paper && fitting(path, paper); if (x) papers.set(path, x); else papers.delete(path); void tell(path);
    },
    say(text, undo, label) { if (on()) { last = null; to.said(text, undo && { label: label ?? 'Undo', does: undo }); return true; } last = { text, undo, label }; return false; },
  };
}
