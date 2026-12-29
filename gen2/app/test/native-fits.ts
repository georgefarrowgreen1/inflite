// Which of the app's pages a path is (as run.tsx has it, which can't be read here).
import { NATIVE } from '../src/native/paper.ts';
export const fits = (path: string): [string, string | undefined] | null => { const p = path.split('/'); for (const way of NATIVE) { const w = way.split('/'); if (w.length === p.length && w.every((x, i) => x === p[i] || x === ':id')) return [way, p[w.indexOf(':id')]]; } return null; };
