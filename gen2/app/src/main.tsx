// The way in: shows the shell straight away, then what this device already has, then what InFlite says.
import { render } from 'preact';
import { call, load, me, online, open, refresh, signedIn } from './data.ts';
import { followUnits } from './parts/chosen-units.ts';
import { inApp } from './parts/in-app.ts';
import { start } from './router.ts';
import { Shell, offline } from './shell.tsx';

start();
/** How it looks is kept with the account; the last answer is kept here as well, so that the next visit starts in it. */
me.subscribe((who) => {
  if (!who) return; const root = document.documentElement; if (who.theme === 'auto') delete root.dataset.theme; else root.dataset.theme = who.theme;
  try { if (who.theme === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', who.theme); } catch { /* storage is off */ }
});
followUnits({ me, online, ask: () => call('me.get'), put: (units) => call('me.change', { body: { units } }), keep: signedIn, again: () => { void refresh((_, service) => service === 'core'); } });
render(<Shell />, document.querySelector('#app')!);
void open(); void offline();
if (inApp()) void load.later(() => import('./native.ts')).then((n) => n.begin(), () => {});
