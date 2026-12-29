// The iPhone app's colours and spaces, from the design system's own: node tools/ios-look.mjs (--check only says if they're out of date)
// Widgets, the share sheet and the offline screen can't read a stylesheet, so what they need of packages/ui/src/tokens.css is
// written out for them in Swift, and as the one colour iOS shows while the app opens. Never change either by hand.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname, resolve } from 'node:path';
import { root, uncommented } from './source.mjs';

const TOKENS = 'packages/ui/src/tokens.css', SWIFT = 'ios/Kit/Look.swift', LAUNCH = 'ios/App/Assets.xcassets/Ground.colorset/Contents.json';
const COLOURS = ['ground', 'surface', 'sunk', 'ink', 'mut', 'line', 'navy', 'on-navy', 'lime', 'on-lime', 'link', 'rain', 'bad', 'warn'];
// Text sizes the phone already has, in points at its usual setting. Each of ours is the nearest, so that it grows and shrinks with the rest of iOS.
const STYLES = { footnote: 13, subheadline: 15, callout: 16, body: 17, title3: 20, title2: 22, title: 28, largeTitle: 34 }, ROOT = 17;
const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());

/** A colour as its light and dark halves: 'light-dark(#fff, #000)' or '#fff'. */
function pair(name, value) {
  const hex = '#([\\da-f]{6})', two = new RegExp(`^light-dark\\(\\s*${hex}\\s*,\\s*${hex}\\s*\\)$`, 'i').exec(value), one = new RegExp(`^${hex}$`, 'i').exec(value);
  if (!two && !one) throw new Error(`--${name} isn’t a colour this can read: ${value}`); return (two ? [two[1], two[2]] : [one[1], one[1]]).map((x) => x.toLowerCase());
}
/** Every token in the first rule, and what `prefers-contrast: more` puts in its place. */
export function tokensOf(css) {
  const text = uncommented(css).replace(/\/\*[\s\S]*?\*\//g, ''), read = (block) => new Map([...(block ?? '').matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  return { plain: read(/:root\s*\{([^}]*)\}/.exec(text)?.[1]), strong: read(/@media\s*\(prefers-contrast:\s*more\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(text)?.[1]) };
}
export function swift(css) {
  const { plain, strong } = tokensOf(css), need = (n) => { const v = plain.get(n); if (v === undefined) throw new Error(`--${n} isn’t in ${TOKENS}`); return v; };
  const px = (n) => { const m = /^(\d+(?:\.\d+)?)px$/.exec(need(n)); if (!m) throw new Error(`--${n} isn’t in pixels`); return m[1]; };
  const colour = (n) => { const [l, d] = pair(n, need(n)), more = strong.has(n) ? pair(n, strong.get(n)) : null; return `  static let ${camel(n)} = made(0x${l}, 0x${d}${more ? `, 0x${more[0]}, 0x${more[1]}` : ''})`; };
  const style = (i) => { const m = /^(\d*\.?\d+)rem$/.exec(need(`t${i}`)); if (!m) throw new Error(`--t${i} isn’t in rem`); const size = Number(m[1]) * ROOT; return Object.entries(STYLES).reduce((a, b) => Math.abs(b[1] - size) < Math.abs(a[1] - size) ? b : a)[0]; };
  return `// Written by tools/ios-look.mjs from ${TOKENS}. Don’t change it by hand.
import SwiftUI
import UIKit

/// The design system’s colours, spaces and text sizes, for what the app draws itself.
enum Look {
${COLOURS.map(colour).join('\n')}

${[1, 2, 3, 4, 5, 6, 7].map((i) => `  static let space${i}: CGFloat = ${px(`s${i}`)}`).join('\n')}
  static let corner: CGFloat = ${px('r-card')}
  /// The orb’s six colours, in order round it: red, green and blue of each, from nothing to one.
  static let orb: [Float] = [
${[1, 2, 3, 4, 5, 6].map((i) => `    ${[0, 2, 4].map((at) => (parseInt(pair(`orb-${i}`, need(`orb-${i}`))[0].slice(at, at + 2), 16) / 255).toFixed(4)).join(', ')},`).join('\n')}
  ]
  /// The least anything that can be tapped is, each way.
  static let tap: CGFloat = ${px('tap')}

  /// 1 to 7, as in the design system. They follow the phone’s own text size.
  static func text(_ size: Int) -> Font {
    switch size {
${[1, 2, 3, 4, 5, 6].map((i) => `    case ${i}: return .${style(i)}`).join('\n')}
    default: return .${style(7)}
    }
  }

  /// Light and dark, and what each is for someone who asks for more contrast.
  private static func made(_ light: UInt32, _ dark: UInt32, _ strongLight: UInt32? = nil, _ strongDark: UInt32? = nil) -> Color {
    Color(uiColor: UIColor { traits in
      let strong = traits.accessibilityContrast == .high
      let hex = traits.userInterfaceStyle == .dark ? (strong ? strongDark ?? dark : dark) : (strong ? strongLight ?? light : light)
      return UIColor(
        red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    })
  }
}
`;
}
/** What iOS fills the screen with while the app opens. */
export function launch(css) {
  const [light, dark] = pair('ground', tokensOf(css).plain.get('ground') ?? ''), part = (hex, i) => `0x${hex.slice(i, i + 2).toUpperCase()}`;
  const colour = (hex) => ({ 'color-space': 'srgb', components: { alpha: '1.000', blue: part(hex, 4), green: part(hex, 2), red: part(hex, 0) } });
  return `${JSON.stringify({ colors: [{ color: colour(light), idiom: 'universal' }, { appearances: [{ appearance: 'luminosity', value: 'dark' }], color: colour(dark), idiom: 'universal' }], info: { author: 'xcode', version: 1 } }, null, 2)}\n`;
}
/** Both files, as they should be: { 'ios/Kit/Look.swift': text, … } */
export const looks = (css) => ({ [SWIFT]: swift(css), [LAUNCH]: launch(css) });

if (import.meta.main) {
  const check = process.argv.includes('--check'), old = [];
  for (const [name, text] of Object.entries(looks(readFileSync(resolve(root, TOKENS), 'utf8')))) {
    const at = resolve(root, name); let had = ''; try { had = readFileSync(at, 'utf8'); } catch { /* not written yet */ }
    if (had === text) continue; old.push(name); if (!check) { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); }
  }
  if (check && old.length) { console.log(`${old.join(' and ')}: not what the design system says now. Run: node tools/ios-look.mjs`); process.exitCode = 1; } else console.log(old.length ? `Wrote ${old.join(' and ')}.` : 'The iPhone app’s look is up to date.');
}
