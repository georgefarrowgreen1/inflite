// The way calendar and contact files are written (RFC 5545, RFC 6350): folded lines, a name, parameters and a value,
// in nested blocks. Read leniently, written strictly, and what isn't understood is kept as it was.
export interface Prop { name: string; group?: string; params: Record<string, string>; value: string; /** as it was read, so what isn't changed is written back exactly */ raw?: string }
export interface Block { name: string; props: Prop[]; blocks: Block[] }

export function parseLine(line: string): Prop | null {
  // the value starts at the first colon that isn't inside quotes
  let quoted = false, colon = -1; const cuts: number[] = [];
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') quoted = !quoted; else if (!quoted && c === ';' && cuts.length < 50) cuts.push(i); else if (!quoted && c === ':') { colon = i; break; } }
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
/** What's read of each kind of block. */
export type Want = Record<string, Set<string>>;
/** The start of a line, up to what it's called. */
const nameAt = (text: string, from: number, to: number) => { const s = text.slice(from, Math.min(to, from + 80)), i = s.search(/[;:]/), head = i < 0 ? s : s.slice(0, i); return head.slice(head.lastIndexOf('.') + 1).trim().toUpperCase(); };
/** Reads calendar files without ever holding a whole one in pieces: only the lines wanted are looked at, and each block in a calendar is handed over as it ends, with which calendar it's in. Leaves things out in the same way as `parseBlocks`, and stops a block at more lines and parts than any has. */
export function eachBlock(text: string, want: Want, on: (b: Block, calendar: number) => void): Block[] {
  const s = /\r(?!\n)/.test(text) ? text.replace(/\r\n?/g, '\n') : text, all: Block[] = [], open: Block[] = [], end = (from: number) => { const n = s.indexOf('\n', from); return n < 0 ? s.length : n; }, line = (from: number, to: number) => s.slice(from, s[to - 1] === '\r' ? to - 1 : to);
  const close = (to: number) => { if (to < 2 && open.length > 1 && open[0]!.name === 'VCALENDAR') on(open[1]!, all.length - 1); open.length = to; };
  for (let at = s.startsWith('\ufeff') ? 1 : 0; at < s.length;) {
    let to = end(at); const name = nameAt(s, at, to), top = open.at(-1), edge = name === 'BEGIN' || name === 'END', parts = edge || (top && top.props.length < 5000 && want[top.name]?.has(name)) ? [line(at, to)] : null;
    // (a line runs on over each one after it that starts with a space)
    while (s[to + 1] === ' ' || s[to + 1] === '\t') { const from = to + 2; to = end(from); if (parts && parts.length < 4000) parts.push(line(from, to)); } at = to + 1;
    const p = parts && parseLine(parts.join('')); if (!p) continue; const kind = edge ? p.value.trim().toUpperCase() : '';
    if (name === 'BEGIN') { const b: Block = { name: kind, props: [], blocks: [] }; if (!top && kind === 'VCALENDAR') all.push(b); if (open.length > 1 && top!.blocks.length < 200) top!.blocks.push(b); if (open.length < 8) open.push(b); }
    else if (name === 'END') { const i = open.findLastIndex((b) => b.name === kind); if (i >= 0) close(i); }
    else top!.props.push(p);
  }
  close(0); return all;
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
