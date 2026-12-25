// Ask: one box for finding, asking and planning. What's typed is understood on this device (./ask/read.ts) and comes to one
// of: a place to go, an answer from someone's own records (./ask/answers.ts), a plan that waits for a yes
// (./ask/planner.ts), or what was found. Nothing here sends what was typed anywhere but Search and the plan itself.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AskBox, AskHead, AskThread, AskTurn, Banner, Button, Label, Line, Message, Orb, RoundButton, Row, Rows, Say, Stack, Text, Title, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, failed, me, online, refresh, useRoute } from '../data.ts';
import { besideNow, go, useBeside, useTitle, type ScreenProps } from '../router.ts';
import { KeyHint } from '../parts/key-hint.tsx';
import { Me } from '../parts/me.tsx';
import { approve, undoPlan } from '../parts/acts.tsx';
import { Failed, Gone } from '../parts/state.tsx';
import { count } from '../parts/words.ts';
import { canHear, hive } from './ask/hive.ts';
import { engine, look } from './ask/engine.ts';
import { OfferCard, OfferWaiting } from './ask/offer.tsx';
import { Behind, DevicePage, EarlierPage, MemoryPage, Unlock } from './ask/pages.tsx';
import { again, ask, doOffer, drop, keepFact, lookBack, past, patch, patchOffer, reopen, replace, startAfresh, stop, talk, undoOffer, without, type Offer, type Turn } from './ask/talk.ts';
import { followed } from './ask/leave-out.ts';
import { proposedBy } from './ask/planner.ts';
import type { Plan, Step } from './ask/records.ts';

const PAGES = { earlier: ['Earlier', EarlierPage], memory: ['What Ask remembers', MemoryPage], device: ['On this device', DevicePage] } as const, onDevice = () => `Hive, on this ${/iPhone|Android.+Mobile/.test(navigator.userAgent) ? 'phone' : 'device'}`;
export default function Ask(p: ScreenProps) { return p.pane ? <Behind plans={useWaiting() ?? []} /> : <Asking {...p} />; }
const useWaiting = () => { const r = useRoute('plans.list', {}); return r.data ? r.data.plans.filter((p) => p.state === 'proposed') : r.waiting ? undefined : []; };
function Asking({ params }: ScreenProps) {
  // (what's waiting, and what was asked before, are beside it on a wide screen. What's
  // come of this conversation doesn't count, so that nothing moves while it goes on)
  const waits = useWaiting(), was = past.value, own = new Set([params.plan, ...talk.value.turns.map((t) => t.offer?.id)]), some = !!waits?.some((p) => !own.has(p.id)) || (Array.isArray(was) && was.some((p) => p.id !== talk.value.id)); useEffect(() => { void lookBack(); }, []); useBeside(params.id === 'earlier' ? null : some ? '/ask/earlier' : !waits || was === null ? undefined : null);
  const who = me.value, id = params.id ?? '', page = id in PAGES ? id as keyof typeof PAGES : '', name = page ? PAGES[page][0] : 'Ask'; useTitle(name); if (!who) return null; const Of = page && PAGES[page][1];
  const sections: MenuItem[] = [{ label: 'Ask', href: '/ask', on: !page }, ...(talk.value.turns.length ? [{ label: 'New conversation', onPick: () => { startAfresh(); go('/ask'); } }] : []), ...(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((p) => ({ label: PAGES[p][0], href: `/ask/${p}`, on: p === page }))];
  return <><Title title={name} detail={page ? undefined : onDevice()} sections={sections} end={<Me />} />{Of ? <Of /> : params.plan ? <OnePlan key={params.plan} id={params.plan} /> : <Talking id={id} />}</>;
}

/* ---- a conversation ---- */
const TRY = ['What’s on tomorrow?', 'When am I free this week?', 'Will it be dry on Saturday?', 'Plan Saturday around a long ride and dinner at seven'];
function Talking({ id }: { id: string }) {
  const t = talk.value, [text, write] = useState(''), [gone, lost] = useState(false), [front, bring] = useState(''), busy = t.turns.some((x) => x.busy), last = t.turns.at(-1); useEffect(() => { lost(false); if (id) void reopen(id).then((ok) => lost(!ok)); }, [id]);
  const send = (words: string) => { write(''); void ask(words); }, open = t.turns.filter((x) => x.offer?.state === 'open' || x.offer?.state === 'busy'), now = open.find((x) => x.id === front) ?? open.at(-1) ?? (last?.offer?.state === 'done' ? last : undefined); if (gone) return <Gone what="That conversation" href="/ask" back="Go to Ask" />; if (id && t.id !== id) return <Waiting />;
  return <><Orb size="large" busy={busy} />{!t.turns.length ? <Start onAsk={send} /> : <AskThread label="Your conversation with Ask" last={`${last?.id} ${last?.busy ?? 'done'} ${last?.offer?.state ?? ''}`}>{t.turns.map((x) => <OneTurn key={x.id} of={x} front={x === now} onFront={() => bring(x.id)} onAsk={send} />)}</AskThread>}
    <AskBox><Say label="Ask Hive" placeholder="Ask, find or plan" value={text} onInput={write} onSend={() => send(text)} busy={busy} quiet={!!now} end={<Voice onHeard={(w) => write(text ? `${text} ${w}` : w)} />} /></AskBox></>;
}
function Start({ onAsk }: { onAsk: (words: string) => void }) {
  const waits = useWaiting(), plans = besideNow() ? [] : waits ?? [], [every, show] = useState(false), e = engine.value; useEffect(() => { void look(); }, []);
  return <Stack gap={4}><AskHead><Text>Find something, ask about your day, or say what you’d like done. Nothing changes until you approve it.</Text></AskHead>
    {plans.length > 0 && <div><Label>Waiting for you</Label><Rows>{plans.slice(0, every ? 50 : 4).map((p) => <Row key={p.id} title={p.title} detail={`${count(p.steps.length, 'step')}. ${proposedBy(p)}`} href={`/ask/plan/${p.id}`} />)}{!every && plans.length > 4 && <Row title={`All ${plans.length} plans`} onOpen={() => show(true)} />}</Rows></div>}
    <div><Label>Try</Label><Rows>{TRY.map((x) => <Row key={x} wrap title={x} onOpen={() => onAsk(x)} />)}</Rows></div>
    {e?.state === 'off' && <Rows><Row wrap title="Answers in a sentence" detail={`A model for this device can put what’s found into words. ${e.size}, and it stays here.`} href="/ask/device" /></Rows>}<KeyHint /></Stack>;
}
function OneTurn({ of: t, front, onFront, onAsk }: { of: Turn; front: boolean; onFront: () => void; onAsk: (words: string) => void }) {
  const a = t.answer, o = t.offer, none = !a && !o && !t.busy && !t.wrong && !t.before;
  return <><Message mine>{t.asked}</Message>
    {t.busy && <Line><Text size={2} tone="mut" live>{t.busy === 'reading' ? 'Reading what was found, on this device' : 'Looking'}</Text>{t.busy === 'reading' && <Button onClick={stop}>Stop</Button>}</Line>}
    {t.before && <AskTurn label="From before"><Line><Text size={2} tone="mut">This was answered from your records as they were.</Text><Button onClick={() => { void again(t.id); }}>Ask again</Button></Line></AskTurn>}
    {(a || t.wrong || none) && <AskTurn label="Answer">{a && <Message who="Ask" foot={t.foot}>{a.say}{a.detail && <Text size={2} tone="mut">{a.detail}</Text>}</Message>}{t.wrong && <Banner tone="bad" action={!o && <Button onClick={() => { void again(t.id); }}>Try again</Button>}>{t.wrong}</Banner>}
      {a && a.used.length > 0 && <Rows>{a.used.slice(0, 8).map((u) => <Row key={`${u.id} ${u.detail}`} wrap title={u.title} detail={u.detail} href={u.href} />)}</Rows>}{a?.choices && <Rows>{a.choices.map((c) => <Row key={c.as + c.detail} title={c.label} detail={c.detail} onOpen={() => onAsk(c.as)} />)}</Rows>}{t.unlock && <Unlock none={false} onDone={() => { void (t.unlock === 'open' ? again(t.id) : keepFact(t.unlock!).then((p) => patch(t.id, { unlock: undefined, ...p }))); }} />}{a?.next && <Line><Button href={a.next.href}>{a.next.label}</Button></Line>}</AskTurn>}
    {o && (o.state === 'open' && !front ? <OfferWaiting of={o} onFront={onFront} /> : <><OfferCard of={o} front={front} onToggle={(s, on) => patchOffer(t.id, { off: on ? o.off.filter((x) => x !== s) : [...o.off, s] })} onApprove={() => { void doOffer(t.id); }} onChange={(steps) => replace(t.id, steps)} onDrop={() => { void drop(t.id); }} onUndo={() => { void undoOffer(t.id); }} />{t.foot && <Text size={2} tone="mut">{t.foot}</Text>}</>)}</>;
}
/** Only where the browser can turn speech into words on the device itself. */
function Voice({ onHeard }: { onHeard: (words: string) => void }) {
  const [can, allow] = useState(false), [on, set] = useState<AbortController | null>(null), [why, tell] = useState(''), heard = useRef(onHeard); heard.current = onHeard; useEffect(() => { void canHear().then(allow); }, []); useEffect(() => () => on?.abort(), [on]); if (!can) return null;
  const start = async () => { const mine = new AbortController(); set(mine); tell(''); try { await (await hive('private'))!.dictate(mine.signal, () => tell('That wasn’t heard. Try again, or type it.'), (w) => { if (w) heard.current(w); }, () => set(null)); } catch { set(null); tell('The microphone couldn’t be used. Type it instead.'); } };
  return <>{why && <Text size={1} tone="bad" live>{why}</Text>}<RoundButton glyph={on ? 'stop' : 'mic'} kind="plain" label={on ? 'Stop listening' : 'Speak'} onClick={() => { if (on) { on.abort(); set(null); } else void start(); }} /></>;
}

/* ---- a plan that's waiting, whoever made it ---- */
const offerOf = (p: Plan): Offer => ({ id: p.id, here: false, title: p.title, steps: (p.state === 'proposed' ? p.steps : p.steps.filter((s) => p.results.some((r) => r.step === s.id && r.ok))) as Step[], notes: [], made: Date.parse(p.created), off: [], asked: p.asked ?? '', state: p.state === 'proposed' ? 'open' : p.state === 'done' || p.state === 'part-done' ? 'done' : p.state === 'undone' ? 'undone' : 'gone', ...(p.state === 'proposed' ? {} : { plan: p }) });
function OnePlan({ id }: { id: string }) {
  const r = useRoute('plans.list', {}, { hold: true }), p = r.data?.plans.find((x) => x.id === id), [off, leave] = useState<string[]>([]), [busy, set] = useState(false), [wrong, tell] = useState(''), [dropped, gone] = useState(false);
  if (!r.data) return r.error ? <Failed error={r.error} what="This plan" onRetry={() => { void r.refresh(); }} /> : <Waiting />; if (!p && !dropped) return r.waiting ? <Waiting /> : <Gone what="That plan" href="/ask" back="Go to Ask" />;
  if (dropped || !p) return <Stack gap={3}><AskTurn label="Thrown away" now="gone"><Text live>It’s been thrown away. Nothing in it was done.</Text></AskTurn><Line><Button href="/ask">Go to Ask</Button></Line></Stack>;
  const o: Offer = { ...offerOf(p), off: p.state === 'proposed' ? off : [], ...(busy ? { state: 'busy' as const } : {}) }, doing = async (f: () => Promise<unknown>) => { set(true); tell(''); try { await f(); await r.refresh(); } catch (e) { tell(failed(e).message); } set(false); };
  const renew = () => refresh((_, s) => s === 'core'), change = async (keep: Step[], also = '') => { tell(''); try { const { steps, notes } = await without(o, keep), { plan } = await call('plans.make', { body: { title: p.title, steps: steps as Plan['steps'], ...(p.said ? { said: p.said } : {}), ...(p.asked ? { asked: p.asked } : {}) } }); await call('plans.dismiss', { params: { id } }).catch(() => {}); await renew(); go(`/ask/plan/${plan.id}`, { replace: true }); if (also || notes.length) say([also, ...notes].filter(Boolean).join(' ')); } catch (e) { tell(failed(e).message); } };
  return <Stack gap={3}><OfferCard of={o} by={proposedBy(p)} theirs={p.said} onToggle={(s, on) => leave(on ? off.filter((x) => x !== s) : [...off, s])} onApprove={() => { if (followed(o.steps, off).length) void change(o.steps.filter((s) => !off.includes(s.id)), 'This is the plan without what you switched off. Approve it if it’s right.'); else void doing(() => approve(id, { quiet: true, steps: off.length ? p.steps.filter((s) => !off.includes(s.id)).map((s) => s.id) : undefined })); }} onChange={(steps) => change(steps)} onDrop={() => { void doing(async () => { await call('plans.dismiss', { params: { id } }); gone(true); }); }} onUndo={() => { void doing(() => undoPlan(id, { quiet: true })); }} />{wrong && <Banner tone="bad">{wrong}</Banner>}{p.state === 'proposed' && !online.value && <Text size={2} tone="mut">Approving it needs a connection.</Text>}</Stack>;
}
