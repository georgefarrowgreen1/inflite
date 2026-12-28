// Clocks and days for reading other people's calendars. A "wall" is a clock's reading written as if it were UTC, in ms,
// so arithmetic on it is arithmetic on the calendar.
export const HOUR = 36e5, DAY = 864e5;
const clocks = new Map<string, Intl.DateTimeFormat | null>();
function clock(zone: string) {
  let f = clocks.get(zone);
  if (f === undefined) { if (clocks.size > 100) clocks.clear(); try { f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { f = null; } clocks.set(zone, f); }
  return f;
}
export const isZone = (z: string) => clock(z) !== null;
export function offsetAt(zone: string, at: number): number {
  const f = clock(zone); if (!f) throw new RangeError('unknown zone');
  const t = Math.floor(at / 1000) * 1000, p: Record<string, number> = {}; for (const x of f.formatToParts(t)) p[x.type] = Number(x.value);
  return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - t;
}
/** The instant when clocks read this. Read twice, the first time; skipped, as long after as was skipped (RFC 5545). */
export function instantBy(offset: (at: number) => number, wall: number): number {
  const before = offset(wall - DAY), after = offset(wall + DAY), a = wall - before, b = wall - after;
  return before === after || offset(a) === before || offset(b) !== after ? a : b;
}
export const instantAt = (zone: string, wall: number) => instantBy((at) => offsetAt(zone, at), wall);
export const wallAt = (zone: string, at: number) => at + offsetAt(zone, at);
export const iso = (at: number) => new Date(at).toISOString();
export const dayOf = (wall: number) => new Date(wall).toISOString().slice(0, 10);
export const wallOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const dayIn = (zone: string, at: number) => dayOf(wallAt(zone, at));
export const addDays = (day: string, n: number) => dayOf(wallOf(day) + n * DAY);
export const startOf = (zone: string, day: string) => instantAt(zone, wallOf(day));
export const isDay = (s: unknown): s is string => { if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return false; const t = wallOf(s); return !Number.isNaN(t) && dayOf(t) === s; };
/** Monday is 1, Sunday is 7. */
export const weekday = (wall: number) => (new Date(wall).getUTCDay() + 6) % 7 + 1;

/** The zone names Windows and Outlook use. */
const WINDOWS: Record<string, string> = Object.fromEntries(`GMT Standard Time=Europe/London|Greenwich Standard Time=Atlantic/Reykjavik|W. Europe Standard Time=Europe/Berlin|Romance Standard Time=Europe/Paris|Central Europe Standard Time=Europe/Budapest|Central European Standard Time=Europe/Warsaw|E. Europe Standard Time=Europe/Chisinau|FLE Standard Time=Europe/Kiev|GTB Standard Time=Europe/Bucharest|Turkey Standard Time=Europe/Istanbul|Russian Standard Time=Europe/Moscow|Israel Standard Time=Asia/Jerusalem|Egypt Standard Time=Africa/Cairo|South Africa Standard Time=Africa/Johannesburg|W. Central Africa Standard Time=Africa/Lagos|E. Africa Standard Time=Africa/Nairobi|Morocco Standard Time=Africa/Casablanca|Arab Standard Time=Asia/Riyadh|Arabian Standard Time=Asia/Dubai|Iran Standard Time=Asia/Tehran|Pakistan Standard Time=Asia/Karachi|India Standard Time=Asia/Kolkata|Sri Lanka Standard Time=Asia/Colombo|Nepal Standard Time=Asia/Kathmandu|Bangladesh Standard Time=Asia/Dhaka|SE Asia Standard Time=Asia/Bangkok|China Standard Time=Asia/Shanghai|Singapore Standard Time=Asia/Singapore|Taipei Standard Time=Asia/Taipei|W. Australia Standard Time=Australia/Perth|Tokyo Standard Time=Asia/Tokyo|Korea Standard Time=Asia/Seoul|Cen. Australia Standard Time=Australia/Adelaide|AUS Central Standard Time=Australia/Darwin|E. Australia Standard Time=Australia/Brisbane|AUS Eastern Standard Time=Australia/Sydney|Tasmania Standard Time=Australia/Hobart|New Zealand Standard Time=Pacific/Auckland|Hawaiian Standard Time=Pacific/Honolulu|Alaskan Standard Time=America/Anchorage|Pacific Standard Time=America/Los_Angeles|US Mountain Standard Time=America/Phoenix|Mountain Standard Time=America/Denver|Central Standard Time=America/Chicago|Canada Central Standard Time=America/Regina|Central Standard Time (Mexico)=America/Mexico_City|Eastern Standard Time=America/New_York|US Eastern Standard Time=America/Indianapolis|Atlantic Standard Time=America/Halifax|Newfoundland Standard Time=America/St_Johns|SA Pacific Standard Time=America/Bogota|SA Western Standard Time=America/La_Paz|E. South America Standard Time=America/Sao_Paulo|Argentina Standard Time=America/Buenos_Aires|Pacific SA Standard Time=America/Santiago|Azores Standard Time=Atlantic/Azores|tzone://Microsoft/Utc=UTC|Coordinated Universal Time=UTC`.split('|').map((x) => x.split('=') as [string, string]));
/** A zone this machine knows, from however a calendar names it, or null. */
export function zoneNamed(name: string | undefined): string | null {
  if (!name || name.length > 100) return null;
  if (Object.hasOwn(WINDOWS, name)) return WINDOWS[name]!;
  if (/^[A-Za-z]/.test(name) && isZone(name)) return name;
  // ("/freeassociation.sourceforge.net/Europe/London", "/mozilla.org/20050126_1/Europe/London")
  const tail = /([A-Za-z_]+\/[A-Za-z_+-]+(?:\/[A-Za-z_]+)?)$/.exec(name)?.[1];
  return tail && isZone(tail) ? tail : null;
}
