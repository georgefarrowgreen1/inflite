// Where Back goes, when the app says which page it's showing for it. The app keeps its own way between pages, where one they come to a second time takes up where
// it was; the browser's history has it twice, with whatever came between just behind. And a page that's been loaded again has nothing behind it at all. Only run.tsx uses it.
export interface Behind {
  /** Each page as it's got to, and how far along the history that is. */ at(path: string, n: number): void;
  /** Whether to go to `to` in place of this page, and not back through the history. */ instead(to: string | undefined, now: { n?: number; from?: string } | null): boolean;
}
export function behindOf(): Behind {
  // (one that made way for another, as a route being planned does for the route once it's kept, isn't to be gone back to)
  const gone = new Set<string>(); let was: { path: string; n: number } | undefined;
  return {
    at(path, n) { if (was && was.n === n && was.path !== path) gone.add(was.path); gone.delete(path); was = { path, n }; },
    // (a step inside a page has a place in the history and no `from`: back is the step before)
    instead: (to, now) => !!to && !gone.has(to) && (!now?.n || now.from !== undefined && now.from.split(/[?#]/)[0] !== to),
  };
}
