// The list of people and chats: a line that can be held, right-clicked or asked for more, and the words round what was looked for. (It isn't in
// index.ts: whoever draws the list asks for it here, so that nobody else's file changes.)
import type { ComponentChildren, TargetedMouseEvent, TargetedPointerEvent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Avatar, RoundButton } from '../base.tsx';

/** (These two are only ever small, beside a time, and say something no other glyph does: `pin` is a place on a map.) */
const Small = ({ d }: { d: string }) => <svg class="i-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const PINNED = 'M9 3.5h6M10 3.5v6L6.5 14h11L14 9.5v-6M12 14v6.5', QUIET = 'M9 6.7A6 6 0 0 1 18 11v4M6.3 9.2A6 6 0 0 0 6 11v5l-1.5 2H17M10 21h4M4 4l16 16', HOLD = 450;

export interface ChatLineProps {
  id: string; name: string; src?: string; group?: boolean; href: string; on?: boolean; /** all of it in words, as the line's name: what's drawn is for the eye */ label: string; said: ComponentChildren;
  /** `dateTime` makes it a time. What's new takes its place */ end?: string; dateTime?: string; /** how many are new; `marked`: none, but it was marked as if there were */ unread?: number | 'marked';
  pinned?: boolean; quiet?: boolean; /** `said` is what's been written and not sent */ draft?: boolean; /** somebody's writing now */ live?: boolean;
  /** opens what can be done with it: held, right-clicked, by the menu key, or the ⋯ that comes with the pointer or the focus. A finger has no use for one on every line, so there only a screen reader finds it */ onMore?: () => void;
}
export function ChatLine({ id, name, src, group, href, on, label, said, end, dateTime, unread, pinned, quiet, draft, live, onMore }: ChatLineProps) {
  const down = useRef<{ x: number; y: number; id: number; t: ReturnType<typeof setTimeout> } | null>(null), held = useRef(false), letGo = () => { clearTimeout(down.current?.t); down.current = null; }; useEffect(() => letGo, []);
  // (the finger's still down when it opens. Lifted, it's a click on whatever's under it by then, and on what's just opened that would shut it again)
  const hold = () => {
    letGo(); held.current = true; const none = (e: Event) => { e.preventDefault(); e.stopPropagation(); }, up = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); setTimeout(() => { held.current = false; removeEventListener('click', none, true); }, 60); };
    addEventListener('click', none, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); onMore!();
  };
  const press = (e: TargetedPointerEvent<HTMLDivElement>) => { letGo(); if (onMore && e.pointerType !== 'mouse' && e.isPrimary && !(e.target as Element).closest('button')) down.current = { x: e.clientX, y: e.clientY, id: e.pointerId, t: setTimeout(hold, HOLD) }; };
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => { const d = down.current; if (d?.id === e.pointerId && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) letGo(); };
  // (some phones ask for a menu too once it's been held: it's the one that's there, or that comes now)
  const asked = (e: TargetedMouseEvent<HTMLDivElement>) => { if (!onMore) return; e.preventDefault(); if (down.current) hold(); else if (!held.current) onMore(); };
  return <div class="i-people-line" data-more={onMore ? true : undefined} onPointerDown={press} onPointerMove={move} onPointerUp={letGo} onPointerCancel={letGo} onContextMenu={asked}>
    <div class="i-li" data-one data-on={on || undefined}><Avatar id={id} name={name} src={src} group={group} /><div class="i-li-b"><a class="i-open" href={href} aria-label={label} draggable={false}>{name}</a><p aria-hidden="true" data-live={live || undefined}>{draft && !live && <><em>Draft</em> </>}{said}</p></div>
      <div class="i-li-end">{onMore && <span class="i-people-more"><RoundButton glyph="more" label={`More for ${name}`} kind="plain" popup="dialog" onClick={onMore} /></span>}<span class="i-people-end" aria-hidden="true">{pinned && <Small d={PINNED} />}{quiet && <Small d={QUIET} />}{unread ? <span class="i-unread" data-marked={unread === 'marked' || undefined}>{unread === 'marked' ? '' : unread}</span> : end && (dateTime ? <time dateTime={dateTime}>{end}</time> : <span>{end}</span>)}</span></div></div></div>;
}
/** Words with what was looked for marked in them. */
export const Matched = ({ bits }: { bits: { t: string; on: boolean }[] }) => <>{bits.map((b, i) => b.on ? <mark class="i-people-mark" key={i}>{b.t}</mark> : b.t)}</>;
