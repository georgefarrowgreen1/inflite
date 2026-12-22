// Files are copied, by core (services/core/src/carry/files.ts). This only asks, and says how it's going.
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const files: Mover = { parts: [{ id: 'files', name: 'Files' }, { id: 'folders', name: 'Folders' }, { id: 'versions', name: 'Earlier versions' }], go: notYet, back: notYet };
