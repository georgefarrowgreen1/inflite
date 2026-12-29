// What someone keeps at the top of their Library, which is theirs alone: whoever else sees the same thing isn't told, and has their own.
import { say, type MenuItem } from '@inflite/ui';
import { call, failed, online, refresh, useRoute } from '../data.ts';

export async function pin(id: string, on: boolean, name: string): Promise<void> {
  if (!online.peek()) { say(`${on ? 'Keeping something at' : 'Taking something from'} the top needs a connection.`); return; }
  try { await call('items.pin', { params: { id }, body: { on } }); await refresh((n) => n === 'library.get'); say(on ? `${name} is at the top of your Library` : `${name} isn’t kept at the top any more`, () => { void pin(id, !on, name); }); } catch (e) { say(failed(e).message); }
}
/** Whether something's kept at the top, and the line that changes it, for the menu of anything the Library has. `name`: what it's called when that's said. */
export function usePinned(id: string, name = 'It'): { on: boolean; item: MenuItem } {
  // (asked just as the Library itself asks, so that it's one answer)
  const { data } = useRoute('library.get', { query: { kind: 'all', space: undefined } }, { fresh: 60e3 }), on = !!data?.pinned?.some((x) => x.id === id);
  return { on, item: { label: on ? 'Take it from the top' : 'Keep at the top', glyph: on ? 'minus' : 'up', onPick: () => { void pin(id, !on, name); } } };
}
