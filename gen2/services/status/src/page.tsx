// The status page, drawn here so that all of it can be read and followed with no script: what every page of it stands in, and the first one.
// What needs a script is a button whose id begins with `do-`, which ../client/page.ts hears, and isn't shown until that has come.
import type { ComponentChildren } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { Banner, Button, Card, DaysEnds, DaysKey, DayStrip, Label, Line, Links, Row, Rows, StandAnswer, StandColumns, StandPage, StandRow, StandRows, StandTitle, Stack, Text, Updates, Verdict, WithScript } from '@inflite/ui';
import type { StatusPart } from '@inflite/contract';
import type { Env } from './env.ts';
import { dayOf, lastDays, uptime, type Day } from './days.ts';
import { shown, touches } from './list.ts';
import { happening, verdict, type Standing, type Story } from './now.ts';
import type { Incident, Work } from './save.ts';
import { ago, between, count, dateName, lasted, listed, monthName, planned, updateSaid, whenAt } from './words.ts';

/** What tools/build-status.mjs calls the files it made, and the colours round the page. Without them the page is still all there to read. */
export interface Made { css?: string; js?: string; light?: string; dark?: string }
/** What only the owner's sent. subs: how many others chose the same parts, and whether they're told of planned work. own: how many browsers are the owner's. late: what their email hasn't been told, and how often it's been tried. */
export interface Owner { subs: { parts: StatusPart[]; works: boolean; n: number }[]; own: number; late: { title: string; tries: number }[] }
/** What the script needs to draw its sheets: put in the page, as anything else in it is. */
export interface Given { parts: { id: StatusPart; name: string }[]; on: Pick<Incident, 'id' | 'kind' | 'title' | 'parts' | 'started' | 'ended' | 'real'>[]; works: Pick<Work, 'id' | 'title' | 'parts' | 'starts' | 'ends'>[]; owner?: Pick<Owner, 'subs' | 'own'> }
export interface Seen { env: Pick<Env, 'RP_ID'>; made: Made; owner: Owner | null }

/* ---- what they all stand in ---- */
const iso = (t: number) => new Date(t).toISOString(), html = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const Foot = ({ env, owner }: Seen) => <><Line spread><WithScript><Button id="do-tell" popup="dialog" glyph="bell">Tell me when something breaks</Button></WithScript><Links apart items={[{ label: 'Feed', href: '/feed.xml' }, { label: 'About InFlite', href: `https://${env.RP_ID}/about/` }]} /></Line>
  <noscript><Text size={2} tone="mut">To be told when something breaks, follow the feed.</Text></noscript>{!owner && <WithScript><Line gap={3}><Text size={2} tone="mut" as="span">Is this yours?</Text><Button id="do-in" kind="plain">Sign in with your passkey</Button></Line></WithScript>}</>;
/** `given`: what its sheets need. Every page is its own, whole: `at` is when it was drawn, for one that's read again with no connection. */
export function whole(o: Seen & { title: string; now: number; home?: boolean; given?: Given }, children: ComponentChildren): string {
  const { made } = o, top = o.owner && <Banner action={<Button id="do-out">Sign out</Button>}>You’re signed in as the owner.</Banner>;
  const body = renderToString(<StandPage name={o.home ? 'Status' : 'InFlite status'} mark="/icon.svg" home={o.home ? undefined : '/'} foot={<Foot {...o} />} top={<>{top}<div id="old" hidden><Banner><span id="old-said" /></Banner></div></>}>{children}<script type="application/json" id="given" dangerouslySetInnerHTML={{ __html: JSON.stringify(o.given ?? { parts: shown.map(({ id, name }) => ({ id, name })), on: [], works: [] } satisfies Given).replaceAll('<', '\\u003c') }} /></StandPage>);
  const link = (rel: string, href: string, more = '') => `<link rel="${rel}" href="${href}"${more}>`;
  return `<!DOCTYPE html><html lang="en-GB" data-at="${iso(o.now)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${html(o.title)}</title><meta name="description" content="Whether InFlite is working, and what’s happened in the last ninety days."><meta name="color-scheme" content="light dark">${made.light ? `<meta name="theme-color" content="${html(made.light)}" media="(prefers-color-scheme: light)"><meta name="theme-color" content="${html(made.dark ?? made.light)}" media="(prefers-color-scheme: dark)">` : ''}${link('manifest', '/manifest.webmanifest')}${link('icon', '/icon.svg', ' type="image/svg+xml"')}${link('apple-touch-icon', '/icon-180.png')}${link('alternate', '/feed.xml', ' type="application/atom+xml" title="InFlite status"')}${made.css ? link('stylesheet', html(made.css)) : ''}${made.js ? `<script type="module" src="${html(made.js)}"></script>` : ''}</head><body>${body}<p id="said" class="i-sr" role="status"></p></body></html>`;
}
export const brief = ({ id, kind, title, parts, started, ended, real }: Incident): Given['on'][number] => ({ id, kind, title, parts, started, ended, real });
export const given = (s: Story, owner: Owner | null, on = happening(s)): Given => ({ parts: s.parts.map(({ id, name }) => ({ id, name })), on: on.map(brief), works: s.works.map(({ id, title, parts, starts, ends }) => ({ id, title, parts, starts, ends })), ...(owner && { owner: { subs: owner.subs, own: owner.own } }) });

/* ---- what several of them say ---- */
/** When it last looked. The script goes on counting. */
export const Looked = ({ at, now }: { at: number; now: number }) => <>Looked at <time data-ago dateTime={iso(at)}>{ago(at, now)}</time>.</>;
/** /i/<id> */
export const pageOf = (id: string) => `/i/${encodeURIComponent(id)}`;
/** "4 November, 14:02 to 14:16, 14 minutes", or "Since 14:02" */
export const when = (x: Pick<Incident, 'started' | 'ended'>, now: number) => x.ended === null ? `Since ${whenAt(x.started, now)}` : `${dateName(dayOf(x.started), dayOf(now))}, ${between(x.started, x.ended, now)}, ${lasted(x.ended - x.started)}`;
/** The owner's two for one that's open, or was. */
export const Tend = ({ of: x }: { of: Pick<Incident, 'id' | 'ended' | 'real'> }) => <>{x.real && <Button id={`do-say-${x.id}`} popup="dialog">Write an update</Button>}<Button id={`do-real-${x.id}`} popup="dialog" kind={x.real ? 'plain' : undefined}>{x.real ? 'It wasn’t a real problem' : 'Put it back'}</Button></>;
/** What's going on. When the page has already said what, it's only since when. */
export const OnNow = ({ all, now, owner, said }: { all: Incident[]; now: number; owner: Owner | null; said?: string }) => all.length ? <div><Label>What’s happening</Label><Stack gap={3}>{all.map((x) => { const since = `Since ${whenAt(x.started, now)}`, once = said === x.title; return <Card key={x.id} title={once ? since : x.title} href={pageOf(x.id)} actions={owner && <WithScript><Line><Tend of={x} /></Line></WithScript>}>{!once && <p>{since}</p>}<Updates latest all={x.updates.map((u) => updateSaid(u, now))} /></Card>; })}</Stack></div> : null;
const Planned = ({ all, now, owner }: { all: Work[]; now: number; owner: Owner | null }) => all.length ? <div><Label>Planned work</Label><Stack gap={3}>{all.map((w) => <Card key={w.id} title={w.title} actions={owner && <WithScript><Button id={`do-unplan-${w.id}`} popup="dialog">Call it off</Button></WithScript>}><p>{planned(w.starts, w.ends, now)}. {touches(w.parts)}</p>{w.words && <p>{w.words}</p>}</Card>)}</Stack></div> : null;
/** One of them as a row, which says so once it's over: its title is of when it wasn't. */
export const Past = ({ of: x, now }: { of: Incident; now: number }) => <Row wrap title={x.title} detail={when(x, now)} href={pageOf(x.id)} end={x.ended !== null && 'Over'} />;

/* ---- a part and its days ---- */
/** The first of these days it was looked at. */
export const firstOf = (days: readonly Day[]) => days.find((d) => d.n > 0)?.day;
/** What's under a strip: from when it goes, which is a little shorter on a phone. */
export function ends(first: string, now: number) { const all = lastDays(now), since = `Looking since ${dateName(first, dayOf(now))}`; return first > all[60]! ? { from: since } : { from: first > all[0]! ? since : '90 days ago', fewer: '30 days ago' }; }
/** The whole strip in words: "Signing in, last 90 days: 99.98%. 2 days with trouble: 4 November and 19 November." */
export function stripSaid(name: string, days: readonly Day[], now: number): string {
  const today = dayOf(now), first = firstOf(days), up = uptime(days); if (!first || up === null) return `${name}: not looked at yet.`;
  const bad = days.filter((d) => d.state === 'slow' || d.state === 'down').map((d) => dateName(d.day, today)); return `${name}, ${first > days[0]!.day ? `since ${dateName(first, today)}` : `last ${days.length} days`}: ${up}%. ${bad.length ? `${count(bad.length, 'day')} with trouble${bad.length < 7 ? `: ${listed(bad)}` : `, the last on ${bad.at(-1)}`}.` : 'No trouble.'}`;
}
/** Which marks there are to explain: a phone has only the last thirty days. */
const keyOf = (all: readonly Day[][]) => { const has = (state: Day['state']) => all.some((d) => d.slice(-30).some((x) => x.state === state)) || (all.some((d) => d.some((x) => x.state === state)) ? 'older' as const : false), key = { slow: has('slow'), down: has('down'), none: has(null) }; return Object.values(key).some(Boolean) && <DaysKey bars {...key} />; };
const Group = ({ title, detail, parts, days, now, first }: { title: string; detail?: string; parts: Standing[]; days: Story['days']; now: number; first: string | undefined }) => <div><Label>{title}</Label><Stack gap={2}>{detail && <Text size={2} tone="mut">{detail}</Text>}<StandRows>{parts.map((p) => <StandRow key={p.id} name={p.name} href={`/${p.id}`} state={p.state}>{days && <DayStrip days={days.get(p.id)!} label={stripSaid(p.name, days.get(p.id)!, now)} />}</StandRow>)}</StandRows>{days && first && <DaysEnds {...ends(first, now)} to="Today" />}{days && keyOf(parts.map((p) => days.get(p.id)!))}</Stack></div>;

/** "Before": what's over, by month, newest first, and each month there was none. */
export function Before({ all, from, now }: { all: Incident[]; /** the first day there's anything to say of */ from: string; now: number }) {
  const months: string[] = []; for (let m = dayOf(now).slice(0, 7); m >= from.slice(0, 7); m = dayOf(Date.parse(`${m}-01`) - 864e5).slice(0, 7)) months.push(m);
  return <div><Label>Before</Label><Stack gap={3}>{months.map((m) => { const those = all.filter((x) => dayOf(x.started).startsWith(m)); return those.length ? <Stack key={m} gap={1}><Text as="h3" size={2} tone="mut" strong>{monthName(m)}</Text><Rows>{those.map((x) => <Past key={x.id} of={x} now={now} />)}</Rows></Stack> : <Text key={m} size={2} tone="mut">None in {monthName(m)}.</Text>; })}</Stack></div>;
}

/* ---- the first page ---- */
export function front(s: Story, seen: Seen): string {
  const { now, days } = s, { owner } = seen, v = verdict(s), over = s.incidents.filter((x) => x.real && x.ended !== null), first = days ? [...days.values()].map(firstOf).filter((d) => d !== undefined).sort()[0] : undefined, today = dayOf(now), group = (id: Standing['group']) => s.parts.filter((p) => p.group === id);
  // (one that began before the ninety days and ended in them still has a month to be under)
  const from = [first ?? today, ...over.map((x) => dayOf(x.started))].sort()[0]!;
  return whole({ ...seen, title: `${v.say.replace(/\.$/, '')}: InFlite status`, now, home: true, given: given(s, owner) }, <>
    <StandAnswer><Verdict state={v.mark} title={v.say} detail={<>{v.more}{v.more && v.looked && s.at !== null && ' '}{v.looked && s.at !== null && <Looked at={s.at} now={now} />}</>} /></StandAnswer>
    {owner && <Stack gap={3}><WithScript><Line><Button id="do-open" popup="dialog">Something’s wrong</Button><Button id="do-plan" popup="dialog">Plan some work</Button><Button id="do-first" popup="dialog">Tell me first</Button><Button id="do-test" popup="dialog">Send me a test</Button></Line></WithScript><Text size={2} tone="mut">{toldWho(owner)}</Text>{owner.late.map((l) => <Banner key={l.title} tone="bad">The email about “{l.title}” hasn’t gone to you. It’s been tried {l.tries === 1 ? 'once' : `${l.tries} times`}, and will be again.</Banner>)}</Stack>}
    <OnNow all={happening(s)} now={now} owner={owner} said={v.say} />
    <Planned all={s.works} now={now} owner={owner} />
    {!days && <Banner>The last ninety days can’t be shown just now.</Banner>}
    <StandColumns><div><Group title="InFlite" parts={group('own')} days={days} now={now} first={first} /><Group title="What it relies on" detail="Not InFlite’s, but it needs them." parts={group('relies')} days={days} now={now} first={first} /></div>
      {days && <div><Before all={over} from={from} now={now} />{owner && s.incidents.some((x) => !x.real) && <div><Label>Taken out</Label><Rows>{s.incidents.filter((x) => !x.real).map((x) => <Past key={x.id} of={x} now={now} />)}</Rows></div>}</div>}</StandColumns></>);
}
const toldWho = (o: Owner) => { const n = o.subs.reduce((a, x) => a + x.n, 0), mine = o.own ? `Your email and ${count(o.own, 'browser')} of yours are told first.` : 'Your email is told first. None of your browsers is yet.'; return `${mine} ${n ? `${count(n, 'other browser')} asked to be told.` : 'Nobody else has asked to be told.'}`; };

/* ---- when there's nothing to show ---- */
/** Nothing at that address, or nothing that can be read just now. */
export const nothing = (seen: Seen, now: number, title: string, detail: string): string => whole({ ...seen, title: `${title}: InFlite status`, now }, <><StandTitle title={title}><Text tone="mut">{detail}</Text></StandTitle><Line><Button id="lost" href="/">See how InFlite is now</Button></Line></>);
