// How someone likes things: who's suggesting a line of it, and what to know before saying yes.
import type { ComponentChildren } from 'preact';

/** For Welcome's `hello`: its title beside a letter on a square, for an assistant. Its own mark is never drawn, since nobody can say it's the one it says it is. */
export const Suggester = ({ name, title }: { name: string; title: string }) => <><span class="i-likes-mark" data-hue={name === 'Claude' ? 'navy' : undefined} aria-hidden="true">{([...name.trim()][0] ?? '?').toUpperCase()}</span><span aria-hidden="true">{title}</span></>;
/** What to know first. */
export const LikesNote = ({ children }: { children?: ComponentChildren }) => <div class="i-likes-note" role="note">{children}</div>;
