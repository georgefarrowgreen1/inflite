// The first generation's addresses, and where each one's screen is now: a link in an old email or message, an icon on a
// phone, and a notification that arrives after the change. Only a table, so the app fetches it for an address that needs it.
//
//   oldPlace('today', '/calendar/', '#day=2026-12-26')    { to: '/day/2026-12-26' }
//   oldPlace('mail', '/', '#thread=abc')                  { to: '/mail/g1_abc' }   at that app's own address
//   oldPlace('today', '/notes/', '#item=n1')              { find: { part: 'notes', ref: 'n1' }, else: '/library?kind=note' }
/** What can be looked up by the name the first generation had for it (`left.find`). */
export const FINDS = ['notes', 'calendar', 'people', 'reminders', 'files', 'folders', 'activities'] as const;
export type OldPart = (typeof FINDS)[number];
/** The app an address was for: inflite.ai itself is `today`. */
export type OldApp = 'today' | 'chat' | 'weather' | 'money' | 'fitness' | 'mail' | 'astra';
/** `to`: it's here. `find`: ask which one it is now, and `else` is where to go if nobody knows. `left`: it stayed behind, and `/stayed/…` says so. `away`: still the first generation's own to answer. */
export type Old = { to: string } | { find: { part: OldPart; ref: string }; else: string } | { left: 'pigeons' | 'hive' | 'desktop' } | { away: string };

type Ask = { /** what came after the hash's name, when it's fit to use */ v: string; /** the hash's name */ name: string; q: URLSearchParams };
type To = string | ((a: Ask) => Old | string);
interface Room { first: string; on: Record<string, To> }
const day = (v: string) => { const d = /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(`${v}T00:00:00Z`) : null; return !!d && !Number.isNaN(+d) && d.toISOString().startsWith(v); };
const dated = (at: string, or: string): To => ({ v }) => day(v) ? at + v : or, find = (part: OldPart, or: string): To => ({ v }) => v ? { find: { part, ref: v }, else: or } : or;
/** Weather opened for somewhere: the same somewhere, on whichever of its screens. (`label` is ours, on an address that had a # put after it) */
const spot = (at: string, { q }: Ask) => { const lat = q.get('lat'), lon = q.get('lon'), name = [...(q.get('name') || q.get('label') || '').trim()].slice(0, 100).join(''); return lat && lon && Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180 ? `${at}?lat=${+lat}&lon=${+lon}${name ? `&label=${encodeURIComponent(name)}` : ''}` : at; };
/** The first generation still answers these: a password of its own, and its own invitations. */
const theirs: To = ({ name, v }) => ({ away: `/auth/${/^[\w-]{40,50}$/.test(v) ? `#${name}=${v}` : ''}` }), secret = { reset: theirs, verify: theirs, invite: theirs };
/** Its settings were one page, with a part for each app and more after a dash; each is with what it's about now. */
const SETTINGS: Record<string, string> = { weather: '/settings/look', fitness: '/settings/fitness', chats: '/settings/chats', mail: '/settings/mail', files: '/settings/storage', 'account-security': '/settings/access', 'account-data': '/settings/export', 'account-profile': '/settings/you', 'account-units': '/settings/look', 'account-appearance': '/settings/look', 'account-notify-inflight': '/settings/notifications', notifications: '/settings/notifications', notify: '/settings/notifications', appearance: '/settings/look', about: '/about', 'about-contact': '/contact', 'about-privacy': '/privacy', 'about-storage': '/privacy', 'about-terms': '/terms' };
const settings = ({ v }: Ask) => { const app = v.split('-')[0]!; return Object.hasOwn(SETTINGS, v) ? SETTINGS[v]! : Object.hasOwn(SETTINGS, app) ? SETTINGS[app]! : '/settings'; };

/** Its notice of a reminder opened that one, in the same place its settings were. */
const you: To = (a) => { const ref = /^action-([\w-]{32})$/.exec(a.v)?.[1]; return ref ? { find: { part: 'reminders', ref }, else: '/day' } : settings(a); };

const pigeons: To = () => ({ left: 'pigeons' }), hive: To = () => ({ left: 'hive' }), activities = '/fitness/activities';
const today: Room = { first: '/', on: { settings, you, files: find('folders', '/library?kind=file') } };
const chats: Room = { first: '/people', on: { ...secret, open: ({ v }) => /^[\w-]{1,64}$/.test(v) ? `/people/chat/${v}` : '/people', requests: '/people', friends: '/people', add: '/people', settings: '/settings/chats', account: '/settings', flightlog: pigeons } };
const weather: Room = { first: '/weather', on: { day: (a) => spot(day(a.v) ? `/weather/day/${a.v}` : '/weather', a), radar: (a) => spot('/weather/map', a), settings: SETTINGS.weather! } };
const money: Room = { first: '/money', on: { holdings: '/money/held', s: ({ v }) => v ? `/money/company?symbol=${encodeURIComponent(v)}` : '/money', income: '/money/income', isa: '/money/isa' } };
const fitness: Room = { first: '/fitness', on: { act: find('activities', activities), activities, routes: '/fitness/routes', plan: '/fitness/plan', training: '/fitness/plan', progress: '/fitness/progress', lab: '/fitness/progress', feed: '/fitness/friends', you: '/fitness/you', today: '/fitness', day: dated('/fitness/plan?from=', '/fitness/plan'), companion: '/astra', social: '/fitness/friends', strava: '/settings/connections', settings: SETTINGS.fitness! } };
const mail: Room = { first: '/mail', on: { thread: ({ v }) => /^[\w-]{1,64}$/.test(v) ? `/mail/g1_${v}` : '/mail', later: '/mail/box/later', done: '/mail/box/archive', sent: '/mail/box/sent', trash: '/bin?kind=mail', drafts: '/mail/box/drafts', settings: SETTINGS.mail! } };
const ask: Room = { first: '/ask', on: { conversations: ({ v }) => v ? { left: 'hive' } : '/ask', routine: hive, 'ride-watch': '/fitness/plan' } };
const only = (first: string): Room => ({ first, on: {} });
/** An app's folder at inflite.ai. (pigeon: Chat's first one, which every notification of its own still names) */
const ROOMS: Record<string, Room> = {
  '': today, today, os: today, roof: today, chats, pigeon: chats, weather, markets: money, fitness, mail, hive: ask, atlas: ask, storage: only('/settings/storage'),
  calendar: { first: '/day', on: { week: '/week', agenda: '/month', day: dated('/day/', '/day'), date: dated('/day/', '/day'), item: find('calendar', '/day'), new: '/new' } },
  notes: { first: '/library?kind=note', on: { item: find('notes', '/library?kind=note'), new: '/new/note' } }, people: { first: '/people', on: { item: find('people', '/people') } },
};
const HOME: Record<OldApp, Room> = { today, chat: chats, weather, money, fitness, mail, astra: only('/astra') };
/** What's under a folder that was the first generation's too. Anything else under one is an address of ours. */
const UNDER = /^(roof|os|hive|atlas|today)\/|^chats\/in$|^mail\/standalone$|^settings\/account$/, LONGEST = 200;

/** The hash's first name, and what it's set to. Only what's short and plain is used at all; the rest is as if it weren't there. */
function read(hash: string): { name: string; v: string } {
  const [name = '', v = ''] = [...new URLSearchParams(hash.replace(/^#/, ''))][0] ?? []; return { name: name.startsWith('routine-') ? 'routine' : name, v: v.length > LONGEST || /[\p{Cc}\uFFFD]/u.test(v) ? '' : v };
}
/** Where an address of the first generation's is now, or null when it isn't one. `app`: which app the address was for. */
export function oldPlace(app: OldApp, path: string, hash: string, search = ''): Old | null { return placed(app, path, hash, search, true); }
function placed(app: OldApp, path: string, hash: string, search: string, again: boolean): Old | null {
  const at = path.replace(/^\/+|\/+$/g, ''), [folder = ''] = at.split('/'), { name, v } = read(hash); if (/\.\w{1,12}$/.test(at)) return null;
  if (folder === 'tracker') return { left: 'pigeons' }; if (at === 'settings/account') return { to: '/settings' };
  const known = Object.hasOwn(ROOMS, folder) && (at === folder || UNDER.test(at)), room = at && known ? ROOMS[folder]! : app !== 'today' ? HOME[app] : known ? today : null; if (!room) return null;
  // (from any of them: its way to sign in, to switch notices on, and to open another app's page inside the first)
  if (/^signin(-|$)/.test(name)) return { to: '/signin' }; if (name === 'notify') return { to: '/settings/notifications' };
  if (name === 'go') { const u = again && /^\/(?![/\\])/.test(v) && !/[\t\r\n\\]/.test(v) ? new URL(v, 'https://in.app') : null; return (u && placed('today', u.pathname, u.hash, u.search, false)) || { to: room.first }; }
  const a: Ask = { v, name, q: new URLSearchParams(search) }, on = Object.hasOwn(room.on, name) ? room.on[name]! : room === weather ? (x: Ask) => spot(room.first, x) : room.first, to = typeof on === 'string' ? on : on(a);
  return typeof to === 'string' ? { to } : to;
}
