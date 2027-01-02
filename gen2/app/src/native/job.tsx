// One job, for the app to draw. It's changed as the web's own page changes it (../screens/jobs.tsx), whose sheets it opens; given to another assistant only on the page where all of it's read first.
import { useEffect, useRef, useState } from 'preact/hooks'; import type { ComponentChildren } from 'preact'; import { say as pass } from '@inflite/ui';
import { call, me, online, refresh, useRoute } from '../data.ts'; import { useDoing } from '../parts/doing.tsx'; import { clockSaid, type Job } from '../parts/jobs-said.ts'; import { useNow } from '../parts/now.ts'; import { at as where, go } from '../router.ts'; import { Say, When, Who, useThose } from '../screens/jobs.tsx';
import { older } from './bits.ts'; import { LIST, isChanged, jobPaper, unkept } from './jobs-paper.ts'; import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || !p.id || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <One key={p.id} {...p} />;
export default Page;
type Times = Pick<Job, 'days' | 'at'>; const UP = { href: LIST, label: 'Jobs' }, again = () => refresh((n) => n === 'jobs.list');
const put = async (j: Job, to: Partial<Pick<Job, 'say' | 'days' | 'at'>>) => { await call('jobs.set', { params: { id: j.id }, body: { name: j.name, say: j.say, days: j.days, at: j.at, ...to } }); await again(); };
/** Its words, in the web's own sheet, which says what went wrong itself. */
function Words({ of, onClose }: { of: Job; onClose: () => void }) { const doing = useDoing(); return <Say of={of} onClose={onClose} doing={doing} off={!!doing.busy || !online.value} onDone={(say) => void doing.run(async () => { await put(of, { say }); onClose(); pass('Changed'); })} />; }
/** Shut once they've gone somewhere from it. */
function Until({ onClose, children }: { onClose: () => void; children: ComponentChildren }) { const [from] = useState(where.value.path), now = where.value.path; useEffect(() => { if (now !== from) onClose(); }, [now]); return <>{children}</>; }
function One({ at, id, say }: MakerProps) {
  const r = useRoute('jobs.list', {}, { keep: false }), those = useThose(), clock = useNow(), shell = useShellSaid(at), [, draw] = useState(0), renew = () => draw((n) => n + 1), t = useRef({ draft: undefined as Times | undefined, tell: false, busy: false, ended: false }).current;
  const j = r.data?.jobs.find((x) => x.id === id && x.state !== 'waiting'), way = those.all.find((x) => x.id === j?.app?.id); if (j && t.draft && !isChanged(j, t.draft)) t.draft = undefined;
  // (what's chosen is kept where a press reads it at once, as Save may come a moment after a day)
  const draft = (x: Partial<Times>) => { if (!j || t.busy) return; t.draft = { days: j.days, at: j.at, ...t.draft, ...x }; renew(); }, doing = async (f: () => Promise<void>, then?: () => void) => { if (t.busy || !online.value) return; t.busy = true; renew(); const { ok } = await tried(f); t.busy = false; if (ok) then?.(); renew(); };
  const day = (n: number) => (v?: string) => { const days = (t.draft ?? j)!.days.filter((d) => d !== n); draft({ days: v === 'on' ? [...days, n].sort((a, b) => a - b) : days }); };
  usePaper(say, t.ended ? undefined : j ? jobPaper({ job: j, ...(way ? { way } : {}), ...(t.draft ? { draft: t.draft } : {}), tell: t.tell, busy: t.busy, off: !online.value, clock, notes: [...shell, ...older(r, online.value, clock)] })
    : r.data ? { title: 'That job isn’t here', says: 'You may have stopped it.', look: 'plain', up: UP, parts: [{ id: 'jobs', k: 'acts', acts: [{ id: 'jobs', label: 'See your jobs', href: LIST }] }] } : !online.value ? unkept('This job', false, UP) : r.error && !r.waiting ? lost('This job', r.error, online.value, { up: UP }) : undefined,
    !j ? { [AGAIN]: () => r.refresh() } : { [AGAIN]: () => r.refresh(), ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`day:${n}`, day(n)])),
      time: () => sheet((shut) => <When of={{ name: j.name, say: j.say, days: j.days, at: j.at, ...t.draft }} clock={clockSaid(j.zone, clock.zone)} onClose={shut} onDone={(x) => { shut(); draft(x); }} />), unsave: () => { t.draft = undefined; renew(); },
      save: () => { const to = t.draft; if (to?.days.length) void doing(() => put(j, to), () => { t.draft = undefined; t.tell = j.state === 'on'; pass('Changed'); }); },
      words: () => sheet((shut) => <Words of={j} onClose={shut} />), who: () => sheet((shut) => <Until onClose={shut}><Who of={j} others={those.able.filter((x) => j.state !== 'on' || x.id !== j.app?.id)} onClose={shut} /></Until>),
      carry: () => j.back && j.app && doing(async () => { await call('jobs.give', { params: { id: j.id }, body: { access: j.app!.id } }); await again(); }, () => pass(`${j.app!.name} can carry on`)),
      stop: () => doing(async () => { await call('jobs.end', { params: { id: j.id } }); t.ended = true; }, () => { go(LIST, { replace: true }); pass('Stopped'); void again(); }) }); return null;
}
