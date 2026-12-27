// Hears the one key that finds or does anything (./find-key.ts), wherever someone is, and fetches what it opens when that's first wanted.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { load } from '../data.ts';
import { finds } from './find-key.ts';

/** `early`: what was typed before there was anywhere for it to go. */
export interface Found { early: () => string; onClose: () => void }
const up = () => !!document.querySelector('dialog[open]');
export default function Finding() {
  const [Of, got] = useState<ComponentType<Found> | null>(null), [open, set] = useState(false), typed = useRef<string | null>(null), shut = () => { typed.current = null; set(false); };
  useEffect(() => {
    // (a sheet that's up is finished with first)
    const key = (e: KeyboardEvent) => { if (!finds(e) || up()) return; e.preventDefault(); if (typed.current !== null) return; typed.current = ''; set(true); void load(() => import('./palette.tsx')).then((m) => got(() => m.default), shut); };
    // (whoever knows the key goes straight on typing. Until it's here that's kept for it, and isn't taken for a key of the page's own)
    const early = (e: KeyboardEvent) => {
      if (typed.current === null || up() || e.ctrlKey || e.metaKey || e.key === 'Tab') return; e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') shut(); else if (e.key === 'Backspace') typed.current = typed.current.slice(0, -1); else if (e.key.length === 1) typed.current += e.key;
    };
    addEventListener('keydown', early, true); addEventListener('keydown', key); return () => { removeEventListener('keydown', early, true); removeEventListener('keydown', key); };
  }, []);
  return open && Of ? <Of early={() => { const all = typed.current ?? ''; typed.current = ''; return all; }} onClose={shut} /> : null;
}
