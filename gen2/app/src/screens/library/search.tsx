// Search: what InFlite can read is found by InFlite as it's typed; what it can't, sealed notes and chats, is looked through
// here and never sent. With no connection it's whatever this device has.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { effect, signal } from '@preact/signals';
import { Arrows, Button, Field, Hidden, Label, Line, Person, Rows, Shelf, Stack, Text, Title, Waiting, say } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { items, kept, load, me, online, state, useRoute } from '../../data.ts';
import { faceOf } from '../../parts/faces.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { Me } from '../../parts/me.tsx';
import { finder, grouped, lineOf, recentWith, recentsBack, saidBy, snippetOf } from '../../parts/find.ts';
import { ItemRow, isOpen } from '../../parts/item.tsx';
import { detailOf, kindName, kindOf } from '../../parts/kinds.ts';
import { useUnlock } from '../../parts/locked.tsx';
import { plainOf } from '../../parts/note.ts';
import { useNow } from '../../parts/now.ts';
import { useSettled } from '../../parts/pick.tsx';
import { key, useOpened } from '../../parts/sealed.ts';
import { NoMatch } from '../../parts/state.tsx';
import { chatHref, type SearchHit } from '../../parts/talk.ts';
import { useWhose } from '../../parts/whose.ts';
import { ago, count } from '../../parts/words.ts';
import { useTitle, type ScreenProps } from '../../router.ts';

/** What was last looked for, so that coming back to it from what was found finds it again. It's never in the address. */
const last = signal(''), NAME = 'searches';
/** What's been looked for lately, as every search here has it: null until it's been read. */
const lately = signal<string[] | null>(null);
// (nor is it for whoever signs in here next)
effect(() => { if (state.value === 'out') { last.value = ''; lately.value = null; } });
const latelyKept = async (): Promise<string[]> => { if (!lately.peek()) { const x = await kept.get<string[]>(NAME).catch(() => undefined); lately.value ??= x ?? []; } return lately.peek()!; };
const putLately = (to: string[]) => { lately.value = to; void kept.set(NAME, to.length ? to : undefined); };
/** The line of it that matches, when it isn't its name that does. */
const lineIn = (i: Item | undefined, q: string) => i ? snippetOf(saidBy(i).split('\n').slice(1).join('\n'), q) : '';
type Chats = typeof import('../../chat.ts');
export default function Search({ query, pane }: ScreenProps) {
  const [q, set] = useState(query.q ?? last.peek()), s = useSettled(q.trim(), 160), on = s.length > 1, mails = useMayMail(), { now, zone } = useNow(), net = online.value; useTitle('Search'); useEffect(() => { last.value = q; }, [q]);
  const found = useRoute('search', on && net ? { query: { q: s.slice(0, 200), limit: 50 } } : null, { keep: false, hold: true }), mail = useRoute('mail.list', on && net && mails ? { query: { q: s.slice(0, 200), limit: 8 } } : null, { keep: false, hold: true });
  const whose = useWhose(me.value?.role !== 'guest'), [mine, setMine] = useState<Item[]>([]), [own, setOwn] = useState(new Map<string, Item>()), away = !net || (!!found.error && !found.data), words = useOpened(on), test = useMemo(() => finder(s), [s]), lock = useUnlock();
  // (the line that matches is read from what this device has, where it has it)
  useEffect(() => { let here = true; const ids = new Set(found.data?.results.map((x) => x.id)); void items.all((i) => ids.has(i.id)).then((all) => { if (here) setOwn(new Map(all.map((i) => [i.id, i]))); }); return () => { here = false; }; }, [found.data]);
  useEffect(() => { if (!on || !away) { setMine([]); return; } let here = true; void items.all((i) => !i.sealed && test(saidBy(i))).then((all) => { if (here) setMine(all.sort((a, b) => Number(test(b.title)) - Number(test(a.title)) || b.updated.localeCompare(a.updated)).slice(0, 50)); }); return () => { here = false; }; }, [s, on, away]);
  const [chat, setChat] = useState<Chats | null>(null), [said, setSaid] = useState<SearchHit[]>([]); useEffect(() => { if (on && !chat) void load.later(() => import('../../chat.ts')).then((c) => setChat(c), () => {}); }, [on]);
  useEffect(() => { if (!on || !chat) { setSaid([]); return; } let here = true; void chat.searchChats(s).then((x) => { if (here) setSaid(x); }); return () => { here = false; }; }, [s, on, chat, chat?.live.value]);

  const all: (Brief & { snippet?: string } | Item)[] = away ? mine : on ? found.data?.results ?? [] : [], groups = grouped(all), snippets = new Map(all.map((x) => [x.id, lineIn('data' in x ? x : own.get(x.id), s) || ('snippet' in x ? x.snippet : undefined)]));
  const sealed = on ? [...words].filter(([, w]) => test([w.title, plainOf(w.body), ...w.checks.map((c) => c.text)].join('\n'))) : [], threads = on && !away && mails ? mail.data?.threads ?? [] : [], hits = on ? said : [], total = all.length + sealed.length + threads.length + hits.length, busy = on && (s !== q.trim() || (!away && (found.waiting || found.stale)));
  const recent = lately.value ?? [], asked = useRef(false); useEffect(() => { void latelyKept(); }, []);
  // (each goes by what's there at that moment: they may have been forgotten, or put back, since this was drawn)
  const remember = () => { void latelyKept().then((had) => { const next = recentWith(had, q); if (next !== had) putLately(next); }); };
  // (the button goes with them, so the cursor goes to the column it was in)
  const forget = () => { const at = document.activeElement?.closest<HTMLElement>('#pane, #main'); void latelyKept().then((was) => {
    putLately([]); requestAnimationFrame(() => { if (document.activeElement === document.body) at?.focus({ preventScroll: true }); });
    say('What you looked for is forgotten', () => { putLately(recentsBack(was, lately.peek() ?? [])); say('What you looked for is back'); }); }); };
  // (it's worth keeping once something's opened from it, or it's been looked at for a while)
  useEffect(() => { asked.current = false; if (!on || !total) return; const t = setTimeout(remember, 4000); return () => clearTimeout(t); }, [s, on, !!total]);
  return <Arrows onEscape={() => set('')}><Stack>{!pane && <Title title="Search" detail="Everything you keep" end=<Me /> />}
    <Field label="Search" hideLabel type="search" value={q} onInput={set} placeholder="A name, a word or two" autoFocus maxLength={200} onEnter={remember} />
    <Hidden live>{!on || busy ? '' : total ? `${count(total, 'result')}` : 'Nothing found'}</Hidden>
    {!on ? recent.length > 0 ? <div><Label end={<Button kind="plain" onClick={forget}>Forget them</Button>}>Looked for lately</Label><Line gap={2}>{recent.map((r) => <Button key={r} label={`Search for ${r}`} onClick={() => set(r)}>{r}</Button>)}</Line></div> : null : <>
      {sealed.length > 0 && <div><Label>Sealed, found on this device</Label><Rows>{sealed.map(([id, w]) => { const href = `/${w.checks.length && !w.body ? 'list' : 'note'}/${id}`; return <Shelf key={id} glyph={w.checks.length && !w.body ? 'list' : 'note'} name={w.title || 'Untitled'} detail={snippetOf([plainOf(w.body), ...w.checks.map((c) => c.text)].join('\n'), s) || undefined} end={w.checks.length && !w.body ? 'List' : 'Note'} sealed href={href} on={isOpen(href)} />; })}</Rows></div>}
      {groups.map(([name, some]) => <div key={name}><Label>{name}</Label><Rows>{some.map((x) => { const i = own.get(x.id); return <ItemRow key={x.id} of={x} detail={snippets.get(x.id) || (i ? detailOf(i, zone, now) : 'data' in x ? '' : lineOf(x)) || undefined} end={kindOf(x) === 'document' ? undefined : kindName(x)} />; })}</Rows></div>)}
      {hits.length > 0 && <div><Label>Chats, found on this device</Label><Rows>{hits.map((h) => { const r = chat?.rows.value?.find((x) => x.id === h.chatId), them = r?.kind === 'group' ? undefined : whose.friend(h.chatId); return <Person key={h.token} id={them?.id ?? h.chatId} src={faceOf(them?.account) ?? chat?.pictureOf(r?.avatar)} name={r?.name ?? h.title} group={r?.kind === 'group'} detail={h.sub} end={ago(h.at, now, zone)} href={chatHref(h.chatId, r?.kind === 'group')} />; })}</Rows></div>}
      {threads.length > 0 && <div><Label>Mail</Label><Rows>{threads.map((t) => <Person key={t.id} id={whose.of(t.address)?.id ?? (t.address || t.id)} src={whose.face(t)} group={whose.of(t.address)?.kind === 'business'} name={t.from || t.address} detail={t.subject || t.preview} end={ago(t.at, now, zone)} href={`/mail/${encodeURIComponent(t.id)}`} />)}</Rows></div>}
      {!total && (busy ? <Waiting lines={3} label="Looking" /> : <NoMatch words={s} />)}
      {away && <Text size={2} tone="mut">{net ? 'InFlite couldn’t be reached, so this is only what’s on this device.' : 'You’re offline, so this is only what’s on this device.'}</Text>}{!away && mails && mail.error && !mail.data && <Text size={2} tone="mut">{`Your mail couldn’t be looked through. ${mail.error.message}`}</Text>}</>}
    {key.value === 'locked' && <>{lock.trouble}<Button wide glyph="lock" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Look in your sealed notes too'}</Button></>}{lock.sheet}{!on && !recent.length && <Text tone="mut">{`Notes, lists, files, trips, plans, people${mails ? ', money and mail' : ' and money'}. Sealed notes and chats are looked through on this device, and nothing about them is sent.`}</Text>}</Stack></Arrows>;
}
