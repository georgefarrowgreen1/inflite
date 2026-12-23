// A step on a screen of its own. When one step gives way to the next, whatever had the cursor has gone with it, so the cursor
// goes to the new title, which is read out.
import type { ComponentProps } from 'preact';
import { useEffect } from 'preact/hooks';
import { Welcome } from '@inflite/ui';

let last = '';
export function Page(p: ComponentProps<typeof Welcome> & { title: string }) {
  useEffect(() => { const moved = last && last !== p.title; last = p.title; if (!moved) return; scrollTo(0, 0); const on = document.activeElement; if (!on || on === document.body) document.querySelector<HTMLElement>('#main h1')?.focus(); }, [p.title]);
  return <Welcome {...p} />;
}
