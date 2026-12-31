// A pretend iPhone app, put in the page before it starts: it hears what the page says to it, and says what a finger does there.
import type { Paper } from '../../app/src/native/paper.ts';

interface Says { do: string; path?: string; paper?: Paper }
export interface Pretend { papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var pretend: Pretend }
/** (which app it is: 3, unless `pretend.native` is put in this tab's own storage first, and one that keeps pages where `pretend.keeps` is. The pass it's given is kept there too, as a phone keeps it, so the page asks for one and no more) */
export const standIn = () => {
  const hello = { v: 1, app: { version: '3.66.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: Number(sessionStorage.getItem('pretend.native') ?? 3), keeps: !!sessionStorage.getItem('pretend.keeps') }, native: 'on', pass: JSON.parse(sessionStorage.getItem('pretend.pass') ?? 'null') as unknown, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const it: Pretend = globalThis.pretend = { papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.at') it.path = m.path!; if (m.do === 'native.paper') it.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') it.papers[m.path!] = null; if (m.do === 'token.set') { hello.pass = { account: m.account, id: m.id, expires: m.expires }; sessionStorage.setItem('pretend.pass', JSON.stringify(hello.pass)); }
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] }
      // (a strap that's theirs, joined by itself, and somebody else's pedals: `sessionStorage` 'pretend.away' is the strap out of hearing)
      : m.do === 'ride.sensors' ? { bluetooth: 'on', looking: true, sensors: [{ id: 's1', name: 'Chest strap', gives: ['hr'], mine: true, ...(sessionStorage.getItem('pretend.away') ? { state: 'away' } : { state: 'on', now: { hr: 121 } }) }, { id: 's2', name: 'Pedals', gives: ['pwr'], state: 'found' }] } : null;
  } } } } });
};
