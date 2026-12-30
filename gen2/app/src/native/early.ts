// What's pressed on a page the app shows as it kept it, before this one's got to it: it's held, and done in the order it was pressed. Only run.tsx uses it.
export interface Early { /** Pressed too soon. */ wait: (path: string, id: string, value?: string) => void; /** What's on a page now: done, once everything pressed on it is there to press. */ here: (path: string, has: (id: string) => boolean) => void; /** They've left it, or it's not coming. */ drop: (path?: string) => void }
/** `after`: how long the first of them waits at most. Then whatever can be done is. */
export function earlyOf(press: (path: string, id: string, value?: string) => void, after = 5000): Early {
  let held: { path: string; all: { id: string; value: string | undefined }[]; till: ReturnType<typeof setTimeout> } | undefined;
  const drop = (path?: string) => { if (!held || path !== undefined && held.path !== path) return; clearTimeout(held.till); held = undefined; }, go = () => { const x = held; drop(); for (const one of x?.all ?? []) press(x!.path, one.id, one.value); };
  return { drop, wait: (path, id, value) => { if (held?.path !== path) { drop(); held = { path, all: [], till: setTimeout(go, after) }; } held!.all.push({ id, value }); }, here: (path, has) => { if (held?.path === path && held.all.every((x) => has(x.id))) go(); } };
}
