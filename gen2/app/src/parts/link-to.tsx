// Where a link in something being written goes: asked the same way in a note and in a letter.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Sheet, type Marks, type Writer } from '@inflite/ui';
import { typedLink } from './note.ts';

/** `ask` with what's round the cursor, and put `sheet` in the screen. */
export function useLinkSheet(writer: { current: Writer | null }) {
  const [at, ask] = useState<Pick<Marks, 'link' | 'words'> | null>(null), after = useRef<(() => void) | null>(null);
  // (nothing behind an open sheet can be written in, so what it settled waits until it's shut)
  useEffect(() => { if (at) return; const go = after.current; after.current = null; go?.(); }, [at]);
  return { ask: (m: Marks | null) => ask({ link: m?.link ?? null, words: m?.words ?? '' }), sheet: at && <LinkTo now={at.link} words={at.words} onClose={() => ask(null)} onPick={(to) => { after.current = () => { if (to) writer.current?.go('link', to); else writer.current?.go('unlink'); }; ask(null); }} /> };
}
function LinkTo({ now, words, onPick, onClose }: { now: string | null; words: string; onPick: (to: string | null) => void; onClose: () => void }) {
  const [to, set] = useState(now ?? ''), [error, setError] = useState(''), save = () => { const u = typedLink(to); if (!u) { setError('That doesn’t look like an address. Try one like example.com.'); return; } onPick(u); };
  return <Sheet of="" title={now ? 'Change the link' : 'Add a link'} onClose={onClose} footer={<>{now && <Button kind="bad" onClick={() => onPick(null)}>Take it off</Button>}<Button kind="go" onClick={save}>{now ? 'Save' : 'Add'}</Button></>}>
    <Field label="Where does it go?" inputMode="url" value={to} onInput={(v) => { set(v); setError(''); }} error={error || undefined} hint={words ? `From “${words.length > 60 ? `${words.slice(0, 60)}…` : words}”` : 'Choose some words first to make them the link. Otherwise the address is what shows.'} placeholder="example.com" autoFocus onEnter={save} />
    {now && typedLink(now) && <Button href={now} glyph="link">Open it</Button>}</Sheet>;
}
