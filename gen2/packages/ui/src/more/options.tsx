// A page of settings that says what each thing is set to, and opens it when it's pressed: the lines of it, and the box for a new
// address whose end is already there.
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { Button, Choice, typedIn } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';
import { Open } from '../open.tsx';

type Kids = { children?: ComponentChildren };

/** One line. `value` is what it's set to, at the far end, and `mark` a word beside its name for the one that's chosen. `big` is the one thing a page is about. */
export const Setting = ({ title, value, bad, mark, detail, big, href, onOpen }: { title: ComponentChildren; value?: ComponentChildren; /** it needs something from them */ bad?: boolean; mark?: string; detail?: ComponentChildren; big?: boolean; href?: string; onOpen?: () => void }) =>
  <div class="i-li i-option" data-big={big || undefined}><div class="i-li-b"><Open href={href} onOpen={onOpen}>{title}</Open>{detail && <p>{detail}</p>}</div>{mark && <span class="i-option-mark"><Glyph name="check" />{mark}</span>}{value !== undefined && value !== '' && <span class="i-option-value" data-bad={bad || undefined}>{value}</span>}<Glyph name="next" /></div>;

/** A page of them, with the one thing to do on it at its foot, where a thumb is. */
export const SettingPage = ({ children, foot, back }: Kids & { foot?: ComponentChildren; /** what it's one of: said where there's no arrow to go back with */ back?: { href: string; label: string } }) => <div class="i-option-page"><div class="i-stack">{back && <div class="i-option-back"><Button href={back.href} glyph="back">{back.label}</Button></div>}{children}</div>{foot && <div class="i-option-foot">{foot}</div>}</div>;

/** One of a few, under its name, with the one that's chosen in the light of the sun. */
export const OneOf = <T extends string>({ label, children, ...of }: Kids & { label: string; value: T | ''; onChange: (v: T) => void; options: { value: T; label: string }[] }) =>
  <div class="i-field i-option-one"><span class="i-lab" aria-hidden="true">{label}</span><Choice label={label} {...of} />{children}</div>;

/** What can't be taken back lightly: under everything else, and only words. */
export const Away = ({ children, onClick }: Kids & { onClick: () => void }) => <div class="i-option-away"><Button kind="plain" wide onClick={onClick}>{children}</Button></div>;

/** What goes before the @, typed right up against what comes after it. */
export function BeforeAt({ label, domain, value, onInput, onEnter, error, hint }: { label: string; domain: string; value: string; onInput: (v: string) => void; onEnter: () => void; error?: string; hint?: string }) {
  const id = useId();
  return <div class="i-field"><label for={id}>{label}</label>
    <label class="i-in i-before" for={id} data-wrong={error ? true : undefined}><span><i aria-hidden="true">{value || ' '}</i><input id={id} aria-label={label} value={value} maxLength={320} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellcheck={false} inputMode="email" enterKeyHint="done" aria-invalid={error ? true : undefined} aria-describedby={`${id}d ${id}h`} onInput={(e) => { typedIn(e); onInput(e.currentTarget.value); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); onEnter(); } }} /></span><b id={`${id}d`}>@{domain}</b></label>
    {error ? <p class="i-err" id={`${id}h`} role="alert">{error}</p> : hint && <p class="i-hint" id={`${id}h`}>{hint}</p>}</div>;
}
