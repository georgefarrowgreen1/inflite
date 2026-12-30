// A pretend file in place of one of the app's own: whatever else the real one gives, the pretend one gives too, as something that does nothing. So a page that
// starts to use one more thing from it doesn't stop the tests of another from being put together at all.
import { readFileSync } from 'node:fs'; import { buildSync } from 'esbuild';

/** Every name a file gives by itself (not what it passes on from elsewhere with `*`), as the builder reads it. */
const given = (contents: string, loader: 'ts' | 'tsx'): string[] => Object.values(buildSync({ stdin: { contents, loader }, bundle: false, write: false, metafile: true, format: 'esm', jsx: 'automatic', logLevel: 'silent' }).metafile.outputs).flatMap((o) => o.exports);
/** `contents`, with what the file at `real` gives and it doesn't. */
export function filled(real: string, contents: string): string {
  const loader = real.endsWith('x') ? 'tsx' : 'ts', has = given(contents, loader), more = given(readFileSync(real, 'utf8'), loader).filter((n) => !has.includes(n) && n !== 'default');
  return more.length ? `${contents}\n${more.map((n) => `export const ${n} = () => null;`).join(' ')}` : contents;
}
