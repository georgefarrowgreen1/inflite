// Bringing in a calendar or contacts from a file: one row for wherever what's connected is, and the sheet it opens. What's
// in it is shown before anything's kept, and it can all be taken back in one tap.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, FileButton, Glyph, Label, Progress, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, failed, online, refresh } from '../data.ts';
import { putBack } from './acts.tsx';
import { chosen } from './ics.ts';
import { useInHand } from './in-hand.ts';
import { NeedsConnection } from './state.tsx';
import { count } from './words.ts';

type Found = AnswerOf<'import.file'>;
const many = (kind: Found['kind'], n: number) => kind === 'person' ? count(n, 'person', 'people') : count(n, 'event');
/** What came of it, once it's in. `f` is what was shown first, and `r` what was done. */
export function broughtSaid(f: Pick<Found, 'kind' | 'found' | 'skipped'>, r: Pick<Found, 'found' | 'skipped'>): string {
  const lost = Math.max(0, r.skipped - f.skipped), here = Math.max(0, f.found - r.found - lost), rest = `${here.toLocaleString('en-GB')} ${here === 1 ? 'was' : 'were'} brought in before`;
  return [r.found ? `${many(f.kind, r.found)} added.` : lost ? 'Nothing was added.' : f.found === 1 ? 'You’ve brought it in before, so nothing was added.' : 'You’ve brought them all in before, so nothing was added.', here && (r.found || lost) ? `${rest}.` : '', lost ? `${lost.toLocaleString('en-GB')} couldn’t be added.` : ''].filter(Boolean).join(' ');
}

/** (what's connected goes on being read, and a file is read this once) */
export function BringFile() {
  const [open, set] = useState(false);
  return <div><Label>Just once</Label><Rows><Row lead={<Glyph name="file" />} wrap title="Bring in a file" detail="A calendar (.ics) or contacts (.vcf)" onOpen={() => set(true)} /></Rows>{open && <BringSheet onClose={() => set(false)} />}</div>;
}
export function BringSheet({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null), [found, setFound] = useState<Found | null>(null), [error, setError] = useState<{ say: string; again: boolean } | null>(null), [busy, setBusy] = useState<'' | 'opening' | 'saving'>(''), [again, retry] = useState(0), connected = online.value, latest = useRef(0), here = useRef(true), pressed = useRef<'choose' | 'add' | null>(null), first = useRef<HTMLDivElement>(null), adds = useRef<HTMLButtonElement>(null);
  useInHand(busy === 'saving'); useEffect(() => () => { here.current = false; }, []);
  useEffect(() => {
    if (!file || !connected || found) return; const stop = new AbortController(); setError(null);
    call('import.file', { body: { ...file, save: false }, signal: stop.signal }).then(setFound, (e) => { if (stop.signal.aborted) return; const f = failed(e); setError({ say: f.message, again: !['cannot', 'too_big', 'bad_request'].includes(f.code) }); }); return () => stop.abort();
  }, [file, again, connected]);
  // (a button that can't be pressed while it works, or has gone, loses the cursor: it goes back to Add if that didn't work, or else to choosing another)
  useEffect(() => { if (busy || !pressed.current) return; const t = setTimeout(() => { const on = document.activeElement, add = pressed.current === 'add' && !adds.current?.disabled && adds.current; pressed.current = null; if (!on || on === document.body) (add || first.current?.querySelector('button'))?.focus(); }, 50); return () => clearTimeout(t); }, [busy, found, error]);
  const pick = async ([f]: File[]) => {
    const n = ++latest.current; pressed.current = 'choose'; setError(null); setFound(null); setFile(null); setBusy('opening');
    // (the page says it's being opened before a big one holds it up)
    let got: ReturnType<typeof chosen>; try { const bytes = new Uint8Array(await f!.arrayBuffer()); await new Promise((r) => setTimeout(r, 30)); got = chosen(bytes); } catch { got = { wrong: 'That file couldn’t be opened. Choose it again.' }; }
    if (n !== latest.current) return; setBusy(''); if ('wrong' in got) setError({ say: got.wrong, again: false }); else setFile({ name: f!.name.slice(-255) || 'file', text: got.text });
  };
  const save = async () => {
    if (busy || !file || !found) return; pressed.current = 'add'; setBusy('saving'); setError(null); const seen = () => refresh((_, s) => s === 'core');
    try { const r = await call('import.file', { body: { ...file, save: true } }); void seen(); if (here.current) onClose(); say(broughtSaid(found, r), r.journal ? () => { void putBack(r.journal!); } : undefined); }
    // (some of it may be in: the same button adds what's missing. With the sheet shut, there's nowhere else to say it)
    catch (e) { void seen(); if (!here.current) { say(failed(e).message); return; } setError({ say: failed(e).message, again: false }); setBusy(''); }
  };
  const f = found, reading = busy === 'opening' || (!!file && connected && !f && !error);
  return <Sheet of="" title="Bring in a file" onClose={onClose} footer={f ? <Button kind="go" inputRef={adds} disabled={!!busy || !connected} onClick={() => { void save(); }}>{busy === 'saving' ? 'Adding' : `Add ${many(f.kind, f.found)}`}</Button> : undefined}><Stack>
    {!file && !busy && <Text>Save your calendar or contacts from where they are now, and choose the file here. You’ll see what’s in it before anything’s added.</Text>}
    <div ref={first} data-shape="d"><FileButton onPick={(x) => { void pick(x); }} accept=".ics,.ical,.vcf,.vcard,text/calendar,text/vcard,text/x-vcard" glyph="file" kind={file || busy ? undefined : 'go'} wide disabled={!!busy}>{file ? 'Choose another file' : 'Choose a file'}</FileButton></div>
    {file && <Text size={2} tone="mut">{file.name}</Text>}
    <NeedsConnection>Bringing in a file needs a connection.</NeedsConnection>
    {error && <><Text tone="bad" live>{error.say}</Text>{error.again && <Button onClick={() => { pressed.current = 'choose'; retry(again + 1); }}>Try again</Button>}</>}
    {reading && <Progress label="Reading it" />}{busy === 'saving' && <Progress label="Adding them" />}
    {f && <div role="status"><Text strong>{`${many(f.kind, f.found)}${f.skipped ? `, ${f.skipped.toLocaleString('en-GB')} couldn’t be read` : ''}`}</Text><Text size={2} tone="mut">{`Only you will see ${f.found === 1 ? 'it' : 'them'}. Anything you’ve brought in before isn’t added again. If you’ve removed it, it’s in the Bin.`}</Text></div>}
    {f && f.sample.length > 0 && <div><Label>{f.found > f.sample.length ? 'Some of them' : 'What’s in it'}</Label><Rows>{f.sample.map((x, i) => <Row key={i} wrap title={x.title} detail={x.detail || undefined} />)}</Rows></div>}</Stack></Sheet>;
}
