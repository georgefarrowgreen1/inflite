// Chats, brought across by chat itself (services/chat/src/move) a little at a time, for as long as someone still talks in the
// older one. They can't move for one person, so what's switched is everyone's, by the owner. Live asks chat these three
// things and no others, and what it gets back is counts and states, never something locked.
import { notYet } from '@inflite/server';
import type { Env } from '../types.ts';
import type { Mover } from '../moving.ts';

export const ASKS = ['chat.moving', 'chat.bring', 'chat.home'] as const;
export const chatOf = (env: Env) => env.CHAT;
export const chat: Mover = { parts: [{ id: 'chats', name: 'Chats' }], go: notYet, back: notYet };
