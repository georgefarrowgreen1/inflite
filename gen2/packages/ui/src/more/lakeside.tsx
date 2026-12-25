// The way in: the lake behind it all, as it is now where they are. The first page stands on it, and each step after is a sheet that comes up over it.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { Scene } from './today.tsx';

/** `light` is one of the lake's (tokens.css has a sky for each). The picture's only to look at, so it isn't read out. What's inside is a Welcome: `front`, or a step. */
export function Lakeside({ src, light, children }: { src?: string; light: string; children: ComponentChildren }) {
  // (round the page is the sky's colour while this is here, and what it was after)
  useLayoutEffect(() => {
    const sky = getComputedStyle(document.documentElement).getPropertyValue(`--sky-${light}`).trim(), all = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')], were = all.map((m) => m.content); if (sky) for (const m of all) m.content = sky;
    return () => all.forEach((m, i) => { m.content = were[i]!; });
  }, [light]);
  return <div class="i-lake"><div class="i-lake-sky" data-light={light}><Scene src={src} alt="" /></div>{children}</div>;
}
