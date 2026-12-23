// What's looked at, what each is called, and how it's asked: the one list, and nothing else says it.
import type { AnswerOf, StatusPart } from '@inflite/contract';
import { listed } from './words.ts';

type HealthId = AnswerOf<'health'>['parts'][number]['id'];
/** One of what InFlite relies on, asked as anyone could. `open`: any answer under 500 is up, since 401 is the usual one without a key. Otherwise it has to be a real answer. */
export interface Asking { url: string; open?: true }
/** page: `/`, a page with its script, and `/sw.js`, which has its version. signin: beginning to sign in, and what /v2/health says of it. health: what that says alone. */
export type How = { by: 'page' } | { by: 'signin'; id: HealthId } | { by: 'health'; id: HealthId } | { by: 'asking'; all: readonly Asking[] };
export interface Part { id: StatusPart; name: string; group: 'own' | 'relies'; how: How }

const own = (id: StatusPart, name: string, how: How): Part => ({ id, name, group: 'own', how }), part = (id: StatusPart & HealthId, name: string) => own(id, name, { by: 'health', id });
const up = (...urls: string[]): readonly Asking[] => urls.map((url) => ({ url, open: true })), relies = (id: StatusPart & `x-${string}`, name: string, all: readonly Asking[]): Part => ({ id, name, group: 'relies', how: { by: 'asking', all } });
// (the middle of England, whose weather is nobody's in particular)
const HERE = 'latitude=52.5&longitude=-1.5';

/** In the order they're shown. Their hosts are the ones the connectors and core really use: a test holds them to that. */
export const list: readonly Part[] = [
  own('open', 'Opening InFlite', { by: 'page' }), own('signin', 'Signing in', { by: 'signin', id: 'signin' }), part('day', 'Your day, notes and files'), part('chat', 'Chat'), part('mail', 'Mail'),
  part('live', 'Notifications and connections'), part('routes', 'Planning routes'), part('jobs', 'Overnight work'),
  relies('x-weather', 'Weather forecasts', [{ url: `https://api.open-meteo.com/v1/forecast?${HERE}&hourly=temperature_2m&forecast_days=1` }, { url: 'https://geocoding-api.open-meteo.com/v1/search?name=Leeds&count=1' }]),
  // (nothing of InFlite 2's own asks for prices yet. Whatever first does names its source here, and until then this isn't looked at or shown)
  relies('x-prices', 'Share prices', []),
  relies('x-google', 'Google', up('https://www.googleapis.com/calendar/v3', 'https://gmail.googleapis.com/gmail/v1/users/me/profile')), relies('x-microsoft', 'Microsoft', up('https://graph.microsoft.com/v1.0/me')),
  relies('x-icloud', 'iCloud', up('https://caldav.icloud.com/', 'https://contacts.icloud.com/')), relies('x-strava', 'Strava', up('https://www.strava.com/api/v3/athlete')), relies('x-garmin', 'Garmin', up('https://personal.connectapi.garmin.com/')),
  relies('x-wahoo', 'Wahoo', up('https://api.wahooligan.com/v1/user')), relies('x-push', 'Phone notifications', up('https://web.push.apple.com/', 'https://fcm.googleapis.com/')),
];
/** What there's something to ask of. */
export const shown = list.filter((p) => p.how.by !== 'asking' || p.how.all.length > 0);
export const partOf = (id: StatusPart): Part => list.find((p) => p.id === id)!;
/** What each is called among others or in the middle of a sentence, where its own name isn't one thing's or begins with a capital that's only the start of a line. */
const AMONG: Partial<Record<StatusPart, string>> = { 'open': 'opening InFlite', 'signin': 'signing in', 'day': 'your day', 'live': 'notifications', 'routes': 'planning routes', 'jobs': 'overnight work', 'x-weather': 'weather forecasts', 'x-prices': 'share prices', 'x-push': 'phone notifications' };
/** "your day, Chat and Mail" */
export const among = (parts: readonly StatusPart[]) => listed(parts.map((p) => AMONG[p] ?? partOf(p).name));
/** What planned work says it's of, on the page and before it's planned. */
export const touches = (parts: readonly StatusPart[]) => parts.length ? `It touches ${among(parts)}.` : 'It touches all of InFlite.';
/** Said of a part only because InFlite itself won't open. */
export const SHUT = 'InFlite doesn’t open';
