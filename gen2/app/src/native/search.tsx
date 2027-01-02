// Finding anything, for the app to draw. It looks where the web's own page does, by the same search (../parts/search.ts), and keeps what was looked for with it (../screens/library/lately.ts).
import { useEffect, useRef, useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui'; import type { Brief, Item } from '@inflite/contract';
import { me, useRoute } from '../data.ts'; import { faceOf } from '../parts/faces.ts'; import { recentsBack, snippetOf } from '../parts/find.ts'; import { kindOf } from '../parts/kinds.ts'; import { useUnlock } from '../parts/locked.tsx'; import { plainOf } from '../parts/note.ts'; import { useNow } from '../parts/now.ts'; import { key } from '../parts/sealed.ts'; import { useSearch } from '../parts/search.ts';
import { foundAs } from '../parts/mail.ts'; import { useMailAccess } from '../parts/mail-access.ts'; import { chatHref } from '../parts/talk.ts'; import { ago } from '../parts/words.ts'; import { last, lately, latelyKept, putLately, remember } from '../screens/library/lately.ts';
import { asksMore } from './here.ts'; import { useInside } from './library-cards.tsx'; import { shutAreas } from './locks.ts'; import type { Maker, MakerProps } from './made.ts'; import type { Face } from './paper.ts'; import { bestOf, searchPaper, wordsFound } from './search-paper.ts'; import { Not, picOf, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => { const { q: _, ...rest } = p.query; return !me.value || asksMore(rest) ? <Not say={p.say} wait={false} /> : <Find {...p} />; };
export default Page;
function Find({ at, query, say }: MakerProps) {
  const [q, set] = useState(query.q ?? last.peek()), [sort, setSort] = useState(''), mine = useRef(q), r = useSearch(q), { s, on, all, whose, total } = r, { now, zone } = useNow(), lock = useUnlock(), shell = useShellSaid(at); useEffect(() => { last.value = mine.current = q; }, [q]);
  // (it may be looked for from somewhere else, with this already here)
  useEffect(() => { if (last.peek() !== mine.current) set(last.peek()); }, [last.value]); useEffect(() => { void latelyKept(); }, []); useEffect(() => { setSort(''); }, [s]);
  // (it's worth keeping once it's been looked at for a while)
  useEffect(() => { if (!on || !total) return; const t = setTimeout(() => remember(q), 4000); return () => clearTimeout(t); }, [s, on, !!total]);
  const hasMail = useMailAccess().may === true, recent = lately.value ?? [], forget = () => { void latelyKept().then((was) => { putLately([]); pass('What you looked for is forgotten', () => { putLately(recentsBack(was, lately.peek() ?? [])); pass('What you looked for is back'); }); }); };
  const best = on ? bestOf(all, s) : undefined, looks = useInside(best ? [best] : []), named = (id: string, name: string, src: string | undefined): Face => { const pic = picOf(src); return { id, name, ...(pic ? { pic } : {}) }; }, people = useRoute('people.list', me.value?.role === 'guest' ? null : {}).data?.people;
  const face = (x: Brief | Item): Face | undefined => { const kind = kindOf(x); return kind === 'person' || kind === 'business' ? named(x.id, x.title || 'Untitled', faceOf(people?.find((p) => p.id === x.id)?.account)) : undefined; };
  const trouble = (lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message, opened = (w: { body: string; checks: { text: string }[] }) => w.checks.length > 0 && !w.body;
  usePaper(say, searchPaper({
    q, s, on, busy: r.busy, sort, all, line: (x) => r.lineFor(x, now, zone) ?? '', ...(best && looks.inside.get(best.id) ? { look: looks.inside.get(best.id)! } : {}), face, recent, locked: key.value !== 'locked' ? 'no' : lock.busy ? 'opening' : 'yes', ...(trouble ? { trouble } : {}), mails: r.mails, notes: shell, shut: shutAreas().filter((a) => a !== 'mail' || hasMail),
    sealed: r.sealed.map(([id, w]) => ({ id, title: w.title, says: snippetOf([plainOf(w.body), ...w.checks.map((c) => c.text)].join('\n'), s), list: opened(w) })),
    chats: r.hits.map((h) => { const c = r.chat?.rows.value?.find((x) => x.id === h.chatId), group = c?.kind === 'group', them = group ? undefined : whose.friend(h.chatId), name = c?.name ?? h.title; return { id: `chat:${h.token}`, title: name, ...(h.sub ? { words: wordsFound(h.sub, s) } : {}), end: ago(h.at, now, zone), face: named(them?.id ?? h.chatId, name, faceOf(them?.account) ?? r.chat?.pictureOf(c?.avatar)), href: chatHref(h.chatId, group) }; }),
    mail: r.threads.map((t) => { const { from, says } = foundAs(t); return { id: `mail:${t.id}`, title: from, words: wordsFound(says, s), end: ago(t.at, now, zone), ...(t.wary ? { glyph: 'alert' } : { face: named(whose.of(t.address)?.id ?? (t.address || t.id), from.replace(/[\u2066-\u2069]/g, ''), whose.face(t)) }), href: `/mail/${encodeURIComponent(t.id)}` }; }),
    away: !on ? '' : r.away ? r.net ? 'InFlite couldn’t be reached, so this is only what’s on this device.' : 'You’re offline, so this is only what’s on this device.' : r.mails && r.mail.error && !r.mail.data ? `Your mail couldn’t be looked through. ${r.mail.error.message}` : '',
  }), { q: (v) => { set(v ?? ''); }, 'q:enter': (v) => remember(v ?? q), sort: (v) => { if (v) setSort(v === 'all' ? '' : v); }, forget, unlock: lock.open, ...Object.fromEntries(recent.map((x, i) => [`again:${i}`, () => set(x)])) });
  return <>{looks.draws}{lock.sheet}</>;
}
