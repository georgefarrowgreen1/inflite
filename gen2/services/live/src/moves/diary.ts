// People, their calendar, notes and reminders. They're here already, through the connectors: what changes is where they live.
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const diary: Mover = { parts: [{ id: 'gen1-people', name: 'People' }, { id: 'gen1-calendar', name: 'Calendar' }, { id: 'gen1-notes', name: 'Notes' }, { id: 'gen1-reminders', name: 'Reminders' }], go: notYet, back: notYet };
