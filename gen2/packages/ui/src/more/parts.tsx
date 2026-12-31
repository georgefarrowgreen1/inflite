// What the app's shared parts (app/src/parts) needed.
import { Fragment, type ComponentChildren, type Ref } from 'preact';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { Button } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';

/** Choosing no file is a `cancel` that rises, and a sheet round it would take it for its own and shut. */
const none = (e: Event) => e.stopPropagation();
/** What a file field asks this device for. A phone or a tablet goes by the kinds of file it has heard of, and hides everything else: asked for .fit, .gpx and .zip, an
 *  iPhone shows only the zips. So one that's asked for by its ending is asked for there by nothing, and whoever gets it says if it's the wrong sort, as they do anyway. */
export const askedFor = (accept: string | undefined, touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) => touch && accept?.split(',').some((x) => x.trim().startsWith('.')) ? undefined : accept;
/** Chooses files from this device. The same one can be chosen twice running. */
export function FileButton({ children, onPick, accept, multiple, kind, glyph = 'attach', capture, disabled, wide }: { children: ComponentChildren; onPick: (files: File[]) => void; accept?: string; multiple?: boolean; kind?: 'go' | 'plain'; /** null for none, as in a sheet's foot, where there's only room for words */ glyph?: GlyphName | null; /** straight to the camera, on a phone: the one that faces away, or the one that faces them */ capture?: 'environment' | 'user'; disabled?: boolean; wide?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return <><Button kind={kind} glyph={glyph ?? undefined} disabled={disabled} wide={wide} onClick={() => input.current!.click()}>{children}</Button>
    {/* (what it was asked for stays written on it: the iPhone app offers no camera for a calendar file) */}<input type="file" hidden ref={input} accept={askedFor(accept)} data-wants={accept} capture={capture} multiple={multiple} onChange={(e) => { const all = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (all.length) onPick(all); }} onCancel={none} /></>;
}
/** What chooses files, with no button of its own: something in a menu presses it. */
export const Files = ({ at, onPick }: { at: Ref<HTMLInputElement>; onPick: (files: File[]) => void }) => <input type="file" hidden multiple ref={at} onChange={(e) => { const all = [...e.currentTarget.files ?? []]; e.currentTarget.value = ''; if (all.length) onPick(all); }} />;
/** How much of something is done, 0 to 1. Without `value`, it's going and no one knows how far. */
export const Progress = ({ label, value, said }: { label: string; value?: number; /** how much that is, at the other end of its line */ said?: string }) => <div class="i-progress">{said ? <p><b>{label}</b><span>{said}</span></p> : <span>{label}</span>}<progress aria-label={label} aria-valuetext={said} max={1} value={value} /></div>;
/** Something that opens and shuts under its own name, with an arrow that turns. (A plus only ever adds.) */
export const Fold = ({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: (open: boolean) => void; children?: ComponentChildren }) =>
  <div class="i-fold"><button type="button" class="i-fold-b" aria-expanded={open} onClick={() => onToggle(!open)}><Glyph name="down" />{label}</button>{open && <div class="i-fold-in">{children}</div>}</div>;

/** One step or to-do. `state` is how it stands when that isn't theirs to say, and `tick` when it is; with neither, it's only somewhere to go. */
export interface Step { id: string; title: string; detail?: string; href?: string; onOpen?: () => void; /** it's the one that's open */ on?: boolean; state?: keyof typeof STANDS; tick?: { on: boolean; onChange: (on: boolean) => void }; end?: ComponentChildren }
const STANDS = { done: ['check', 'Done'], now: ['record', 'Now'], waiting: ['clock', 'Waiting'], stuck: ['alert', 'Needs you'] } as const satisfies Record<string, readonly [GlyphName, string]>;
/** A short set of steps or to-dos, in one card: seven at most, which whoever gives them sees to. `left` says how many there are to do when some of them
 *  aren't here, and `action` is at the foot: "Not now", "4 more". Nothing at all with nothing in it. */
export function Checklist({ title, detail, items, left, action }: { title: string; detail?: string; items: Step[]; left?: number; action?: ComponentChildren }) {
  const id = useId(), n = left ?? items.filter((i) => i.state !== 'done' && !i.tick?.on).length; if (!items.length) return null;
  return <section class="i-card i-checks"><h2 id={id} aria-label={`${title}, ${n ? `${n} thing${n === 1 ? '' : 's'}` : 'nothing'} left`}>{title}</h2>{detail && <p>{detail}</p>}
    <ul role="list" aria-labelledby={id}>{items.map((i) => <StepLine key={i.id} of={i} />)}</ul>{action && <div class="i-acts">{action}</div>}</section>;
}
/* (with nothing to open, a line's ticked wherever it's pressed) */
function StepLine({ of: { title, detail, href, onOpen, on, state, tick, end } }: { of: Step }) {
  const id = useId(), opens = !!(href || onOpen), Whole = tick && !opens ? 'label' : 'div', is = state && STANDS[state];
  return <li data-on={on || undefined} data-done={tick?.on || state === 'done' || undefined}><Whole class="i-checks-in">{tick && <input type="checkbox" class="i-check" aria-label={title} aria-describedby={detail ? id : undefined} checked={tick.on} onChange={(e) => tick.onChange(e.currentTarget.checked)} />}
    <span class="i-checks-b">{href ? <a class="i-open" href={href} onClick={onOpen}>{title}</a> : onOpen ? <button type="button" class="i-open" onClick={onOpen}>{title}</button> : <b>{title}</b>}{detail && <small id={id}>{detail}</small>}</span>
    {is && <span class="i-checks-is" data-state={state}><Glyph name={is[0]} />{is[1]}</span>}{opens && !tick && !is && !end && <span class="i-checks-is"><Glyph name="next" /></span>}</Whole>{end && <div class="i-checks-end">{end}</div>}</li>;
}

/** One of several steps that take each other's place. As `at` changes the cursor goes to the new one's words, so that they're read from the top and Tab goes on from there. Empty while the first isn't known yet. */
export function Stage({ at, children }: { at: string; children?: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null), was = useRef(at); useLayoutEffect(() => { if (was.current && was.current !== at) ref.current?.focus(); was.current = at; }, [at]); return <div class="i-step" ref={ref} tabIndex={-1}><Fragment key={at}>{children}</Fragment></div>;
}
