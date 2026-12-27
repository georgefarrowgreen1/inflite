// The page at an old address. It can't load InFlite, which is somewhere else, so it's small and whole by itself: the words, InFlite's own colours
// and sizes written in (packages/ui/src/tokens.css), and one script that looks (look.ts).
import type { OldApp } from '@inflite/contract/old.ts';

/** What each was called, and what it's called now. */
export const NAMES: Record<OldApp, { old: string; now: string }> = { today: { old: 'InFlite', now: 'InFlite' }, chat: { old: 'Chat', now: 'Chat' }, weather: { old: 'Weather', now: 'Weather' }, money: { old: 'Markets', now: 'Money' }, fitness: { old: 'Fitness', now: 'Fitness' }, mail: { old: 'Mail', now: 'Mail' }, astra: { old: 'Astra', now: 'Astra' } };
const title = (app: OldApp, host: string) => app === 'today' ? `InFlite is at ${host} now` : app === 'money' ? 'Markets is Money now, in InFlite' : `${NAMES[app].now} is part of InFlite now`;

const STYLE = `:root{color-scheme:light dark;--ground:light-dark(#f3f1ee,#0d1020);--ink:light-dark(#171a18,#eef0f7);--mut:light-dark(#5d6460,#a9afc6);--btn:light-dark(#e6e4de,#262c4e)}
@supports (font:-apple-system-body) and (-webkit-touch-callout:none){:root{font:-apple-system-body}}
@media (prefers-contrast:more){:root{--mut:light-dark(#3c423e,#d3d8ea)}}
*{box-sizing:border-box;margin:0}
body{background:var(--ground);color:var(--ink);font:.9375rem/1.4 Inter,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
main{min-height:100dvh;display:grid;place-items:center;padding:20px 16px calc(20px + env(safe-area-inset-bottom))}
main>div{width:100%;max-width:28rem;display:flex;flex-direction:column;gap:12px}
.said{min-height:min(620px,80dvh)}
h1{font-size:1.6875rem;letter-spacing:-.03em;line-height:1.12;font-weight:700;text-wrap:balance;outline:none}
p{color:var(--mut)}
nav{margin-top:auto;display:grid;gap:8px}
nav+p{font-size:.875rem;text-align:center}
a{min-height:44px;padding:8px 16px;border-radius:99px;background:var(--btn);color:var(--ink);font-weight:650;font-size:.875rem;display:flex;align-items:center;justify-content:center;text-align:center;text-decoration:none}
a.go{background:#b0e52f;color:#10150d}
a:focus-visible{outline:3px solid #5a8bff;outline-offset:2px}
svg{width:64px;height:64px;border-radius:15px}
.wait,.late{display:none;align-items:center;gap:12px;text-align:center}
noscript{display:grid;gap:12px;text-align:center}
.js .wait{display:flex;flex-direction:column;animation:come .18s .4s both}
html:not(.js) .late{display:grid;animation:come .18s 6s both}
.late:has(+noscript>h1){display:none!important}
@keyframes come{from{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){.js .wait,html:not(.js) .late{animation-duration:0s}}
@media (forced-colors:active){a{border:1px solid}}`;
/** The four petals and the sun, plain enough to be here whole. */
const petal = (turn: number, hue: string) => `<rect x="430" y="140" width="164" height="312" rx="82" fill="${hue}" transform="rotate(${turn} 512 512)"/>`;
const MARK = `<svg viewBox="0 0 1024 1024" aria-hidden="true"><path fill="#202850" d="M0 0h1024v1024H0z"/>${petal(-45, '#438aef')}${petal(45, '#f7734c')}${petal(135, '#30bbb2')}${petal(225, '#7a6df0')}<circle cx="512" cy="512" r="104" fill="#fbc63a"/></svg>`;

const plain = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const b64 = async (s: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))));
/** On all that's answered here and isn't the first generation's. Never kept: a browser that did would go on doing it after the address was given back. */
export const OURS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };

/** `to`: where it leads, without what's after the #. `gone`: the older app was asked for and didn't answer, so there's only the way on. */
export async function page(app: OldApp, home: string, to: string, gone = false): Promise<Response> {
  const { old, now } = NAMES[app], { host } = new URL(home), at = plain(home + to), head = title(app, host), on = `<a class="go" href="${at}">${gone ? 'Go to InFlite' : 'Open InFlite'}</a>`;
  const inside = gone ? `<div role="status" class="said"><h1 tabindex="-1">The older ${old} isn’t answering</h1><p>Anything it hadn’t sent is still on this device. Try this address again later, or go on.</p><nav>${on}</nav></div>`
    : `<div role="status"><div class="wait">${MARK}<p>Taking you to ${now}</p></div><div class="late"><h1>${plain(head)}</h1><nav>${on}</nav></div><noscript><h1>${plain(head)}</h1><nav>${on}</nav></noscript></div>`;
  const html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#f3f1ee" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0d1020" media="(prefers-color-scheme: dark)"><title>${plain(head)}</title><style>${STYLE}</style><script src="/~/look.js" defer></script></head><body data-to="${at}" data-old="${old}" data-title="${plain(head)}" data-host="${plain(host)}"${gone ? ' data-gone="1"' : ''}><main>${inside}</main></body></html>`;
  // (it says where it is to itself alone: with no word at all, what it counts would come from nowhere in some browsers, and be refused)
  return new Response(html, { status: gone ? 503 : 200, headers: { ...OURS, 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'sha256-${await b64(STYLE)}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` } });
}
