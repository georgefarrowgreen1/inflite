// The way in: the lake behind it all, as it is now where they are. The first page stands on it, and each step after is a sheet that comes up over it.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Scene } from './today.tsx';

/** `light` is one of the lake's (tokens.css has a sky for each). The picture's only to look at, so it isn't read out. What's inside is a Welcome: `front`, or a step. */
export function Lakeside({ src, light, children }: { src?: string; light: string; children: ComponentChildren }) {
  // (round the page is the sky's colour while this is here, and what it was after. Safari since iOS 26 doesn't read this: it takes what's at the page's edges, which is `i-lake-edge` over it and the page itself under it)
  useLayoutEffect(() => {
    const sky = getComputedStyle(document.documentElement).getPropertyValue(`--sky-${light}`).trim(), all = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')], were = all.map((m) => m.content); if (sky) for (const m of all) m.content = sky;
    return () => all.forEach((m, i) => { m.content = were[i]!; });
  }, [light]);
  return <div class="i-lake"><div class="i-lake-sky" data-light={light}><Scene src={src} alt="" /></div><i class="i-lake-edge" key={light} data-light={light} aria-hidden="true" />{children}</div>;
}

/** Each of `lines` typed out, left a while and taken away again, for as long as they're only looking: whatever they press, it stops with the whole of one there. With less motion there's just the first.
 *  It's only to look at, so what's read out is said beside it. As much room as the longest needs is kept from the start, and each word is where it will be, so nothing moves. The cursor's the end of what's typed, and not something put over it, which Safari leaves behind. */
export function Typed({ lines, onLine }: { lines: string[]; /** hears which it's come to */ onLine?: (line: string) => void }) {
  const [at, set] = useState({ i: 0, n: 0, on: true }), line = lines[at.i] ?? lines[0] ?? '', all = [...line], most = lines.reduce((a, b) => b.length > a.length ? b : a, '');
  useEffect(() => {
    let i = 0, n = 0, away = false, t: ReturnType<typeof setTimeout> | undefined; const long = () => [...lines[i] ?? ''].length;
    const over = () => { clearTimeout(t); removeEventListener('pointerdown', over, true); removeEventListener('keydown', over, true); }, stop = () => { over(); set({ i, n: long(), on: false }); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return stop();
    const next = () => {
      let wait: number; if (!away && n < long()) { n++; const c = [...lines[i]!][n - 1]!; wait = 55 + Math.random() * 60 + (/[.,?]/.test(c) ? 170 : 0); if (n === long()) wait = 3200; }
      else if (n) { away = true; n--; wait = n ? 26 : 420; } else { away = false; i = (i + 1) % lines.length; wait = 0; }
      set({ i, n, on: true }); t = setTimeout(next, wait);
    };
    set({ i, n, on: true }); t = setTimeout(next, 500); addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true); return over;
  }, [lines.join('\n')]);
  useEffect(() => { onLine?.(line); }, [line]);
  return <span class="i-typed" aria-hidden="true"><span>{most}</span><span><b data-on={at.on || undefined} data-wait={at.n === 0 || at.n === all.length || undefined}>{all.slice(0, at.n).join('')}</b><span>{all.slice(at.n).join('')}</span></span></span>;
}
