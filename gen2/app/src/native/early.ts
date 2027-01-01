// What's pressed on a page the app shows as it kept it, before this one's got to it: it's held, and done in the order it was pressed. Only run.tsx uses it.
export interface Early { /** Pressed too soon. */ wait: (path: string, id: string, value?: string) => void; /** What's on a page now: done, once everything pressed on it is there to press. */ here: (path: string, has: (id: string) => boolean) => void; /** They've left it, or it's not coming. */ drop: (path?: string) => void }
/** `after`: how long the first of them waits at most. Then whatever can be done is. `stays`: what's no press but how things stand there, as which of Fitness's or Library's pages is open. The app says it once, however slow this one is to get to it, so it's the last
 *  that was said that counts, and it waits for as long as they're there. */
export function earlyOf(press: (path: string, id: string, value?: string) => void, after = 5000, stays: (id: string) => boolean = () => false): Early {
  interface One { id: string; value: string | undefined } let held: { path: string; all: One[]; till?: ReturnType<typeof setTimeout> } | undefined;
  const drop = (path?: string) => { if (!held || path !== undefined && held.path !== path) return; clearTimeout(held.till); held = undefined; }, go = () => { const x = held; drop(); for (const one of x?.all ?? []) press(x!.path, one.id, one.value); };
  const late = () => { const x = held!, still = x.all.filter((one) => stays(one.id)); held = still.length ? { path: x.path, all: still } : undefined; for (const one of x.all) if (!stays(one.id)) press(x.path, one.id, one.value); };
  return {
    drop, wait: (path, id, value) => { if (held?.path !== path) { drop(); held = { path, all: [] }; } const x = held!; if (stays(id)) x.all = x.all.filter((one) => one.id !== id); else x.till ??= setTimeout(late, after); x.all.push({ id, value }); },
    here: (path, has) => { if (held?.path === path && held.all.every((x) => has(x.id))) go(); },
  };
}
