// What a row, a card and a moment are opened with, and the lock on one that's sealed.
import type { ComponentChildren } from 'preact';
import { Glyph } from './glyphs.tsx';

/** Opening something is a link when it has an address, a button when it doesn't. */
export const Open = ({ href, onOpen, children }: { children?: ComponentChildren; href?: string; onOpen?: () => void }) =>
  href ? <a class="i-open" href={href}>{children}</a> : onOpen ? <button type="button" class="i-open" onClick={onOpen}>{children}</button> : <b>{children}</b>;

export const Shut = () => <Glyph name="lock" label="Sealed" />;
