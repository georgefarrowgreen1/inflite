// A page with something typed on it that's kept nowhere else, once InFlite hasn't said for 30 days who's here (./still-them.ts). It isn't taken away, as every other is: it's
// hidden, with "Connect once" in its place, and is there again as it was once it's still them. If it isn't, it goes as any page does.
import { render } from 'preact'; import { effect } from '@preact/signals';
import { AskedOver } from '@inflite/ui';
import { me, shut, state } from '../data.ts'; import { OnlyShown } from '../router.ts';
import Connect from '../screens/connect.tsx'; import { veiled } from './veiled.ts';

export function veil(): void {
  if (veiled.peek()) return; veiled.value = true; const page = document.querySelector<HTMLElement>('#app')!, over = document.createElement('div'), title = document.title;
  page.hidden = true; document.title = 'Connect once'; document.body.appendChild(over); render(<AskedOver><OnlyShown.Provider value>{<Connect />}</OnlyShown.Provider></AskedOver>, over);
  // (nothing that's pressed is for the page underneath, which could open something over this)
  const keys = (e: KeyboardEvent) => { e.stopImmediatePropagation(); }; addEventListener('keydown', keys, true);
  let off = () => {}; off = effect(() => { void me.value; void state.value; if (shut() || !veiled.peek()) return; veiled.value = false; removeEventListener('keydown', keys, true); render(null, over); over.remove(); page.hidden = false; document.title = title; queueMicrotask(() => off()); });
}
