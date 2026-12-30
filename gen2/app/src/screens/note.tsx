// A note or a list, open: written where it's read, kept as it's typed, and shut to everyone else when it's sealed.
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Detail, Empty, Label, Line, Menu, NameField, NotePage, Prose, RoundButton, Rows, Stack, Text, Ticks, TicksRead, Tools, Waiting, WriteArea, say, type Marks, type MenuItem, type TickFocus, type Tool, type Writer } from '@inflite/ui';
import { CallFailed, did, items, kept, load, newId, online, problems, useItem, useRoute, writing } from '../data.ts';
import { FolderSheet } from '../parts/folders.tsx';
import { handed } from '../parts/handed.ts';
import { ItemRow, useSendChat } from '../parts/item.tsx';
import { keeper, type KeepDeps } from '../parts/keeping.ts';
import { hrefOf } from '../parts/kinds.ts';
import { useLinkSheet } from '../parts/link-to.tsx';
import { useUnlock } from '../parts/locked.tsx';
import { MOST, added, altsIn, escaped, fileAt, fromText, insideIn, linesFrom, linkTo, movedCaret, movedTo, pictureTag, picturesIn, retold, ticked, tidy, without, withoutInside, wordsOf, type Caret, type Doc, type Tick, type Words } from '../parts/note.ts';
import { FilePick } from '../parts/pick.tsx';
import { usePinned } from '../parts/pins.ts';
import { fileFrom, inside, isPicture, shown } from '../parts/pictures.ts';
import { removedSaid } from '../parts/removed.ts';
import { openWords, sealWords } from '../parts/sealed.ts';
import { Gone } from '../parts/state.tsx';
import { putUp } from '../parts/uploads.ts';
import { Kept, LookOnly, MoveSheet, useSpaces, useWhyNot } from '../parts/where.tsx';
import { Because, History } from '../parts/why.tsx';
import { OnlyShown, at, closePane, go, useTitle, type ScreenProps } from '../router.ts';
import { linesOf } from '@inflite/client/words.ts';
import { PictureSheet, SealSheet, UnsealSheet } from './note/sheets.tsx';
import Settle from '../settle.tsx';

const writes = (i: { type: string; data: unknown }) => i.type === 'document' && ['note', 'list'].includes((i.data as { kind: string }).kind);
export default function Note({ params }: ScreenProps) {
  const { item } = useItem(params.id!), to = item && !writes(item) ? hrefOf(item) : null; useEffect(() => { if (to) go(to, { replace: true }); }, [to]);
  if (item === undefined || to) return <Waiting lines={4} label="Opening it" />; if (!item) return <Gone what={at.peek().path.startsWith('/list/') ? 'This list' : 'This note'} href="/library" back="Go to Library" />;
  const doc = item as Doc; return doc.sealed ? <Shut key="sealed" item={doc} /> : <Open key="open" item={doc} />;
}
function Open({ item }: { item: Doc }) { const fixed = useWhyNot(item), { ready } = useSpaces(); useTitle(item.title || 'Untitled'); return fixed ? ready || item.readonly ? <Read item={item} /> : <Waiting lines={4} label="Opening it" /> : <Write item={item} begun={wordsOf(item)} />; }
/** Someone who can look, but not change it. */
function Read({ item }: { item: Doc }) {
  const w = wordsOf(item), what = item.data.kind === 'list' ? 'list' : 'note', chat = useSendChat(item); return <Stack><Detail title={w.title || 'Untitled'} more={chat.entry}>{w.body && <Prose html={w.body} />}{w.checks.length > 0 && <TicksRead label={w.title || 'List'} all={w.checks} />}{!w.body && !w.checks.length && <Text tone="mut">{`There’s nothing in this ${what} yet.`}</Text>}</Detail><LookOnly item={item} /><Foot item={item} body={w.body} />{chat.sheet}</Stack>;
}

/* ---- sealed ---- */
/** Opened here, on this device, with the account key. Its words never leave this screen unsealed. */
function Shut({ item }: { item: Doc }) {
  const [words, set] = useState<Words | null>(null), [state, setState] = useState<'opening' | 'locked' | 'broken'>('opening'), [error, setError] = useState(''), what = item.data.kind === 'list' ? 'list' : 'note'; useTitle(what === 'list' ? 'Sealed list' : 'Sealed note');
  const open = async () => { try { if (await (await load(() => import('../session.ts'))).lookForKey().catch(() => 'locked' as const) !== 'open') return setState('locked'); set(await openWords(item)); } catch (e) { setError(e instanceof Error ? e.message : ''); setState('broken'); } };
  useEffect(() => { void open(); }, []);
  const again = () => { setState('opening'); void open(); }, lock = useUnlock(again);
  if (words) return <Write item={item} begun={words} />; if (state === 'opening') return <Waiting lines={4} label={`Opening the ${what}`} />;
  if (state === 'broken') return <Stack><Empty title={`This ${what} couldn’t be opened`} action={<Button onClick={again}>Try again</Button>}>{error || 'It was sealed with a key this device doesn’t have.'}</Empty><Foot item={item} body="" /></Stack>;
  return <Stack><Empty title={`This ${what} is sealed`} action={<><Button kind="go" glyph="lock" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Open it'}</Button><Button kind="plain" onClick={lock.byKey}>Use your recovery key</Button></>}>Only your devices can open it, and this one hasn’t yet. Confirm it’s you, and it’ll stay open here until you sign out.</Empty>{lock.trouble}{lock.sheet}<Foot item={item} body="" /></Stack>;
}

/* ---- writing ---- */
type Asking = { t: 'space' | 'folder' | 'file' | 'seal' | 'unseal' | 'settle' } | { t: 'picture'; n: number; alt: string };
const bodyFor = (html: string, sealed: boolean) => { const s = tidy(html); return sealed ? s : withoutInside(s); };
/** Room under the last line for a cursor that was there: a line with nothing in it isn't kept. */
const roomFor = (body: string, c: Caret | null | undefined) => c ? body + '<p><br></p>'.repeat(Math.max(0, Math.min(3, c.line + 1 - linesOf(body).length))) : body;
/** What's written and not yet kept, on this device: in the clear only when the note is. */
function draftsOf(id: string, sealed: boolean): Pick<KeepDeps, 'keep' | 'kept'> {
  const name = `draft:${id}`; if (!sealed) return { keep: (d) => kept.set(name, d ?? undefined), kept: async () => { const d = await kept.get<{ was: Words; now: Words }>(name); return d && 'body' in d.now ? d : null; } };
  return { keep: (d, from) => writing((async () => kept.set(name, d ? { was: from.data.sealed, now: await sealWords(id, d.now) } : undefined))()), kept: async () => { const d = await kept.get<{ was: string; now: string }>(name); if (typeof d?.now !== 'string') return null; const open = (sealed: string) => openWords({ id, type: 'document', data: { kind: 'note', sealed } } as Doc); return { was: await open(d.was), now: await open(d.now) }; } };
}
function Write({ item, begun }: { item: Doc; begun: Words }) {
  const { id } = item, only = useContext(OnlyShown), sealed = item.sealed, list = item.data.kind === 'list', what = list ? 'list' : 'note', writer = useRef<Writer | null>(null);
  const [ready, setReady] = useState(false), [marks, setMarks] = useState<Marks | null>(null), [asking, ask] = useState<Asking | null>(null), [focus, setFocus] = useState<TickFocus | null>(null), [adding, setAdding] = useState(''), [under, setUnder] = useState(false), links = useLinkSheet(writer), problem = problems.value.find((p) => p.id === id), frozen = !!problem;
  const drafts = useMemo(() => draftsOf(id, sealed), []), drafted = useRef<Words | null>(null);
  const keep = useMemo(() => keeper(item, begun, {
    change: (patch, from) => items.change(id, patch, from), item: () => { const i = items.now(id); return i && writes(i) ? i as Doc : null; }, seal: (w) => sealWords(id, w), open: openWords, ...drafts, keep: async (d, from) => { await drafts.keep(d, from); drafted.current = d?.now ?? null; }, busy: () => !!writer.current?.busy(),
    async copy(w) {
      const twin = newId('document'), title = `${w.title || 'Untitled'} (from this device)`, { kind } = item.data;
      items.make(sealed ? { id: twin, type: 'document', title: '', sealed: true, data: { kind, sealed: await sealWords(twin, { ...w, title }) } } : { id: twin, type: 'document', title, space: item.space, data: { kind, ...(w.body ? { body: w.body } : {}), ...(w.checks.length ? { checks: w.checks } : {}) } }); say('What you’d written here is in a copy, because this one had changed since', () => go(`/${what}/${twin}`), 'Open it');
    },
    show(now, was, caret) { const w = writer.current; if (!w || now.body === was.body) return; const at = caret !== undefined ? caret : (() => { const c = w.at(); return c && movedCaret(was.body, now.body, c); })(); w.set(roomFor(now.body, at), at); },
  }), []), w = keep.words.value, body = () => keep.words.peek().body, half = useRef('');
  // (something half written to add is one of them too, however it's left)
  const adds = (v: string) => { half.current = v; setAdding(v); }, halfIn = () => { const t = half.current.trim(); if (!t || !items.now(id)) return; const r = added(keep.words.peek().checks, null, [t], () => newId('document').slice(4, 24)); if (!r.last) return; adds(''); keep.write({ ...keep.words.peek(), checks: r.checks }, { soon: true }); };
  useEffect(() => {
    let on = true; void keep.recover().then((back) => { if (!on) return; setReady(true); if (back) say('What you were writing here is back'); if (!keep.words.peek().body && !keep.words.peek().checks.length && !only && Date.now() - Date.parse(item.updated) < 10e3) requestAnimationFrame(() => { if (list) setFocus({ id: null }); else writer.current?.focus(); }); });
    const leave = () => { halfIn(); void keep.save(); }, away = () => { if (document.visibilityState === 'hidden') leave(); };
    // (what's typed in a sealed note has to be locked before it's written, which takes a moment: leaving in that moment asks first)
    const going = (e: BeforeUnloadEvent) => { leave(); if (sealed && keep.saved.peek() === 'typed' && drafted.current !== keep.words.peek()) e.preventDefault(); };
    document.addEventListener('visibilitychange', away); addEventListener('pagehide', leave); addEventListener('beforeunload', going); return () => { on = false; document.removeEventListener('visibilitychange', away); removeEventListener('pagehide', leave); removeEventListener('beforeunload', going); halfIn(); void keep.close(); };
  }, []);
  useEffect(() => { void keep.heard(); }, [item]); useEffect(() => { void keep.freeze(frozen); }, [frozen]);
  const checks = (next: Tick[], o: { run?: string; soon?: boolean } = { soon: true }) => keep.write({ ...keep.words.peek(), checks: next }, o), all = () => keep.words.peek().checks, tid = () => newId('document').slice(4, 24);

  /* pictures and files */
  const attach = (...ids: string[]) => { const now = items.now(id); if (now && ids.some((x) => !now.links.includes(x))) items.change(id, { links: [...new Set([...now.links, ...ids])].slice(0, 200) }); };
  async function pictures(files: File[]) {
    const n = altsIn(body()).length; let went = 0;
    if (sealed) for (const f of files) { const w = keep.words.peek(), src = await inside(f, MOST.sealed - new TextEncoder().encode(JSON.stringify(w)).length - 2000); if (!src) { say(`“${f.name}” couldn’t go in: this browser can’t read it, or this note is full.`); continue; } writer.current?.go('insert', pictureTag(src)); went++; }
    else {
      const some = await Promise.all(files.map(async (f) => ({ f, ok: await shown(f) }))), { space } = keep.item; if (!online.value) say('The picture goes in once you’re connected.');
      for (const [i, up] of (await putUp(some.map((x) => x.ok ?? x.f), { space }, true)).entries()) { if (!up) continue; attach(up.id); if (some[i]!.ok) { if (writer.current) writer.current.go('insert', pictureTag(fileAt(up.id))); went++; } else say(`“${up.title}” is with this ${what}. This browser can’t show it in the words.`); }
    }
    if (went && writer.current) say(went === 1 ? 'The picture’s in' : `${went} pictures are in`, () => ask({ t: 'picture', n, alt: '' }), 'Say what’s in it');
  }
  function files(all: File[]) { const some = all.filter(isPicture), rest = all.filter((f) => !isPicture(f)); if (some.length) void pictures(some); if (rest.length) void putUp(rest, { space: keep.item.space }, true).then((up) => { const ids = up.flatMap((f) => f ? [f.id] : []); if (ids.length) { attach(...ids); say(ids.length === 1 ? `The file’s with this ${what}` : `${ids.length} files are with this ${what}`); } }); }
  // (what it was made with, when it's something that was shared from another app)
  useEffect(() => { const h = ready && handed(id); if (h) files(h.files); }, [ready]);
  function pasted({ html, text }: { html: string; text: string }): string {
    if (!html) return linkTo(text) ? `<p><a href="${escaped(linkTo(text)!)}">${escaped(text.trim())}</a></p>` : fromText(text);
    const clean = tidy(html), from = insideIn(clean); if (!sealed && from.length) void pictures(from.slice(0, 20).map((d, i) => fileFrom(d, `Picture ${i + 1}`))); if (/[<]img\b/i.test(html) && !altsIn(clean).length) say('The words are in, but not the pictures. Save those, then add them here.'); return bodyFor(clean, sealed);
  }

  /* what can be done */
  const styled = (label: string, does: Parameters<Writer['go']>[0], glyph?: MenuItem['glyph']): MenuItem => ({ label, glyph, on: marks?.block === does, onPick: () => writer.current?.go(does) });
  const tools: Tool[] = [{ label: 'Style', letter: 'style', items: [styled('Heading', 'heading'), styled('Small heading', 'small-heading'), styled('Text', 'text'), styled('Bulleted list', 'bullets'), styled('Numbered list', 'numbers'), styled('Quote', 'quote')] }, { label: 'Bold', letter: 'bold', on: !!marks?.bold, onPick: () => writer.current?.go('bold') }, { label: 'Italic', letter: 'italic', on: !!marks?.italic, onPick: () => writer.current?.go('italic') },
    ...(list ? [] : [{ label: 'Things to tick', glyph: 'list' as const, onPick: () => setFocus({ id: null }), on: false }].map((t) => ({ ...t, onPick: () => { setTicks(true); setFocus({ id: null }); } }))), { label: marks?.link ? 'Change the link' : 'Link', glyph: 'link', on: !!marks?.link, onPick: () => links.ask(marks) },
    marks?.picture !== null && marks?.picture !== undefined ? { label: 'Say what’s in the picture', glyph: 'edit', onPick: () => ask({ t: 'picture', n: marks.picture!, alt: altsIn(body())[marks.picture!] ?? '' }) } : { label: 'Picture', glyph: 'image', files: { accept: 'image/*', onPick: (f) => { void pictures(f); } } }];
  const [ticks, setTicks] = useState(list || begun.checks.length > 0), ticking = ticks || w.checks.length > 0, writing = !list || under || !!w.body, mine = item.space === 'me', pinned = usePinned(item.id, w.title ? `“${w.title}”` : 'It'), chat = useSendChat(item, { first: async () => { await keep.save(); if (frozen || keep.saved.peek() === 'stuck') throw new CallFailed('cannot', keep.why.peek() ?? `Choose what to keep in this ${what} first, then send it.`); } });
  // (what's just been typed goes in first, so that putting it back brings that too)
  const remove = async () => { await keep.save(); const c = items.remove(id); did(removedSaid(sealed ? `The sealed ${what}` : `“${w.title || 'Untitled'}”`), c); closePane(); };
  const menu: MenuItem[] = [...(sealed ? [] : [{ label: 'Who can see it', glyph: 'people' as const, onPick: () => ask({ t: 'space' }) }]), ...(sealed ? [{ label: 'Unseal it', glyph: 'key' as const, onPick: () => ask({ t: 'unseal' }) }] : mine ? [{ label: 'Seal it', glyph: 'lock' as const, onPick: () => ask({ t: 'seal' }) }] : []), { label: 'Put it in a folder', glyph: 'folder', onPick: () => ask({ t: 'folder' }) }, pinned.item, ...chat.entry, { label: 'Attach a file', glyph: 'attach', onPick: () => ask({ t: 'file' }) }, ...(list && !writing ? [{ label: 'Write under it', glyph: 'note' as const, onPick: () => { setUnder(true); requestAnimationFrame(() => requestAnimationFrame(() => writer.current?.focus())); } }] : []), { label: 'Remove', glyph: 'bin', onPick: remove }];
  const saved = keep.saved.value, says = problem ? 'Waiting for you to decide' : saved === 'saved' ? 'Saved' : saved === 'stuck' ? 'Not saved' : online.value ? 'Saving' : saved === 'here' ? 'Saved on this device' : 'Saving on this device';
  // (moving a note takes the pictures in it along, or whoever it's shared with sees gaps)
  const at = useRef(item.space); useEffect(() => { const was = at.current; at.current = item.space; if (was === item.space || !moved.current) return; moved.current = false; const inIt = new Set(picturesIn(body())), { space } = item; if (inIt.size) void items.all((i) => inIt.has(i.id) && i.space === was).then((all) => { for (const i of all) items.change(i.id, { space }, i); }); }, [item.space]); const moved = useRef(false);
  if (!ready) return <Waiting lines={4} label={`Opening the ${what}`} />;
  const area = writing && !frozen && <WriteArea label={list ? 'Notes under the list' : 'What’s in it'} html={w.body} placeholder={list ? 'Anything else' : 'Start writing'} writer={writer} onInput={(html, run) => keep.write({ ...keep.words.peek(), body: bodyFor(html, sealed) }, { run, caret: writer.current?.at() })} onMarks={setMarks} onPaste={pasted} onFiles={files} onKey={(_, at) => links.ask(at)} />;
  const lines = ticking && !frozen && <div>{!list && <Label>Things to tick</Label>}<Ticks label={list ? w.title || 'List' : 'Things to tick'} all={w.checks} focus={focus} adding={adding} onAdding={adds} split={linesFrom} onTick={(x, on) => checks(ticked(all(), x, on))} onText={(x, t) => checks(retold(all(), x, t), { run: `tick ${x}` })} onEmpty={(x) => checks(without(all(), x))}
    onAdd={(after, texts) => { const r = added(all(), after, texts, tid); if (!r.last) { say(`A list holds up to ${MOST.checks} things.`); return; } checks(r.checks, { soon: !!texts[0] }); if (after !== null) setFocus({ id: r.last }); }}
    onRemove={(x) => { const left = all().filter((c) => !c.done), i = left.findIndex((c) => c.id === x); checks(without(all(), x)); setFocus({ id: left[i - 1]?.id ?? left[i + 1]?.id ?? null }); }} onMove={(x, to) => { checks(movedTo(all(), x, to)); setFocus({ id: x, grip: true }); }}
    onClear={() => { const n = all().filter((c) => c.done).length; checks(all().filter((c) => !c.done)); setFocus({ id: null }); say(n === 1 ? 'One done thing taken out' : `${n} done things taken out`, keep.back); }} /></div>;
  return <NotePage label={sealed ? `Sealed ${what}` : w.title || 'Untitled'} onBack={keep.back} onOn={keep.on}
    bar={<><Text size={2} tone={saved === 'stuck' ? 'bad' : 'mut'} as="span">{says}</Text><Line gap={1}><RoundButton kind="plain" glyph="undo" label="Undo" disabled={!keep.can.value.back || frozen} onClick={keep.back} /><RoundButton kind="plain" glyph="redo" label="Redo" disabled={!keep.can.value.on || frozen} onClick={keep.on} /><Menu label={`More for this ${what}`} items={menu} /></Line></>}>
    {problem && <Banner action={<Button onClick={() => ask({ t: 'settle' })}>Look</Button>}>{problem.message}</Banner>}{keep.why.value && <Banner tone="bad">{keep.why.value}</Banner>}
    <NameField label={`Name of the ${what}`} value={w.title} placeholder="Untitled" onInput={(title) => keep.write({ ...keep.words.peek(), title }, { run: 'title' })} onEnter={() => { if (list) setFocus({ id: null }); else writer.current?.focus(); }} />
    {frozen ? <>{w.body && <Prose html={w.body} />}{w.checks.length > 0 && <TicksRead label={w.title || 'List'} all={w.checks} />}</> : list ? <>{lines}{area}</> : <>{area}{lines}</>}{writing && !frozen && <Tools label="Writing" all={tools} />}
    <Foot item={item} body={w.body} />
    {links.sheet}{chat.sheet}{asking?.t === 'picture' && <PictureSheet alt={asking.alt} onClose={() => ask(null)} onSave={(alt) => { writer.current?.picture(asking.n, alt); ask(null); }} onRemove={() => { writer.current?.picture(asking.n, null); ask(null); }} />}
    {asking?.t === 'space' && <MoveSheet item={item} onClose={() => { moved.current = true; ask(null); }} />}{asking?.t === 'folder' && <FolderSheet of={[item]} onClose={() => ask(null)} />}{asking?.t === 'file' && <FilePick title="Attach a file" space={item.space} onClose={() => ask(null)} onPick={(f) => { attach(f.id); ask(null); say(`“${f.title}” is with this ${what}`); }} />}
    {asking?.t === 'seal' && <SealSheet item={item} keep={keep} onClose={() => ask(null)} />}{asking?.t === 'unseal' && <UnsealSheet item={item} keep={keep} onClose={() => ask(null)} />}{asking?.t === 'settle' && <Settle onClose={() => ask(null)} />}</NotePage>;
}

/** Who can see it, what goes with it, and what's happened to it. */
function Foot({ item, body }: { item: Doc; body: string }) {
  const more = useRoute('items.get', { params: { id: item.id } }), inWords = new Set(picturesIn(body)), linked = (more.data?.linked ?? []).filter((x) => !inWords.has(x.id));
  return <Stack><Kept item={item} />{linked.length > 0 && <div><Label>Linked</Label><Rows>{linked.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}<Because item={item} onUndone={() => { void more.refresh(); }} />{!!more.data?.history.length && <History entries={more.data.history} onUndone={() => { void more.refresh(); }} />}</Stack>;
}
