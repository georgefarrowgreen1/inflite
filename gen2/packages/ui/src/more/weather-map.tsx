// The rain map's place on a screen. The map is the first generation's own module, which finds its parts by name in a card
// like this one, so this is that card, with this system's colours for it to use. It's drawn once and then left to the module.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Waiting } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { useDark } from '../map/theme.ts';

/** `start` brings the map to life in its card, and gives what puts it away. It's called again when the theme changes, since the map is drawn for one. `over`: what's said at the top of it, once it's there. */
export function RainMap({ start, over }: { start: (card: HTMLElement, light: boolean) => Promise<() => void>; over?: ComponentChildren }) {
  const card = useRef<HTMLDivElement>(null), dark = useDark(), [is, now] = useState<'coming' | 'here' | 'lost'>('coming'), [go, again] = useState(0), key = `${dark}${go}`;
  useEffect(() => { let gone = false, stop: (() => void) | undefined; now('coming'); start(card.current!, !dark).then((end) => { if (gone) end(); else { stop = end; now('here'); } }, () => { if (!gone) now('lost'); }); return () => { gone = true; stop?.(); }; }, [key]);
  // (the module draws its bar before it has anything to put on it. Until there's a time to show, that's said in its place)
  const [rain, fell] = useState<'coming' | 'here' | 'none'>('coming');
  useEffect(() => {
    if (is !== 'here') return fell('coming'); const el = card.current!, slider = el.querySelector<HTMLInputElement>('.radar-slider')!, status = el.querySelector('.radar-status')!; let late = false;
    const look = () => { el.dataset.layer = el.querySelector<HTMLElement>('.layer-menu [aria-pressed="true"]')?.dataset.kind ?? 'rain'; el.toggleAttribute('data-now', / now$/.test(slider.getAttribute('aria-valuetext') ?? '')); fell(Number(slider.max) > 0 ? 'here' : late || status.textContent?.trim() ? 'none' : 'coming'); }, o = new MutationObserver(look), t = setTimeout(() => { late = true; look(); }, 20e3); o.observe(slider, { attributeFilter: ['max', 'aria-valuetext'] }); o.observe(el, { attributeFilter: ['aria-pressed'], subtree: true }); o.observe(status, { childList: true, characterData: true, subtree: true }); look();
    return () => { clearTimeout(t); o.disconnect(); };
  }, [is, key]); useEffect(() => { card.current!.dataset.rain = rain; }, [rain, key]);
  // (and who made it goes on what's at its foot, or above what's said in its place)
  useLayoutEffect(() => { const el = card.current!, map = el.parentElement!, foot = [el.querySelector<HTMLElement>('.radar-dock')!, ...map.querySelectorAll<HTMLElement>(':scope > .i-weather-wait')], o = new ResizeObserver(() => map.style.setProperty('--foot', `${Math.max(...foot.map((x) => x.offsetHeight ? map.getBoundingClientRect().bottom - x.getBoundingClientRect().top : 0))}px`)); for (const x of foot) o.observe(x); return () => o.disconnect(); }, [key, is, rain]);
  // (the same words for it every time, or what the module has put in it would be taken out again)
  const inside = useMemo(() => <div class="radar wx-radar" ref={card} key={key}><div class="radar-wrap"><div class="radar-map" role="region" aria-label="Map of the rain" aria-describedby="radar-said" />
    <span class="radar-chip" data-kind="radar" aria-hidden="true"><span class="rc-l" data-k="radar">Radar</span><span class="rc-l" data-k="model">Forecast</span></span><span class="radar-hint" hidden /></div>
    <div class="wx-radar-over"><div class="wx-radar-top"><div class="radar-legend" role="img" aria-label="Colours: light rain is blue, moderate purple, heavy orange to yellow, extreme pale yellow. Snow is cyan to teal." /></div>
      <div class="radar-dock"><div class="radar-bar"><button type="button" class="icon-btn small radar-play" aria-label="Play" data-on="0"><span class="ic g-off"><Glyph name="play" /></span><span class="ic g-on"><Glyph name="pause" /></span></button><div class="radar-track"><input class="radar-slider" type="range" min="0" max="0" step="1" aria-label="Time" /><div class="radar-scale" aria-hidden="true" /></div></div><div class="i-weather-time"><p class="radar-time" /><p class="i-weather-rain" id="radar-said" /></div></div>
      <p class="chart-note radar-status"><span /></p></div></div>, [key]);
  return <>{is === 'lost' && <Banner action={<Button onClick={() => again(go + 1)}>Try again</Button>}>The map couldn’t be opened just now.</Banner>}{is === 'coming' && <Waiting lines={1} label="Opening the map" />}<div class="i-weather-map m-weather" hidden={is === 'lost'}>{inside}<div class="i-weather-over" role="status">{is === 'here' && over}</div>{is === 'here' && rain !== 'here' && <div class="i-weather-wait">{rain === 'none' ? <Banner action={<Button onClick={() => again(go + 1)}>Try again</Button>}>Where the rain is can’t be had just now, so this is only the map.</Banner> : <div class="i-banner" role="status" aria-label="Loading where the rain is">Fetching where the rain is.</div>}</div>}</div></>;
}
/** An official warning where the middle of the map is, in its colour. A yellow one is a round button like the map's others, with its words for whoever has them read out; the worse two say what they are. Pressed, it says the rest. */
export const WarningChip = ({ of, onClick, children }: { of: 'yellow' | 'amber' | 'red'; onClick: () => void; children: ComponentChildren }) => <button type="button" class="i-weather-level i-weather-chip" data-of={of} data-only={of === 'yellow' || undefined} aria-haspopup="dialog" onClick={onClick}><Glyph name="alert" /><span class={of === 'yellow' ? 'i-sr' : undefined}>{children}</span></button>;
