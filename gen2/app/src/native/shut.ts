// The iPhone app while InFlite hasn't said for 30 days who's here (packages/client/src/away.ts). What the app was given by this page is taken back: the pages it draws, those
// it keeps to open on, what the iPhone's own search can find, and the week on its widget. They're all given again once it's still them. What's waiting in the app to be sent stays.
import { effect } from '@preact/signals';
import { shut, state } from '../data.ts'; import { ask, latest } from '../native.ts'; import { veiled } from '../parts/veiled.ts'; import { at } from '../router.ts';
import { KEEPS } from './keep.ts'; import { NATIVE } from './paper.ts';

const quietly = (p: Promise<unknown>) => { p.catch(() => {}); }, none = (path: string) => quietly(ask('native.none', { path }));
/** Whose this page is following the shut app for, if it is. */
let following = false;
export async function putAway(): Promise<void> {
  const account = shut(); if (!account) return;
  // (this page is what shows then, wherever they go)
  for (const path of NATIVE) if (!path.includes(':')) none(path);
  if (!following) { following = true; effect(() => { const path = at.value.path.split(/[?#]/)[0]!; if (state.value === 'shut' || veiled.value) none(path); }); }
  const h = await latest(); if (!h || shut() !== account) return;
  // (with none in place of what it had. The app throws away a page that's over the next time it opens)
  if (h.can.finds) quietly(ask('finds.keep', { account, finds: [] })); if (h.training) quietly(ask('widgets.keep', { account, training: null }));
  if (h.can.keeps) for (const path of KEEPS) quietly(ask('native.keep', { paper: { at: path, title: 'InFlite', look: 'plain', parts: [] }, till: new Date(Date.now() + 2000).toISOString() }));
}
