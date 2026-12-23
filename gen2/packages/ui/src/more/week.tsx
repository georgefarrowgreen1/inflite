// A week by the hour, and a month with what's in each day. Both are given everything worked out (parts/week.ts in the app): what they do is
// place it, in whatever room there is. A phone has the days one under another, or the month to pick from.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Hidden } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { useNarrow } from '../patterns.tsx';
import { Month } from './day.tsx';

/** `said`: all of it, as someone would hear it. `more`: how many whole-day things there wasn't room to draw. */
export interface GridDay { date: string; name: string; number: number; said: string; href: string; today?: boolean; past?: boolean; more?: number; /** what there is at no time of it, for a day with nothing else: "2 to-dos" */ bare?: string }
export type WeekHue = 'event' | 'training' | 'away';
interface One { id: string; title: string; href: string; hue?: WeekHue; glyph?: GlyphName; past?: boolean; /** it's what's open beside this */ on?: boolean; /** it's only been suggested */ maybe?: boolean }
/** Something on whole days, from one up to but not including another. `row`: which line of them it's on, or none when there isn't room. `before` and `after`: it goes on past the week. */
export interface WeekBar extends One { from: number; to: number; said: string; row?: number; before?: boolean; after?: boolean }
/** Something between two times, in quarters of an hour from the first row. `at`: which column of how many; the fourth and on aren't drawn. `more`: how many it stands
 *  for besides itself, where a day has one column and where it has three. `till`: where the last of those ends, for the one column. */
export interface Slot extends One { /** "09:30", for a phone */ time: string; day: number; from: number; to: number; at: number; of: number; said: string; detail?: string; more?: [middle: number, wide: number]; till?: number }
export interface WeekProps { label: string; days: GridDay[]; hours: [first: number, last: number]; allDay: WeekBar[]; slots: Slot[]; now?: { day: number; row: number }; onPick?: (day: number, quarter: number) => void; /** what's in it is still on its way, and what to say of that */ waiting?: string }

const two = (n: number) => String(n).padStart(2, '0'), on = (x: boolean | undefined) => x || undefined, others = (n: number) => `and ${n} more`;
/** The screen a week or a month is on: all the width there is, and no taller than the window while there's room for that. */
export const WeekPage = ({ head, children, onPress }: { /** its title, and the arrows that turn it */ head: ComponentChildren; children?: ComponentChildren; /** hears of whatever's pressed in it, before that does anything */ onPress?: (e: MouseEvent) => void }) => <div class="i-week-page" data-fill onClickCapture={onPress}><div class="i-week-head">{head}</div>{children}</div>;
/** What's between the arrows is said again whenever it changes. `end` comes and goes, so it's where
 * the arrows needn't move for it: before them where they're at the right, and between them on a phone, where each is at an edge. */
export function WeekTurn({ title, children, end }: { title: string; /** the arrows either side of it */ children: [ComponentChildren, ComponentChildren]; end?: ComponentChildren }) { const narrow = useNarrow(), by = end && <div>{end}</div>; return <div class="i-week-turn">{!narrow && by}{children[0]}<h2 aria-live="polite">{title}</h2>{narrow && by}{children[1]}</div>; }

const Coming = ({ said }: { said?: string }) => said ? <span class="i-sr" role="status" aria-label={said} /> : null;
export function WeekGrid(p: WeekProps) { return <><Coming said={p.waiting} />{useNarrow() ? <Lines {...p} /> : <Hours {...p} />}</>; }

const DayLink = ({ of: d }: { of: GridDay }) => <a href={d.href} aria-current={d.today ? 'date' : undefined}><span aria-hidden="true">{d.name} <b>{d.number}</b></span><Hidden>{d.said}</Hidden></a>;

/* ---- on a phone: a block a day, which opens it ---- */
const MOST = 4;
function Lines({ label, days, allDay, slots, waiting }: WeekProps) {
  return <ol class="i-week-days" aria-label={label} aria-busy={on(!!waiting)}>{days.map((d, i) => {
    const all = [...allDay.filter((b) => b.from <= i && i < b.to).map((b) => ({ ...b, time: 'All day' })), ...slots.filter((s) => s.day === i)], left = all.length - MOST;
    return <li key={d.date} data-today={on(d.today)} data-past={on(d.past)}><DayLink of={d} />
      {all.length ? <ul>{all.slice(0, MOST).map((x) => <li key={x.id} data-past={on(x.past)}><span>{x.time}</span><b>{x.title}</b>{x.glyph && <Glyph name={x.glyph} />}</li>)}{left > 0 && <li><span />{others(left)}</li>}</ul> : waiting ? <i aria-hidden="true" /> : <p>{d.bare ?? 'Nothing planned'}</p>}</li>; })}</ol>;
}

/* ---- with room: a table of seven columns, with the hours down the side ---- */
/** The row at the top of the window to begin with: an hour before now, or seven in the morning. */
const MORNING = 7;
/** How many lines of words fit in so many quarters, `less` whatever else is in there. (A quarter is 14px and a line 16, at the size most people have) */
const fits = (quarters: number, less: number) => Math.max(1, Math.floor((quarters * 14 - 8) / 16) - less);
/** How many lines are left under a block's title. */
const roomUnder = (a: HTMLElement): number => { const title = a.querySelector('b')!, line = parseFloat(getComputedStyle(title).lineHeight); return line > 0 ? Math.max(1, Math.floor((a.clientHeight - 4 - title.offsetHeight + 1) / line)) : 1; };
function Hours({ label, days, hours: [first, last], allDay, slots, now, onPick, waiting }: WeekProps) {
  const box = useRef<HTMLTableSectionElement>(null), body = useRef<HTMLTableRowElement>(null), seen = useRef<{ week: string; first: number; /** where it was put, or nowhere once someone's moved it */ top: number } | null>(null), [over, hover] = useState<{ day: number; at: number } | null>(null), rows = (last - first) * 4, week = days[0]!.date;
  // (opened, or turned to, it's at the hours that matter, with nothing at the top of them cut to a sliver. What arrives afterwards doesn't move
  // whoever has scrolled: when it makes the day start earlier, the same hour stays at the top)
  useLayoutEffect(() => {
    const el = box.current!, one = body.current!.offsetHeight / rows, was = seen.current, stay = was?.week === week && Math.abs(el.scrollTop - was.top) > 2; let at = (now ? now.row - 4 : (MORNING - first) * 4) - .7;
    if (stay) el.scrollTop += (was.first - first) * 4 * one; else { for (let i = 0; i < 4; i++) { const cut = slots.find((s) => s.at < 3 && s.from < at && s.to > at && s.to - at < 2); if (cut) at = cut.to - 2; } el.scrollTop = Math.max(0, at) * one; }
    seen.current = { week, first, top: stay ? -9 : el.scrollTop };
  }, [week, first, !now, !waiting]);
  // (a second line has whatever its block has left under the title, which is only known once that's been laid out)
  useLayoutEffect(() => {
    const el = body.current!, look = () => { for (const [a, n] of [...el.querySelectorAll<HTMLElement>('.i-week-one > a:first-child')].map((x) => [x, roomUnder(x)] as const)) { a.style.setProperty('--fit-more', String(n)); a.toggleAttribute('data-more', n > 1); } }; look();
    const o = new ResizeObserver(look); o.observe(el); return () => o.disconnect();
  }, [slots]);
  const quarterAt = (e: MouseEvent) => { const r = (e.currentTarget as Element).getBoundingClientRect(); return Math.min(rows - 1, Math.max(0, Math.floor((e.clientY - r.top) / r.height * rows))); }, empty = (e: Event) => e.target === e.currentTarget;
  const lanes = Math.max(0, ...allDay.map((b) => b.row === undefined ? 0 : b.row + 1)), more = days.some((d) => d.more), clock = (q: number) => `${two(first + Math.floor(q / 4))}:${two(q % 4 * 15)}`;
  const cell = { role: 'cell' } as const, head = { role: 'rowheader', scope: 'row', class: 'i-week-side' } as const, lane = (r: number) => { const cells: ComponentChildren[] = []; for (let i = 0; i < 7;) { const b = allDay.find((x) => x.row === r && x.from === i); cells.push(<td key={i} {...cell} colSpan={b ? b.to - b.from : 1} aria-colspan={b ? b.to - b.from : 1} style={{ '--days': b ? b.to - b.from : 1 }} data-today={b ? undefined : on(days[i]!.today)}>{b && <Bar of={b} />}</td>); i += b ? b.to - b.from : 1; } return cells; };
  // (the days stay and the hours scroll under them, in a box of their own: what's gone past the top isn't there behind the days, for a finger or a cursor to
  // land on. A keyboard has to be able to scroll it. Laid out as it is, a table has to say that it's one)
  return <div class="i-week"><table role="table" aria-busy={on(!!waiting)} style={{ '--rows': rows }}><caption class="i-sr">{label}</caption>
    <thead role="rowgroup"><tr role="row"><td {...cell} class="i-week-side" />{days.map((d) => <th key={d.date} role="columnheader" scope="col" data-today={on(d.today)}><DayLink of={d} /></th>)}</tr>
      {Array.from({ length: lanes }, (_, r) => <tr key={r} role="row" class="i-week-all">{r ? <td {...cell} /> : <th {...head}>All day</th>}{lane(r)}</tr>)}
      {more && <tr role="row" class="i-week-all">{lanes ? <td {...cell} /> : <th {...head}>All day</th>}{days.map((d) => <td key={d.date} {...cell} data-today={on(d.today)}>{!!d.more && <a class="i-week-rest" href={d.href} aria-label={`${d.said}, ${d.more} more all day`}>{`${d.more} more`}</a>}</td>)}</tr>}</thead>
    <tbody class="i-week-box" ref={box} role="rowgroup" tabIndex={0} aria-label={`${label}, hour by hour`}><tr role="row" ref={body}><th {...head}><Hidden>By the hour</Hidden>{Array.from({ length: last - first - 1 }, (_, i) => <time key={i} aria-hidden="true" style={{ '--at': (i + 1) * 4 }}>{two(first + i + 1)}:00</time>)}</th>
      {days.map((d, i) => <td key={d.date} {...cell} class="i-week-day" data-today={on(d.today)} data-add={on(!!onPick)} onClick={onPick && ((e) => { if (empty(e)) onPick(i, quarterAt(e)); })}
        onPointerMove={onPick && ((e) => { const at = quarterAt(e); if (e.pointerType !== 'mouse' || !empty(e)) return hover(null); if (over?.day !== i || over.at !== at) hover({ day: i, at }); })} onPointerLeave={onPick && (() => hover(null))}>
        {waiting && !slots.length && <i class="i-week-wait" aria-hidden="true" style={{ '--n': i % 3 }} />}{slots.filter((s) => s.day === i && s.at < 3).map((s) => <Block key={s.id} of={s} day={d} />)}
        {over?.day === i && <span class="i-week-add" aria-hidden="true" style={{ '--from': over.at }}>{`+ ${clock(over.at)}`}</span>}{now?.day === i && <i class="i-week-now" aria-hidden="true" style={{ '--at': now.row }} />}</td>)}</tr></tbody></table></div>;
}
const Bar = ({ of: b }: { of: WeekBar }) => <a class="i-week-bar" href={b.href} aria-label={b.said} aria-current={on(b.on)} data-hue={b.hue} data-past={on(b.past)} data-maybe={on(b.maybe)} data-before={on(b.before)} data-after={on(b.after)}>{b.glyph && <Glyph name={b.glyph} />}<b>{b.title}</b></a>;
/** Where a day has one column, the first of those at one time stands for all of them, and the rest aren't there (`data-behind`). Where it has three, one that's too short
 *  for its name and how many more there are is only the number, itself among them (`data-only`). */
function Block({ of: s, day }: { of: Slot; day: GridDay }) {
  const [few = 0, many = 0] = s.more ?? [], tall = s.to - s.from, only = !!many && tall < 4, whole = (s.till ?? s.to) - s.from, rest = (n: number, room: 'one' | 'three', short: boolean) => n > 0 && <a class="i-week-rest" data-room={room} href={day.href} aria-label={`${day.said}, ${others(n)}`}>{short ? `+${n}` : <><i>+</i><span>and </span>{n}<span data-word> more</span></>}</a>;
  return <div class="i-week-one" data-hue={s.hue} data-past={on(s.past)} data-on={on(s.on)} data-maybe={on(s.maybe)} data-low={on(tall < 3)} data-low-one={on(whole < (few ? 4 : 3))} data-low-three={on(!!many && tall < 5)} data-only={on(only)} data-of-three={on(s.of > 2)} data-behind={on(s.of > 1 && !few)} style={{ '--from': s.from, '--to': s.to, '--till': s.till ?? s.to, '--col': s.at, '--of': s.of, '--fit': fits(tall, (tall > 2 ? 1 : 0) + (many ? 1 : 0)), '--fit-one': fits(whole, (whole > 2 ? 1 : 0) + (few ? 1 : 0)) }}>
    <a href={s.href} aria-current={on(s.on)}><Hidden>{s.said}</Hidden><b aria-hidden="true">{s.glyph && <Glyph name={s.glyph} />}{s.title}</b><small aria-hidden="true">{s.time}{s.detail && <span>, {s.detail}</span>}</small></a>{rest(few, 'one', whole < 4)}{rest(only ? many + 1 : many, 'three', only)}</div>;
}

/* ---- a month ---- */
/** `href` opens the day, and `pick` chooses it, where what's on it is shown under the month instead. `things`: all that's on it; how many of them there's room for is worked out here. */
export interface MonthCell { date: string; number: number; said: string; href: string; pick?: string; today?: boolean; /** it belongs to the month before or after */ out?: boolean; on?: boolean; things: (One & { /** none, for something all day */ time?: string })[] }
export interface MonthProps { label: string; /** "Monday", and so on */ heads: string[]; weeks: MonthCell[][]; waiting?: string }
/** Whether what's in a day is big enough to press by itself. */
function useRoomy(): boolean { const q = '(min-width: 1080px)', [is, set] = useState(() => typeof matchMedia === 'function' && matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); /* (it may have changed since it was drawn) */ f(); return () => m.removeEventListener('change', f); }, []); return is; }
export function MonthGrid(p: MonthProps) {
  return <><Coming said={p.waiting} />{useNarrow() ? <Month label={p.label} heads={p.heads.map((long) => ({ long, short: long.slice(0, 1) }))} weeks={p.weeks.map((w) => w.map((d) => ({ day: d.date, label: d.said, n: d.things.length, href: d.pick ?? d.href, today: d.today, on: d.on, out: d.out })))} /> : <Cells {...p} />}</>;
}
/** How many lines a day has room for as tall as it is now, the row of names and the day's own number being in rem as they are (see week.css). It's at least three, and the month scrolls. */
const LEAST = 3;
function useLines(weeks: number) {
  const box = useRef<HTMLDivElement>(null), [n, set] = useState(LEAST);
  useLayoutEffect(() => {
    const el = box.current!, look = () => { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), cell = (el.clientHeight - 2.2 * rem) / weeks; set(Math.max(LEAST, Math.floor((cell - 1.7 * rem - 12) / (1.5 * rem)))); }; look();
    const o = new ResizeObserver(look); o.observe(el); return () => o.disconnect();
  }, [weeks]);
  return { box, most: n };
}
function Cells({ label, heads, weeks, waiting }: MonthProps) {
  const roomy = useRoomy(), { box, most } = useLines(weeks.length), few = (d: MonthCell) => d.things.length > most ? d.things.slice(0, most - 1) : d.things;
  return <div class="i-month" ref={box}><table aria-busy={on(!!waiting)}><caption class="i-sr">{label}</caption><thead><tr>{heads.map((h) => <th key={h} scope="col" abbr={h}>{h.slice(0, 3)}</th>)}</tr></thead>
    <tbody>{weeks.map((w) => <tr key={w[0]!.date}>{w.map((d) => <td key={d.date} data-today={on(d.today)} data-out={on(d.out)} data-on={on(d.on)}><a class="i-month-day" href={d.href} aria-label={d.said} aria-current={d.today ? 'date' : undefined}>{d.number}</a>
      {d.things.length > 0 && <ul>{few(d).map((x) => { const words = <>{x.glyph && <Glyph name={x.glyph} />}{x.time && <span>{x.time}</span>}<b>{x.title}</b></>; return <li key={x.id} data-all={on(!x.time)} data-past={on(x.past)} data-maybe={on(x.maybe)}>{roomy ? <a href={x.href} aria-current={on(x.on)}>{words}</a> : <span>{words}</span>}</li>; })}{d.things.length > most && <li data-more><i>and </i>{`${d.things.length - most + 1} more`}</li>}</ul>}</td>)}</tr>)}</tbody></table></div>;
}
