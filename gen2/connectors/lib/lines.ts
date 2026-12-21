// The way calendar and contact files are written (RFC 5545, RFC 6350): folded lines, a name, parameters and a value,
// in nested blocks. Read leniently, written strictly, and what isn't understood is kept as it was.
export interface Prop { name: string; group?: string; params: Record<string, string>; value: string; /** as it was read, so what isn't changed is written back exactly */ raw?: string }
export interface Block { name: string; props: Prop[]; blocks: Block[] }

export function parseLine(line: string): Prop | null {
  // the value starts at the first colon that isn't inside quotes
  let quoted = false, colon = -1; const cuts: number[] = [];
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') quoted = !quoted; else if (!quoted && c === ';') cuts.push(i); else if (!quoted && c === ':') { colon = i; break; } }
  if (colon < 1) { colon = line.indexOf(':'); if (colon < 1) return null; }
  const at = cuts.filter((i) => i < colon), head = line.slice(0, at[0] ?? colon), dot = head.lastIndexOf('.'), name = head.slice(dot + 1).trim().toUpperCase(); if (!/^[A-Z0-9-]+$/.test(name)) return null;
  const params: Record<string, string> = {};
  at.forEach((from, i) => {
    const one = line.slice(from + 1, at[i + 1] ?? colon), eq = one.indexOf('='), k = (eq < 0 ? 'TYPE' : one.slice(0, eq)).trim().toUpperCase();
    const v = (eq < 0 ? one : one.slice(eq + 1)).replaceAll('"', '').replace(/\^([n^'])/g, (_, c: string) => c === 'n' ? '\n' : c === "'" ? '"' : '^');
    params[k] = params[k] === undefined ? v : `${params[k]},${v}`;
  });
  return { name, ...(dot > 0 ? { group: head.slice(0, dot) } : {}), params, value: line.slice(colon + 1), raw: line };
}
/** Every top-level block. A block left open is closed at the end; a stray END is passed over. */
export function parseBlocks(text: string): Block[] {
  const top: Block[] = [], open: Block[] = [];
  for (const line of text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    if (!line.trim()) continue;
    const p = parseLine(line); if (!p) continue;
    if (p.name === 'BEGIN') { const b: Block = { name: p.value.trim().toUpperCase(), props: [], blocks: [] }; (open.at(-1)?.blocks ?? top).push(b); if (open.length < 8) open.push(b); }
    else if (p.name === 'END') { const i = open.findLastIndex((b) => b.name === p.value.trim().toUpperCase()); if (i >= 0) open.length = i; }
    else open.at(-1)?.props.push(p);
  }
  return top;
}
export const prop = (b: Block, name: string) => b.props.find((p) => p.name === name);
export const props = (b: Block, name: string) => b.props.filter((p) => p.name === name);
/** Puts a value in place of what was there, or takes it away. */
export function put(b: Block, name: string, value: string | null, params: Record<string, string> = {}) {
  const i = b.props.findIndex((p) => p.name === name), next = b.props.filter((p) => p.name !== name);
  if (value !== null) next.splice(i < 0 ? next.length : Math.min(i, next.length), 0, { name, params, value });
  b.props = next;
}
export const escapeText = (s: string) => s.replace(/\r\n?/g, '\n').replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
export const unescapeText = (s: string) => s.replace(/\\([\\,;:nN])/g, (_, c: string) => c === 'n' || c === 'N' ? '\n' : c);
/** Splits on a separator that hasn't a backslash before it: "Doe;Ada;;" or "a\,b,c". */
export function splitValue(s: string, on: ';' | ','): string[] { const out = ['']; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && i + 1 < s.length) out[out.length - 1] += s[i]! + s[++i]!; else if (s[i] === on) out.push(''); else out[out.length - 1] += s[i]!; } return out; }

const enc = new TextEncoder();
/** No line over 75 bytes, and never cut inside a character. */
function fold(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = []; let now = '', size = 0;
  for (const c of line) { const n = enc.encode(c).length; if (size + n > 75) { out.push(now); now = ' '; size = 1; } now += c; size += n; }
  out.push(now); return out.join('\r\n');
}
const param = (v: string) => { const s = v.replaceAll('^', '^^').replaceAll('\n', '^n').replaceAll('"', "^'"); return /[:;,]/.test(s) ? `"${s}"` : s; };
// (several TYPEs were joined with commas, which stay outside quotes)
const lineOf = (p: Prop) => `${p.group ? `${p.group}.` : ''}${p.name}${Object.entries(p.params).map(([k, v]) => `;${k}=${k === 'TYPE' ? v.split(',').map(param).join(',') : param(v)}`).join('')}:${p.value.replace(/[\r\n]+/g, ' ')}`;
export const writeBlock = (b: Block): string => [`BEGIN:${b.name}`, ...b.props.map((p) => fold(p.raw ?? lineOf(p))), ...b.blocks.map(writeBlock), `END:${b.name}`].join('\r\n');
