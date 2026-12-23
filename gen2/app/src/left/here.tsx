// "On this device": what the first generation hadn't sent from here, how it's going, and what only a person can settle. Sending goes on whether or not this
// is open. Nobody who has nothing here ever sees it, and what's another person's is only ever counted.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Glyph, Label, Progress, Row, Rows, Stack, Text, say, type GlyphName } from '@inflite/ui';
import { call, failed, load, online } from '../data.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { useNow } from '../parts/now.ts';
import { count, dateName, dayAt, listOf } from '../parts/words.ts';
import { go } from '../router.ts';
import { inWords } from './read.ts';
import type { Part } from './send.ts';
import { DIARY, how, type Sort, type Thing } from './state.ts';

const its = () => load.quietly(() => import('./go.ts'));
const KIND: Record<Sort, [one: string, many: string, glyph: GlyphName]> = { note: ['note', 'notes', 'note'], event: ['event', 'events', 'day'], person: ['person', 'people', 'people'], reminder: ['reminder', 'reminders', 'check'], file: ['file', 'files', 'file'], half: ['unfinished note', 'unfinished notes', 'note'], message: ['message', 'messages', 'mail'], chat: ['conversation', 'conversations', 'chat'], fitness: ['ride or change in Fitness', 'rides or changes in Fitness', 'fitness'], goal: ['goal in Money', 'goals in Money', 'money'] };
const PART: Partial<Record<Sort, Part>> = { note: 'notes', event: 'calendar', person: 'people', reminder: 'reminders' }, UNNAMED: Partial<Record<Sort, string>> = { chat: 'Messages in Chat', fitness: 'What Fitness hadn’t sent', goal: 'Your goal in Money', message: 'A message with no subject', reminder: 'A change to a reminder' };
const nameOf = (t: Thing) => t.title || (UNNAMED[t.sort] ?? `A ${KIND[t.sort][0]} with no name`), capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** "2 notes", "3 things": by what they are when they're all the same. */
const many = (all: Thing[]) => new Set(all.map((t) => t.sort)).size === 1 ? count(all.length, KIND[all[0]!.sort][0], KIND[all[0]!.sort][1]) : count(all.length, 'thing');
/** A message that has files of its own with it, in Mail. */
const theirs = (t: Thing) => !!t.files?.some((f) => f && 'id' in f);
const STANDS: Record<Thing['is'], string> = { waiting: 'Still to send', sent: 'Come across', clash: 'Both are kept', refused: 'Couldn’t be saved', draft: 'In Drafts, not sent', noted: 'Kept as a note', left: 'Left where it was' };

/** Whether there's anything to say here, for the page it's on. */
export const useHere = () => { const h = how.value; return !!h && (h.found > 0 || h.others > 0); };
export default function OnThisDevice() {
  const h = how.value, [listed, list] = useState(false), needs = h && h.needs.join('\n'); useEffect(() => { void its().then((m) => m.open(), () => {}); }, []); useEffect(() => { if (needs !== null) void its().then((m) => m.looked(), () => {}); }, [needs]);
  const { zone, today } = useNow(); if (!h || !h.found && !h.others) return null;
  const all = h.things ?? [], of = (is: Thing['is']) => all.filter((t) => t.is === is), clash = of('clash'), refused = of('refused'), drafts = of('draft'), waits = of('waiting'), shut = h.on ? [] : waits.filter((t) => DIARY.has(t.sort)), rides = waits.some((t) => t.sort === 'fitness'), left = h.waiting - shut.length - Number(rides), over = h.found > 0 && !h.waiting && !h.open && !h.unread, why = waits.find((t) => t.say)?.say;
  // (those with something to say about them first)
  const told = [...drafts].sort((a, b) => Number(!!b.say) - Number(!!a.say)).slice(0, Math.max(5, drafts.filter((t) => t.say).length));
  return <Stack gap={2}><Label>On this device</Label>
    {left > 0 && <Card>{!online.value ? <Text live>{`${count(left, 'thing')} will be sent when you’re back online.`}</Text>
      : h.busy ? <Progress label="Sending what this device hadn’t sent." value={(h.found - h.waiting) / h.found} said={`${Math.min(h.found - h.waiting + 1, h.found)} of ${h.found}`} />
      : <Text live>{`${count(left, 'thing')} still to send. ${why && left === 1 ? why : 'InFlite keeps trying.'}`}</Text>}</Card>}
    {over && <Card><Text live>Everything on this device has come across.</Text></Card>}
    {drafts.length > 0 && <Card actions={<Button href={drafts.length === 1 ? drafts[0]!.to : '/mail/box/drafts'}>{drafts.length === 1 ? 'Open it' : 'Open Drafts'}</Button>}><Text>{drafts.length === 1 ? `1 message wasn’t sent. It’s in Drafts${theirs(drafts[0]!) ? ', with its files' : ''}.` : `${drafts.length} messages weren’t sent. They’re in Drafts${drafts.some(theirs) ? ', with their files' : ''}.`}</Text>{told.map((t) => <Text key={t.id} size={2} tone="mut">{`${nameOf(t)}${t.at ? `, written on ${dateName(dayAt(zone, t.at), today)}` : ''}.${t.say ? ` ${t.say}` : ''}`}</Text>)}{drafts.length > told.length && <Text size={2} tone="mut">{`And ${drafts.length - told.length} more.`}</Text>}</Card>}
    {rides && <Card actions={<Button href="/fitness">Open Fitness</Button>}><Text>The older Fitness has something on this device that it never sent or saved.</Text></Card>}
    {clash.length > 0 && <Card><Text>{clash.every((t) => t.to) ? `${many(clash)} had also changed here. Both are kept.` : clash.some((t) => t.to) ? `${many(clash)} had also changed here. Nothing’s lost.` : `You’d removed ${many(clash)}, but ${clash.length === 1 ? 'it' : 'they'} had changed here since, so ${clash.length === 1 ? 'it’s' : 'they’re'} still here.`}</Text>
      <Rows>{clash.flatMap((t) => [<Now key={t.id} of={t} detail="As it is in InFlite" />, ...(t.to ? [<Row key={`${t.id} own`} lead={<Glyph name="note" />} title={nameOf(t)} detail="As it was on this device, in a note" href={t.to} />] : [])])}</Rows></Card>}
    {refused.map((t) => <Refused key={t.id} of={t} />)}
    {shut.length > 0 && <Shut of={shut} />}
    {h.unread > 0 && <Card><Text>{`${h.unread === 1 ? 'One thing here can’t be read. It’s' : `${h.unread} things here can’t be read. They’re`} kept${h.until ? ` until ${dateName(dayAt(zone, h.until), today)}` : ' for now'}.`}</Text></Card>}
    {h.others > 0 && <Card><Text>Another person’s unsent things are on this device too. They’ll go when that person signs in here.</Text></Card>}
    {all.length > 0 && <><Button kind="plain" expanded={listed} onClick={() => list(!listed)}>{listed ? 'Hide what was here' : 'See what was here'}</Button>{listed && <Rows>{all.map((t) => <Now key={t.id} of={t} detail={t.is === 'sent' ? capital(KIND[t.sort][0]) : `${capital(KIND[t.sort][0])}. ${STANDS[t.is]}`} own />)}</Rows>}</>}</Stack>;
}
/** One, and where it is now: known already, or asked for when it's pressed, as the first generation's things come here a moment after it has them. */
function Now({ of: t, detail, own }: { of: Thing; detail: string; own?: boolean }) {
  const part = PART[t.sort], lead = <Glyph name={KIND[t.sort][2]} />, title = nameOf(t); if (own && t.to) return <Row lead={lead} title={title} detail={detail} href={t.to} />; if (!part || !t.ref || t.gone && t.is === 'sent' || t.is === 'waiting' || t.is === 'refused' || t.is === 'left') return <Row lead={lead} title={title} detail={t.gone && t.is === 'sent' ? `${detail}. You’d removed it` : detail} />;
  const find = async () => { try { const { to } = await call('left.find', { query: { part, ref: t.ref! } }); if (to) go(to); else say('It’s on its way here. Try again in a few minutes.'); } catch (e) { say(failed(e).message); } }; return <Row lead={lead} title={title} detail={detail} onOpen={() => { void find(); }} />;
}
/** The first generation said no, in its own words, or InFlite did, which may only have been short of room. What it was is still here, so it can be taken somewhere else. */
function Refused({ of: t }: { of: Thing }) {
  const doing = useDoing(), kind = KIND[t.sort][0], settle = (as: 'left' | 'waiting') => () => { void doing.run(async () => (await its()).settled([t.id], as)); };
  const copy = async () => { const w = await (await its()).whole(t.id); if (!w) throw new Error('gone'); if (w.sort === 'file') { const url = URL.createObjectURL(await w.file()), a = document.createElement('a'); a.href = url; a.download = t.title; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); return; } await navigator.clipboard.writeText(inWords(w.said)); say('Copied'); };
  return <Card actions={<><Button disabled={!!doing.busy} onClick={() => { void copy().catch(() => say('That couldn’t be copied here.')); }}>{t.sort === 'file' ? 'Save a copy' : 'Copy it'}</Button>{!DIARY.has(t.sort) && <Button disabled={!!doing.busy} onClick={settle('waiting')}>Try again</Button>}<Button kind="plain" disabled={!!doing.busy} onClick={settle('left')}>Leave it</Button></>}>
    <Text>{`One ${kind} couldn’t be saved: ${t.say ?? 'InFlite didn’t say why.'}`}</Text>{t.title && <Text size={2} tone="mut">{t.title}</Text>}<Trouble of={doing.error} /></Card>;
}
/** Nothing can be sent to the first generation any more, so these would never go. */
function Shut({ of: all }: { of: Thing[] }) {
  const doing = useDoing(), names = all.filter((t) => t.title).slice(0, 3).map(nameOf), rest = all.length - names.length;
  return <Card actions={<Button kind="go" disabled={!!doing.busy} onClick={() => { void doing.run(async () => (await its()).settled(all.map((t) => t.id), 'noted')); }}>{all.length === 1 ? 'Keep it as a note' : 'Keep them as notes'}</Button>}>
    <Text>{all.length === 1 ? 'The older InFlite is closed, so this can’t be sent to it.' : 'The older InFlite is closed, so these can’t be sent to it.'}</Text>{names.length > 0 && <Text size={2} tone="mut">{listOf([...names, ...(rest > 0 ? [`${rest} more`] : [])])}</Text>}<Trouble of={doing.error} /></Card>;
}
