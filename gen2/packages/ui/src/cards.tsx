// What screens put in their pages and the frame never does: a moment, a plan, what's known about something, why it moved, the hours' weather, and the way to each app.
// They're apart from patterns.tsx so that they come with the first screen that has one, and not before anything's drawn.
import type { ComponentChildren } from 'preact';
import { Button, Check, Orb, Source } from './base.tsx';
import { Glyph } from './glyphs.tsx';
import { Open, Shut } from './open.tsx';
import { Menu, type MenuItem } from './patterns.tsx';

type Kids = { children?: ComponentChildren };

/* a moment: one line of a day. Once it's past it's only its time and its name (and its lock, if it's sealed), and what can still be done about it is where it opens.
   (When it doesn't open, it keeps what it says.) */
export interface MomentProps { time: string; dateTime?: string; title: ComponentChildren; detail?: ComponentChildren; source?: string; sealed?: boolean; shared?: boolean; actions?: ComponentChildren; href?: string; onOpen?: () => void; on?: boolean; past?: boolean; /** what it is, drawn, under its words */ picture?: ComponentChildren }
export function Moment({ time, dateTime, title, detail, picture, source, sealed, shared, actions, href, onOpen, on, past }: MomentProps) {
  const line = past && !!(href || onOpen); if (line) { detail = source = undefined; picture = actions = undefined; }
  const from = source && <Source sealed={sealed} shared={shared}>{source}</Source>;
  return <div class="i-moment" data-past={line ? 'line' : past || undefined}>{dateTime ? <time dateTime={dateTime}>{time}</time> : <span>{time}</span>}
    <div class="i-card" data-on={on || undefined}><Open href={href} onOpen={onOpen}>{title}</Open>{line && sealed && <Shut />}{detail && <p>{detail}</p>}{picture && <div class="i-moment-pic">{picture}</div>}{actions ? <div class="i-acts">{actions}{from}</div> : from}</div></div>;
}
/** The line between what has happened and what is next. */
export const Now = ({ children }: Kids) => <div class="i-now">{children}</div>;

/* a plan: what Ask proposes. Nothing happens until it's approved. */
export interface PlanLine { id: string; when?: string; text: ComponentChildren; on: boolean; /** drawn in place of its words, which its tick still says */ drawn?: ComponentChildren }
export function Plan({ title = 'Here’s a plan', lines, also, onApprove, onNo, onChange, onToggle, busy, held, note = 'Nothing happens until you approve.' }: { /** null: its lines are drawn and say it all, so what's round it is what's named after it */ title?: string | null; lines: PlanLine[]; /** more that waits and can be ticked as well, so one yes does for all of it */ also?: { label: string; lines: PlanLine[] }; onApprove: () => void; /** a no beside the yes, for one that somebody's app is waiting to hear about */ onNo?: () => void; onChange: () => void; onToggle?: (id: string, on: boolean) => void; busy?: boolean; /** it can't be approved as it is: the note says why */ held?: boolean; note?: ComponentChildren }) {
  const all = also ? [...lines, ...also.lines] : lines, n = all.filter((l) => l.on).length, tick = (l: PlanLine) => <Check label={`Include: ${l.when ?? ''} ${typeof l.text === 'string' ? l.text : ''}`} on={l.on} onChange={(v) => onToggle?.(l.id, v)} />,
    line = (l: PlanLine, ticks: boolean, off?: true) => l.drawn ? <li class="i-plan-line" key={l.id} data-off={off} data-drawn>{ticks && tick(l)}<div>{l.drawn}</div></li> : <li class="i-plan-line" key={l.id} data-off={off}><span>{l.when && <><strong>{l.when}</strong> </>}{l.text}</span>{ticks && tick(l)}</li>;
  return <div class="i-card i-plan">{title !== null && <b class="i-plan-name">{title}</b>}<ol>{lines.map((l) => line(l, !!onToggle && all.length > 1, l.on ? undefined : true))}</ol>
    {also && <section aria-label={also.label}><p class="i-note">{also.label}</p><ol>{also.lines.map((l) => line(l, true))}</ol></section>}
    <div class="i-acts"><Button kind="go" onClick={onApprove} disabled={busy || held || !n}>{all.length === 1 || (also && n === 1) ? 'Approve' : n === all.length ? `Approve all ${n}` : `Approve ${n}`}</Button>{onNo && <Button onClick={onNo} disabled={busy}>Don’t</Button>}<Button onClick={onChange} disabled={busy}>Change</Button></div><p class="i-note" aria-live="polite">{note}</p></div>;
}

/** The open item. `main` is the one or two things most likely to be wanted, and `more` is everything else that can be done with it, Remove last.
 *  (`actions`, a row at its foot, is for screens that haven't these yet.) */
export const Detail = ({ title, lead, mark, end, children, main, more, actions, from }: Kids & { title: ComponentChildren; lead?: ComponentChildren; mark?: ComponentChildren; end?: ComponentChildren; main?: ComponentChildren; more?: MenuItem[]; actions?: ComponentChildren; from?: ComponentChildren }) =>
  <article class="i-detail"><header class="i-detail-h">{mark}<div><h2>{title}</h2>{lead && <p>{lead}</p>}</div>{end}{!!more?.length && <Menu label={typeof title === 'string' ? `More for ${title}` : 'More'} items={more} />}</header>{main && <div class="i-acts-main">{main}</div>}{children}{actions && <div class="i-acts">{actions}</div>}{from && <p class="i-note">{from}</p>}</article>;
/** What's known about it, in as many columns as fit. `'long'` gives an answer a line to itself, as one of more than a few words has anyway. */
export const Facts = ({ items }: { items: [name: string, answer: ComponentChildren, long?: 'long'][] }) => <dl class="i-dl">{items.map(([k, v, long]) => <div key={k} data-long={long || (typeof v === 'string' && v.length > 44) || undefined}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
/** What was changed for them, and by what: one quiet line with the way back, never a card over the thing itself. */
export const Changed = ({ children, onUndo }: Kids & { onUndo?: () => void }) => <div class="i-changed"><p>{children}</p>{onUndo && <Button kind="plain" onClick={onUndo}>Undo</Button>}</div>;
/** A reason that's the news itself, as when Ask has moved something: a card, with Undo. */
export const Why = ({ title, children, onUndo }: Kids & { title: string; onUndo?: () => void }) => <div class="i-card"><b>{title}</b>{children && <p>{children}</p>}{onUndo && <div class="i-acts"><Button onClick={onUndo}>Undo</Button></div>}</div>;

export interface Hour { time: string; temp: number; rain?: boolean; label?: string }
export const WeatherStrip = ({ hours, label = 'Weather by the hour' }: { hours: Hour[]; label?: string }) => <div class="i-wx" data-few={hours.length <= 6 || undefined} role="list" aria-label={label} tabIndex={hours.length <= 6 ? undefined : 0}>{hours.map((h) => <div role="listitem" key={h.time} data-rain={h.rain || undefined}>{h.time}<b>{String(Math.round(h.temp)).replace('-', '−')}°</b><i />{h.rain && <span class="i-sr">{h.label ?? 'rain'}</span>}</div>)}</div>;
export type AppId = 'weather' | 'fitness' | 'money' | 'mail' | 'astra' | 'status';
const appNames: Record<AppId, string> = { weather: 'Weather', fitness: 'Fitness', money: 'Money', mail: 'Mail', astra: 'Astra', status: 'Status' };
export const Apps = ({ show = ['weather', 'fitness', 'money', 'mail'] }: { show?: AppId[] }) => <nav class="i-apps" aria-label="Apps">{show.map((a) => <a href={`/${a}`} key={a}><i style={{ '--app': `var(--app-${a})` }}><Glyph name={a} /></i>{appNames[a]}</a>)}</nav>;

/* receipt: what was done, and the way back */
export const Receipt = ({ title, children, onUndo, undone, action, undoLabel = 'Undo' }: Kids & { title: string; onUndo?: () => void; undone?: boolean; action?: ComponentChildren; undoLabel?: string }) =>
  <div class="i-card" role="status"><b>{undone ? 'Undone' : title}</b>{children && <p>{children}</p>}<div class="i-acts">{onUndo && !undone && <Button onClick={onUndo}>{undoLabel}</Button>}{action}</div></div>;

/** Joining and signing in. `actions` sit at the foot, and `links` under them: smaller, side by side. No title: which page it'll be isn't known yet. `front`: in a Lakeside, it stands on the
 *  picture itself, where any other step is a sheet over it. */
export const Welcome = ({ title, hello, orb, children, actions, links, lead, front }: Kids & { title?: string; /** shown in place of the title, which is still what's read out */ hello?: ComponentChildren; orb?: boolean; lead?: ComponentChildren; actions?: ComponentChildren; links?: ComponentChildren; front?: boolean }) => <main class="i-welcome" id="main" data-front={front || undefined}><div>{orb && <Orb size="medium" />}{title && <h1 tabIndex={-1}>{hello ? <><span class="i-sr">{title}</span>{hello}</> : title}</h1>}{lead && <p>{lead}</p>}{children}{actions && <div class="i-end">{actions}{links && <div class="i-welcome-links">{links}</div>}</div>}</div></main>;
