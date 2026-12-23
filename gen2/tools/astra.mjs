// Astra's own bundle, made by tools/build.mjs before the app's, so that the app can be told where it is. Its files go in assets/astra/
// under `out`, named after what's in them. They're never in the list every device keeps (app/public/sw.js): one gets them by opening Astra.
//   Gives { entry, scene, reader, phone, css, coast, pass, all }, each an address, and `all` every one of them (app/src/screens/astra/files.ts);
//   or null, as now, while there's nothing in packages/astra to make it from.
export async function astra(/** @type {{ out: string, quick?: boolean, say?: (line: string) => void }} */ _o) { return null; }
