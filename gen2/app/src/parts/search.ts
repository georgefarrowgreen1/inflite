// Looking for something, wherever that's asked (Search, and what Ctrl+K opens): what InFlite can read is found by InFlite as it's typed; what it can't, sealed
// notes and chats, is looked through here and never sent. With no connection it's whatever this device has.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { sift, sifted } from '@inflite/client';
import type { Brief, Item } from '@inflite/contract';
import { items, load, me, online, useRoute } from '../data.ts';
import { finder, lineOf, saidBy, snippetOf } from './find.ts';
import { detailOf } from './kinds.ts';
import { useMayMail } from './mail-access.ts';
import { plainOf } from './note.ts';
import { useSettled } from './pick.tsx';
import { useOpened } from './sealed.ts';
import type { SearchHit } from './talk.ts';
import { useWhose } from './whose.ts';

/** The line of it that matches, when it isn't its name that does. */
const lineIn = (i: Item | undefined, q: string) => i ? snippetOf(saidBy(i).split('\n').slice(1).join('\n'), q) : '';
type Chats = typeof import('../chat.ts');
/** `s` is what's being looked for, once they've paused, and `on` whether that's enough to go on. `all` is in the order it was found. */
export function useSearch(q: string) {
  const s = useSettled(q.trim(), 160), on = s.length > 1, mails = useMayMail(), net = online.value, /* (what's locked on this iPhone is out of what was found already as it shuts, and in it again as it opens) */ out = sift.value;
  const found = useRoute('search', on && net ? { query: { q: s.slice(0, 200), limit: 50 } } : null, { keep: false, hold: true }), mail = useRoute('mail.list', on && net && mails ? { query: { q: s.slice(0, 200), limit: 8 } } : null, { keep: false, hold: true });
  const whose = useWhose(me.value?.role !== 'guest'), [mine, setMine] = useState<Item[]>([]), [own, setOwn] = useState(new Map<string, Item>()), away = !net || (!!found.error && !found.data), words = useOpened(on), test = useMemo(() => finder(s), [s]);
  // (the line that matches is read from what this device has, where it has it)
  useEffect(() => { let here = true; const ids = new Set(found.data?.results.map((x) => x.id)); void items.all((i) => ids.has(i.id)).then((all) => { if (here) setOwn(new Map(all.map((i) => [i.id, i]))); }); return () => { here = false; }; }, [found.data, out]);
  useEffect(() => { if (!on || !away) { setMine([]); return; } let here = true; void items.all((i) => !i.sealed && test(saidBy(i))).then((all) => { if (here) setMine(all.sort((a, b) => Number(test(b.title)) - Number(test(a.title)) || b.updated.localeCompare(a.updated)).slice(0, 50)); }); return () => { here = false; }; }, [s, on, away, out]);
  const [chat, setChat] = useState<Chats | null>(null), [said, setSaid] = useState<SearchHit[]>([]); useEffect(() => { if (on && !chat) void load.later(() => import('../chat.ts')).then((c) => setChat(c), () => {}); }, [on]);
  useEffect(() => { if (!on || !chat) { setSaid([]); return; } let here = true; void chat.searchChats(s).then((x) => { if (here) setSaid(x); }); return () => { here = false; }; }, [s, on, chat, chat?.live.value, out]);

  const all: (Brief & { snippet?: string } | Item)[] = away ? mine.filter((i) => sifted('item', i)) : on ? found.data?.results ?? [] : [], snippets = new Map(all.map((x) => [x.id, lineIn('data' in x ? x : own.get(x.id), s) || ('snippet' in x ? x.snippet : undefined)]));
  const sealed = on ? [...words].filter(([, w]) => test([w.title, plainOf(w.body), ...w.checks.map((c) => c.text)].join('\n'))) : [], threads = on && !away && mails ? mail.data?.threads ?? [] : [], hits = on && sifted('chats', true) ? said : [];
  /** the one thing worth saying under its name: where it was found, and otherwise what it is */
  const lineFor = (x: Brief | Item, now: number, zone: string) => { const i = own.get(x.id); return snippets.get(x.id) || (i ? detailOf(i, zone, now) : 'data' in x ? '' : lineOf(x)); };
  return { s, on, mails, net, away, all, own, lineFor, sealed, threads, hits, chat, whose, mail, total: all.length + sealed.length + threads.length + hits.length, busy: on && (s !== q.trim() || (!away && (found.waiting || found.stale))) };
}
