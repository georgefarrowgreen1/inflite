// Whether it's dark now, for what's drawn by an engine and not by the stylesheet: the person's own choice if they've made one, else the device's.
import { useEffect, useState } from 'preact/hooks';

export const isDark = (): boolean => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
/** The same, followed as it changes. */
export function useDark(): boolean {
  const [dark, set] = useState(isDark);
  useEffect(() => { const look = () => set(isDark()), m = matchMedia('(prefers-color-scheme: dark)'), o = new MutationObserver(look); m.addEventListener('change', look); o.observe(document.documentElement, { attributeFilter: ['data-theme'] }); look(); return () => { m.removeEventListener('change', look); o.disconnect(); }; }, []);
  return dark;
}
/** Whether they've asked for less to move. */
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
