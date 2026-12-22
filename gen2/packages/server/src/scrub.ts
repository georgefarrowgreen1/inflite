// What went wrong, fit to be kept: a report of it, and the code it goes by ("IF-W-7KQ2M": InFlite, a letter for the part,
// and five more from what went wrong and where), so one fault has one code however often it's seen. It's done here, on what
// arrives, and never left to whoever sent it. (From the first generation's functions/_bugs.js: the same words give the
// same code in both, so one that's in each is known for the same.)

/** Each service and each screen a report can be about. */
export const LETTER: Readonly<Record<string, string>> = {
  web: 'S', identity: 'A', core: 'K', mail: 'E', live: 'V', routes: 'G',
  day: 'T', people: 'P', library: 'L', ask: 'Q', settings: 'N', welcome: 'H', chat: 'C', weather: 'W', fitness: 'F', money: 'M', ride: 'R',
};
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // (Crockford's: no I, L, O or U to misread)
/** What went wrong, without what differs from one time to the next: addresses, numbers, ids and quoted words. */
export const sameness = (s: string | null | undefined) => String(s ?? '').toLowerCase()
  .replace(/https?:\/\/\S+/g, '<url>').replace(/[0-9a-f]{8,}/g, '#').replace(/\d+/g, '#').replace(/(["'`]).*?\1/g, "''").replace(/\s+/g, ' ').trim().slice(0, 200);
/** FNV-1a, 32 bits: short and always the same, and no secret. */
export function fnv(s: string): number { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; } return h; }
/** The code for this going wrong in this part. The line it was at is left out, as it moves with every release. */
export function issueCode(part: string, kind: string, words: string | null | undefined, where = ''): string {
  let h = fnv(`${kind}|${sameness(words)}|${where.replace(/:\d+(:\d+)?$/, '')}`), out = ''; for (let i = 0; i < 5; i++) { out += ALPHA[h % 32]; h = Math.floor(h / 32); }
  return `IF-${Object.hasOwn(LETTER, part) ? LETTER[part] : 'X'}-${out}`;
}
/** Words that may be anyone's taken out: email addresses, long runs that could be a key, what an address says after its path, and anything given as a secret. */
export const scrub = (s: unknown, most = 500): string => String(s ?? '').split('\n').map((line) => {
  // (what reads JSON puts a piece of what it couldn't read in its error, and that may be somebody's)
  if (/^\s*(?:at\s|[\w.$]+@)/.test(line) || !/(?:JSON (?:Parse|parse)|not valid JSON|in JSON at position|after JSON|(?:Unexpected token|Expected property name).*(?:JSON|position))/i.test(line)) return line;
  const at = /(?:position|line|column)\s+\d+(?:\s+(?:column|line)\s+\d+)?/i.exec(line); return `JSON parse failed${at ? ` (${at[0]})` : ''}`;
}).join('\n')
  .replace(/(["']?)(password|passwd|secret|token|authorization|cookie|access_token|refresh_token|api[_-]?key)\1\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|Bearer\s+[^\s,;}]+|[^\s,;}]+)/gi, '$2=<redacted>')
  .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '<email>').replace(/[A-Za-z0-9_\-+/=]{32,}/g, '<long>').replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1').slice(0, most);
