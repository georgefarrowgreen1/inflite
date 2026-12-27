// Astra's own files: the engine, what it draws with, and its pictures. tools/astra.mjs makes them and tools/build.mjs puts
// their addresses here. They're large, so a device only gets them once it opens Astra.
export interface AstraFiles { /** the engine, to import() */ entry: string; scene: string; reader: string; /** the second screen's, on its own */ phone: string; css: string; /** the pictures its home shows: the coast road, and the mountain pass */ coast: string; pass: string; /** every one of them */ all: string[] }
declare const ASTRA_FILES: /** as JSON */ string | null | undefined;
/** Null in a build that has none. */
export const files: AstraFiles | null = typeof ASTRA_FILES === 'string' ? JSON.parse(ASTRA_FILES) as AstraFiles : null;
/** Has this device keep them all, so that Astra opens with no connection after this, and never as a mix of two versions (public/sw.js). Asked when a ride's opened. */
export function keepFiles(of = files): void { if (of) navigator.serviceWorker?.controller?.postMessage({ t: 'astra', files: of.all }); }
