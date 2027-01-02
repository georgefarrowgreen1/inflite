// The colours of a letter that has a look of its own, for a page that's light or dark (ios/Native/Parts/LetterFrame.swift): each is said for both, by day as it was sent. What was white paper is the page itself, a pale block is a dark one, and dark words are pale ones of the same hue.
// What was dark already stays as it was, and so do pale words on it. Pure.
type Ink = [red: number, green: number, blue: number, alpha: number]; type Sort = 'words' | 'block' | 'line';

const NAMED = new Map('aliceblue f0f8ff antiquewhite faebd7 aqua 0ff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000 blanchedalmond ffebcd blue 00f blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 0ff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia f0f gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 789 lightslategrey 789 lightsteelblue b0c4de lightyellow ffffe0 lime 0f0 limegreen 32cd32 linen faf0e6 magenta f0f maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 639 red f00 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white fff whitesmoke f5f5f5 yellow ff0 yellowgreen 9acd32'.split(' ').reduce<[string, string][]>((all, x, i, its) => { if (i % 2) all.push([its[i - 1]!, x]); return all; }, []));
const hex = (h: string): Ink | null => { const t = h.length < 5 ? [...h].map((c) => c + c).join('') : h; return t.length !== 6 && t.length !== 8 ? null : [0, 2, 4, 6].map((i) => i < 6 ? parseInt(t.slice(i, i + 2), 16) : t.length > 6 ? parseInt(t.slice(6), 16) / 255 : 1) as Ink; };
/** What colour that is, or nothing where it isn't one that's read here. */
export function inkOf(said: string): Ink | null {
  const t = said.trim().toLowerCase(); if (/^#[\da-f]+$/.test(t)) return hex(t.slice(1)); const name = NAMED.get(t); if (name) return hex(name);
  const its = /^rgba?\(([^()]*)\)$/.exec(t)?.[1]?.match(/-?[\d.]+%?/g); if (!its || its.length < 3) return null; const n = its.map((v, i) => Math.min(i < 3 ? 255 : 1, Math.max(0, v.endsWith('%') ? parseFloat(v) * (i < 3 ? 2.55 : .01) : Number(v)))); return n.slice(0, 4).every(Number.isFinite) ? [n[0]!, n[1]!, n[2]!, n[3] ?? 1] : null;
}
/** How bright that looks, 0 to 1, as contrast is reckoned. */
export const brightOf = ([r, g, b]: readonly number[]): number => { const [x, y, z] = [r!, g!, b!].map((v) => v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4); return .2126 * x! + .7152 * y! + .0722 * z!; };
/** The same hue, as light as that, 0 to 1. */
function lit([r, g, b, a]: Ink, to: number): Ink {
  const high = Math.max(r, g, b) / 255, low = Math.min(r, g, b) / 255, is = (high + low) / 2, rich = high === low ? 0 : (high - low) / (1 - Math.abs(2 * is - 1)), span = high - low || 1, wide = rich * (1 - Math.abs(2 * to - 1));
  return [...[r, g, b].map((v) => Math.round(255 * Math.min(1, Math.max(0, to + ((v / 255 - low) / span - .5) * wide)))), a] as Ink;
}
const lightOf = ([r, g, b]: Ink): number => (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
/** Black and white are read equally well on a block that's as bright as HALF. So what can be read by day on a brighter one is darker than that, and the other way round: a darker block stays as it is with what's on it, and where both change, the
 *  least bright a word's left (WORD) is 4.5 to 1 on the brightest a block is (BLOCK). A word that was pale already is only seen to be read on the page (PALE). */
const HALF = 1.05 / 4.5 - .05, WORD = .45, BLOCK = .06, PALE = .3;
function atNight(c: Ink, sort: Sort): Ink {
  const l = lightOf(c); if (sort === 'line') return lit(c, l > .6 ? .2 + (1 - l) * .5 : Math.max(l, .5));
  if (sort === 'words') { let to = Math.max(l, .95 - .45 * l), its = to === l ? c : lit(c, to); const least = brightOf(c) < HALF ? WORD : PALE; while (brightOf(its) < least && to < 1) its = lit(c, to = Math.min(1, to + .03)); return its; }
  if (brightOf(c) <= HALF) return c; let to = l >= .75 ? .11 + (1 - l) * .5 : l, its = lit(c, to); while (brightOf(its) > BLOCK && to > 0) its = lit(c, to = Math.max(0, to - .02)); return its;
}
const write = ([r, g, b, a]: Ink): string => a < 1 ? `rgba(${r},${g},${b},${Math.round(a * 100) / 100})` : `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** Said where the colour's in words that aren't read here. */
const UNKNOWN: Record<Sort, string> = { words: '#f2f2f5', block: '#1c1c1f', line: '#4a4a50' };
const both = (said: string, sort: Sort, paper: boolean): string => {
  const c = inkOf(said); if (!c) return `light-dark(${said},${UNKNOWN[sort]})`; if (!c[3]) return said;
  // (white paper is the page it's on, by day and by night; and so is whatever pale paper all of the letter's on)
  if (sort === 'block' && c[3] === 1 && lightOf(c) >= (paper ? .85 : .985)) return `var(--ifl-ground,${said})`; const night = atNight(c, sort); return night.every((v, i) => v === c[i]) ? said : `light-dark(${said},${write(night)})`;
};
const SORTS: [RegExp, Sort][] = [[/^color$/, 'words'], [/^background(-color|-image)?$/, 'block'], [/^(border(-(top|right|bottom|left))?(-color)?|text-decoration(-color)?|box-shadow)$/, 'line']];
/** A button's often nothing but a thick edge of its own colour round its words, so that's a block too. */
const THICK = /(?<![\w.#-])(?:[89]|\d{2,})(?:\.\d+)?px/i;
const INKS = /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\([^()]*\)|(?<![\w#-])[a-z]+(?![\w(-])/gi;
/** What one thing in a look says, for both. Anything that isn't a colour in it stays. `paper`: it's the look of what the whole letter's on. */
export function dayAndNight(name: string, value: string, paper = false): string {
  const is = SORTS.find(([x]) => x.test(name.toLowerCase()))?.[1], sort = is === 'line' && /^border/i.test(name) && THICK.test(value) ? 'block' : is; if (!sort || /url\(|var\(|light-dark\(/i.test(value)) return value;
  return value.replace(INKS, (x) => /^[a-z]+$/i.test(x) && !NAMED.has(x.toLowerCase()) ? x : both(x, sort, paper));
}
/** The same for a whole style sheet. Whatever the phone's look, it's told it's day: one with a look of its own for the night would be half in that, and half in this. `isPaper`: whether that rule's for what the whole letter's on. */
export const sheetAtNight = (text: string, isPaper: (rule: string) => boolean = () => false): string => text.replace(/([^{};]*)\{([^{}]*)\}/g, (all, rule: string, looks: string) => /background/i.test(looks) && isPaper(rule.trim()) ? `${rule}{${looks.replace(/(^|[;\s])(background(?:-color)?\s*:)([^;]+)/gi, (_, a: string, k: string, v: string) => `${a}${k}${dayAndNight('background', v, true)}`)}}` : all).replace(/\(\s*prefers-color-scheme\s*(?::\s*([\w-]+)\s*)?\)/gi, (_, which?: string) => which?.toLowerCase() === 'dark' ? '(min-width:99999px)' : '(min-width:0)').replace(/(^|[{;\s])((?:color|background|border|text-decoration|box-shadow)[a-z-]*)(\s*:\s*)([^;{}]+)/gi, (_, a: string, k: string, to: string, v: string) => `${a}${k}${to}${dayAndNight(k, v)}`);
/** A picture behind its words: what colour that is can't be known, so nor can what would be read on it. */
export const hasBehind = (value: string): boolean => /url\(/i.test(value);
