// Where a door leads. Each old address is given as inflite.ai had it, chat.inflite.ai/#open=x as inflite.ai/chats/#open=x, and not as what it is
// now: three of the doors open before inflite.ai is InFlite 2's, and it can be given back. The first InFlite knows its own address, and InFlite 2
// has a table of them (packages/contract/src/old.ts), so this one is right on both sides of that day. What's after the # is added in the browser, which is the only one that's told it.
import { oldPlace, type OldApp } from '@inflite/contract/old.ts';

/** Each app's folder at inflite.ai. (Astra had none there: it's InFlite 2's own, and its address moves last.) */
const FOLDER: Record<OldApp, string> = { today: '/', chat: '/chats/', weather: '/weather/', money: '/markets/', fitness: '/fitness/', mail: '/mail/', astra: '/astra' };
/** `path` and `search` as they were asked for at that app's own address. */
export function place(app: OldApp, path: string, search = ''): string {
  // (two slashes at the front would be another site)
  const at = path.replace(/^\/+/, '/');
  return (app === 'today' || at !== '/' && oldPlace('today', at, '') ? at : app === 'chat' && /^\/in\/?$/.test(at) ? '/chats/in/' : FOLDER[app]) + search;
}
