// What Fitness needed: a week to turn, a route drawn from where it goes, and a page of the first generation's own.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** A route as a line, north at the top, with where it starts and ends. `d` and the ends are in a box `w` by `h`. */
export const RouteLine = ({ d, w, h, from, to, label }: { d: string; w: number; h: number; from: [number, number]; to?: [number, number]; label: string }) =>
  <figure class="i-fitness-route" role="img" aria-label={label}><svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path data-part="under" d={d} /><path data-part="line" d={d} />{to && <circle data-part="end" cx={to[0]} cy={to[1]} r="6" />}<circle data-part="start" cx={from[0]} cy={from[1]} r="7" /></svg></figure>;
export const WeekDays = ({ children }: { children?: ComponentChildren }) => <div class="i-fitness-week">{children}</div>;
/** A day of the week: its name at the side on anything but a phone, and what's in it. `on` is today. */
export const WeekDay = ({ name, date, on, children }: { name: string; date?: string; on?: boolean; children?: ComponentChildren }) => <section class="i-fitness-day" data-on={on || undefined}><h3>{name}{date && <span>{date}</span>}</h3><div>{children}</div></section>;
/**
 * A page of our own site, inside this one, with its styles and its keys kept to itself. `shown` hides it while it's getting
 * ready, `inner` is given the element once and clears up after itself, and `onPage` fills the whole screen.
 */
export function PageFrame({ src, title, shown, whole, inner }: { src: string; title: string; shown: boolean; whole?: boolean; inner: (el: HTMLIFrameElement) => void | (() => void) }) {
  const ref = useRef<HTMLIFrameElement>(null); useLayoutEffect(() => inner(ref.current!), [src]);
  return <iframe class="i-fitness-page" ref={ref} src={src} title={title} data-shown={shown || undefined} data-whole={whole || undefined} allow="bluetooth; fullscreen; screen-wake-lock" />;
}
