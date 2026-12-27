// Finding or doing anything, from wherever someone is, without leaving the keyboard: what Ctrl+K opens (./finding.tsx). What it finds is what Search
// does (./search.ts), what it adds is added in its own sheet (./add.tsx), and what it asks is asked in Ask: nothing here is a second way of doing any of them.
import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { Avatar, FindSheet, Text, Tile, type FindGroup, type FindLine, type GlyphName } from '@inflite/ui';
import { load, me, online, useRoute } from '../data.ts';
import { go } from '../router.ts';
import { last, lately, latelyKept, remember } from '../screens/library/lately.ts';
import { AddSheet, type AddKind } from './add.tsx';
import { faceOf } from './faces.ts';
import { finds } from './find-key.ts';
import { finder } from './find.ts';
import type { Found } from './finding.tsx';
import { glyphOf, hrefOf, kindName, kindOf } from './kinds.ts';
import { useNow } from './now.ts';
import { adding, askOf, asking, glyphOfAdd, matching, nameOf, offers, type Offer } from './palette-list.ts';
import { useSearch } from './search.ts';
import { chatHref, letterSaid } from './talk.ts';
import { useSpaces } from './where.tsx';
import { ago, count } from './words.ts';

/** A line, and what picking it does. `stay`: it's gone on with here. */
interface Pick extends FindLine { pick: () => void; stay?: true }
const cut = (s: string) => s.length > 60 ? `${s.slice(0, 59).trimEnd()}…` : s, tile = (glyph: GlyphName) => <Tile glyph={glyph} />;

export default function Palette({ early, onClose }: Found) {
  const [q, set] = useState(''), [add, adds] = useState<{ kind: AddKind; title: string } | null>(null), typed = q.trim(), make = adding(q), found = useSearch(make || typed.endsWith('?') ? '' : q), { now, zone } = useNow(), { spaces } = useSpaces(), who = me.value, { data: known } = useRoute('people.list', {}, { fresh: 60e3 }), recent = lately.value ?? [];
  useEffect(() => { void latelyKept(); const was = early(); if (was) set((q) => was + q); }, []);
  // (the same key again shuts it. While something's being added it's that sheet's to be shut, which asks first. It hears nothing
  // more from the moment it goes, or the next press of the key would be taken as one for this)
  useLayoutEffect(() => { if (add) return; const key = (e: KeyboardEvent) => { if (finds(e)) { e.preventDefault(); onClose(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [add]);
  const all = useMemo(() => offers({ mail: found.mails, guest: who?.role === 'guest', owner: who?.role === 'owner', apps: who?.pinned.length ? who.pinned : ['weather', 'fitness', 'money', 'mail'], spaces: spaces.filter((s) => s.kind !== 'private') }), [found.mails, who, spaces]);
  if (!who) return null; if (add) return <AddSheet key="add" kind={add.kind} over={add.title ? { title: add.title } : undefined} onClose={onClose} />;

  const does = (o: Offer): Pick => ({ key: o.key, title: o.title, lead: tile(o.glyph), ...(o.add ? { stay: true as const, pick: () => adds({ kind: o.add!, title: '' }) } : { pick: () => go(o.href!) }) });
  const to = (key: string, href: string, line: Omit<FindLine, 'key'>): Pick => ({ ...line, key, pick: () => { remember(q); go(href); } });
  const makes = (kind: AddKind, title: string): Pick => ({ key: `make ${kind}`, title: `Add ${nameOf(kind)}: “${cut(title)}”`, lead: tile(glyphOfAdd(kind)), stay: true, pick: () => adds({ kind, title }) });
  const words = askOf(q), asks: Pick = { key: 'ask', title: `Ask “${cut(words)}”`, lead: tile('chat'), pick: () => { void load(() => import('../screens/ask/talk.ts')).then((t) => t.ask(words), () => {}); go('/ask'); } };

  const groups: { label: string; lines: Pick[] }[] = []; let waiting = false;
  if (!typed) {
    const first = (g: Offer['group']) => all.filter((o) => o.first && o.group === g).map(does);
    groups.push({ label: 'Do', lines: first('Do') }, { label: 'Looked for lately', lines: recent.slice(0, 3).map((r) => ({ key: `again ${r}`, title: r, lead: tile('search'), stay: true, pick: () => set(r) })) }, { label: 'Go to', lines: first('Go to') });
  } else {
    // (what's known at once comes first, so that nothing's pushed down by what's found a moment later)
    const ask = asking(q), near = make || ask ? [] : matching(q, all).slice(0, 6), { s, on, chat, whose } = found, fresh = on && s === typed, known1 = new Map(known?.people.map((p) => [p.id, p.account]));
    if (ask) groups.push({ label: 'Ask', lines: [asks] }); if (make) groups.push({ label: 'Do', lines: [makes(make.kind, make.title)] });
    for (const g of [...new Set(near.map((o) => o.group))]) groups.push({ label: g, lines: near.filter((o) => o.group === g).map(does) });
    if (on) {
      const named = finder(s), talks = (chat?.rows.value ?? []).filter((r) => named(r.name)).slice(0, 4), face = (id: string, account: string | null | undefined, avatar?: string | null) => faceOf(account ?? undefined) ?? chat?.pictureOf(avatar);
      const items = found.all.slice(0, 8).map((x) => { const kind = kindOf(x), title = x.title || 'Untitled', person = kind === 'person' || kind === 'business'; return to(x.id, hrefOf(x), { title, detail: found.lineFor(x, now, zone) || undefined, end: kind === 'document' ? undefined : kindName(x), lead: person ? <Avatar id={x.id} name={title} src={faceOf(known1.get(x.id))} group={kind === 'business'} /> : tile(glyphOf(x)) }); });
      const shut = found.sealed.slice(0, 4).map(([id, w]) => { const list = w.checks.length && !w.body; return to(`sealed ${id}`, `/${list ? 'list' : 'note'}/${id}`, { title: w.title || 'Untitled', end: 'Sealed', lead: tile(list ? 'list' : 'note') }); });
      const chats = [...talks.map((r) => { const them = r.kind === 'group' ? undefined : whose.friend(r.id); return to(`chat ${r.id}`, chatHref(r.id, r.kind === 'group'), { title: r.name, end: r.kind === 'group' ? 'Group' : 'Chat', lead: <Avatar id={them?.id ?? r.id} name={r.name} src={face(r.id, them?.account, r.avatar)} group={r.kind === 'group'} /> }); }),
        ...found.hits.slice(0, 4).map((h) => { const r = chat?.rows.value?.find((x) => x.id === h.chatId), group = r?.kind === 'group', them = group ? undefined : whose.friend(h.chatId), name = r?.name ?? h.title; return to(`said ${h.token}`, chatHref(h.chatId, group, h.msg), { title: name, detail: h.sub, end: ago(h.at, now, zone), lead: <Avatar id={them?.id ?? h.chatId} name={name} src={face(h.chatId, them?.account, r?.avatar)} group={group} /> }); })];
      const mail = found.threads.slice(0, 4).map((t) => { const by = whose.of(t.address), name = t.from || t.address; return to(`mail ${t.id}`, `/mail/${encodeURIComponent(t.id)}`, { title: name, detail: letterSaid(t), end: ago(t.at, now, zone), lead: <Avatar id={by?.id ?? (t.address || t.id)} name={name} src={whose.face(t)} group={by?.kind === 'business'} /> }); });
      groups.push({ label: 'Found', lines: items }, { label: 'Sealed, found on this device', lines: shut }, { label: 'Chats', lines: chats }, { label: 'Mail', lines: mail });
    }
    waiting = typed.length > 1 && !ask && !make && !groups.some((g) => g.lines.length) && (found.busy || !fresh);
    groups.push({ label: 'With what you’ve typed', lines: [...(ask ? [] : [asks]), ...(make ? [] : (['todo', 'event', 'note'] as const).map((k) => makes(k, typed))), ...(found.total > 0 ? [{ key: 'search', title: 'See everything that’s found', end: count(found.total, 'result'), lead: tile('search'), pick: () => { remember(q); last.value = q; go('/search'); } }] : [])] });
  }
  const shown: FindGroup[] = groups.filter((g) => g.lines.length), pick = (key: string) => { const p = groups.flatMap((g) => g.lines).find((x) => x.key === key); if (!p) return; if (!p.stay) onClose(); p.pick(); };
  return <FindSheet key="find" title="Find or do anything" label="Find or do anything" placeholder="A name, a place, or something to do" value={q} onInput={set} groups={shown} onPick={pick} onClose={onClose} waiting={waiting} maxLength={500} said={!found.on || found.busy ? '' : found.total ? `${count(found.total, 'thing')} found` : 'Nothing found with those words'}>
    {typed.length > 1 && !online.value && <Text size={2} tone="mut">You’re offline, so this is only what’s on this device.</Text>}</FindSheet>;
}
