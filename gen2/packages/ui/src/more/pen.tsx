// A letter being written looks like the letter: the way out and Send over it, who it's to on a line, its subject as its heading, the words, and
// whatever goes with them where it'll be. What can be done to it is one bar at the foot, over a phone's keyboard, with one offer at most above that.
import type { ComponentChildren, Ref } from 'preact'; import { useEffect, useRef } from 'preact/hooks';
import { Button, RoundButton, Switch } from '../base.tsx'; import { Glyph, type GlyphName } from '../glyphs.tsx'; import { Tools, overKeys, type Tool } from './library.tsx';

type Kids = { children?: ComponentChildren };
/** The page. `over` is what has to be said before anything else, and `dock` its `PenBar`, with a `Slip` above. `inline` is an answer in its conversation, on a wide screen. */
export function Pen({ title, onClose, onSend, ready, busy, inline, over, dock, children, box }: Kids & { title: string; onClose: () => void; onSend: () => void; /** it could go as it is */ ready: boolean; busy?: boolean; inline?: boolean; over?: ComponentChildren; dock: ComponentChildren; box?: Ref<HTMLElement> }) {
  const at = useRef<HTMLElement | null>(null); useEffect(() => overKeys(at.current!), []);
  return <article class="i-pen" data-inline={inline || undefined} aria-label={title} ref={(el) => { at.current = el; if (typeof box === 'function') box(el); else if (box) box.current = el; }}>
    <header class="i-pen-top"><RoundButton glyph="close" label="Close" kind="plain" onClick={onClose} />{inline ? <h3>{title}</h3> : <h2 class="i-sr">{title}</h2>}<Button kind={ready ? 'go' : undefined} onClick={onSend} disabled={busy}>{busy ? 'Sending' : 'Send'}</Button></header>
    {over && <div class="i-pen-over" key="over">{over}</div>}<div class="i-pen-in" key="in">{children}</div><div class="i-pen-dock" key="dock">{dock}</div></article>;
}
/** Who it's to and from: each a line, its name before it. */
export const PenLines = ({ children }: Kids) => <div class="i-pen-lines">{children}</div>;
/** Who it's from, in their own words, as it'll be under the letter. */
export const PenSign = ({ children }: { children: string }) => { const [first, ...rest] = children.split('\n'); return <p class="i-pen-sign"><span class="i-sr">Your signature: </span><b>{first}</b>{rest.length > 0 && `\n${rest.join('\n')}`}</p>; };
/** A file that goes with it. */
export const PenFile = ({ name, children, out, onOut }: Kids & { name: string; /** what taking it out is called, with its name */ out: string; onOut: () => void }) => <div class="i-pen-file"><Glyph name="file" /><div><b>{name}</b>{children && <span>{children}</span>}</div><RoundButton glyph="close" label={out} kind="plain" onClick={onOut} /></div>;
/** The letter this one goes over: one line, which opens. */
export const PenUnder = ({ label, open, onToggle, children }: Kids & { label: string; open: boolean; onToggle: (open: boolean) => void }) => <div class="i-pen-under"><button type="button" aria-expanded={open} onClick={() => onToggle(!open)}>{label}<Glyph name="down" /></button>{open && <div>{children}</div>}</div>;
/** A quiet word in the letter's own column, that doesn't go with it. */
export const PenNote = ({ children, live }: Kids & { live?: boolean }) => <p class="i-pen-note" aria-live={live ? 'polite' : undefined}>{children}</p>;

/** Something to come to, as it is in the letter: the day, what it is, and where. `times`: they pick one. */
export const PlanCard = ({ day, title, place, times, onOut, children }: Kids & { day?: string; title: string; place?: string; times?: string[]; onOut?: () => void }) => <section class="i-plan-card" aria-label={title}>
  {day && <p>{day}</p>}<b>{title}</b>{place && <p>{place}</p>}{!!times?.length && <ul>{times.map((t) => <li key={t}>{t}</li>)}</ul>}{children}{onOut && <RoundButton glyph="close" label={`Take out ${title}`} kind="plain" onClick={onOut} />}</section>;
/** Whether they're asked, under the card. */
export const PlanAsk = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => <div class="i-plan-ask"><span aria-hidden="true">{label}</span><Switch label={label} on={on} onChange={onChange} /></div>;

/** One thing offered, read from what's being written or what was. It never has the lime button: that's Send's. */
export const Slip = ({ glyph, title, detail, action, onDo, onNo, busy }: { glyph: GlyphName; title: string; detail?: string; action: string; onDo: () => void; onNo: () => void; busy?: boolean }) => <aside class="i-slip" aria-label={title}>
  <Glyph name={glyph} /><div role="status"><b>{title}</b>{detail && <span>{detail}</span>}</div><Button kind="on" onClick={onDo} disabled={busy}>{action}</Button><RoundButton glyph="close" label="No thanks" kind="plain" onClick={onNo} /></aside>;
/** What can be done to it, and how it stands. `marks`: the letter's own tools, over the rest while they're wanted. */
export const PenBar = ({ all, marks, state }: { all: Tool[]; marks?: Tool[]; state?: string }) => <>{marks && <Tools bar label="Formatting" all={marks} />}<div class="i-pen-bar"><Tools bar label="Add to it" all={all} /><p aria-live="polite">{state}</p></div></>;
