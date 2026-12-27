// A vote an assistant wrote, before anybody's asked: what it says, and who to put it to. It's asked of nobody until someone's
// chosen here, and what the assistant hears is the same whoever that is. Once it's done, this says who was asked and leads to it.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AskTimes, AskTurn, Banner, Button, Label, Line, ReachTick, Receipt, Rows, Stack, Text, Waiting } from '@inflite/ui';
import { call, failed, me, online, refresh, useRoute } from '../data.ts';
import { approving, undoPlan } from '../parts/acts.tsx';
import { useNow } from '../parts/now.ts';
import { Failed } from '../parts/state.tsx';
import { ago } from '../parts/words.ts';
import type { Plan } from './ask/records.ts';
import { asked, hears, meant, whom } from './ask/votes.ts';

/** Under the page's name: who wrote it, and when. */
export function WroteBy({ of: p }: { of: Plan }) { const { now, zone } = useNow(), at = ago(p.created, now, zone); return <>{`${p.from?.name ?? 'An assistant'} wrote this for you, ${/^\d/.test(at) && !at.endsWith('ago') ? `at ${at}` : at.charAt(0).toLowerCase() + at.slice(1)}`}</>; }

export function AskPeople({ of: p, since, again: anew, onDropped }: { of: Plan; /** it was changed after the link to it was made */ since: boolean; again: () => Promise<void>; onDropped: () => void }) {
  const clock = useNow(), all = useRoute('spaces.list', {}), access = useRoute('access.list', p.from ? {} : null), [picked, choose] = useState<string | null>(null), [at, see] = useState(p.id), [swapped, swap] = useState(false), mine = useRef(new Set<string>()), pressed = useRef(false), [busy, set] = useState(false), [wrong, tell] = useState(''), account = me.value?.account ?? '';
  // (what they chose was for the one they were looking at. Anything that takes its place, unless this page made it, is read and chosen for again)
  const other = p.id !== at && !mine.current.has(p.id), chosen = other ? '' : picked; useLayoutEffect(() => { if (p.id === at) return; see(p.id); if (other) { choose(''); swap(true); tell(''); } }, [p.id]);
  const ask = asked(p, clock), spaces = all.data?.spaces ?? [], could = whom(spaces, account), first = ask.space !== 'me' ? ask.space : meant(ask.who, spaces, account), to = could.find((x) => x.id === (chosen ?? first)), app = p.from?.name ?? 'It';
  const doing = async (f: () => Promise<unknown>) => { set(true); tell(''); try { await f(); } catch (e) { tell(failed(e).message); } await anew(); set(false); };
  if (p.state !== 'proposed') {
    const item = p.results.find((r) => r.ok)?.item, back = p.state === 'undone', no = p.results.find((r) => !r.ok); if (!item && !back) return <Text live>{no ? `That couldn’t be done, so nobody was asked. ${no.message ?? ''}`.trim() : 'This isn’t waiting any more. Nobody was asked.'}</Text>;
    return <Stack gap={3}><AskTimes title={ask.title} times={ask.times} /><AskTurn label="What was done" now={p.state} asked={pressed.current}><Receipt title={to ? `${to.others} ${to.n === 1 ? 'has' : 'have'} been asked` : 'They’ve been asked'} undone={back} onUndo={() => { void doing(() => undoPlan(p.id, { quiet: true })); }} action={item && !back ? <Button kind="go" href={`/item/${item}`}>See who can come</Button> : undefined}>{back ? 'It’s been taken back, and nobody can answer it any more.' : 'It’s in your calendar for each of those times, until you settle it on one.'}</Receipt></AskTurn>{p.from && !back && <Text live>{`You can go back to ${p.from.name}.`}</Text>}{wrong && <Banner tone="bad">{wrong}</Banner>}</Stack>;
  }
  // (what's approved is always what's on the screen: with somewhere else chosen it's a new plan, made in place of this one. InFlite refuses that if something else has taken its place, and the yes if it isn't to what the mark's of)
  const yes = () => doing(async () => {
    choose(to!.id); pressed.current = true;
    const s = p.steps[0]!, it = to!.id === ask.space ? p : (await call('plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...s, item: { ...s.item!, space: to!.id as `spc_${string}` } }], ...(p.said ? { said: p.said } : {}), ...(p.asked ? { asked: p.asked } : {}) } })).plan; mine.current.add(it.id);
    const { plan } = await approving(it.id, undefined, it.mark), no = plan.results.find((r) => !r.ok); if (no) tell(no.message ?? 'It couldn’t be done.'); await refresh((_, x) => x === 'core');
  });
  const no = () => doing(async () => { await call('plans.dismiss', { params: { id: p.id } }); onDropped(); });
  if (ask.gone) return <Stack gap={5}><AskTimes title={ask.title} times={ask.times} /><Banner>{`${ask.gone < ask.times.length ? ask.gone === 1 ? 'One of these times has gone' : 'Some of these times have gone' : 'These times have gone'}, so nobody can be asked about them. Ask ${p.from?.name ?? 'your assistant'} for some that are still to come.`}</Banner><Button wide disabled={busy} onClick={() => { void no(); }}>Don’t ask</Button>{wrong && <Banner tone="bad">{wrong}</Banner>}</Stack>;
  const reach = access.data?.access.find((a) => a.id === p.from?.id)?.reach, sees = !to || !reach ? null : reach.spaces === 'all' || reach.spaces.includes(to.id) || !!reach.more?.spaces.includes(to.id);
  return <Stack gap={5}>{(swapped || other) && !mine.current.has(p.id) ? <Banner>It’s been changed since you opened it, so read it again and choose who to ask.</Banner> : since && !mine.current.has(p.id) && !busy && <Banner>It’s been changed since that link was made, so read it again.</Banner>}<AskTimes title={ask.title} times={ask.times}>Which of these suit you?</AskTimes>
    <div role="group" aria-label="Who to ask"><Label>Who to ask</Label>{!all.data ? all.error && !all.waiting ? <Failed error={all.error} what="Your spaces" onRetry={() => { void all.refresh(); }} /> : <Waiting lines={2} label="Opening your spaces" />
      : could.length ? <Rows>{could.map((x) => <ReachTick key={x.id} glyph="people" tile label={x.name} detail={x.detail} on={x.id === to?.id} disabled={busy} onChange={(on) => choose(on ? x.id : '')} />)}</Rows>
        : <Stack gap={3}><Text tone="mut">You don’t share a space with anyone yet, so there’s nobody to ask.</Text><Line><Button href="/settings/spaces">Share a space</Button></Line></Stack>}</div>
    <Stack gap={2}><Button kind="go" wide disabled={busy || !to || !online.value} onClick={() => { void yes(); }}>{busy ? 'Asking' : to ? `Ask ${to.others}` : 'Choose who to ask'}</Button><Button wide disabled={busy} onClick={() => { void no(); }}>Don’t</Button></Stack>
    {wrong && <Banner tone="bad">{wrong}</Banner>}<Text size={2} tone="mut" live>{hears(app, to, sees)}</Text>{!online.value && <Text size={2} tone="mut">Asking needs a connection.</Text>}</Stack>;
}
