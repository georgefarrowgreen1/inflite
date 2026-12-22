// The worker that reads training files, so that a long one never stops the page. tools/build.mjs makes it a file of its own, and
// INFLITE_FIT_WORK is its address: new Worker(INFLITE_FIT_WORK, { type: 'module' }). It can't read anything yet, and says so.
interface Work { addEventListener(t: 'message', f: (e: MessageEvent<{ id: number }>) => void): void; postMessage(m: unknown): void }
const here = self as unknown as Work;
here.addEventListener('message', (e) => here.postMessage({ id: e.data?.id, error: 'cannot' }));
export {};
