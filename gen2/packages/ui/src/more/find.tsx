// Finding or doing anything, from the keyboard: what's typed stays under the cursor while the arrows go through what it comes to.
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Hidden } from '../base.tsx';
import { Sheet } from '../patterns.tsx';

export interface FindLine { key: string; title: string; detail?: string; /** what it is, at its end */ end?: string; lead: ComponentChildren }
export interface FindGroup { label: string; lines: FindLine[] }
export interface FindProps { title: string; label: string; placeholder?: string; value: string; onInput: (v: string) => void; groups: FindGroup[]; onPick: (key: string) => void; onClose: () => void; /** what's likeliest hasn't come yet: nothing's chosen until it has, and Enter waits for it */ waiting?: boolean; /** what a screen reader hears of what's been found */ said?: string; maxLength?: number; children?: ComponentChildren }
/** A sheet with one box and one list, which is as tall with nothing found as with everything, so that no line moves from under a hand. */
export function FindSheet({ title, label, placeholder, value, onInput, groups, onPick, onClose, waiting, said, maxLength, children }: FindProps) {
  const id = useId(), list = useRef<HTMLDivElement>(null), all = groups.flatMap((g) => g.lines), [on, set] = useState<string | null>(null), wants = useRef(false), moved = useRef(false), n = all.findIndex((x) => x.key === on), at = n >= 0 ? n : waiting ? -1 : 0, now = all[at];
  // (the first is what's likeliest, so whoever pressed Enter before it was known gets it as it comes)
  useLayoutEffect(() => { if (!waiting && wants.current) { wants.current = false; if (now) onPick(now.key); } }, [waiting]);
  // (only an arrow scrolls it: what's under a mouse, or has just come, stays where it is)
  useLayoutEffect(() => { if (moved.current) { moved.current = false; list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); if (!at) list.current!.scrollTop = 0; } }, [on]);
  const key = (e: KeyboardEvent) => {
    if (e.isComposing) return; const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (by && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && all.length) { e.preventDefault(); wants.current = false; moved.current = true; set(all[at < 0 ? by > 0 ? 0 : all.length - 1 : (at + by + all.length) % all.length]!.key); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; if (now) onPick(now.key); else wants.current = !!waiting; }
  };
  return <Sheet title={title} onClose={onClose}><div class="i-find">
    <div class="i-field"><label for={id} class="i-sr">{label}</label><input id={id} class="i-in" type="text" value={value} placeholder={placeholder} maxLength={maxLength} autoFocus autoComplete="off" autoCapitalize="off" spellcheck={false} enterkeyhint="go" role="combobox" aria-autocomplete="list" aria-expanded={all.length > 0} aria-controls={`${id}l`} aria-activedescendant={now ? `${id}o${at}` : undefined}
      onInput={(e) => { wants.current = false; set(null); if (list.current) list.current.scrollTop = 0; onInput(e.currentTarget.value); }} onKeyDown={key} /></div>
    <div class="i-find-list" ref={list} role="listbox" id={`${id}l`} aria-label={label}>{groups.map((g, i) => <div key={g.label} role="group" aria-labelledby={`${id}g${i}`}><div class="i-lb" id={`${id}g${i}`} role="presentation">{g.label}</div><div class="i-ls" role="presentation">{g.lines.map((x) => { const nth = all.indexOf(x); return <div key={x.key} id={`${id}o${nth}`} class="i-li" role="option" aria-selected={nth === at} data-on={nth === at || undefined}
      onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }} onPointerMove={(e) => { if (e.pointerType === 'mouse' && nth !== at) set(x.key); }} onClick={() => onPick(x.key)}>{x.lead}<div class="i-li-b"><b>{x.title}</b>{x.detail && <p>{x.detail}</p>}</div>{x.end && <div class="i-li-end">{x.end}</div>}</div>; })}</div></div>)}</div>{children}
    <Hidden live>{said}</Hidden></div></Sheet>;
}
/** Whether there's likely a keyboard: a mouse, and room to use one. A phone and a tablet by themselves have neither. */
export const hasKeys = () => matchMedia('(hover: hover) and (pointer: fine) and (min-width: 700px)').matches;
