// What's wrong with a page as it's drawn, by measuring it: no picture is taken and nobody has to look at one. Words cut off or lying over each other, what's
// covered, what's too faint, what a thumb can't be sure of, and whatever axe finds. At four widths, light and dark, and with the words twice the size.
// It only measures: getting a page to where it's wanted is the test's own. It waits for the page to be still, never for a time.
import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import type { Locator, Page } from 'playwright';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** The widths everything's measured at: with a mouse, and by hand. (A browser is one or the other from when it's opened, so each is a page of its own: `hasTouch` for by hand.) */
type Size = readonly [wide: number, tall: number]; export const BY_MOUSE: readonly Size[] = [[1366, 860]], BY_HAND: readonly Size[] = [[390, 844], [320, 568], [820, 1180]];

/** Everything that can be measured at once, in the page. It leaves the page as it was, and does it all in one go, so nothing the page would do about being scrolled comes in between. */
const measure = () => {
  type Box = { left: number; top: number; right: number; bottom: number };
  const out: string[] = [], W = document.documentElement.clientWidth, H = innerHeight, style = new Map<Element, CSSStyleDeclaration>(), how = (e: Element) => style.get(e) ?? (style.set(e, getComputedStyle(e)), style.get(e)!);
  const say = (e: Element, words = e.getAttribute('aria-label') || e.textContent || '') => `“${words.trim().replace(/\s+/g, ' ').slice(0, 44)}”`, named = (e: Element) => { const c = e.closest('[class*="i-"]'); return `${e.tagName.toLowerCase()}${c ? ` in .${String(c.getAttribute('class')).split(' ')[0]}` : ''}`; };
  // (what says that something's been done goes again by itself, and isn't in the way for good)
  const toasts = new CSSStyleSheet(); const jump = document.querySelector('.i-talk-down'); toasts.replaceSync(`.i-toast${/* (nor is the way down to the newest, where it's over the page: it goes as they come to the foot) */ jump && how(jump).position === 'fixed' ? ', .i-talk-down' : ''} { visibility: hidden !important; }`);
  // (what's over the page is looked at by itself, as whoever has it open does: a sheet, a menu, or what's open beside a list where there isn't room for both. The page under it is a state of its own)
  const pane = document.querySelector('#pane'), top: Element = [...document.querySelectorAll('dialog[open], [popover]:popover-open, .i-pop')].at(-1) ?? (pane && how(pane).position === 'fixed' && pane.checkVisibility() ? pane : document.body), dialog = top !== document.body;
  const all = [top, ...top.querySelectorAll('*'), ...(dialog ? document.querySelectorAll('.i-toast, .i-toast *') : [])].filter((e) => !e.closest('.i-sr, noscript, script, style, option, [inert]')), shown = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true });
  const rolls = [document.scrollingElement!, ...document.querySelectorAll('*')].map((e) => [e, e.scrollLeft, e.scrollTop] as const).filter(([, x, y]) => x || y), back = () => { for (const [e, x, y] of rolls) { e.scrollLeft = x; e.scrollTop = y; } };
  // (everything answers to being pointed at while it's measured, or what lets a press through would be seen through too)
  const open = new CSSStyleSheet(); open.replaceSync('*, *::before, *::after { pointer-events: auto !important; scroll-behavior: auto !important; }');

  /* ---- what each thing is cut off by, and whether it can be scrolled to ---- */
  const holds = (e: Element, x: 'overflowX' | 'overflowY') => { const o = how(e)[x]; return o === 'visible' ? '' : /auto|scroll/.test(o) ? 'rolls' : 'cuts'; };
  /** The nearest above it that has it, for what's placed. */
  const above = (e: Element) => { const p = how(e).position; let x = e.parentElement; if (p === 'fixed') return null; if (p === 'absolute') while (x && how(x).position === 'static' && how(x).transform === 'none' && how(x).containerType === 'normal') x = x.parentElement; return x; };
  const cuts = (e: Element, r: Box, tall: number): string | null => {
    for (let x: Element | null = e, first = true, free = false; x && x !== document.body && x !== document.documentElement; first = false, x = above(x)) {
      if (first && how(x).display === 'inline') continue; const b = x.getBoundingClientRect(), s = how(x), across = holds(x, 'overflowX'), down = free ? '' : holds(x, 'overflowY'); if (down === 'rolls') free = true;
      if (across === 'cuts' && (r.right > b.right + 1 || r.left < b.left - 1)) return s.textOverflow === 'ellipsis' ? (b.right - r.left < parseFloat(how(e).fontSize) * 3 && r.right - b.right > 2 ? 'shortened to almost nothing' : null) : 'cut off at the side';
      if (down === 'cuts' && s.webkitLineClamp === 'none' && (r.bottom > b.bottom + tall * .2 || r.top < b.top - tall * .2)) return 'cut off above or below';
      if (across === 'rolls' && x.scrollWidth > x.clientWidth || down === 'cuts' && s.webkitLineClamp !== 'none') return null;
    }
    return r.right > W + 1 || r.left < -1 ? 'off the side of the screen' : null;
  };

  /* ---- every line of words that's drawn ---- */
  interface Words { e: Element; text: string; range: Range; n: number }
  const words: Words[] = [], seen = new Set<string>(), once = (x: string) => { if (!seen.has(x)) { seen.add(x); out.push(x); } };
  for (const e of all) for (const n of e.childNodes) if (n instanceof Text && n.data.trim() && shown(e)) {
    const range = document.createRange(); range.selectNodeContents(n); const lines = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1); if (!lines.length) continue; words.push({ e, text: n.data, range, n: lines.length });
    for (const r of lines) { const c = cuts(e, r, r.height); if (c) once(`${c}: ${say(e, n.data)} (${named(e)})`); }
  }
  /** What makes it so wide: the innermost thing that goes past its edge. */
  const past = (x: Element) => { const r = x.getBoundingClientRect(), far = r.left + x.clientLeft + x.clientWidth, e = [...x.querySelectorAll('*')].filter((y) => shown(y) && y.getBoundingClientRect().right > far + 1 && how(y).position !== 'fixed').at(-1); return e ? `, for ${named(e)} ${say(e)}` : ''; };
  const over = document.documentElement.scrollWidth - W; if (over > 0) once(`the page can be pushed sideways, by ${over}px${past(document.documentElement)}`);
  for (const e of all) if (holds(e, 'overflowY') === 'rolls' && e.scrollWidth > e.clientWidth + 1 && e.clientHeight > H * .3 && shown(e)) once(`it can be pushed sideways, by ${e.scrollWidth - e.clientWidth}px: ${named(e)}${past(e)}`);
  // (a field's own words aren't in the page. They're measured in its own letters)
  const pen = document.createElement('canvas').getContext('2d')!;
  for (const e of all) if (e.matches('input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=hidden]), textarea, select') && shown(e)) {
    const f = e as HTMLInputElement, s = how(e), wraps = e.matches('textarea'), room = f.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); pen.font = s.font; const hint = f.value ? '' : f.placeholder, short = getComputedStyle(e, '::placeholder').textOverflow === 'ellipsis' || !wraps && s.textOverflow === 'ellipsis' || s.maskImage !== 'none', all = e instanceof HTMLSelectElement ? e.selectedOptions[0]?.text ?? '' : hint;
    // (one that's shortened says so, with three dots or by fading out, and still says something: its first word)
    const text = short ? all.split(' ')[0]! : all; if (text && pen.measureText(text).width > room + 1) once(`${f.value ? 'what it says' : 'its hint'} doesn’t fit: “${text}” in ${say(e, e.getAttribute('aria-label') || f.labels?.[0]?.textContent || f.name)}, by ${Math.ceil(pen.measureText(text).width - room)}px`);
  }

  /* ---- colours ---- */
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!; dot.canvas.width = dot.canvas.height = 1; const read = new Map<string, number[]>();
  const rgba = (c: string) => { let v = read.get(c); if (!v) { dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#0000'; dot.fillStyle = c; dot.fillRect(0, 0, 1, 1); const d = dot.getImageData(0, 0, 1, 1).data; v = [d[0]!, d[1]!, d[2]!, d[3]! / 255]; read.set(c, v); } return v; }, mix = (a: number[], b: number[], by = a[3]!) => [0, 1, 2].map((i) => a[i]! * by + b[i]! * (1 - by)).concat(1);
  const light = (c: number[]) => { const [r, g, b] = c.slice(0, 3).map((v) => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r! + .7152 * g! + .0722 * b!; }, apart = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x! + .05) / (y! + .05); };
  /** What's behind it, and how faint it's made by what it's in. Null: a picture, which is anything. */
  const behind = (e: Element): number[] | null => { const under: number[][] = []; for (let x: Element | null = e; x; x = x.parentElement) { const s = how(x); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3]) under.push(c); if (c[3] === 1) break; } return under.reduceRight((b, c) => mix(c, b), [255, 255, 255, 1]); };
  const faint = (e: Element) => { let o = 1; for (let x: Element | null = e; x && x !== top; x = x.parentElement) o *= Number(how(x).opacity); return o; }, off = (e: Element) => !!e.closest('[disabled], [aria-disabled=true], :disabled');
  // (words are axe's own to measure. It says nothing of a picture that's all a button has)
  for (const e of all) if (e.matches('svg') && shown(e) && !off(e)) { const c = e.closest('button, a[href], [role=menuitem], [role=menuitemcheckbox], label'); if (!c || (c.textContent ?? '').trim() && !c.matches('.i-round')) continue; const b = behind(e.parentElement!); if (!b) continue; const s = how(e), ink = rgba(s.stroke !== 'none' && s.stroke !== '' ? s.stroke : s.fill !== 'none' ? s.fill : s.color); if (how(e).backgroundColor !== 'rgba(0, 0, 0, 0)' || !ink[3]) continue; const n = apart(mix(ink, b, ink[3]! * faint(e)), b); if (n < 3) once(`too faint: the picture in ${say(c)}, ${n.toFixed(1)} to 1`); }

  /* ---- what lies over what, wherever it's scrolled to ---- */
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, open, toasts];
  try {
    for (const w of [...words]) if (w.e.closest('.i-toast')) words.splice(words.indexOf(w), 1); const roll = [document.scrollingElement!, ...all].filter((e) => (e === document.scrollingElement ? !dialog : holds(e, 'overflowY') === 'rolls') && e.scrollHeight > e.clientHeight + 2).sort((a, b) => b.scrollHeight * b.clientWidth - a.scrollHeight * a.clientWidth)[0];
    // (what something stands on may be drawn just behind it, as large as it is, so that it can be stretched without what's on it)
    const under = (e: Element) => { const s = getComputedStyle(e, '::before'), r = e.getBoundingClientRect(); return s.content !== 'none' && s.position === 'absolute' && rgba(s.backgroundColor)[3]! > .5 && parseFloat(s.width) >= r.width - 2 && parseFloat(s.height) >= r.height - 2; };
    const ground = (e: Element) => (rgba(how(e).backgroundColor)[3]! > .5 || under(e) || how(e).backgroundImage !== 'none' || e.matches('img, video, canvas')) && faint(e) > .3, clear = new Set<Words>(), last = new Map<Words, string>();
    /** What's in the way of it at a place, if anything is. */
    const way = (e: Element, x: number, y: number): Element | null => { for (const o of document.elementsFromPoint(x, y)) { if (o === e || e.contains(o) || o.contains(e)) return null; if (ground(o)) return o; } return null; };
    const look = (some: Words[]) => {
      const here = some.flatMap((w) => [...w.range.getClientRects()].filter((r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W).map((r) => ({ w, r })));
      const free = here.filter(({ w, r }) => { const x = Math.min(Math.max((r.left + r.right) / 2, 1), W - 1), y = Math.min(Math.max((r.top + r.bottom) / 2, 1), H - 1), o = way(w.e, x, y); if (o) last.set(w, `${named(o)} ${say(o)}`); else clear.add(w); return !o; });
      // (letters have room above and below them that they don't fill)
      const tight = free.map(({ w, r }) => ({ w, l: r.left, r: r.right, t: r.top + r.height * .22, b: r.bottom - r.height * .22 })).sort((a, b) => a.t - b.t);
      for (let i = 0; i < tight.length; i++) for (let j = i + 1; j < tight.length && tight[j]!.t < tight[i]!.b; j++) {
        const a = tight[i]!, b = tight[j]!, x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (a.w === b.w || x < 3 || y < 2) continue;
        const cx = Math.max(a.l, b.l) + x / 2, cy = Math.max(a.t, b.t) + y / 2, on = (w: Words) => document.elementsFromPoint(cx, cy).some((o) => o === w.e || w.e.contains(o)); if (way(a.w.e, cx, cy) || way(b.w.e, cx, cy) || !on(a.w) || !on(b.w)) continue; once(`one over the other: ${say(a.w.e, a.w.text)} and ${say(b.w.e, b.w.text)}`);
      }
    };
    if (!roll) look(words); else { const step = Math.max(80, roll.clientHeight * .5); for (let y = 0; ; y += step) { roll.scrollTop = y; look(words); if (y >= roll.scrollHeight - roll.clientHeight || y > step * 60) break; } }
    for (const w of words) if (!clear.has(w)) { w.e.scrollIntoView({ block: 'center', inline: 'center' }); look([w]); if (!clear.has(w) && last.has(w)) once(`covered: ${say(w.e, w.text)}, by ${last.get(w)}`); } back();
  } finally { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== open); back(); }

  /* ---- what can be pressed, and by a thumb ---- */
  const thumb = matchMedia('(pointer: coarse)').matches; try {
    for (const e of all) {
      if (!e.matches('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=menuitem], [role=menuitemcheckbox], [role=slider]') || off(e) || !e.checkVisibility({ visibilityProperty: true }) || /* (it comes when it's pointed at, or has the focus) */ how(e).pointerEvents === 'none' && faint(e) < .05 || e.matches('a') && how(e).display === 'inline' && e.closest('p, li')) continue;
      const own = [e, ...((e as HTMLInputElement).labels ?? [])], big = () => own.map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]!, was = big(); if (was.width < 2 || was.height < 2 || was.right < 0) continue;
      const hits = (x: number, y: number) => { const at = document.elementFromPoint(x, y); return !!at && own.some((m) => m === at || m.contains(at)); }; e.scrollIntoView({ block: 'center', inline: 'center' }); let box = big(); const cx = Math.min(Math.max(box.x + box.width / 2, 0), W - 1), cy = Math.min(Math.max(box.y + box.height / 2, 0), H - 1);
      const mid = [[cx, cy], [box.x + box.width * .25, cy], [box.x + box.width * .75, cy], [cx, box.y + box.height * .25], [cx, box.y + box.height * .75]].some(([x, y]) => hits(x!, y!)); if (!mid) { const o = document.elementFromPoint(cx, cy); once(`can’t be pressed: ${say(e, e.getAttribute('aria-label') || e.textContent || own[1]?.textContent || e.tagName)}, under ${o ? `${named(o)} ${say(o)}` : 'nothing'}`); continue; }
      const least = thumb ? 44 : 24; if (box.width >= least && box.height >= least) continue; const reach = (dx: number, dy: number) => { let n = 0; while (n < 22 && hits(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; }, wide = Math.max(box.width, reach(-1, 0) + reach(1, 0) + 1), tall = Math.max(box.height, reach(0, -1) + reach(0, 1) + 1);
      if (wide < least - .5 || tall < least - .5) once(`under ${least}px: ${say(e, e.getAttribute('aria-label') || e.textContent || own[1]?.textContent || e.tagName)}, ${Math.round(wide)} by ${Math.round(tall)}`);
    }
  } finally { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== toasts); back(); }
  const lime = all.filter((e) => e.matches('[data-kind=go]') && e.checkVisibility({ visibilityProperty: true })); if (lime.length > 1) out.push(`more than one lime button: ${lime.map((e) => say(e)).join(', ')}`);
  return out;
};

/** Until nothing moves: its letters are here, its pictures too, whatever was on its way in has come, and it's laid out as it was a moment ago. */
export const still = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready; const frame = () => new Promise((ok) => { requestAnimationFrame(ok); }), end = performance.now() + 8000; let was = '', same = 0;
  while (same < 3) {
    if (performance.now() > end) throw new Error('it never stopped moving'); await frame(); const moving = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity), coming = [...document.images].some((i) => !i.complete);
    let is = `${document.documentElement.scrollHeight} ${moving} ${coming}`; for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width) is += ` ${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`; } same = is === was && !moving && !coming ? same + 1 : 0; was = is;
  }
});
/** What axe finds: everything it knows of, or only whether words can be read against what's behind them. */
async function axe(page: Page, contrast = false): Promise<string[]> {
  if (!await page.evaluate(() => 'axe' in globalThis)) await page.evaluate((s) => { (0, eval)(s); }, AXE);
  // (it takes what a toast is over for the size of what can be pressed there. The toast's own words are read when only contrast is)
  return page.evaluate(async (only) => { const none = new CSSStyleSheet(); if (!only) { none.replaceSync('.i-toast { visibility: hidden !important; }'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, none]; } try {
    type Said = { id: string; help: string; nodes: { target: string[]; any: { message: string }[]; html: string }[] }; const run = (globalThis as unknown as { axe: { run(at: Document, how: object): Promise<{ violations: Said[] }> } }).axe.run;
    return (await run(document, { resultTypes: ['violations'], /* (measured above, where each can be seen: this counts one that's half under a bar as half its size) */ rules: { 'target-size': { enabled: false } }, runOnly: only ? { type: 'rule', values: ['color-contrast'] } : ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}${v.id === 'color-contrast' ? `. ${v.nodes[0]!.any[0]?.message ?? ''}` : ''})`);
  } finally { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== none); } }, contrast);
}

export interface Look { /** Every fault in the page as it is now: at each width, light and dark, and with the words twice the size. `there` is what makes it this state, and `again` brings that back when a new width has put it away (a menu shuts, say). */ (name: string, there: Locator, again?: () => Promise<unknown>): Promise<void>; /** what's wrong, each once, with where it is */ faults(): string[]; seen: string[] }
/** Looks at whatever's on a page. What's found is gathered, so that one test says everything that's wrong: `assert.deepEqual(look.faults(), [])`. */
export async function looking(page: Page): Promise<Look> {
  const wrong = new Map<string, string[]>(), seen: string[] = [], widths = await page.evaluate(() => matchMedia('(pointer: coarse)').matches) ? BY_HAND : BY_MOUSE;
  const size = (w: number, h: number) => page.setViewportSize({ width: w, height: h }), letters = (n: string) => page.evaluate((x) => { document.documentElement.style.fontSize = x; }, n); await size(...widths[0]!);
  const look = async (name: string, there: Locator, again?: () => Promise<unknown>) => {
    seen.push(name); await there.waitFor(); const here = async (at: string) => { /* (from the top, or what a page shows once it's been moved is over what's at it) */ await page.evaluate(() => { scrollTo(0, 0); document.querySelector('.i-list')?.scrollTo(0, 0); }); await still(page); if (!await there.isVisible()) { if (!again) throw new Error(`${name}: it’s gone at ${at}`); await again(); await there.waitFor(); await still(page); } };
    for (const [w, h] of widths) {
      await size(w, h); const found = async (at: string, more: () => Promise<string[]>) => { if (process.env.LOOKS) console.log(new Date().toISOString().slice(17, 22), name, w, at); await here(at); for (const x of new Set([...await page.evaluate(measure), ...await more()])) wrong.set(x, [...wrong.get(x) ?? [], `${name}, ${w}${at}`]); }, first = w === widths[0]![0];
      await found('', () => axe(page, !first)); await page.emulateMedia({ colorScheme: 'dark' }); await found(' dark', () => axe(page, true)); await page.emulateMedia({ colorScheme: 'light' });
      await letters('200%'); try { await found(' twice the size', async () => []); } finally { await letters(''); }
    }
    await size(...widths[0]!); await still(page);
  };
  return Object.assign(look, { seen, faults: () => [...wrong].map(([x, where]) => `${x} [${where.slice(0, 3).join('; ')}${where.length > 3 ? `; and ${where.length - 3} more` : ''}]`) });
}
