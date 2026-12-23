// What people have shared of what they've done: one of them, what's been said of it, and the page they're on, with what's always there at its side.
import type { ComponentChildren } from 'preact';

export interface OutingProps {
  /** their picture */ lead: ComponentChildren; who: string; /** "Sunday, in Sunday club" */ when: string; title: string; /** what they said about it */ words?: string;
  /** an SVG path in a box of 100 */ shape?: string; figures: [value: string, name: string][]; /** who liked it */ foot?: string; actions?: ComponentChildren;
}
export const OutingCard = ({ lead, who, when, title, words, shape, figures, foot, actions }: OutingProps) => <article class="i-outing" aria-label={`${title}, ${who}`}>
  <header>{lead}<p><b>{who}</b><span>{when}</span></p></header>
  <div class="i-outing-of" data-drawn={shape ? true : undefined}><div><h3>{title}</h3>{words && <p>{words}</p>}</div>{shape && <figure role="img" aria-label="The shape of the route"><svg viewBox="0 0 100 100" aria-hidden="true"><path d={shape} /></svg></figure>}
    <dl>{figures.map(([value, name]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></div>
  {foot && <p class="i-outing-foot">{foot}</p>}{actions && <div class="i-outing-does">{actions}</div>}</article>;

export interface Said { id: string; lead: ComponentChildren; who: string; when: string; text: string; end?: ComponentChildren }
/** What's been said, first to last, in full. */
export const SaidList = ({ label, all }: { label: string; all: Said[] }) => <ul class="i-outing-said" role="list" aria-label={label}>{all.map((w) => <li key={w.id}>{w.lead}<div><p><b>{w.who}</b><span>{w.when}</span></p><p>{w.text}</p></div>{w.end}</li>)}</ul>;

/** `side` is what's always there: first where there's one column, and at the side where there's room. */
export const Alongside = ({ side, children }: { side: ComponentChildren; children: ComponentChildren }) => <div class="i-outing-two"><div>{side}</div><div>{children}</div></div>;
