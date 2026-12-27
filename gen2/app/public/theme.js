// Runs before anything is drawn, so that someone who chose light or dark never sees the other one first.
try { const t = localStorage.getItem('theme'); if (/^(light|dark)$/.test(t)) document.documentElement.dataset.theme = t; } catch { /* storage is off */ }
// With a phone's keyboard up the page is made shorter, so that what's at its foot stays in reach. Never on an iPhone or iPad (only they know this
// property): from iOS 27.3 they'd do it too, and can leave the page short once the keyboard's gone. There it lies over the page, which `--keys` is for.
if (!CSS.supports('-webkit-touch-callout', 'none')) document.querySelector('meta[name=viewport]').content += ', interactive-widget=resizes-content';
// The icon chosen for this device (the ones in icons/): on the tab, in the theme that's showing, and wherever InFlite's put from here on. Settings, under
// Look, writes it down as `data-icon`. An app that's by itself has an icon of its own.
if (!document.querySelector('[data-home]')) {
  const root = document.documentElement, its = root.dataset, sun = matchMedia('(prefers-color-scheme: dark)');
  const put = () => { for (const [rel, file] of [['icon', `${its.theme || (sun.matches ? 'dark' : 'light')}.svg`], ['apple-touch-icon', '180.png'], ['manifest', 'manifest.webmanifest']]) document.querySelector(`[rel=${rel}]`).href = `/icons/${its.icon || 'porcelain'}/${file}`; };
  try { const i = localStorage.getItem('icon'); if (/^(daybreak|petal)$/.test(i)) its.icon = i; } catch { /* storage is off */ }
  put(); sun.onchange = put; new MutationObserver(put).observe(root, { attributeFilter: ['data-theme', 'data-icon'] });
}
