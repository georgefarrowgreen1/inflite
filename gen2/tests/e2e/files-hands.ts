// The app, with the files it keeps and sends within a test's reach as well: files.kept and files.up. It never ships.
import './hands.ts'; import * as kept from '../../app/src/parts/kept-files.ts'; import * as up from '../../app/src/parts/uploads.ts';
const reach = { kept, up }; export type Files = typeof reach;
declare global { var files: Files }
globalThis.files = reach;
