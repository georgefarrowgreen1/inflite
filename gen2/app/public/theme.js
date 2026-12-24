// Runs before anything is drawn, so that someone who chose light or dark never sees the other one first.
try { const t = localStorage.getItem('theme'); if (/^(light|dark)$/.test(t)) document.documentElement.dataset.theme = t; } catch { /* storage is off */ }
// With a phone's keyboard up the page is made shorter, so that what's at its foot stays in reach. Never on an iPhone or iPad (only they know this
// property): from iOS 27.3 they'd do it too, and can leave the page short once the keyboard's gone. There it lies over the page, which `--keys` is for.
if (!CSS.supports('-webkit-touch-callout', 'none')) document.querySelector('meta[name=viewport]').content += ', interactive-widget=resizes-content';
