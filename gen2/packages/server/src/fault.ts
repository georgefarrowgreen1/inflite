/** What D1 says of itself when it fails, in words of our own: its messages are for whoever reads them there, and one could quote what was asked.
 *  (developers.cloudflare.com/d1/observability/debug-d1. The first that fits is it) */
const LOST = [['overloaded', /D1 DB is overloaded/], ['timed out', /D1 DB storage operation exceeded timeout/], ['too long', /exceeded its CPU time limit/], ['updated', /because its code was updated/], ['starting', /while starting up D1 DB storage/], ['reset', /caused object to be reset/],
  ['lost', /Network connection lost/], ['unreached', /Cannot resolve D1 DB/], ['replica', /Replica disconnected/], ['left', /client disconnected/], ['other', /^D1_/]] as const;
export type Lost = (typeof LOST)[number][0];
/** Which of those it was. (`e` came from D1: a lost connection says no more than that it was lost) */
export function lostOf(e: unknown): Lost | undefined { const x = e as { message?: unknown; cause?: { message?: unknown } } | null | undefined, all = [x?.message, x?.cause?.message].map(String); return LOST.find(([, says]) => all.some((m) => says.test(m)))?.[0]; }
/** What broke, for the log: the kind of fault and where it was, never its message. A parser's quotes what it was reading,
 *  which could be someone's mail. (D1's word on which table or constraint it was says nothing of anyone's.) */
export function faultOf(e: unknown): { name: string; code?: unknown; status?: unknown; d1?: Lost; about?: string; at?: string[] } {
  const x = e as { name?: string; code?: unknown; status?: unknown; message?: string; stack?: string } | null | undefined, about = /[A-Z][A-Z ]* constraint failed: [\w., ]+|no such table: \w+/.exec(String(x?.message ?? ''))?.[0];
  const d1 = !about && /\bD1(?:_|\b)/.test(String(x?.message ?? '')) ? lostOf(e) : undefined;
  // (a stack begins with the message, which may be of several lines)
  const at = String(x?.stack ?? '').replace(String(x?.message ?? ''), '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 5).map((l) => l.trim());
  return { name: x?.name ?? 'Error', ...(x?.code === undefined ? {} : { code: x.code }), ...(x?.status === undefined ? {} : { status: x.status }), ...(d1 ? { d1 } : {}), ...(about ? { about } : {}), ...(at.length ? { at } : {}) };
}
