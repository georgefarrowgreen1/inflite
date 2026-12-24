// Files are copied, by core (services/core/src/carry/files.ts). This only asks, and says how it's going.
import { copied } from '../carry.ts';
import type { Mover } from '../moving.ts';
import { bareOf, filesThere } from './look.ts';

export const files: Mover = { ...copied('files', [{ id: 'files', name: 'Files' }, { id: 'folders', name: 'Folders' }, { id: 'versions', name: 'Earlier versions' }], { name: 'files' }), look: filesThere, bare: bareOf('files') };
