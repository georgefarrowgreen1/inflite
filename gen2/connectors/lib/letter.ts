// One too big to copy arrives as its own headers with a line that says so, rather than not at all.
export const MB = 1024 * 1024, BIG = 25 * MB;
const dec = new TextDecoder('latin1');
/** `headers`: a message's own, as they came. */
export function notice(headers: Uint8Array, size: number): Uint8Array {
  const kept = dec.decode(headers.length > 256 * 1024 ? headers.subarray(0, 256 * 1024) : headers).split(/\r?\n(?![ \t])/).filter((l) => l && !/^(content-[\w-]+|mime-version)[ \t]*:/i.test(l));
  const body = new TextEncoder().encode(`This message is ${Math.round(size / MB)} MB, which is too big for InFlite to copy. Open it in your mailbox to read it.\r\n`), head = `${[...kept, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8'].join('\r\n')}\r\n\r\n`;
  const out = new Uint8Array(head.length + body.length); for (let i = 0; i < head.length; i++) out[i] = head.charCodeAt(i); out.set(body, head.length); return out;
}
