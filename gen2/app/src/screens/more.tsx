// An assistant asking to see something that's off. It opens only for one that really asked, and lately: the link says which connection and no more, so nobody can make one up that says
// anything. What's shown is what's answered. If it asks for something else meanwhile, that's asked from the start.
import { useEffect, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Asker, Button, Heed, Label, ReachTick, Rows, Stack, Text, Waiting } from '@inflite/ui';
import { call, confirmThen, failed, me, refresh, useRoute, type CallFailed } from '../data.ts';
import type { ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { useNow } from '../parts/now.ts';
import { Page } from '../parts/page.tsx';
import { sharedOf } from '../parts/reach.tsx';
import { answeredSaid, moreSaid, unchecked, whoseIn } from '../parts/reach-said.ts';
import { Failed, NeedsConnection } from '../parts/state.tsx';
import { timeAt } from '../parts/words.ts';

type Asked = AnswerOf<'access.wanted'>;
const done = <Button kind="go" wide href="/">Open Today</Button>, its = (id: string) => `/settings/access/${encodeURIComponent(id)}`;
export default function More({ params }: ScreenProps) { return <Asking key={params.id} id={params.id!} />; }
function Asking({ id }: { id: string }) {
  // (asked for each time, and never this device's copy: that could be a question that's been answered. `n`: which this is, so that nothing ticked for one is there for the next)
  const [q, show] = useState<{ of: Asked; n: number; else?: boolean } | null>(null), [bad, fail] = useState<CallFailed | null>(null), [answer, say] = useState<{ of: Asked; yes: boolean; till: string | null } | null>(null);
  const look = async (other?: boolean) => { fail(null); try { const of = await call('access.wanted', { params: { id } }); show((was) => ({ of, n: (was?.n ?? 0) + 1, else: other })); } catch (e) { show(null); fail(failed(e)); } }; useEffect(() => { void look(); }, []);
  if (answer) { const s = answeredSaid(answer.of.name, answer.of.what, answer.yes, answer.till); return <Page {...s} actions={<>{done}<Button wide href={its(id)}>{`See what ${answer.of.name} can see`}</Button></>} />; }
  if (bad) return bad.code === 'not_found' ? <Page title="Nothing’s asking" lead="An assistant’s question can be answered for ten minutes. If yours still needs something, ask it to try again." actions={<>{done}<Button wide href="/settings/access">See what can get in</Button></>} />
    : <Page title="That couldn’t be opened" lead={bad.message} actions={<Button kind="go" wide onClick={() => { void look(); }}>Try again</Button>} />;
  if (!q) return <Page title="Seeing what it wants"><Waiting lines={3} label="Seeing what it wants" /></Page>;
  return <Question key={q.n} id={id} of={q.of} other={q.else} onOther={() => { void look(true); }} onNone={fail} onDone={(yes, till) => { say({ of: q.of, yes, till }); void refresh((n) => n === 'access.list' || n === 'access.sees'); }} />;
}
function Question({ id, of: q, other, onOther, onNone, onDone }: { id: string; of: Asked; other?: boolean; onOther: () => void; onNone: (e: CallFailed) => void; onDone: (yes: boolean, till: string | null) => void }) {
  const { now, zone } = useNow(), shared = q.what === 'shared', all = useRoute('spaces.list', shared || q.reach.more?.spaces.length ? {} : null), spaces = sharedOf(all.data?.spaces), had = q.reach.spaces, left = spaces.filter((s) => had !== 'all' && !had.includes(s.id)), [picked, pick] = useState<string[]>([]), doing = useDoing(), s = moreSaid(q, spaces, { now, zone }), not = unchecked({ kind: 'app', known: q.known, name: q.name });
  const put = (body: Parameters<typeof call<'access.more'>>[1]['body'], name: string) => void doing.run(async () => {
    try { await confirmThen(() => call('access.more', { params: { id }, body })); onDone(body.yes, body.yes && body.hour ? timeAt(zone, q.reach.more && Date.parse(q.reach.more.until) > Date.now() ? q.reach.more.until : Date.now() + 36e5) : null); }
    catch (e) { const f = failed(e); if (f.code === 'changed_elsewhere') onOther(); else if (f.code === 'not_found') onNone(f); else throw e; }
  }, name), yes = (hour: boolean) => put({ yes: true, what: q.what, hour, ...(shared && { spaces: picked }) }, hour ? 'hour' : 'end'), off = !!doing.busy || shared && !picked.length;
  return <Page title={s.title} hello={<Asker name={q.name} known={q.known} title={s.title} />} lead={other ? 'It’s asking for this now, and not what was here before.' : 'It asked for this just now.'}
    actions={<><Button kind="go" wide disabled={off} onClick={() => yes(true)}>{doing.busy === 'hour' ? 'Letting it' : s.hour}</Button><Button wide disabled={off} onClick={() => yes(false)}>{doing.busy === 'end' ? 'Letting it' : 'Until I end it'}</Button><Button kind="plain" wide disabled={!!doing.busy} onClick={() => put({ yes: false, what: q.what }, 'no')}>Not now</Button></>}
    links={<Text size={2} tone="mut">{[s.after, s.ends].filter(Boolean).join(' ')}</Text>}>
    <Stack>{not && <Heed>{`${not} Anything you let it see goes to whoever made it.`}</Heed>}{s.heed && <Heed>{s.heed}</Heed>}
      {shared && <div><Label>Choose what</Label>{!all.data ? all.error && !all.waiting ? <Failed error={all.error} what="Your spaces" onRetry={() => { void all.refresh(); }} /> : <Waiting lines={2} label="Opening your spaces" />
        : left.length ? <Rows>{left.map((x) => <ReachTick key={x.id} label={x.name} detail={whoseIn(x, me.value?.account ?? '')} on={picked.includes(x.id)} disabled={!!doing.busy} onChange={(on) => pick(on ? [...picked, x.id] : picked.filter((y) => y !== x.id))} />)}</Rows> : <Text>{spaces.length ? 'It can see every space you’re in already.' : 'You don’t share a space with anyone yet.'}</Text>}</div>}
      <Trouble of={doing.error} /><NeedsConnection /></Stack></Page>;
}
