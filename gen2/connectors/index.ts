// Every connector, in the order the Connections page shows them. Adding one is a file here and a line in this list.
import type { Connector } from '@inflite/contract';
import appleHealth from './apple-health.ts';
import calendarLink from './calendar-link.ts';
import garmin from './garmin.ts';
import gen1Calendar from './gen1-calendar.ts';
import gen1Day from './gen1-day.ts';
import gen1Fitness from './gen1-fitness.ts';
import gen1Markets from './gen1-markets.ts';
import gen1Notes from './gen1-notes.ts';
import gen1People from './gen1-people.ts';
import gen1Reminders from './gen1-reminders.ts';
import gmail from './gmail.ts';
import google from './google.ts';
import googleDrive from './google-drive.ts';
import icloud from './icloud.ts';
import imap from './imap.ts';
import outlook from './outlook.ts';
import strava from './strava.ts';
import wahoo from './wahoo.ts';

export const connectors: Connector[] = [
  gen1Calendar, gen1Reminders, gen1Notes, gen1People, gen1Fitness, gen1Day, gen1Markets,
  google, outlook, icloud, calendarLink,
  strava, garmin, appleHealth, wahoo,
  gmail, imap, googleDrive,
];
export const byId: Record<string, Connector> = Object.fromEntries(connectors.map((c) => [c.id, c]));
