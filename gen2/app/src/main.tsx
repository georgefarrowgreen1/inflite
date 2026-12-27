// The way in: shows the shell straight away, then what this device already has, then what InFlite says.
import { render } from 'preact';
import { call, load, me, online, open, refresh, signedIn } from './data.ts';
import { followUnits, fromOlder } from './parts/chosen-units.ts';
import { inApp } from './parts/in-app.ts';
import { start } from './router.ts';
import { Shell, early, idle, offline } from './shell.tsx';

await start();
/** How it looks is kept with the account; the last answer is kept here as well, so that the next visit starts in it. */
me.subscribe((who) => {
  if (!who) return; const root = document.documentElement; if (who.theme === 'auto') delete root.dataset.theme; else root.dataset.theme = who.theme;
  try { if (who.theme === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', who.theme); } catch { /* storage is off */ }
});
if (INFLITE_ALONE) fromOlder();
followUnits({ me, online, ask: () => call('me.get'), put: (units) => call('me.change', { body: { units } }), keep: signedIn, again: () => { void refresh((_, service) => service === 'core'); } });
// (an app that's by itself has a frame of its own round the same screens)
const Its = INFLITE_ALONE ? (await load(() => import('./alone-page.tsx'))).default : Shell;
render(<Its />, document.querySelector('#app')!);
void open(); void offline();
// (the first generation kept things on people's devices, at the address this now shares with it)
if (!early) idle(() => { void load.later(() => import('./left/find.ts')).then((m) => m.begin(), () => {}); });
if (inApp()) void load.later(() => import('./native.ts')).then((n) => n.begin(), () => {});
// (an iPhone's Home Screen: only there is this known)
if ((navigator as { standalone?: boolean }).standalone) void load.later(() => import('@inflite/ui/more/foot.ts')).then((m) => m.keepFoot(), () => {});
