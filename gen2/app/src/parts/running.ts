// How InFlite is running, in words, for whoever runs it: what needs them, how each part is, and what people have reported. Pure.
// The page is screens/settings/running.tsx.
import type { AnswerOf } from '@inflite/contract';
import type { GlyphName } from '@inflite/ui';
import { whenSaid } from './said.ts';
import { ago, cap, count, MIN } from './words.ts';

export type Look = AnswerOf<'owner.look'>;
type Trouble = Look['troubles'][number]; type Job = Look['jobs'][number];
/** Now, and the clocks it's said by. */
export interface Clock { now: number; zone: string }

/* ---- each part ---- */
/** What each part is called to whoever uses it, and what they're without while it's down. */
const PARTS: Record<string, { name: string; glyph: GlyphName; many?: true; without: string }> = {
  web: { name: 'The app', glyph: 'bird', without: 'InFlite may not open.' }, identity: { name: 'Accounts', glyph: 'people', many: true, without: 'Nobody can sign in.' }, core: { name: 'Today and Library', glyph: 'library', many: true, without: 'Days, notes and files can’t be opened.' },
  mail: { name: 'Mail', glyph: 'mail', without: 'Mail can’t be read or sent.' }, live: { name: 'Notifications and connections', glyph: 'bell', many: true, without: 'Nothing’s being sent to devices, or read from what’s connected.' }, routes: { name: 'The route planner', glyph: 'route', without: 'Rides can’t be planned.' }, chat: { name: 'Chats', glyph: 'chat', many: true, without: 'Messages can’t be sent, or new ones read.' },
};
const partOf = (service: string) => Object.hasOwn(PARTS, service) ? PARTS[service]! : { name: cap(service), glyph: 'status' as const, many: undefined, without: 'What it does will have to wait.' };
/* (the front door's own words for one that doesn't answer, one that can't say, and one with a job that isn't right: services/web/src/checkup.ts) */
const SILENT = 'It isn’t answering.', MUTE = 'It can’t say how it is.', SOMETHING = 'Something in it needs looking at.', SLOW = 2000;
/** `needs`: it's working, and something about it needs whoever runs it. */
export type Stands = 'fine' | 'slow' | 'down' | 'unknown' | 'needs';
export interface Standing { name: string; state: Stands; detail?: string; /** in a word: how long it took, when that's too long, or what a check came to */ word?: string }
/** What keeps count of everything that goes wrong can't be asked, so what it had to say isn't known. */
const blind = (l: Look) => l.parts.some((p) => p.service === 'live' && !p.ok && (p.say === SILENT || p.say === MUTE));
/** The job that's all that's wrong with a part, which says it better. */
const jobOf = (l: Look, say?: string) => l.jobs.some((j) => !j.ok && (j.say ?? SOMETHING) === say);
export const partsOf = (l: Look): Standing[] => l.parts.map(({ service, ok, ms, say }): Standing => {
  const { name } = partOf(service); if (ok) return ms < SLOW ? { name, state: 'fine' } : { name, state: 'slow', word: `${(ms / 1000).toFixed(1)} s` };
  return say === MUTE ? { name, state: 'unknown' } : { name, state: jobOf(l, say) ? 'needs' : 'down', ...(say && say !== SILENT ? { detail: say } : {}) };
});

/* ---- what needs them ---- */
const unstopped = (s: string) => s.replace(/\.$/, ''), stopped = (s: string) => /[.!?…]$/.test(s) ? s : `${s}.`;
/** "09:12", "yesterday at 09:12", "20 December at 09:12" */
const since = (at: string, t: Clock) => whenSaid(at, t.zone, t.now).replace(/^(at|on) /, ''), when = (at: string, t: Clock) => whenSaid(at, t.zone, t.now);
const many = (n: number) => n === 1 ? 'Once' : n === 2 ? 'Twice' : count(n, 'time');
const often = (x: Trouble, t: Clock) => x.times === 1 ? `Once, ${when(x.last, t)}.` : `${many(x.times)} since ${since(x.first, t)}.`;
/** When it last ran, for one that isn't running all the time. */
const ranAt = (j: Job, t: Clock) => t.now - Date.parse(j.at) > 5 * MIN && when(j.at, t);
const ranSaid = (j: Job, t: Clock) => { const ran = ranAt(j, t); return `${ran ? `Last ran ${ran}. ` : ''}${j.say ?? 'It didn’t finish.'}`; };
/** Troubles that come of a job being given up on. Each such job is in `gave`, which is what there is to do about it, so these aren't counted besides. */
export const BY_JOB: ReadonlySet<string> = new Set(['found', 'send', 'hooks', 'deliver', 'tell', 'unknown'].map((k) => `live.${k}`));

export interface Need { key: string; glyph: GlyphName; title: string; detail: string; facts: [name: string, answer: string][]; /** what to do, when it isn't one of the two below */ todo?: string; /** what was given up on, newest first: it can be tried again, or let go */ jobs?: string[]; /** this many older accounts weren't there: they say whether they've gone */ older?: number }
const WATCHED = 'InFlite looks at itself every ten minutes, and tells you when this has stopped. If it goes on, copy this for whoever mends it.';
/** Everything that needs whoever runs InFlite, once each, however many ways it was noticed. `t.now` is when it was looked at. */
export function needsOf(l: Look, t: Clock): Need[] {
  const all: Need[] = [], open = l.troubles.filter((x) => x.state === 'open'), down = l.parts.filter((p) => !p.ok), failed = l.jobs.filter((j) => !j.ok);
  const facts = (x: Trouble): Need['facts'] => [['Part', partOf(x.service).name], ['First', cap(when(x.first, t))], ['Last', cap(when(x.last, t))], ['Times', String(x.times)], ['Kind', x.code]];
  for (const { service, say = SOMETHING } of down) {
    if (jobOf(l, say)) continue; const p = partOf(service), x = open.find((y) => y.code === `${service}.failing`), quiet = say === SILENT, mute = say === MUTE;
    all.push({ key: `part:${service}`, glyph: p.glyph, title: quiet ? `${p.name} ${p.many ? 'aren’t' : 'isn’t'} answering` : mute ? `${p.name} can’t say how ${p.many ? 'they are' : 'it is'}` : unstopped(say),
      detail: [quiet ? p.without : mute ? `${p.many ? 'They' : 'It'} may still be working.` : p.name, x && often(x, t)].filter(Boolean).join(' '), facts: x ? facts(x) : [['Part', p.name]], todo: WATCHED });
  }
  // (what's wrong is what it's called, and which job that was is said under it)
  for (const j of failed) { const [what, ...more] = j.say?.split(/(?<=[.!?…]) /) ?? [`${j.name} didn’t finish`], ran = ranAt(j, t); all.push({ key: `job:${j.name}`, glyph: 'clock', title: unstopped(what!), detail: [...more, j.say ? ran ? `${j.name} last ran ${ran}.` : j.name : ran && `Last ran ${ran}.`].filter(Boolean).join(' '), facts: [['Job', j.name], ['Last ran', cap(when(j.at, t))]], todo: WATCHED }); }
  const now = all.length > 0;
  for (const x of open) {
    const failing = x.code === `${x.service}.failing`, check = x.code === 'check.failed'; if (BY_JOB.has(x.code) || (failing && down.some((p) => p.service === x.service)) || (check && now)) continue;
    all.push({ key: x.code, glyph: partOf(x.service).glyph, title: check ? 'A check InFlite makes of itself failed' : unstopped(x.what), detail: [check && stopped(x.what), often(x, t), failing && 'It’s answering now.'].filter(Boolean).join(' '), facts: facts(x), todo: WATCHED });
  }
  const gave = new Map<string, Look['gave']>(); for (const g of [...l.gave].sort((a, b) => b.at.localeCompare(a.at))) { const k = `${g.what}\n${g.why}`; gave.set(k, [...gave.get(k) ?? [], g]); }
  for (const [k, some] of gave) { const g = some[0]!, n = some.length; all.push({ key: `gave:${k}`, glyph: 'repeat', title: g.what, detail: `Given up on ${n === 1 ? when(g.at, t) : `${many(n).toLowerCase()}, the last ${when(g.at, t)}`}. ${g.why}`, facts: [], jobs: some.map((x) => x.id) }); }
  if (l.unsure) all.push({ key: 'older', glyph: 'people', title: `${count(l.unsure, 'person’s older account', 'people’s older accounts')} ${l.unsure === 1 ? 'wasn’t' : 'weren’t'} there`, detail: 'Nothing’s been changed for them.', facts: [], older: l.unsure });
  // (only the last day's checks are sent, and the last release's. With none but that one, it hasn't looked for a day, or not since the release began it)
  const last = l.checks.find((c) => c.by === 'itself'), from = last ?? l.checks.find((c) => c.by === 'release');
  if (from && !blind(l) && t.now - Date.parse(from.at) > 60 * MIN) all.push({ key: 'watch', glyph: 'eye', title: 'InFlite has stopped checking on itself', detail: `${last ? `The last time was ${when(last.at, t)}` : 'It hasn’t for a day or more'}. It should be every ten minutes.`, facts: [], todo: 'Until it’s going again, you won’t be told when something’s wrong. The check from outside, in GitHub Actions, still runs. Sending InFlite again usually starts it.' });
  return all;
}
/** What went wrong and isn't theirs to do anything about: it's stopped, it's hardly begun, or they've dealt with it. */
export const latelyOf = (l: Look, t: Clock): { title: string; detail: string }[] => l.troubles.flatMap((x) => {
  const title = unstopped(x.what); if (x.state === 'over') return [{ title, detail: `${x.times === 1 ? often(x, t) : `${many(x.times)}, the last ${when(x.last, t)}.`} It’s stopped.` }];
  return x.state === 'watching' ? [{ title, detail: `${often(x, t)} If it goes on you’ll be told.` }] : BY_JOB.has(x.code) && !l.gave.length ? [{ title, detail: often(x, t) }] : [];
});

/* ---- the answer it opens with ---- */
/** "Looked just now.", "Looked at 11:02." */
const lookedSaid = (at: number, t: Clock) => { const s = ago(at, t.now, t.zone); return `Looked ${/^\d\d:/.test(s) ? `at ${s}` : /^\d+ [A-Z]/.test(s) ? `on ${s}` : s.replace(/^[JY]/, (c) => c.toLowerCase())}.`; };
/** `at`: when it was looked at. */
export function verdictOf(l: Look, needs: Need[], at: number, t: Clock): { state: 'fine' | 'trouble'; title: string; detail: string } {
  const n = needs.length, looked = lookedSaid(at, t); if (n) return { state: 'trouble', title: needSaid(n), detail: `${blind(l) ? 'With notifications and connections not answering, what else has gone wrong can’t be seen.' : 'Everything else is fine.'} ${looked}` };
  return { state: 'fine', title: 'Everything’s working', detail: l.troubles.length ? looked : `Nothing’s gone wrong in the last week. ${looked}` };
}
const needSaid = (n: number) => `${count(n, 'thing')} ${n === 1 ? 'needs' : 'need'} you`;
/** For its row in Settings. */
export const runningSaid = (needs: number, reports: number) => `${needs ? needSaid(needs) : 'Everything’s working'}${reports ? `. ${count(reports, 'report')} to read` : ''}`;

/* ---- jobs and checks ---- */
export const jobsOf = (l: Look, t: Clock): Standing[] => l.jobs.map((j) => ({ name: j.name, state: j.ok ? 'fine' : 'needs', detail: !j.ok ? ranSaid(j, t) : t.now - Date.parse(j.at) < MIN ? 'Just now' : cap(when(j.at, t)) }));
export function checksOf(l: Look, t: Clock): Standing[] {
  const release = l.checks.find((c) => c.by === 'release'), day = l.checks.filter((c) => c.by !== 'release'), bad = day.filter((c) => !c.ok), last = day[0], out: Standing[] = [];
  if (release) out.push({ name: 'The last release', ...release.ok ? { state: 'fine' } : { state: 'needs', word: 'Didn’t work' }, detail: `${release.version ? `${release.version}, ` : ''}${when(release.at, t)}${release.say ? `. ${release.say}` : ''}` });
  if (last) out.push({ name: 'The last day', ...last.ok ? { state: 'fine' } : { state: 'needs', word: 'Found something' }, detail: bad.length ? `Looked ${many(day.length).toLowerCase()}. ${bad.length} found something, the last ${when(bad[0]!.at, t)}${bad[0]!.say ? `: ${bad[0]!.say}` : '.'}` : `Looked ${many(day.length).toLowerCase()}, ${day.length === 1 ? '' : 'the last '}${when(last.at, t)}. All was well.` });
  return out;
}

/* ---- reports ---- */
interface Who { account: string; name: string }
/** Something someone's reported, wherever it was reported: it's drawn from this alone. */
export interface Report {
  id: string; /** what it is: "A problem", "About Tom" */ kind: string; words: string; by?: Who; about?: Who; at: string; done: boolean; code?: string; answer?: string; facts: readonly (readonly [name: string, answer: string])[]; /** what broke */ broke?: string;
  /** messages they sent with it. `checked`: InFlite opened each itself, and it's what was sent */ said?: readonly { who: string; words: string; at: string; checked: boolean }[];
}
const KINDS: Record<string, string> = { problem: 'A problem', crash: 'A screen that stopped working', person: 'About someone who’s left' };
/** One from InFlite's own list (`report.list`). */
export const fromPeople = (r: AnswerOf<'report.list'>['reports'][number]): Report => ({
  id: r.id, kind: r.about ? `About ${r.about.name}` : KINDS[r.kind] ?? 'A report', words: r.words, by: r.by, about: r.about, at: r.at, done: r.state === 'closed', code: r.code, answer: r.answer, broke: r.detail,
  facts: ([['Page', r.page], ['Version', r.version], ['On', r.device]] as const).flatMap(([k, v]) => v ? [[k, v] as const] : []),
});
/** Why someone was reported from a chat. */
const WHY: Record<ChatReport['why'], string> = { spam: 'Spam', threats: 'Threats', pretending: 'Pretending to be someone', sexual: 'Something sexual', other: 'Something else' };
type ChatReport = AnswerOf<'chat.reports'>['reports'][number];
/** One from Chat (`chat.reports`), with only the messages they ticked. Whoever else was in the group isn't named: the report isn't about them. */
export const fromChats = (r: ChatReport): Report => ({
  id: r.id, kind: `About ${r.about.name.replace(/^S(?=omeone who’s left$)/, 's')}`, words: r.note ?? `${WHY[r.why]}.`, by: r.by, about: r.about, at: r.at, done: !!r.done, facts: [['Why', WHY[r.why]]],
  said: r.said.map((m) => ({ who: m.by === r.about.account ? r.about.name : m.by === r.by.account ? r.by.name : 'Someone else there', words: m.t, at: m.at, checked: m.checked })),
});
/** The start of what someone wrote, for the list: it may be two thousand letters. */
export const briefly = (words: string, most = 120) => { const s = words.replace(/\s+/g, ' ').trim(); if (s.length <= most) return s; const cut = s.slice(0, most), at = cut.lastIndexOf(' '); return `${(at > most / 2 ? cut.slice(0, at) : Array.from(cut).slice(0, -1).join('')).replace(/[\s,.;:]+$/, '')}…`; };
/** Under one in the list: "Tom Reed, yesterday. IF-L-7KQ2M" */
export const reportSaid = (r: Report, t: Clock) => { const s = ago(r.at, t.now, t.zone); return `${r.by?.name ?? 'Someone who’s left'}${r.about ? `, about ${r.about.name}` : ''}, ${/^\d\d:/.test(s) ? `at ${s}` : s.replace(/^[JY]/, (c) => c.toLowerCase())}${r.code ? `. ${r.code}` : ''}`; };
/** What's given to whoever mends it: what happened, without who sent it, who it's about, or anyone's messages. */
export const copied = (r: Report) => [r.code, r.words, ...r.facts.map(([k, v]) => `${k}: ${v}`), r.broke && `\n${r.broke}`].filter(Boolean).join('\n');
/** All there is, from everywhere they come from, newest first. */
export const inTurn = <S extends { all: readonly Report[] | undefined }>(from: readonly S[]): { of: Report; from: S }[] => from.flatMap((s) => (s.all ?? []).map((of) => ({ of, from: s }))).sort((a, b) => b.of.at.localeCompare(a.of.at));
