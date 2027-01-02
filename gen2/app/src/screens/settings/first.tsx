// The older InFlite, for whoever runs this one: bringing people across, what's left there, and when to stop using it. At /settings/people/first, reached
// from the page of people. What's left is as InFlite answers it: nothing here is worked out from anything else.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Banner, Button, Empty, Fold, Glyph, Label, Line, Progress, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, failed, online, refresh, useRoute } from '../../data.ts';
import type { Section } from '../settings.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { faceOf } from '../../parts/faces.ts';
import { addressSaid, alikeOf, asleepSaid, behindSaid, bringAll, bringSaid, broughtSaid, dated, doneOf, leftOf, movesSaid, stuckSaid, whichSaid, whyNotYet, type FirstLook, type Leaning } from '../../parts/looking-after.ts';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { useNow } from '../../parts/now.ts';
import { whenSaid } from '../../parts/said.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { count } from '../../parts/words.ts';

const again = () => refresh((n) => n === 'first.look' || n === 'people.all');
export const First: Section | null = () => {
  // (it asks every part of InFlite, and the older one, so it's asked for once and then only when something's been done)
  const look = useRoute('first.look', {}, { keep: false, fresh: 300e3 });
  return <Stack><Line><Button href="/settings/people" glyph="back">Everyone</Button></Line>{look.waiting && online.value && <Text size={2} tone="mut" live>Asking every part of InFlite what it still needs. This takes a moment.</Text>}
    {look.data && <NeedsConnection>This is how it was when InFlite last looked. Doing anything about it needs a connection.</NeedsConnection>}<LiveOnly of={look} what="How it stands with the older InFlite" lines={6}>{(l) => l.join === 'gone' ? <Empty title="The older InFlite has gone">There’s nothing left to bring, and nothing here uses it.</Empty> : l.join === 'shut' ? <Shut of={l} /> : <Joined of={l} at={look.at} onLook={look.refresh} />}</LiveOnly></Stack>;
};

function Joined({ of: l, at, onLook }: { of: FirstLook; at: number; onLook: () => Promise<void> }) {
  const clock = useNow(), doing = useDoing(), [open, set] = useState<string | null>(null), [folded, fold] = useState(false), [stopping, stop] = useState(false), left = leftOf(l), done = doneOf(l), one = left.find((x) => x.key === open), not = whyNotYet(l, clock), address = addressSaid(l);
  return <><Text>{l.left.length ? 'InFlite still leans on the older one for some things. When this list is empty you can stop using it.' : 'InFlite doesn’t need the older one for anything now.'}</Text>
    <Bringing of={l} />
    <div><Label end={<Button kind="plain" disabled={!!doing.busy || !online.value} onClick={() => { void doing.run(onLook, 'look'); }}>{doing.busy ? 'Looking' : 'Look again'}</Button>}>What’s left</Label><Stack gap={3}>{left.length ? <Rows>{left.map((x) => <Row key={x.key} wrap title={x.title} detail={[x.detail, x.how].filter(Boolean).join('. ') || undefined} {...x.who?.length ? { onOpen: () => set(x.key), end: <Glyph name="next" /> } : x.key === 'ways' ? { href: '/settings/people', end: <Glyph name="next" /> } : {}} />)}</Rows> : <Text size={2} tone="mut">{l.left.length ? 'Nothing but bringing people across.' : 'Nothing.'}</Text>}
      {left.some((x) => x.who === null) && <Text size={2} tone="mut">Whose they are couldn’t be looked up just now. Look again in a minute.</Text>}{l.asleep ? <Text size={2} tone="mut">{asleepSaid(l.asleep)}</Text> : null}{l.behind?.length ? <Text size={2} tone="mut">{behindSaid(l.behind)}</Text> : null}<Text size={2} tone="mut">{`Looked ${whenSaid(new Date(at).toISOString(), clock.zone, clock.now)}.`}</Text>
      {done.length > 0 && <Fold label={`${count(done.length, 'part')} done`} open={folded} onToggle={fold}><Rows>{done.map((name) => <Row key={name} title={name} end={<Glyph name="check" label="Done" />} />)}</Rows></Fold>}</Stack></div>
    <div><Label>The address</Label><Rows><Row wrap title={address.title} detail={address.detail} /></Rows></div>
    <div><Label>Stop using it</Label><Stack gap={3}><Text size={2} tone="mut">{not ?? 'Nothing’s left there that InFlite needs.'}</Text><Button wide disabled={!!not || !online.value} onClick={() => stop(true)}>Stop using it</Button></Stack></div>
    {one && <Whose of={one} shutYet={l.moves === false} onClose={() => set(null)} />}{stopping && <Turn to="shut" onClose={() => stop(false)} />}</>;
}

/* ---- bringing people ---- */
const LONGEST = 120;
/** Bringing everybody who can be, a few at a time. The iPhone app's own page does it too (../../native/owner-page.tsx). */
export function useBringing(l: FirstLook | undefined) {
  const doing = useDoing(), here = useRef(true), [so, tell] = useState<{ n: number; waiting: boolean } | null>(null), [did, end] = useState<number | null>(null), says = l ? bringSaid(l) : null, stuck = l ? stuckSaid(l.waiting.stuck) : []; useEffect(() => () => { here.current = false; }, []);
  const ask = async () => { try { return await confirmThen(() => call('first.bring')); } catch (e) { const f = failed(e); if (f.code !== 'slow_down') throw e; return { wait: Math.min(LONGEST, f.retry ?? 60) }; } };
  const bring = async () => { end(null); tell({ n: 0, waiting: false }); let n = 0; const r = await doing.run(async () => { try { return await bringAll(ask, { told: (x, waiting) => { n = x; if (here.current) tell({ n: x, waiting }); }, on: () => here.current, rest: (s) => new Promise((ok) => setTimeout(ok, s * 1000)) }); } finally { await again(); } }); if (here.current) { tell(null); if (r.ok || n) end(n); } };
  return { says, stuck, so, did, doing, bring };
}
function Bringing({ of: l }: { of: FirstLook }) {
  const { says, stuck, so, did, doing, bring } = useBringing(l);
  return !says && did === null && !stuck.length && !so ? null : <div><Label>Bring people across</Label><Stack gap={3}>{says && <Text>{says}</Text>}{stuck.map((s) => <Text key={s} size={2} tone="mut">{s}</Text>)}
    {so && <><Progress label="Bringing them" value={l.waiting.found ? Math.min(1, so.n / l.waiting.found) : undefined} said={so.n ? `${so.n} so far` : undefined} /><Text size={2} tone="mut" live>{so.waiting ? 'It’s done a few at a time, so it’s waiting a moment before the next. Keep this open.' : 'Keep this open until it’s done.'}</Text></>}
    {did !== null && <Text live>{broughtSaid(did)}</Text>}<Trouble of={doing.error} />{says && !so && <Line><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void bring(); }}>Bring them</Button></Line>}</Stack></div>;
}
/** Whose something is, and bringing it for someone who never comes. */
export function Whose({ of, shutYet: not, onClose }: { of: Leaning; /** nothing may be moved for anyone yet, so nothing's offered */ shutYet: boolean; onClose: () => void }) {
  const doing = useDoing(), [said, tell] = useState<Record<string, string>>({}), who = useRef(of.who ?? []).current, clock = useNow(), all = useRoute('people.all', {}, { keep: false, fresh: 60e3 }).data?.people ?? [], alike = alikeOf(all), which = (id: string) => { const p = alike.has(id) && all.find((x) => x.account === id); return p ? whichSaid(p, clock) : undefined; };
  // (what's left is asked afresh once this is shut: each time asks every part of InFlite, and there may be several here to bring)
  const shut = () => { onClose(); if (Object.keys(said).length) void again(); }, bring = async (id: string) => { const r = await doing.run(() => confirmThen(() => call('people.move', { params: { id } })), id); if (r.ok) tell((was) => ({ ...was, [id]: movesSaid(r.got.moves, of.key) })); };
  return <Sheet of="" title={of.title} onClose={shut} footer={<Button onClick={shut}>Done</Button>}><Text>{`${of.detail}.`}</Text><Text size={2} tone="mut">{not ? 'Moving things across hasn’t been opened yet, so they stay where they are, and go on working.' : 'Each of them can bring their own when they come. For someone who doesn’t, you can: it brings everything of theirs that’s still there, and not only this. You won’t see any of it, and nothing there is deleted.'}</Text>
    <Rows>{who.map((p) => <Row key={p.account} wrap lead={<Avatar id={p.account} name={p.name} src={faceOf(p.account)} />} title={p.name} detail={<>{which(p.account)}{which(p.account) && said[p.account] && '. '}<Text as="span" size={2} tone="mut" live>{said[p.account]}</Text></>} end={!not && !said[p.account] && <Button disabled={!!doing.busy || !online.value} label={`Bring theirs across: ${p.name}${which(p.account) ? `, ${which(p.account)}` : ''}`} onClick={() => { void bring(p.account); }}>{doing.busy === p.account ? 'Asking' : 'Bring theirs across'}</Button>} />)}</Rows><Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}

/* ---- stopping, and starting again ---- */
const TURNS = {
  shut: { title: 'Stop using the older InFlite?', says: ['InFlite stops asking the older one for anything. Nobody’s signed out, nothing there is deleted, and you can go back.', 'It looks once more first, so this can take a minute.'], yes: 'Stop using it', busy: 'Stopping', no: 'Not yet', said: 'InFlite doesn’t use the older one any more' },
  on: { title: 'Use the older InFlite again?', says: ['People can sign in with it again, and what’s changed there is looked for from now on. Nobody’s signed out.'], yes: 'Use it again', busy: 'Starting', no: 'Leave it stopped', said: 'InFlite uses the older one again' },
};
export function Turn({ to, onClose }: { to: keyof typeof TURNS; onClose: () => void }) {
  const doing = useDoing(), t = TURNS[to], turn = async () => { if ((await doing.run(async () => { try { await confirmThen(() => call('first.join', { body: { to } })); } finally { await again(); } })).ok) { onClose(); say(t.said); } };
  return <Sheet of="" title={t.title} onClose={onClose} footer={<><Button onClick={onClose}>{t.no}</Button><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void turn(); }}>{doing.busy ? t.busy : t.yes}</Button></>}>{t.says.map((s) => <Text key={s}>{s}</Text>)}<Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}
function Shut({ of: l }: { of: FirstLook }) {
  const clock = useNow(), [back, set] = useState(false);
  return <><Banner action={<Button disabled={!online.value} onClick={() => set(true)}>Use it again</Button>}>{l.since ? `InFlite hasn’t used the older one since ${dated(l.since, clock)}.` : 'InFlite doesn’t use the older one any more.'}</Banner><Text size={2} tone="mut">Nothing in the older one was deleted, so if somebody’s missing something, use it again and look.</Text>{back && <Turn to="on" onClose={() => set(false)} />}</>;
}
