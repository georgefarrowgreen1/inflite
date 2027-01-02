// Notifications, for the app to draw: whether they come to this iPhone and when, what they're for, what didn't come, and the other devices. Pure.
import { KINDS, deviceCalled, deviceSaid, groupsOf, hasTwin, hoursOf, onSince, testSaid, wentSaid, type Missed, type Mutable, type NoticeDevice, type Went } from '../parts/notified.ts';
import { ago } from '../parts/words.ts';
import { fact, goes, list, picks, quietly, set, settled, turn, type Over, type Page, type TuneRow } from './settled-bits.ts';

export const OUTS = [{ value: 'all', label: 'Hold everything' }, { value: 'apps', label: 'All but messages' }, { value: 'none', label: 'Hold nothing' }] as const;
/** What each is for, in as few words as it can be. */
const SHORT: Partial<Record<Mutable, [title: string, detail?: string]>> = { mail: ['Mail', 'What’s worth it, and any that couldn’t be sent'], weather: ['Weather', 'Rain on its way, and warnings'], money: ['Money', 'Prices you asked about, and each evening if you want it'], fitness: ['Fitness', 'When a session moves'], space: ['Things you share', 'Votes, new spaces, and people joining'] };
const time = (t: string) => t.replace(/^0/, '');
/** `state`: null until this iPhone's said. */
export interface NoticesIn extends Over {
  state: string | null; /** why they don't come here */ why: string; /** it's being turned on or off */ turning: '' | 'on' | 'off'; canSettings: boolean;
  quiet: string | null | undefined; morning: string | null; /** the older InFlite sends one too */ older: boolean; ride: string; off_: readonly string[]; mails: boolean; guest: boolean; /** chats are here, so a message can be told of */ chats: boolean; where: string;
  amounts: { on: boolean; says: string; ready: boolean } | null; devices: NoticeDevice[] | null; /** they couldn't be had */ lost?: string | undefined; missed: Missed[]; whole: readonly string[]; went: { id: string; went: Went }[] | null; came: boolean; busy: string; now: number; zone: string; today: string;
}
export function noticesPaper(o: NoticesIn): Page {
  const c = { now: o.now, zone: o.zone, today: o.today }, hours = hoursOf(o.quiet), can = o.state === 'on' || o.state === 'off' || o.state === 'lost', on = o.turning ? o.turning === 'on' : o.state === 'on', told = (k: string) => !o.off_.includes(k);
  const here: TuneRow = can ? turn('here', 'On this iPhone', on, { ...(o.state === 'lost' ? { detail: 'They stopped by themselves. Turn them on again.' } : {}) }) : { ...fact('here', 'On this iPhone', o.state ? o.why : 'Looking at this iPhone'), ...(o.canSettings && o.state === 'refused' ? { act: { id: 'phone', label: 'Settings' } } : {}) };
  const kinds: TuneRow[] = [...(o.chats ? [turn('kind:chat', 'Messages', told('chat'), { off: o.off })] : []),
    ...KINDS.filter(({ kind }) => kind === 'mail' ? o.mails : !o.guest || kind !== 'fitness').flatMap(({ kind }) => { const [title, detail] = SHORT[kind]!; return [turn(`kind:${kind}`, title, told(kind), { detail, off: o.off }), ...(kind === 'weather' && told(kind) ? [goes('where', 'Rain and warnings', { detail: o.where, press: 'where' })] : []), ...(kind === 'money' && told(kind) && o.amounts ? [o.amounts.ready ? turn('amounts', 'Amounts in notifications', o.amounts.on, { detail: o.amounts.says, off: o.off }) : fact('amounts', 'Amounts in notifications', o.amounts.says)] : [])]; })];
  const some = o.devices?.some((d) => d.state !== 'lost');
  const rows = (o.devices ?? []).map((d): TuneRow => { const t = o.went?.find((x) => x.id === d.id), twin = hasTwin(d, o.devices!), name = deviceCalled(d), it = fact(`device:${d.id}`, name, t ? `${d.here ? 'This iPhone. ' : ''}${wentSaid(t.went, !!d.here, o.came)}` : deviceSaid(d, c, twin).replace(/^This device\./, 'This iPhone.')), off = o.off || !!o.busy ? { off: true } : {};
    return d.weather && d.state === 'ok' ? { ...it, act: { id: `also:${d.id}`, label: d.weather === 'left' ? 'Tell it too' : 'Leave it to Weather', ...off } } : !d.here && (twin || d.state !== 'ok') ? { ...it, act: { id: `gone:${d.id}`, label: o.busy === d.id ? 'Removing' : 'Remove', ...off }, ...(twin ? { end: onSince(d, c) } : {}) } : it; });
  return settled('Notifications', o, 'Changing these needs a connection.', [
    ...groupsOf(o.missed).flatMap((g) => { const all = o.whole.includes(g.why), shown = all ? g.all : g.all.slice(0, 5); return [...list(`missed:${g.why}`, shown.map((m) => ({ id: m.id, title: m.title, ...(m.body ? { detail: m.body } : {}), end: ago(m.at, o.now, o.zone), ...(m.url ? { href: m.url } : {}) })), { title: g.title, end: { id: `clear:${g.why}`, label: g.all.length > shown.length ? `Clear all ${g.all.length}` : 'Clear', ...(o.off || o.busy ? { off: true } : {}) } }), ...(shown.length < g.all.length ? [{ id: `more:${g.why}`, k: 'acts' as const, acts: [{ id: `whole:${g.why}`, label: `Show all ${g.all.length}` }] }] : [])]; }),
    ...set('here', [here, goes('quiet', 'Quiet hours', { end: hours.on ? `${time(hours.from)} to ${time(hours.to)}` : 'Off', press: 'quiet' }), goes('morning', 'Morning summary', { end: o.morning ? time(o.morning) : 'Off', press: 'morning', ...(o.older ? { detail: 'The older InFlite sends one too' } : {}) }), picks('ride', 'While you’re out', o.ride, OUTS, { off: o.off })]),
    ...set('kinds', kinds, { title: 'What for', says: `Reminders you set, your morning summary and anything about your account’s safety always come.${hours.on && told('weather') ? ' Amber and red warnings come in quiet hours too.' : ''}` }),
    ...set('devices', rows, { title: 'Your devices', ...(o.went ? { says: testSaid(o.went, o.came) } : {}), ...(some ? { ends: [{ id: 'test', label: o.busy === 'test' ? 'Sending' : 'Send me one now', ...(o.off || o.busy ? { off: true } : {}) }] } : {}) }),
    ...quietly('none', o.devices && !o.devices.length && 'No device gets notifications yet.'), ...quietly('lost', o.lost)]);
}
