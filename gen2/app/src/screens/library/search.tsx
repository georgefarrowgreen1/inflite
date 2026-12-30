// Search: everything ../../parts/search.ts finds, in its groups, and what's been looked for lately.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Arrows, Button, Field, Hidden, Label, Line, Person, Rows, Shelf, Stack, Text, Title, Waiting, say } from '@inflite/ui';
import { faceOf } from '../../parts/faces.ts';
import { KeyHint } from '../../parts/key-hint.tsx';
import { Me } from '../../parts/me.tsx';
import { grouped, recentsBack, snippetOf } from '../../parts/find.ts';
import { ItemRow, isOpen } from '../../parts/item.tsx';
import { kindName, kindOf } from '../../parts/kinds.ts';
import { useUnlock } from '../../parts/locked.tsx';
import { plainOf } from '../../parts/note.ts';
import { useNow } from '../../parts/now.ts';
import { key } from '../../parts/sealed.ts';
import { useSearch } from '../../parts/search.ts';
import { NoMatch } from '../../parts/state.tsx';
import { foundAs } from '../../parts/mail.ts';
import { chatHref } from '../../parts/talk.ts';
import { ago, count } from '../../parts/words.ts';
import { useTitle, type ScreenProps } from '../../router.ts';
import { last, lately, latelyKept, putLately, remember } from './lately.ts';

export default function Search({ query, pane }: ScreenProps) {
  const [q, set] = useState(query.q ?? last.peek()), { s, on, mails, net, away, all, own, lineFor, sealed, threads, hits, chat, whose, mail, total, busy } = useSearch(q), groups = grouped(all), { now, zone } = useNow(), lock = useUnlock(); useTitle('Search'); const mine = useRef(q); useEffect(() => { last.value = mine.current = q; }, [q]);
  // (it may be looked for from what Ctrl+K opens, with this already here)
  useEffect(() => { if (last.peek() !== mine.current) set(last.peek()); }, [last.value]);
  const recent = lately.value ?? [], asked = useRef(false); useEffect(() => { void latelyKept(); }, []);
  // (the button goes with them, so the cursor goes to the column it was in)
  const forget = () => { const at = document.activeElement?.closest<HTMLElement>('#pane, #main'); void latelyKept().then((was) => {
    putLately([]); requestAnimationFrame(() => { if (document.activeElement === document.body) at?.focus({ preventScroll: true }); });
    say('What you looked for is forgotten', () => { putLately(recentsBack(was, lately.peek() ?? [])); say('What you looked for is back'); }); }); };
  // (it's worth keeping once something's opened from it, or it's been looked at for a while)
  useEffect(() => { asked.current = false; if (!on || !total) return; const t = setTimeout(() => remember(q), 4000); return () => clearTimeout(t); }, [s, on, !!total]);
  return <Arrows onEscape={() => set('')}><Stack>{!pane && <Title title="Search" detail="Everything you keep" end=<Me /> />}
    <Field label="Search" hideLabel type="search" value={q} onInput={set} placeholder="A name, a word or two" autoFocus maxLength={200} onEnter={() => remember(q)} />
    <Hidden live>{!on || busy ? '' : total ? `${count(total, 'result')}` : 'Nothing found'}</Hidden>
    {!on ? recent.length > 0 ? <div><Label end={<Button kind="plain" onClick={forget}>Forget them</Button>}>Looked for lately</Label><Line gap={2}>{recent.map((r) => <Button key={r} label={`Search for ${r}`} onClick={() => set(r)}>{r}</Button>)}</Line></div> : null : <>
      {sealed.length > 0 && <div><Label>Sealed, found on this device</Label><Rows>{sealed.map(([id, w]) => { const href = `/${w.checks.length && !w.body ? 'list' : 'note'}/${id}`; return <Shelf key={id} glyph={w.checks.length && !w.body ? 'list' : 'note'} name={w.title || 'Untitled'} detail={snippetOf([plainOf(w.body), ...w.checks.map((c) => c.text)].join('\n'), s) || undefined} end={w.checks.length && !w.body ? 'List' : 'Note'} sealed href={href} on={isOpen(href)} />; })}</Rows></div>}
      {groups.map(([name, some]) => <div key={name}><Label>{name}</Label><Rows>{some.map((x) => { return <ItemRow key={x.id} of={x} detail={lineFor(x, now, zone) || undefined} end={kindOf(x) === 'document' ? undefined : kindName(x)} />; })}</Rows></div>)}
      {hits.length > 0 && <div><Label>Chats, found on this device</Label><Rows>{hits.map((h) => { const r = chat?.rows.value?.find((x) => x.id === h.chatId), them = r?.kind === 'group' ? undefined : whose.friend(h.chatId); return <Person key={h.token} id={them?.id ?? h.chatId} src={faceOf(them?.account) ?? chat?.pictureOf(r?.avatar)} name={r?.name ?? h.title} group={r?.kind === 'group'} detail={h.sub} end={ago(h.at, now, zone)} href={chatHref(h.chatId, r?.kind === 'group')} />; })}</Rows></div>}
      {threads.length > 0 && <div><Label>Mail</Label><Rows>{threads.map((t) => { const { from, says } = foundAs(t); return <Person key={t.id} id={whose.of(t.address)?.id ?? (t.address || t.id)} src={t.wary ? undefined : whose.face(t)} group={whose.of(t.address)?.kind === 'business'} name={from} detail={says} end={ago(t.at, now, zone)} href={`/mail/${encodeURIComponent(t.id)}`} />; })}</Rows></div>}
      {!total && (busy ? <Waiting lines={3} label="Looking" /> : <NoMatch words={s} />)}
      {away && <Text size={2} tone="mut">{net ? 'InFlite couldn’t be reached, so this is only what’s on this device.' : 'You’re offline, so this is only what’s on this device.'}</Text>}{!away && mails && mail.error && !mail.data && <Text size={2} tone="mut">{`Your mail couldn’t be looked through. ${mail.error.message}`}</Text>}</>}
    {key.value === 'locked' && <>{lock.trouble}<Button wide glyph="lock" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Look in your sealed notes too'}</Button></>}{lock.sheet}{!on && !recent.length && <Text tone="mut">{`Notes, lists, files, trips, plans, people${mails ? ', money and mail' : ' and money'}. Sealed notes and chats are looked through on this device, and nothing about them is sent.`}</Text>}{!on && <KeyHint />}</Stack></Arrows>;
}
