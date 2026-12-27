// What's inside something that was said, as a device opens it.
import type { Body } from '../src/chat/index.ts'; import type { Phone } from './chat-world.ts';
export async function openOf(d: Phone, id: string): Promise<Body> { const s = await d.db.said(id), x = s && (await d.h.shown.words([s])).get(id); if (!x || !('body' in x)) throw new Error(`${id} doesn't open`); return x.body; }
