// Looking through one chat, on this device: a box over the thread, "3 of 12", and the way to each.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Grow, Hidden, Line, RoundButton, Stack, Text } from '@inflite/ui';
import { chats, lookingBack, search, type Found } from '../../chat/index.ts';
import { failed } from '../../data.ts';
import { useSettled } from '../../parts/pick.tsx';
import { monthName } from '../../parts/words.ts';

/** The most the client finds at once (chat/search.ts). */
const MOST = 100;
/** `onAt`: the message to be at, or null when there's none. */
export function SearchChat({ chat, onAt, onClose }: { chat: string; onAt(line: string | null): void; onClose(): void }) {
  const [q, set] = useState(''), [got, have] = useState<{ q: string; all: Found[] } | null>(null), [is, be] = useState<string | null>(null), [wrong, no] = useState(''), box = useRef<HTMLDivElement>(null), asked = useSettled(q.trim(), 200), at = useRef(onAt); at.current = onAt;
  const row = (chats.value ?? []).find((c) => c.id === chat), back = lookingBack.value, last = row?.at ?? 0, all = got?.all ?? [], n = all.findIndex((f) => f.msg === is), gone = row?.over === 'left';
  useLayoutEffect(() => { box.current?.querySelector('input')?.focus(); }, []);
  // (again when something's said or older ones come, staying at the one that's being looked at)
  useEffect(() => {
    let on = true; no(''); if (!asked) { have(null); be(null); return; }
    void search(asked.slice(0, 100), chat).then((f) => { if (!on) return; have({ q: asked, all: f }); be((was) => got?.q === asked && f.some((x) => x.msg === was) ? was : f[0]?.msg ?? null); }, (e) => { if (on) { have(null); no(failed(e).message); } }); return () => { on = false; };
  }, [asked, chat, last, back]);
  useEffect(() => { at.current(is); }, [is]);
  /** One older or newer, and round again from either end. */
  const step = (by: number) => { if (all.length) be(all[(Math.max(n, 0) + by + all.length) % all.length]!.msg); };
  const found = got && got.q === asked && q.trim() === asked ? got : null, short = !!asked && q.trim().length < 2 && !all.length;
  const said = gone ? 'You’ve left this group, so it can’t be looked through.' : wrong ? wrong : !q.trim() ? 'Chats are looked through on this device.' : !found ? 'Looking' : short ? 'Type a little more.' : !all.length ? 'Nothing here says that.' : all.length === MOST ? `${n + 1} of the newest ${MOST}` : `${n + 1} of ${all.length}`;
  return <div role="search" ref={box} onKeyDown={(e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } else if (e.key === 'Enter' && !e.isComposing && (e.target as Element).matches('input')) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
  }}><Stack gap={2}><Line gap={2}><Grow><Field label="Search this chat" hideLabel placeholder="Search this chat" type="search" value={q} onInput={set} maxLength={100} /></Grow><RoundButton glyph="close" label="Stop searching" kind="plain" onClick={onClose} /></Line>
    <Line gap={2} spread><Text size={2} tone={wrong ? 'bad' : 'mut'} num live>{said}</Text>{all.length > 1 && <Line gap={1}><Button onClick={() => step(-1)}>Newer</Button><Button onClick={() => step(1)}>Older</Button></Line>}</Line>
    {/* (whoever can't see the thread move hears what's been come to) */}
    <Hidden live>{found && n >= 0 ? all[n]!.sub : ''}</Hidden>
    {back && !!q.trim() && !gone && <Text size={2} tone="mut">{`Looking back to ${monthName(back)} ${back.slice(0, 4)}. Older ones are still coming.`}</Text>}</Stack></div>;
}
