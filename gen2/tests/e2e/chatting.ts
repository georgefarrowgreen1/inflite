// Conversations for a test or a photograph: people in a scene who chat, made as they'd make them, through the first
// generation's own client in their browsers. It needs a stack with a running first generation beside it, and the app built
// from tests/e2e/chat-hands.ts.
import type { Page } from 'playwright'; import type {} from './chat-hands.ts';

const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); };
/** Their chats, once they're there. */
export const ready = (p: Page) => until('chats are ready', () => p.evaluate(() => 'chats' in globalThis && chats.standing.value === 'ready' && !!chats.mine.value));
export const sync = (p: Page) => p.evaluate(() => chats.ask('sync', {}));
/** Two people who can chat. Gives each one's name for the other's chat. */
export async function meet(a: { page: Page }, b: { page: Page; account: string }): Promise<{ to: string; back: string }> {
  await ready(a.page); await ready(b.page); await a.page.evaluate((x) => chats.befriendAccount(x), b.account);
  const back = await until('the request arrives', async () => { await sync(b.page); return b.page.evaluate(() => chats.requests.value.find((r) => r.dir === 'in')?.id); });
  await b.page.evaluate((id) => chats.answer(id, true), back); const to = await b.page.evaluate(() => chats.mine.value!.id); await until('they’re friends', async () => { await sync(a.page); return a.page.evaluate((id) => chats.friends.value.some((f) => f.id === id), to); }); await sync(b.page); return { to, back };
}
export const tell = (p: Page, to: string, text: string, o: Record<string, unknown> = {}) => p.evaluate(([id, t, more]) => chats.ask<{ id: string }>('sendText', id, t, { way: 'instant', ...more }), [to, text, o] as const);
/** Somewhere to fly from, and to: both of them have to be somewhere before a pigeon goes. */
export const live = (p: Page, place: string, lat: number, lon: number) => p.evaluate(([place, lat, lon]) => chats.ask('meta', 'me', { method: 'PATCH', place, lat, lon, pigeons: true }), [place, lat, lon] as const);
export { until };
