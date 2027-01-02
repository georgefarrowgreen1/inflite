// Who's in InFlite and how they'd get back in, for whoever runs it: at /settings/people, with one person at ?person=<account>. Nothing of what anyone
// has put in is shown, and none of it is kept on this device. Its words are in ../../parts/looking-after.ts.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Banner, Button, CopyBox, Detail, Empty, Facts, Glyph, Grid, Label, Line, Row, Rows, Sheet, Stack, Text, Written, say, type GlyphName } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute, type Read } from '../../data.ts';
import type { Section, Told } from '../settings.tsx';
import { once } from '../../parts/once.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { faceOf } from '../../parts/faces.ts';
import { alikeOf, answerTo, dated, endSaid, helpedSaid, helpSaid, inviteSaid, keepSaid, needsOf, onDay, onSaid, peopleSaid, personAt, personSaid, removeSaid, ROLES, waysOf, waysSaid, type Everyone, type Helped, type Letter, type PersonRow } from '../../parts/looking-after.ts';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { useNow } from '../../parts/now.ts';
import { whenSaid } from '../../parts/said.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { mailSaid } from './mail.tsx';
import { ago, cap, count, sizeName } from '../../parts/words.ts';
import { go, useTitle } from '../../router.ts';

export const HOME = '/settings/people', KEEP = { keep: false, fresh: 60e3 }, useAll = (on: boolean) => useRoute('people.all', on ? {} : null, KEEP); export const again = () => refresh((n) => n === 'people.all');
/** For its row in Settings. How many there are: '4 people, 1 invited'. Null, and nothing's asked, for anyone but whoever runs InFlite (`on`). */
export const usePeople = (on: boolean): Told => { const all = useAll(on); return !on ? null : all.data ? peopleSaid(all.data) : all.error && all.error.code !== 'offline' ? 'Couldn’t be looked at just now' : undefined; };

/** Whether there's room here for a person beside the list, whatever the screen: that's a matter of how wide this is, and not of the window. */
function useRoom() {
  const box = useRef<HTMLDivElement>(null), [roomy, set] = useState(false); useLayoutEffect(() => { const el = box.current!, see = () => set(el.clientWidth >= 660), o = new ResizeObserver(see); see(); o.observe(el); return () => o.disconnect(); }, []); return { box, roomy };
}
/** Who someone is here, in a word or two. */
export const whoIs = (p: PersonRow) => p.account === me.value?.account ? 'This is you' : p.role === 'owner' ? 'Runs InFlite too' : p.state === 'waiting' ? 'Hasn’t come across from the older InFlite yet' : p.role === 'guest' ? 'A guest' : 'A member';
export const People: Section | null = ({ query }) => {
  const all = useAll(true), { box, roomy } = useRoom(), id = query.person, [act, set] = useState<{ id: string; what: Doing } | null>(null), them = id ? all.data?.people.find((p) => p.account === id) : undefined, of = act && act.id === id ? them : undefined, shut = () => set(null); useEffect(shut, [id]); useTitle(them?.name ?? 'People');
  // (with no room for the list beside them, the page is theirs, and says so first)
  const only = roomy ? undefined : them; return <Detail title={only?.name ?? 'People'} lead={only ? whoIs(only) : 'Who’s in InFlite and how they’d get back in. What they’ve put in isn’t shown here.'}><div ref={box}><Stack>{all.data && <NeedsConnection>Looking after people needs a connection.</NeedsConnection>}<LiveOnly of={all} what="The list of people" lines={6}>{(d) => {
    const one = id ? <One key={id} id={id} all={d.people} named={roomy} onAct={(what) => set({ id, what })} /> : null; return !one ? <List of={d} /> : roomy ? <Grid min="large"><List of={d} on={id} />{one}</Grid> : <Stack><Line><Button href={HOME} glyph="back">Everyone</Button></Line>{one}</Stack>;
  }}</LiveOnly></Stack>
    {/* (not in the person's own part of the page: turning a tablet draws that again, and a link that's only shown once would go with it) */}
    {act && of && (act.what === 'help' ? <Helping of={of} onClose={shut} /> : <Doer of={of} what={act.what} onClose={shut} />)}</div></Detail>;
};

/* ---- the list ---- */
const FEW = 6;
function List({ of: d, on }: { of: Everyone; on?: string }) {
  const clock = useNow(), mine = me.value?.account ?? '', letters = useRoute('letter.list', {}, KEEP), post = useRef<HTMLDivElement>(null), doing = useDoing(), [whole, show] = useState(false), [every, more] = useState(false), alike = alikeOf(d.people), needs = needsOf(d.people, letters.data?.letters ?? [], mine, clock);
  const back = async (id: string) => { if ((await doing.run(async () => { try { await confirmThen(() => call('people.uninvite', { params: { id } })); } finally { await again(); } }, id)).ok) say('It’s taken back. That link won’t work now'); };
  const toPost = () => { post.current?.scrollIntoView({ block: 'start' }); post.current?.querySelector<HTMLElement>('.i-open, button')?.focus(); };
  return <Stack>{needs.length > 0 && <div><Label>Needs you</Label><Rows>{(every ? needs : needs.slice(0, FEW)).map((n) => <Row key={n.key} wrap lead={<Glyph name={n.href ? 'alert' : 'mail'} />} title={n.title} detail={n.detail} {...n.href ? { href: n.href } : { onOpen: toPost }} />)}</Rows>{!every && needs.length > FEW && <Button kind="plain" label={`Show all ${needs.length} that need you`} onClick={() => more(true)}>{`Show all ${needs.length}`}</Button>}</div>}
    <div><Label end={<Button kind="plain" glyph="plus" href="/settings/invitations">Invite someone</Button>}>People</Label>{d.people.length < 2 ? <Text tone="mut" size={2}>It’s only you.</Text> : <Rows>{d.people.map((p) => <Row key={p.account} wrap lead={<Avatar id={p.account} name={p.name} src={faceOf(p.account)} hue={p.account === mine ? 'navy' : undefined} />} title={p.name} detail={personSaid(p, clock, { mine: p.account === mine, alike: alike.has(p.account) })} href={personAt(p.account)} on={p.account === on} />)}</Rows>}</div>
    {(d.invites.length > 0 || doing.error) && <div><Label>Invited</Label><Stack gap={3}><Rows>{d.invites.map((i) => <Row key={i.id} wrap title={i.name ?? 'Someone'} detail={inviteSaid(i, mine, clock)} end={<Button disabled={!!doing.busy || !online.value} label={`Take it back: ${i.name ?? 'someone'}, ${inviteSaid(i, mine, clock)}`} onClick={() => { void back(i.id); }}>{doing.busy === i.id ? 'Taking it back' : 'Take it back'}</Button>} />)}</Rows><Trouble of={doing.error} /></Stack></div>}
    <div ref={post}><Letters of={letters} /></div>
    <div><Label>Before this one</Label><Rows><Row wrap lead={<Glyph name="archive" />} title="The older InFlite" detail="Bringing people across, what’s left there, and when to stop using it" href={`${HOME}/first`} /></Rows></div>
    {d.log.length > 0 && <div><Label>What you’ve done</Label><Rows>{(whole ? d.log : d.log.slice(0, FEW)).map((x, i) => <Row key={`${x.at}${i}`} wrap title={x.say} detail={ago(x.at, clock.now, clock.zone)} />)}</Rows>{!whole && d.log.length > FEW && <Button kind="plain" label={`Show all ${d.log.length} things you’ve done`} onClick={() => show(true)}>{`Show all ${d.log.length}`}</Button>}</div>}</Stack>;
}

/* ---- what the contact page has brought ---- */
export const lettersAgain = () => refresh((n) => n === 'letter.list');
function Letters({ of }: { of: Read<{ letters: Letter[]; flooded?: string }> }) {
  const clock = useNow(), [open, set] = useState<Letter | null>(null), [whole, show] = useState(false), all = of.data?.letters ?? [], flooded = of.data?.flooded, lost = !!of.error && of.error.code !== 'offline' && !of.waiting;
  // (opening one is reading it. If that couldn't be written down, it's still here to be read)
  const read = (l: Letter) => { set(l); if (!l.read && online.value) void call('letter.read', { params: { id: l.id } }).then(lettersAgain, () => {}); };
  return !all.length && !flooded && !lost && !open ? null : <><Label>Messages</Label><Stack gap={3}>{lost && <Banner action={<Button label="Try again: messages" onClick={() => { void of.refresh(); }}>Try again</Button>}>{`Messages from the contact page couldn’t be read${of.data ? ' again, so these may have changed' : ''}. ${of.error!.message}`}</Banner>}
    {flooded && <Banner>{`More came ${onDay(flooded, clock)} than could be kept. One of those may have been real.`}</Banner>}
    {all.length > 0 && <Rows>{(whole ? all : all.slice(0, FEW)).map((l) => <Row key={l.id} title={l.name} detail={`${ago(l.at, clock.now, clock.zone)}. ${l.words.slice(0, 200)}`} onOpen={() => read(l)} end={l.read ? undefined : <Text as="span" size={2} strong>New</Text>} />)}</Rows>}{!whole && all.length > FEW && <Button kind="plain" label={`Show all ${all.length} messages`} onClick={() => show(true)}>{`Show all ${all.length}`}</Button>}</Stack>
    {open && <Reading of={open} onClose={() => set(null)} />}</>;
}
export function Reading({ of: l, onClose }: { of: Letter; onClose: () => void }) {
  const { now, zone } = useNow(), doing = useDoing(), [sure, ask] = useState(false), to = answerTo(l);
  const remove = async () => { if ((await doing.run(async () => { try { await confirmThen(() => call('letter.remove', { params: { id: l.id } })); } finally { await lettersAgain(); } })).ok) { onClose(); say('The message is deleted'); } };
  return <Sheet of="" title={sure ? 'Delete this message?' : l.name} onClose={onClose} footer={sure ? <><Button onClick={() => { doing.clear(); ask(false); }}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void remove(); }}>{doing.busy ? 'Deleting it' : 'Delete it'}</Button></> : <><Button onClick={() => ask(true)}>Delete</Button>{to && <Button kind="go" href={to}>Answer</Button>}</>}>
    {sure ? <Text>{`It’s gone for good, for everyone who runs InFlite. ${l.name} isn’t told.`}</Text> : <><Written>{l.words}</Written><Facts items={[['Their address', l.email, 'long'], ['When', cap(whenSaid(l.at, zone, now))]]} /><Text size={2} tone="mut">{`${to ? 'Answering opens your own mail. ' : 'That isn’t an address that can be answered. '}InFlite keeps a message for a year.`}</Text></>}<Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}

/* ---- one person ---- */
export type Doing = 'help' | 'role' | 'end' | 'remove' | 'keep';
/** What can be done to them. */
export const mayDo = (p: PersonRow): [Doing, GlyphName, string, string][] => [['help', 'key', 'Help them back in', waysOf(p).length ? 'If they can’t use any of their own ways' : 'With a link that works once'], ...(p.state === 'leaving' ? [] : [p.role === 'guest' ? ['role', 'people', 'Make them a member', 'They could invite and connect things'] : ['role', 'people', 'Make them a guest', 'They’d only see what’s shared with them']] as [Doing, GlyphName, string, string][]),
    ...(onSaid(p) ? [['end', 'lock', 'Sign them out everywhere', onSaid(p)] as [Doing, GlyphName, string, string]] : []), ...(p.state === 'leaving' ? [] : [['remove', 'bin', 'Remove them', p.state === 'waiting' ? 'Everything that was brought across, at once' : 'Their account and everything in it, in fourteen days'] as [Doing, GlyphName, string, string]])];
/** What's known of them. */
export const knownOf = (p: PersonRow, mine: boolean, clock: { now: number; zone: string }): [string, string, 'long'?][] => [[p.state === 'waiting' ? 'Brought here' : 'Joined', cap(dated(p.made, clock))], ['Last here', p.used ? cap(onDay(p.used, clock).replace(/^on (?=\d)/, '')) : 'Not yet'], ['Devices', p.devices ? String(p.devices) : 'None'], ['Apps', p.apps ? String(p.apps) : 'None'], ...(p.bytes === undefined ? [] : [['Space used', sizeName(p.bytes)] as [string, string]]), ['Email', p.email ? p.back.email ? p.email : `${p.email}, though we don’t know it’s theirs` : 'None', 'long'], ['Ways back in', mine ? waysSaid(p).replace(' they trust', ' you trust').replace('their email', 'your email') : waysSaid(p), 'long']];
function One({ id, all, named, onAct }: { id: string; all: PersonRow[]; /** the page hasn't said who they are */ named: boolean; onAct: (what: Doing) => void }) {
  const clock = useNow(), p = all.find((x) => x.account === id), mine = id === me.value?.account, mail = useRoute('mail.people', p && !mine && p.role !== 'owner' ? {} : null, KEEP), has = mail.data?.people.find((x) => x.account === id);
  if (!p) return <Empty title="They aren’t here" action={<Button href={HOME}>Everyone</Button>}>Their account may have been deleted.</Empty>;
  const may = mayDo(p);
  return <Stack>{named && <div><Text as="h2" size={5} strong>{p.name}</Text><Text size={2} tone="mut">{whoIs(p)}</Text></div>}
    {p.state === 'leaving' && p.leaves && <Banner action={p.role !== 'owner' && <Button disabled={!online.value} onClick={() => onAct('keep')}>Keep them</Button>}>{`${mine ? 'Your' : 'Their'} account will be deleted on ${dated(p.leaves, clock)}, with everything in it.`}</Banner>}
    <Facts items={knownOf(p, mine, clock)} />
    {mine ? <Rows><Row title="You" detail="Your name, photo and address" href="/settings/you" /><Row title="Ways back in" detail="A passkey, a recovery key, people you trust" href="/settings/recovery" /></Rows> : p.role === 'owner' ? <Text size={2} tone="mut">They run InFlite too, so nothing can be done to their account from here.</Text>
      : <div><Label>What you can do</Label><Rows>{may.map(([what, glyph, title, detail]) => <Row key={what} wrap lead={<Glyph name={glyph} />} title={title} detail={detail} onOpen={() => onAct(what)} />)}
        {/* (they choose their own address, so this only says which) */ (p.role !== 'guest' || has?.mail) && p.state !== 'leaving' && <Row wrap lead={<Glyph name="mail" />} title="Mail" detail={has ? mailSaid(has, mail.data!.wait) : mail.error && mail.error.code !== 'offline' ? 'Couldn’t be looked at just now' : undefined} href={`/settings/mail?person=${encodeURIComponent(id)}`} />}</Rows></div>}</Stack>;
}
/** One thing done to someone: what it means first, and then done, once whoever's asking has shown it's them. */
export function Doer({ of: p, what, onClose }: { of: PersonRow; what: Exclude<Doing, 'help'>; onClose: () => void }) {
  const clock = useNow(), doing = useDoing(), id = { id: p.account }, to = p.role === 'guest' ? 'member' as const : 'guest' as const, never = p.state === 'waiting';
  const ways: Record<typeof what, { title: string; says: string[]; yes: string; busy: string; bad?: boolean; keep?: string; go: () => Promise<string> }> = {
    role: { title: `Make ${p.name} a ${to}?`, says: [ROLES[to], ...(to === 'guest' ? ['Any apps, tokens and webhooks of theirs stop now. Nothing they have is deleted, and you can change it back.'] : []), 'They can see that you did this.'], yes: `Make them a ${to}`, busy: 'Changing it', go: async () => { await call('people.role', { params: id, body: { role: to } }); return `${p.name} is a ${to} now`; } },
    end: { title: `Sign ${p.name} out everywhere?`, says: [endSaid(p), 'Any apps and tokens of theirs stop too, and would have to be set up again.', 'Anything they hadn’t sent stays on their device until they’re back.'], yes: 'Sign them out', busy: 'Signing them out', bad: true, go: async () => { const { ended } = await call('people.end', { params: id }); return ended ? `${p.name} is signed out on ${count(ended, 'device')}` : p.apps ? `${p.name}’s apps are signed out` : `${p.name} wasn’t signed in anywhere`; } },
    remove: { title: `Remove ${p.name}?`, says: removeSaid(p, clock), yes: `Remove ${p.name}`, busy: 'Removing them', bad: true, go: async () => { const { leaves } = await call('people.remove', { params: id, body: never ? { sure: true, now: true } : { sure: true } }); if (!leaves) go(HOME, { replace: true }); return leaves ? `${p.name}’s account will be deleted on ${dated(leaves, clock)}` : `${p.name} is removed`; } },
    keep: { title: `Keep ${p.name}?`, says: keepSaid(p), yes: 'Keep them', busy: 'Keeping them', keep: 'Let them go', go: async () => { await call('people.keep', { params: id }); return `${p.name} is staying`; } },
  }, w = ways[what];
  // (someone who's come since this was opened isn't removed at once any more: what it says has changed by then, so it's read again)
  const [asked] = useState(what), came = doing.error?.field === 'now', yes = async () => { const r = await doing.run(async () => { try { return await confirmThen(w.go); } finally { await again(); } }); if (r.ok) { onClose(); say(r.got); } };
  return <Sheet of="" title={w.title} onClose={onClose} footer={<><Button onClick={onClose}>{w.keep ?? (asked === 'remove' ? 'Keep them' : 'Not now')}</Button><Button kind={w.bad ? 'bad' : 'go'} disabled={!!doing.busy || !online.value} onClick={() => { void yes(); }}>{doing.busy ? w.busy : w.yes}</Button></>}>
    {came && <Banner tone="bad">{`${p.name} has just come to InFlite, so what this does has changed. Read it again first.`}</Banner>}{w.says.map((s) => <Text key={s}>{s}</Text>)}{!came && <Trouble of={doing.error} />}<NeedsConnection /></Sheet>;
}
/** A way back in for someone who's lost theirs. What'll happen is said before it's made, and what did is as InFlite answered. */
export function Helping({ of: p, onClose }: { of: PersonRow; onClose: () => void }) {
  const clock = useNow(), doing = useDoing(), [made, set] = useState<Helped | null>(null), { act, doing: busy, says } = helpSaid(p, clock);
  const make = async () => { const r = await doing.run(async () => { try { return await confirmThen(() => call('people.help', { params: { id: p.account } })); } finally { void again(); } }); if (r.ok) set(r.got); };
  if (made) { const s = helpedSaid(made, p, clock); return <Sheet of="" title={made.sent ? 'It’s been emailed' : `A link for ${p.name}`} onClose={onClose} footer={<Button kind="go" onClick={onClose}>Done</Button>}>
    {made.url ? <CopyBox brief secret={once()} label={`${p.name}’s way back in`} value={made.url} hint="It’s only shown this once. Give it to nobody else, and don’t open it yourself." /> : made.sent && <Text>{`It’s gone to ${made.sent}.`}</Text>}<Text>{s.when}</Text>{s.nobody ? <Banner tone="bad">{s.told}</Banner> : <Text tone="mut">{s.told}</Text>}</Sheet>; }
  return <Sheet of="" title={`Help ${p.name} back in`} onClose={onClose} footer={<><Button onClick={onClose}>Not now</Button><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void make(); }}>{doing.busy ? busy : act}</Button></>}>{says.map((s) => <Text key={s}>{s}</Text>)}<Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}
