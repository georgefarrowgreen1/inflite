// Ask: one box for finding, asking and planning. What's typed is understood on this device (./ask/read.ts) and comes to one
// of: a place to go, an answer from someone's own records (./ask/answers.ts), a plan that waits for a yes
// (./ask/planner.ts), or what was found. Nothing here sends what was typed anywhere but Search and the plan itself.
import type { ComponentType } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AskBox, AskHead, AskPicks, AskRoom, AskSaid, AskThinks, AskThread, AskTry, AskTurn, Banner, Button, Card, Empty, Heed, Line, Message, Onward, Orb, RoundButton, Row, Rows, Say, Stack, Text, Title, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, confirmThen, failed, load, me, online, refresh, useRoute } from '../data.ts';
import { besideNow, go, useBeside, useTitle, type ScreenProps } from '../router.ts';
import { asks } from '../parts/asks.ts';
import { hourAt } from '../parts/hellos.ts';
import { inApp } from '../parts/in-app.ts';
import { KeyHint } from '../parts/key-hint.tsx';
import { nowHere, useNow } from '../parts/now.ts';
import { UNSURE, clashSaid, untickSaid, type Clash } from '../parts/checked-said.ts';
import { Me } from '../parts/me.tsx';
import { approving, undoPlan } from '../parts/acts.tsx';
import { Failed, Gone } from '../parts/state.tsx';
import { canHear, helpers, hive } from './ask/hive.ts';
import { look, mindHere } from './ask/engine.ts';
import { OfferCard, OfferWaiting } from './ask/offer.tsx';
import { Behind, DevicePage, EarlierPage, MemoryPage, Unlock } from './ask/pages.tsx';
import { again, ask, doOffer, drop, keepFact, lookBack, past, patch, patchOffer, reopen, replace, startAfresh, stop, talk, undoOffer, without, type Offer, type Turn } from './ask/talk.ts';
import { followed } from './ask/leave-out.ts';
import { useClashes } from './ask/clashes.ts';
import { ATONCE, INCHAT, offerOf, useOnePlan, usePlan, type OnePlan } from './ask/one-plan.ts';
import { mixed, ownLines, type Own } from './ask/own.ts';
import { reads } from './ask/reads.ts';
import { approveAll, earlier, mayChat, mayOffer, planAt, receipts, standing, type Came } from './ask/together.ts';
import { Shown } from './ask/shown.tsx';
import { proposedBy } from './ask/planner.ts';
import type { Plan, Step } from './ask/records.ts';
import { AskPeople, WroteBy } from './ask-people.tsx';
import { isVote } from './ask/votes.ts';

const PAGES = { earlier: ['Earlier', EarlierPage], memory: ['What Ask remembers', MemoryPage], device: ['On this device', DevicePage] } as const;
export default function Ask(p: ScreenProps) { return p.pane ? <Behind plans={useWaiting() ?? []} /> : <Asking {...p} />; }
const useWaiting = () => { const r = useRoute('plans.list', {}); return r.data ? r.data.plans.filter((p) => p.state === 'proposed') : r.waiting ? undefined : []; };
function Asking({ params }: ScreenProps) {
  // (what's waiting, and what was asked before, are beside it on a wide screen. What's
  // come of this conversation doesn't count, so that nothing moves while it goes on)
  const waits = useWaiting(), was = past.value, own = new Set([params.plan, ...talk.value.turns.map((t) => t.offer?.id)]), some = !!waits?.some((p) => !own.has(p.id)) || (Array.isArray(was) && was.some((p) => p.id !== talk.value.id)); useEffect(() => { void lookBack(); }, []); useBeside(params.id === 'earlier' ? null : some ? '/ask/earlier' : !waits || was === null ? undefined : null);
  const who = me.value, id = params.id ?? '', page = id in PAGES ? id as keyof typeof PAGES : '', vote = params.plan && waits ? planAt(waits, params.plan) : undefined, asks = vote && isVote(vote) ? vote : undefined, name = page ? PAGES[page][0] : asks ? 'Ask people?' : 'Ask'; useTitle(name); if (!who) return null; const Of = page && PAGES[page][1];
  const sections: MenuItem[] = [{ label: 'Ask', href: '/ask', on: !page }, ...(talk.value.turns.length ? [{ label: 'New conversation', onPick: () => { startAfresh(); go('/ask'); } }] : []), ...(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((p) => ({ label: PAGES[p][0], href: `/ask/${p}`, on: p === page }))];
  return <><Title title={name} detail={asks && <WroteBy of={asks} />} sections={sections} end={<Me />} />{Of ? <Of /> : params.plan ? <OnePlan key={params.plan} id={params.plan} /> : <Talks id={id} />}</>;
}

/* ---- a conversation ---- */
/** In the app, where Ask has a mind, it's what that came to (./ask/minded.tsx), under the app's own page of it. A conversation from before is as it always was. */
function Talks({ id }: { id: string }) {
  const [its, set] = useState<ComponentType | null>(null); useEffect(() => { if (!id && inApp()) void mindHere().then((m) => m && load.quietly(() => import('./ask/minded.tsx')).then((x) => set(() => x.default))).catch(() => { /* there's still what's below */ }); }, [id]); const Its = its;
  return Its && !id ? <Its /> : <Talking id={id} />;
}
function Talking({ id }: { id: string }) {
  const t = talk.value, [text, write] = useState(''), [gone, lost] = useState(false), [front, bring] = useState(''), busy = t.turns.some((x) => x.busy), last = t.turns.at(-1), tries = useMemo(() => { const { now, zone } = nowHere(); return asks(hourAt(now, zone)); }, [t.id]), [own, have] = useState<Own[]>([]), lines = useMemo(() => mixed(own, tries), [own, tries]);
  // (what's theirs comes in when it's been read, and isn't looked for once something's been asked)
  useEffect(() => { if (t.turns.length) return; let on = true; void helpers().then((h) => ownLines(reads(), h)).then((x) => { if (on && x.length) have(x); }, () => { /* the others are there */ }); return () => { on = false; }; }, [t.id, !t.turns.length]); useEffect(() => { void look(); }, []); useEffect(() => { lost(false); if (id) void reopen(id).then((ok) => lost(!ok)); }, [id]);
  const send = (words: string) => { write(''); void ask(words); }, open = t.turns.filter((x) => x.offer?.state === 'open' || x.offer?.state === 'busy'), now = open.find((x) => x.id === front) ?? open.at(-1) ?? (last?.offer?.state === 'done' ? last : undefined); if (gone) return <Gone what="That conversation" href="/ask" back="Go to Ask" />; if (id && t.id !== id) return <Waiting />;
  return <AskRoom open={!t.turns.length}>{!t.turns.length && <AskHead><Orb size="large" /><AskTry lines={lines} onAsk={(x) => send(own.find((o) => o.line === x)?.as ?? x)} /><KeyHint /></AskHead>}{!t.turns.length ? <Waits /> : <AskThread label="Your conversation with Ask" last={`${last?.id} ${last?.busy ?? 'done'} ${last?.offer?.state ?? ''}`}>{t.turns.map((x) => <OneTurn key={x.id} of={x} front={x === now} onFront={() => bring(x.id)} onAsk={send} />)}</AskThread>}
    <AskBox><Say label="Ask Hive" placeholder="Ask anything" value={text} onInput={write} onSend={() => send(text)} busy={busy} quiet={!!now || !text.trim()} end={<Voice onHeard={(w) => write(text ? `${text} ${w}` : w)} />} /></AskBox></AskRoom>;
}
/** What's waiting for a yes, in a line over the box. Where there's room it's beside this. */
function Waits() {
  const plans = useWaiting(), [every, show] = useState(false); if (besideNow() || !plans?.length) return null; const all = every || plans.length === 1;
  return <Rows>{all ? plans.map((p) => <Row key={p.id} title={p.title} detail="Waiting for you" href={`/ask/plan/${p.id}`} />) : <Row title={`${plans.length} plans`} detail="Waiting for you" onOpen={() => show(true)} />}</Rows>;
}
/** What only says where an answer's from: under a picture there's a button to it instead. */
const NAMES = new Set(['weather', 'fitness']);
function OneTurn({ of: t, front, onFront, onAsk }: { of: Turn; front: boolean; onFront: () => void; onAsk: (words: string) => void }) {
  const a = t.answer, o = t.offer, none = !a && !o && !t.busy && !t.wrong && !t.before;
  const show = a?.show, used = a?.used.filter((u) => !show || !NAMES.has(u.id) && !(show.is === 'day' && show.whole)) ?? [], next = a?.next ?? (show && a.used.some((u) => u.id === 'weather') ? { label: 'Open Weather', href: '/weather' } : undefined);
  return <><Message mine>{t.asked}</Message>
    {t.busy && <AskThinks end={t.busy !== 'looking' && <Button onClick={stop}>Stop</Button>}>{t.busy === 'reading' ? 'Reading, on this device' : t.busy === 'thinking' ? 'Thinking, on this device' : 'Looking'}</AskThinks>}
    {t.before && <AskTurn label="From before"><Line><Text size={2} tone="mut">This was answered from your records as they were.</Text><Button onClick={() => { void again(t.id); }}>Ask again</Button></Line></AskTurn>}
    {(a || t.wrong || none) && <AskTurn label="Answer">{a && <AskSaid detail={show?.is === 'day' ? undefined : a.detail} foot={t.foot}>{show?.is === 'day' ? show.brief ?? a.say : a.say}</AskSaid>}{show && <Shown of={show} say={a.say} />}{t.wrong && <Banner tone="bad" action={!o && <Button onClick={() => { void again(t.id); }}>Try again</Button>}>{t.wrong}</Banner>}
      {used.length > 0 && <Rows>{used.slice(0, 8).map((u) => <Row key={`${u.id} ${u.detail}`} wrap title={u.title} detail={u.detail} href={u.href} />)}</Rows>}{a?.choices && <AskPicks items={a.choices} onPick={onAsk} />}{t.unlock && <Unlock none={false} onDone={() => { void (t.unlock === 'open' ? again(t.id) : keepFact(t.unlock!).then((p) => patch(t.id, { unlock: undefined, ...p }))); }} />}{next && <Line><Button href={next.href}>{next.label}</Button></Line>}</AskTurn>}
    {o && (o.state === 'open' && !front ? <OfferWaiting of={o} onFront={onFront} /> : <><OfferCard of={o} front={front} onToggle={(s, on) => patchOffer(t.id, { off: on ? o.off.filter((x) => x !== s) : [...o.off, s] })} onApprove={() => { void doOffer(t.id); }} onChange={(steps) => replace(t.id, steps)} onDrop={() => { void drop(t.id); }} onUndo={() => { void undoOffer(t.id); }} />{t.foot && !a && <Text size={2} tone="mut">{t.foot}</Text>}</>)}</>;
}
/** Only where the browser can turn speech into words on the device itself. */
function Voice({ onHeard }: { onHeard: (words: string) => void }) {
  const [can, allow] = useState(false), [on, set] = useState<AbortController | null>(null), [why, tell] = useState(''), heard = useRef(onHeard); heard.current = onHeard; useEffect(() => { void canHear().then(allow); }, []); useEffect(() => () => on?.abort(), [on]); if (!can) return null;
  const start = async () => { const mine = new AbortController(); set(mine); tell(''); try { await (await hive('private'))!.dictate(mine.signal, () => tell('That wasn’t heard. Try again, or type it.'), (w) => { if (w) heard.current(w); }, () => set(null)); } catch { set(null); tell('The microphone couldn’t be used. Type it instead.'); } };
  return <>{why && <Text size={1} tone="bad" live>{why}</Text>}<RoundButton glyph={on ? 'stop' : 'mic'} kind="plain" label={on ? 'Stop listening' : 'Speak'} onClick={() => { if (on) { on.abort(); set(null); } else void start(); }} /></>;
}

/* ---- a plan that's waiting, whoever made it ---- */
function OnePlan({ id }: { id: string }) {
  const { r, came, had, p, dropped, gone, hers, made } = useOnePlan(id);
  if (!r.data) return r.error ? <Failed error={r.error} what="This plan" onRetry={() => { void r.refresh(); }} /> : <Waiting />; if (!p && !dropped) return r.waiting ? <Waiting /> : <Empty title="That plan isn’t here any more" action={<Button href="/ask">Go to Ask</Button>}>If it was made for somebody else, only they can open it.</Empty>;
  if (dropped || !p) return <Stack gap={3}><AskTurn label="Thrown away" now="gone" asked><Text live>It’s been thrown away. Nothing in it was done.</Text></AskTurn><GoBack to={dropped?.from} /><Line><Button href="/ask">Go to Ask</Button></Line></Stack>;
  if (isVote(p)) return <AskPeople key={id} of={p} since={p.id !== id && p.state === 'proposed'} again={r.refresh} onDropped={() => gone({ from: p.from?.name })} />;
  // (another in its place is a page of its own: what was switched off in the one before says nothing about this one)
  return <PlanHere key={p.id} of={p} all={r.data.plans} since={p.id !== id && p.id !== hers} onMade={made} came={came} onCame={had} again={r.refresh} onDropped={() => gone({ from: p.from?.name })} />;
}
/** They came from an assistant's chat, by its link, and it's still there. */
const GoBack = ({ to }: { to?: string }) => to ? <Text live>{`You can go back to ${to}.`}</Text> : null;
function PlanHere(its: OnePlan) {
  const { of: p, came, onCame: had } = its, { id } = p, { o, on, wrong, unread, waiting, others, into, runs, unsure, did, not, clock, chat, may, talk, offer, read, back, change, ticked, toggle, approve, drop } = usePlan(its);
  return <Stack gap={3}>{p.from && into.map((x) => <Heed key={x.step}>{clashSaid(x, p.steps, p.from!.name, clock)}</Heed>)}{runs.map(({ x, hits, at }) => on.includes(at) && <Heed key={at}>{clashSaid(hits, x.steps, x.from!.name, clock)}</Heed>)}{waiting && p.from && unsure && <Heed>{UNSURE}</Heed>}{unread && <Banner action={<Button onClick={() => read(true)}>Got it</Button>}>This has changed since you saw it. Have another look.</Banner>}<OfferCard of={o} clash={[...into.map((x) => x.step), ...runs.map((r) => r.at)]} unread={unread} by={proposedBy(p)} theirs={p.said} asks={!!p.from} also={others.map((x) => ({ of: offerOf(x), on: ticked(x) }))} onToggle={toggle} onApprove={approve} onChange={(steps) => change(steps)} onDrop={drop} onUndo={() => { void back(id); }} />{p.from && into.length > 0 && <Text size={2} tone="mut">{untickSaid(into, p.steps, p.from.name)}</Text>}{p.checked && <Rows><Row title="What was checked" end={<Onward />} href={`/ask/checked/${id}`} /></Rows>}{p.from && p.state !== 'undone' && came.some((x) => x.id === id && x.plan) && !waiting && <GoBack to={p.from.name} />}{did.map((x) => <OfferCard key={x.id} of={offerOf(x)} front={false} onToggle={() => {}} onApprove={() => {}} onChange={async () => {}} onDrop={() => {}} onUndo={() => { void back(x.id); }} />)}{not.length > 0 && <Banner tone="bad">{not.map((x) => <span key={x}>{x}<br /></span>)}</Banner>}{chat && p.from ? <InChat app={p.from} onDone={(yes) => { talk(false); if (yes) offer(false); }} /> : may && p.from && <AtOnce app={p.from} onDone={() => offer(false)} />}{wrong && <Banner tone="bad">{wrong}</Banner>}{p.state === 'proposed' && !online.value && <Text size={2} tone="mut">Approving it needs a connection.</Text>}</Stack>;
}
/** Asked once, after the third yes to things that were all theirs alone. */
function AtOnce({ app, onDone }: { app: { id: string; name: string }; onDone: () => void }) {
  const [busy, set] = useState(false), [wrong, tell] = useState('');
  const yes = async () => { set(true); tell(''); try { await confirmThen(() => call('access.set', { params: { id: app.id }, body: { acts: 'own' } })); await refresh((_, s) => s === 'identity'); say(ATONCE.did(app.name)); onDone(); } catch (e) { tell(failed(e).message); set(false); } };
  return <Card title={ATONCE.title} actions={<><Button onClick={() => { void yes(); }} disabled={busy}>{ATONCE.yes}</Button><Button kind="plain" onClick={onDone} disabled={busy}>{ATONCE.no}</Button></>}>{ATONCE.text(app.name)}{wrong && <><br /><Text size={2} tone="bad" live>{wrong}</Text></>}</Card>;
}
/** Asked once, after the first yes that could have been said in the chat. */
function InChat({ app, onDone }: { app: { id: string; name: string }; onDone: (yes: boolean) => void }) {
  const [busy, set] = useState(false), [wrong, tell] = useState('');
  const yes = async () => { set(true); tell(''); try { await confirmThen(() => call('access.set', { params: { id: app.id }, body: { acts: 'chat' } })); await refresh((_, s) => s === 'identity'); say(INCHAT.did(app.name)); onDone(true); } catch (e) { tell(failed(e).message); set(false); } };
  return <Card title={INCHAT.title} actions={<><Button onClick={() => { void yes(); }} disabled={busy}>{INCHAT.yes}</Button><Button kind="plain" onClick={() => onDone(false)} disabled={busy}>{INCHAT.no}</Button></>}>{INCHAT.text(app.name)}{wrong && <><br /><Text size={2} tone="bad" live>{wrong}</Text></>}</Card>;
}
