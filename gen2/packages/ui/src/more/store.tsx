// A place that files can be kept, as water that's as deep as it is full.
import type { ComponentChildren } from 'preact';

type Kids = { children?: ComponentChildren };
/** How deep the water's drawn, from how full it is. What's written on it says exactly; so the water keeps clear of the words, which would be half in and half out of it. */
export const depthOf = (share: number): number => { const s = Math.min(1, Math.max(0, share)); return s === 0 ? 0 : s < .4 ? Math.max(.04, s) : s < .86 ? Math.min(.79, Math.max(.44, s)) : Math.max(.95, s); };
/** Two of them side by side. */
export const Wells = ({ children }: Kids) => <div class="i-store-wells">{children}</div>;
/** `on`: it's where new files go. `off`: there's nothing there yet, so it's only drawn round. `warm`: the other water, so that two can be told apart. `wide`: by itself, and not so tall. */
export function Well({ name, used, of, share, on, off, warm, wide }: { name: string; used?: string; of: string; share: number; on?: boolean; off?: boolean; warm?: boolean; wide?: boolean }) {
  const deep = off ? 0 : depthOf(share);
  return <div class="i-store-well" role="group" aria-label={name} data-on={on || undefined} data-off={off || undefined} data-warm={warm || undefined} data-wide={wide || undefined} data-wet={deep >= .4 || undefined} data-high={deep >= .86 || undefined} style={{ '--deep': String(deep) }}>
    {deep > 0 && <div class="i-store-water" aria-hidden="true"><svg viewBox="0 0 800 24" preserveAspectRatio="none"><path d="M0 12C34 2 66 2 100 12S166 22 200 12 266 2 300 12 366 22 400 12 466 2 500 12 566 22 600 12 666 2 700 12 766 22 800 12V24H0Z" /></svg></div>}
    <p class="i-store-name"><b>{name}</b>{on && <i class="i-store-dot"><span class="i-sr">New files go here</span></i>}</p>
    <p class="i-store-said">{used && <strong>{used}</strong>}<span>{of}</span></p>
  </div>;
}
