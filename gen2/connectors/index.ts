// Every connector, in the order the Connections page shows them. Adding one is a file here and a line in this list.
import { Refused, TryLater, type Api, type Connector } from '@inflite/contract';
import appleHealth from './apple-health.ts';
import calendarLink, { linkId } from './calendar-link.ts';
import garmin from './garmin.ts';
import gen1Calendar, { imported } from './gen1-calendar.ts';
import gen1Day from './gen1-day.ts';
import gen1Fitness from './gen1-fitness.ts';
import gen1Markets from './gen1-markets.ts';
import gen1Notes from './gen1-notes.ts';
import gen1People from './gen1-people.ts';
import gen1Reminders, { few as fewReminders, hush, speak, there as reminders, toHush, toWake, type Bell } from './gen1-reminders.ts';
import gmail from './gmail.ts';
import google from './google.ts';
import googleDrive from './google-drive.ts';
import icloud from './icloud.ts';
import imap from './imap.ts';
import outlook from './outlook.ts';
import strava from './strava.ts';
import wahoo from './wahoo.ts';
import { list, there, type There } from './lib/gen1.ts';

export const connectors: Connector[] = [
  gen1Calendar, gen1Reminders, gen1Notes, gen1People, gen1Fitness, gen1Day, gen1Markets,
  google, outlook, icloud, calendarLink,
  strava, garmin, appleHealth, wahoo,
  gmail, imap, googleDrive,
];
export const byId: Record<string, Connector> = Object.fromEntries(connectors.map((c) => [c.id, c]));

const kindOf = (part: string) => { const kind = ({ 'gen1-calendar': 'calendar', 'gen1-notes': 'notes', 'gen1-people': 'people' } as const)[part]; if (!kind) throw new Refused('not_found'); return kind; };
/** What moving someone here from the first generation needs that no connector does by itself. `there` is asked by a connector's id, and reminders' answer has `bells`. */
export const older = {
  async there(api: Api, part: string): Promise<There & { bells?: Bell[] }> {
    if (part === 'gen1-reminders') return reminders(api);
    return there(api, kindOf(part));
  },
  async few(api: Api, part: string): Promise<number | null> {
    if (part === 'gen1-reminders') return fewReminders(api); const kind = kindOf(part), b = await list(api, { kind, limit: 100 }); if (!Array.isArray(b.records)) throw new TryLater(300, 'the first generation’s list wasn’t one'); return b.cursor ? null : b.records.length;
  },
  hush, speak, toHush, toWake, imported, linkId,
};
/** What's in a file someone chose to bring in: no connection, so it isn't in the list. */
export { readFile, type InFile } from './file.ts';
export type { Bell, There };
export type { Told } from './gen1-reminders.ts';
