// How something stands: a shape and a word for it, a verdict, and the days before. All of it is drawn with no script, so that a page with none can have it.
import type { ComponentChildren } from 'preact';
import { Button } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';

const STANDS = { fine: ['check', 'Working'], slow: ['clock', 'Slow'], down: ['alert', 'Not working'], unknown: ['minus', 'Couldn’t tell'], on: ['alert', 'Still going on'], over: ['check', 'Over'] } as const satisfies Record<string, readonly [GlyphName, string]>;
/** How one part stands, at the end of its row, or whether what went wrong is `over` or still going `on`: a shape and a word, never only a colour. `detail` goes after the word: “Slow, 2.1 s”. */
export const StateMark = ({ state, detail }: { state: keyof typeof STANDS; detail?: string }) => <span class="i-state" data-state={state}><Glyph name={STANDS[state][0]} />{STANDS[state][1]}{detail && `, ${detail}`}</span>;

const VERDICTS = { fine: 'check', trouble: 'alert', down: 'alert', some: 'clock', works: 'gear', unknown: 'minus' } as const satisfies Record<string, GlyphName>;
/** The answer a page about how things are opens with. `state` is what `owner.look` or the status page says: `some` is that part of it isn't right, and
 *  `works` that something's being worked on, as was said it would be. The title says it in words. */
export const Verdict = ({ state, title, detail }: { state: keyof typeof VERDICTS; title: string; detail?: ComponentChildren }) => <div class="i-verdict" data-state={state}><span><Glyph name={VERDICTS[state]} /></span><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div></div>;

/* ---- the days before ---- */
/** `state` null: it wasn't looked at. That's a dot, and never the look of a good day. */
export interface DayStand { day: string; state: 'fine' | 'slow' | 'down' | null }
/** One mark for each day, or for each quarter of an hour, too thin to press: full and quiet when it was fine, two thirds of the height when it was slow or
 *  brief, cut in two when it wasn't working. It's one picture, and `label` is what's heard of it, so it has to say which were bad. On a phone it's the
 *  last thirty, unless `all` of them are wanted. */
export const DayStrip = ({ days, label, all }: { days: Pick<DayStand, 'state'>[]; label: string; all?: boolean }) => <span class="i-days" role="img" aria-label={label} data-all={all || undefined} style={{ '--n': days.length }}>{days.map((d, i) => <i key={i} data-state={d.state ?? 'none'} />)}</span>;
/** What's written under it: from when, and until when. `fewer` is what the first of them says on a phone, where the strip is shorter. */
export const DaysEnds = ({ from, fewer, to }: { from: string; fewer?: string; to: string }) => <p class="i-days-ends" aria-hidden="true"><span data-more={!!fewer || undefined}>{from}</span>{fewer && <span data-fewer>{fewer}</span>}<span>{to}</span></p>;

const SAID = { fine: 'nothing wrong', slow: 'slow or brief trouble', down: 'not working for some of it' }, LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const dated = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }); return (day: string) => f.format(Date.parse(day)); }, whole = dated({ weekday: 'long', day: 'numeric', month: 'long' }), month = dated({ month: 'short' });
/** The same days large enough to press, a week to a line from Monday, with room left where a week has no such day. The first of a month says which. */
export function DaySquares({ weeks, hrefOf, label }: { weeks: (DayStand | null)[][]; hrefOf: (day: string) => string; label: string }) {
  const first = weeks.flat().find((d) => d)?.day;
  return <div class="i-squares" role="group" aria-label={label}>{LETTERS.map((l, i) => <small key={i} aria-hidden="true">{l}</small>)}{weeks.flatMap((w, i) => w.map((d, k) => {
    if (!d) return <span key={`${i} ${k}`} />; const n = Number(d.day.slice(8)), inside = <><span aria-hidden="true">{(n === 1 || d.day === first) && <small>{month(d.day)}</small>}{n}</span>{d.state && d.state !== 'fine' && <Glyph name={STANDS[d.state][0]} />}</>;
    return d.state ? <a key={d.day} href={hrefOf(d.day)} data-state={d.state}><span class="i-sr">{whole(d.day)}: {SAID[d.state]}</span>{inside}</a> : <span key={d.day} data-state="none" aria-hidden="true">{inside}</span>;
  }))}</div>;
}

/** What the marks in them mean, for as many of them as there are to see. With `bars` it's a strip's, and shows the marks themselves; `older` is one that's only in what a phone leaves out. */
export const DaysKey = ({ bars, ...has }: { slow?: boolean | 'older'; down?: boolean | 'older'; none?: boolean | 'older'; bars?: boolean }) => <ul class="i-days-key" role="list" aria-hidden="true">{([['slow', 'Slow, or brief trouble'], ['down', 'Not working for some of it'], ['none', 'Not looked at']] as const).map(([s, words]) => has[s] && <li key={s} data-state={s} data-more={has[s] === 'older' || undefined}>{bars || s === 'none' ? <span class="i-days"><i data-state={s} /></span> : <Glyph name={STANDS[s][0]} />}{words}</li>)}</ul>;
/** From one day to the one before or after it, on one line: the later one is always at the end of it. */
export interface OtherDay { day: string; href: string }
export const DaysTurn = ({ before, after }: { before?: OtherDay; after?: OtherDay }) => <nav class="i-days-turn" aria-label="Other days">{before && <a class="i-btn" data-kind="plain" href={before.href}><Glyph name="back" /><span>{before.day}<span class="i-sr">, the day before</span></span></a>}{after && <a class="i-btn" data-kind="plain" data-next href={after.href}><span>{after.day}<span class="i-sr">, the day after</span></span><Glyph name="next" /></a>}</nav>;

/* ---- one thing that's looked at ---- */
/** Its name, how it stands, and its days under both. Pressed anywhere, it opens. */
export const StandRow = ({ name, href, state, children }: { name: string; href: string; state: keyof typeof STANDS; children?: ComponentChildren }) => <li class="i-stand-row"><div><a class="i-open" href={href}>{name}</a><StateMark state={state} /></div>{children}</li>;
export const StandRows = ({ children }: { children?: ComponentChildren }) => <ul class="i-stand-rows" role="list">{children}</ul>;

/* ---- what's been said ---- */
/** stage: "Looking into it". at: when, in words, and `dateTime` as a machine reads it. */
export interface UpdateSaid { stage: string; at: string; dateTime: string; words: string }
const Said = ({ of }: { of: UpdateSaid }) => <li><p><b>{of.stage}</b> <time dateTime={of.dateTime}>{of.at}</time></p><p>{of.words}</p></li>;
/** Everything said of what went wrong, newest first. With `latest`, only the last of it, and the rest under a line that opens. */
export const Updates = ({ all, latest }: { all: UpdateSaid[]; latest?: boolean }) => { const [first, ...rest] = all; if (!first) return null; return latest && rest.length ? <div class="i-updates-latest"><ol class="i-updates"><Said of={first} /></ol><Opens label={rest.length === 1 ? 'The update before' : `The ${rest.length} updates before`}><ol class="i-updates">{rest.map((u, i) => <Said key={i} of={u} />)}</ol></Opens></div> : <ol class="i-updates">{all.map((u, i) => <Said key={i} of={u} />)}</ol>; };
/** Fold's twin for a page that may have no script: the browser opens it by itself. */
export const Opens = ({ label, children }: { label: string; children?: ComponentChildren }) => <details class="i-opens"><summary><Glyph name="down" />{label}</summary><div>{children}</div></details>;

/* ---- a page of its own ---- */
/** A page that isn't in the app, and has none of its places: the mark and what it's of, and a foot. Whatever is read is in `children`. With `home` its
 *  name is the way back to the first page, and the title is the page's to give. */
export const StandPage = ({ name, mark, home, top, foot, children }: { name: string; /** the picture beside it */ mark: string; home?: string; /** over everything, on every page */ top?: ComponentChildren; foot?: ComponentChildren; children?: ComponentChildren }) => {
  const inside = <><img src={mark} alt="" width="32" height="32" />{name}</>;
  return <div class="i-stand">{top}<header>{home ? <a href={home}>{inside}</a> : <h1>{inside}</h1>}</header><main id="main" tabIndex={-1}>{children}</main>{foot && <footer>{foot}</footer>}</div>;
};
/** What the page is about, under the way back, and how it stands. `quiet`: what follows is the answer, so this isn't as large. `back`: what it's a part of. */
export const StandTitle = ({ title, quiet, back, children }: { title: string; quiet?: boolean; back?: { label: string; href: string }; children?: ComponentChildren }) => <div class="i-stand-title" data-quiet={quiet || undefined}>{back && <Button kind="plain" glyph="back" href={back.href}>{back.label}</Button>}<h1>{title}</h1>{children}</div>;
/** The answer, larger than anything else on the page. */
export const StandAnswer = ({ children }: { children?: ComponentChildren }) => <div class="i-stand-answer">{children}</div>;
/** Side by side where there's room, and one under the other where there isn't. */
export const StandColumns = ({ children }: { children?: ComponentChildren }) => <div class="i-stand-cols">{children}</div>;
/** How something will look once it's sent, on the page's own ground: on a sheet's, a card is white on white. */
export const Sample = ({ children }: { children?: ComponentChildren }) => <div class="i-sample">{children}</div>;
/** Only where the page's script has come: a button that would do nothing without it isn't shown. */
export const WithScript = ({ children }: { children?: ComponentChildren }) => <div class="i-scripted">{children}</div>;
