/** What broke, for the log: the kind of fault and where it was, never its message. A parser's quotes what it was reading,
 *  which could be someone's mail. (D1's word on which table or constraint it was says nothing of anyone's.) */
export function faultOf(e: unknown): { name: string; code?: unknown; status?: unknown; about?: string; at?: string[] } {
  const x = e as { name?: string; code?: unknown; status?: unknown; message?: string; stack?: string } | null | undefined, about = /[A-Z][A-Z ]* constraint failed: [\w., ]+|no such table: \w+/.exec(String(x?.message ?? ''))?.[0];
  const at = String(x?.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 5).map((l) => l.trim());
  return { name: x?.name ?? 'Error', ...(x?.code === undefined ? {} : { code: x.code }), ...(x?.status === undefined ? {} : { status: x.status }), ...(about ? { about } : {}), ...(at.length ? { at } : {}) };
}
