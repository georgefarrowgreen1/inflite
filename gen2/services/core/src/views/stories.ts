// Headlines, sorted out: only those that can be opened safely, newest first, and one story told by several publishers shown
// once with the others under it. Pure. What makes two the same story is from 1.0's markets/stories.js, with its tests.
import type { AnswerOf } from '@inflite/contract';
import { iso } from '@inflite/server';
import type { Story } from '../prices/index.ts';
import { clip } from './say.ts';

const set = (s: string) => new Set(s.split(' '));
// (words that say nothing of what a story's about)
const STOP = set('the a an and or of to in on at for as by with from its it is are was were be been being this that these those what why how who will would can could may might should after before over under into about than then just more most new says said amid while has have had not but today week year now up down');
// (capitalised in a headline, and still nothing of what it's about)
const CAPITAL = set('the a an why what how who when where will can could should did does is are was were here this these stock stocks shares share market markets report update news today week');
const INDEX = /^\^|^(SPY|VOO|IVV|QQQ|DIA|IWM|VTI|VT|ES=F|NQ=F|YM=F|RTY=F)$/;
// (a market's words, its indices, where it is and how it's told: in common, they say two stories are about the same
// market, not the same story: "FTSE 100 closes higher" and "FTSE 100 closes lower")
const MARKET = set('s&p 500 ftse 100 250 350 dow jones nasdaq composite russell 2000 dax cac nikkei 225 hang seng stoxx 600 topix kospi sensex london wall street europe european asia asian stock stocks share shares market markets index indices futures live trading traders investors');
// (which way a headline says it went: up, down, or neither, or both)
const UP = /\b(rise[sn]?|rising|rose|gain(s|ed|ing)?|higher|rall(y|ies|ied|ying)|jump(s|ed|ing)?|climb(s|ed|ing)?|surge[sd]?|surging|soar(s|ed|ing)?)\b/i;
const DOWN = /\b(fall(s|ing)?|fell|drop(s|ped|ping)?|lower|slide[sd]?|sliding|slump(s|ed|ing)?|sink(s|ing)?|sank|retreat(s|ed|ing)?|tumble[sd]?|tumbling|decline[sd]?|declining|slip(s|ped|ping)?|plunge[sd]?|plunging|drag(s|ged|ging)?)\b/i;
const way = (title: string) => { const u = UP.test(title), d = DOWN.test(title); return u === d ? null : u ? 'up' : 'down'; };
/** A word's ending taken off: joins, join; boxes, box; following, follow; but not status or press. */
function stem(w: string): string {
  if (w.length <= 4 || /(ss|us|is)$/.test(w)) return w; if (/(ses|xes|zes|ches|shes)$/.test(w)) return w.slice(0, -2); if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  return w.endsWith('ed') ? w.slice(0, -2) : w.endsWith('s') ? w.slice(0, -1) : w;
}
const MARKET_STEMS = new Set([...MARKET].map(stem));
/** A headline's words that say what it's about, their endings taken off. */
export const wordsOf = (title: string) => new Set(inOrder(title).map((w) => stem(w.toLowerCase())));
const inOrder = (title: string) => title.replace(/['’]s\b/gi, '').split(/[^\p{L}\p{N}&]+/u).filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase()));
/** Its neighbours that both have a capital, but for a market's: a name of several words, like Lloyds Banking Group, is one thing in common and not three.
 *  Where Every Word Has One there's no telling what's a name. */
const pairsOf = (all: string[]) => new Set(all.slice(1).flatMap((w, i) => { const two = [all[i]!, w]; return two.every((x) => /^\p{Lu}/u.test(x)) ? [two.map((x) => stem(x.toLowerCase()))] : []; }).filter((two) => !two.some((x) => MARKET_STEMS.has(x))).map((two) => two.join(' ')));
const capitals = (all: string[]) => all.every((w) => !/^\p{Ll}/u.test(w));
/** Its names: the capitalised words that aren't just a headline's capitals (Okta, S&P; not Why or Stock). */
const namesOf = (title: string) => new Set((title.match(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}&.-]{2,}/gu) ?? []).map((w) => w.toLowerCase().replace(/[.-]+$/, '')).filter((w) => !CAPITAL.has(w)));

type Headline = Pick<Story, 'title' | 'about'>;
const read = (s: Headline) => ({ words: wordsOf(s.title), pairs: pairsOf(inOrder(s.title)), capitals: capitals(inOrder(s.title)), names: namesOf(s.title), way: way(s.title), about: s.about.filter((t) => !INDEX.test(t)) });
type Read = ReturnType<typeof read>;
/** Three or more of the words that say what they're about in common, one of them a name or a company both name (Okta joining
 *  the S&P 500, told three ways), and neither saying it went up where the other says down; or five in common however they're
 *  written. A market's words count among the three, but aren't the name, nor among the five: two stories about the FTSE 100
 *  are the same only where two more of their words are in common. */
function same(a: Read, b: Read): boolean {
  let shared = 0, own = 0; for (const w of a.words) if (b.words.has(w)) { shared++; if (!MARKET_STEMS.has(w)) own++; }
  // (with capitals all through both, only what's all they share, where each goes on to say something else, is taken for a name)
  let names = 0; for (const p of a.pairs) if (b.pairs.has(p)) names++; if (!(a.capitals && b.capitals) || (names + 1 === shared && Math.min(a.words.size, b.words.size) >= shared + 2)) { shared -= names; own -= names; }
  if (own >= 5) return true; if (shared < 3 || (a.way && b.way && a.way !== b.way)) return false;
  let market = false; for (const n of a.names) if (b.names.has(n)) { if (!MARKET.has(n)) return true; market = true; }
  return a.about.some((t) => b.about.includes(t)) || (market && own >= 2);
}
export const sameStory = (a: Headline, b: Headline) => same(read(a), read(b));
/** Each with the others that tell it, in the order given. They're all the same story as the first of them, never only as one
 *  of the rest: that would chain stories that aren't the same, one to the next. */
export function storiesOf<T extends Headline>(list: readonly T[]): { lead: T; more: T[] }[] {
  const out: { lead: T; more: T[]; read: Read }[] = [];
  for (const s of list) { const r = read(s), g = out.find((x) => same(x.read, r)); if (g) g.more.push(s); else out.push({ lead: s, more: [], read: r }); }
  return out.map(({ lead, more }) => ({ lead, more }));
}

/* ---- what's shown ---- */
type Told = AnswerOf<'money.news'>['stories'][number];
/** Where a story is, if it's somewhere to send a person: https, with no sign-in in it, and no longer than an address should be. */
function pageOf(url: string): URL | null { try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') && u.href.length <= 2000 ? u : null; } catch { return null; } }
// (what's only there to say where someone came from, so the same page by two ways in is one page)
const TRACK = /^(utm_.*|guc.*|\.?tsrc|ref|src|soc_.*|cmpid|ncid|mod|partner|yptr|fbclid|gclid)$/i;
const keyOf = (u: URL) => { const q = [...u.searchParams].filter(([k]) => !TRACK.test(k)).map(([k, v]) => `${k}=${v}`).sort().join('&'); return `${u.hostname.replace(/^(www|m|amp)\./, '')}${u.pathname.replace(/\/+$/, '')}?${q}`; };
/** In one line, with nothing hidden in it. The contract counts as JavaScript does, where an emoji is two. */
function plain(s: string, n: number): string { const t = clip(s.replace(/\p{C}+/gu, ' '), n); return t.length <= n ? t : clip(t, Math.floor(n / 2)); }
/** A story, and what it was found by asking about. That's whose it is, and no sign that two are the same: only what they say they're about is. */
export type Seen = Story & { under?: string[] };
/** What there is to show: newest first, each story once, and only the first forty. `theirs` is what they hold, follow or asked
 *  about: a story says which of those it's about, and nothing of what else it's filed under. */
export function shown(all: readonly Seen[], theirs: ReadonlySet<string>, now: number): Told[] {
  const once = new Map<string, Required<Seen>>();
  for (const s of all) {
    const page = pageOf(s.url), title = plain(s.title, 300); if (!page || !title || !Number.isFinite(s.at) || s.at <= 0) continue;
    const key = keyOf(page), had = once.get(key); if (had) { had.about.push(...s.about); had.under.push(...s.under ?? []); continue; }
    // (a publisher's clock that's ahead of ours doesn't make its story the newest there is for hours)
    once.set(key, { title, url: page.href, by: plain(s.by, 100) || page.hostname.replace(/^www\./, ''), at: Math.min(s.at, now), about: [...s.about], under: [...s.under ?? []] });
  }
  return storiesOf([...once.values()].sort((a, b) => b.at - a.at)).slice(0, 40).map(({ lead, more }) => {
    const by = new Set([lead.by]); return {
      title: lead.title, url: lead.url, by: lead.by, at: iso(lead.at), about: [...new Set([lead, ...more].flatMap((s) => [...s.under, ...s.about]))].filter((t) => theirs.has(t)),
      // (each publisher once: the same one telling it again adds nothing)
      also: more.filter((s) => !by.has(s.by) && by.add(s.by)).map((s) => ({ by: s.by, url: s.url })),
    };
  });
}
