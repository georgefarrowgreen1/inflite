// What every answer says about how a browser may use it.
import { b64std } from './hash.ts';

/** Where the maps fetch from by themselves: rain, the forecast over it, and the land. Nothing else leaves this origin. */
const OUT = {
  connect: ['https://api.open-meteo.com', 'https://air-quality-api.open-meteo.com', 'https://tiles.openfreemap.org', 'https://api.rainviewer.com'],
  // (the last draws the rain map where a browser has no WebGL)
  img: ['https://tilecache.rainviewer.com', 'https://tiles.openfreemap.org', 'https://tile.openstreetmap.org'],
};
/** `status`: the status page, which is asked how things are when nothing here can say. */
export function pagePolicy(own: string, inline: { scripts: string[]; styles: string[] }, status?: string) {
  const hashes = (l: string[]) => l.map((h) => ` 'sha256-${h}'`).join('');
  // (the stream's own address is written out: older Safari doesn't count it as 'self'. A frame may show a blob: a file from the Library, once it's on the device)
  return `default-src 'none'; script-src 'self'${hashes(inline.scripts)}; style-src 'self'${hashes(inline.styles)}; img-src 'self' data: blob: ${OUT.img.join(' ')}; font-src 'self'; connect-src 'self' ${own.replace(/^http/, 'ws')} ${[...(status ? [status] : []), ...OUT.connect].join(' ')}; media-src 'self' blob:; frame-src 'self' blob:; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'${own.startsWith('https:') ? '; upgrade-insecure-requests' : ''}`;
}
/** A worker is held to its own file's policy, not the page's: so only Hive's engine and Chat's client (whose sums for a password are WebAssembly) may compile, only Hive's downloader may fetch a model, and only the rain map's may fetch a map. */
export const workerPolicy = {
  module: "default-src 'none'; frame-ancestors 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:",
  engine: "default-src 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'",
  download: "default-src 'none'; frame-ancestors 'none'; script-src 'self'; worker-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co",
  map: "default-src 'none'; frame-ancestors 'none'; script-src 'self'; worker-src 'self'; connect-src 'self' https://tiles.openfreemap.org; img-src 'self' data: blob:",
};
export const policyOf = (path: string) => /^\/(hive\/local\/engine|chats\/roof\/core)\.js$/.test(path) ? workerPolicy.engine : path === '/hive/local/download.js' ? workerPolicy.download : /^\/(?:weather|assets\/radar-[A-Z2-7]{8})\/vendor\/maplibre-gl-worker\.mjs$/.test(path) ? workerPolicy.map : /\.m?js$/.test(path) ? workerPolicy.module : undefined;

const ONLY_DATA = "default-src 'none'; frame-ancestors 'none'";
// (Bluetooth is for Astra: a turbo trainer, a heart strap)
const MAY = 'publickey-credentials-get=(self), publickey-credentials-create=(self), microphone=(self), geolocation=(self), camera=(self), bluetooth=(self), accelerometer=(), browsing-topics=(), display-capture=(), gyroscope=(), hid=(), magnetometer=(), midi=(), payment=(), serial=(), usb=(), xr-spatial-tracking=()';
/** The last thing done to every answer: what it already says for itself stands, and the rest is the strictest. */
export function finish(res: Response, own: string, request: string, cookies: string[] = []): Response {
  if (res.status === 101) return res;
  const out = new Response(res.body, res), h = out.headers;
  const def = (k: string, v: string) => { if (!h.has(k)) h.set(k, v); };
  def('content-security-policy', ONLY_DATA); def('cache-control', 'no-store'); def('x-frame-options', 'DENY'); def('referrer-policy', 'strict-origin-when-cross-origin'); def('cross-origin-resource-policy', 'same-origin');
  h.set('x-content-type-options', 'nosniff'); h.set('cross-origin-opener-policy', 'same-origin'); h.set('permissions-policy', MAY); h.set('x-request', request);
  if (own.startsWith('https:')) h.set('strict-transport-security', 'max-age=63072000; includeSubDomains');
  h.delete('x-inflite-after'); h.delete('x-powered-by'); h.delete('server');
  for (const c of cookies) h.append('set-cookie', c);
  return out;
}

/* ---- the first generation's Fitness ---- */
// Its styles are for a whole page and its sheets go on that page's body, so it has a page: this one, which only our own app
// may frame. What's in it is put beside the app by tools/build.mjs, and tools/gen1-frame/host.js says how the two talk.
// (its own Astra rides with others by a stream at its own address, which nothing else here opens)
export const fitnessFrame = (own: string) => new Response(`<!DOCTYPE html><html lang="en-GB" data-app="fitness"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Fitness</title><link rel="stylesheet" href="/assets/gen1/app.css"><link rel="stylesheet" href="/assets/gen1/roof/roof.css"><link rel="stylesheet" href="/assets/gen1/frame.css"><script type="module" src="/assets/gen1/host.js"></script></head><body><main id="stage"></main><p class="ifm-say" role="status" aria-live="polite"></p></body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': pagePolicy(own, { scripts: [], styles: [] }).replace("frame-ancestors 'none'", "frame-ancestors 'self'").replace("connect-src 'self'", "connect-src 'self' wss://fitness.inflite.ai/api/fitness/ride-stream") } });

/* ---- the mail frame ---- */
// A message is somebody else's HTML. Mail has already made it safe; here it's also shown in a document of its own with
// no origin, no cookies, no scripts but this one, and no pictures from anywhere unless the person asked for them.
// The app: <iframe sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" src="/frame/mail">, waits for
// { t: 'ready' }, posts { t: 'mail', html } with '*' (it has no origin to name), and gets { t: 'height', px } as it settles.
// Something laid out wider than the screen is laid out again to fit it, with what was given a width in pixels made as wide as
// there's room for. Only what still won't fit is drawn smaller, and never so small it can't be read: past that it's scrolled.
// A letter with no page of its own (`dark` isn't undefined) is on ours, dark or light, without a colour chosen for the other.
const SHOW = `const m=document.getElementById('m'),r=document.documentElement,tell=(x)=>parent.postMessage(x,location.origin),size=()=>{const w=r.clientWidth;m.style.zoom='';m.className='';for(const x of m.querySelectorAll('.ifl-w'))x.classList.remove('ifl-w');
if(w&&m.scrollWidth>w+1){for(const x of [...m.querySelectorAll('table,td,th,img,[width],[style*=width]')].filter((x)=>x.offsetWidth>w))x.classList.add('ifl-w');m.className='ifl-f';let z=w/m.scrollWidth;if(z<.85){m.className='ifl-f ifl-b';z=w/m.scrollWidth}if(z<.99)m.style.zoom=Math.max(.7,z)}
tell({t:'height',px:Math.ceil(r.getBoundingClientRect().height)})},
faint=(c)=>{const n=(c.match(/[\\d.]+/g)||[]).map(Number);return n.length<3||.2126*n[0]+.7152*n[1]+.0722*n[2]<150};
addEventListener('message',(e)=>{if(e.source!==parent||e.origin!==location.origin||!e.data||e.data.t!=='mail')return;
const d=new DOMParser().parseFromString(String(e.data.html),'text/html');
for(const x of d.querySelectorAll('script,iframe,frame,object,embed,form,base,meta,link'))x.remove();
for(const a of d.querySelectorAll('a[href],area[href]')){a.target='_blank';a.rel='noopener noreferrer';if(!/^(https?|mailto|tel):/i.test(a.getAttribute('href').trim()))a.removeAttribute('href')}
for(const i of d.querySelectorAll('img:not([src])')){const t=i.alt.trim();if(!t){i.remove();continue}const x=document.createElement('span');x.className='ifl-p';x.textContent=t;i.replaceWith(x)}
const k=e.data.dark;r.dataset.on=k===undefined?'page':k?'dark':'light';if(k)for(const x of d.querySelectorAll('[style*=color],font[color]')){x.removeAttribute('color');if(x.style.color&&faint(x.style.color))x.style.removeProperty('color')}
if(k)for(const x of d.querySelectorAll('style'))x.textContent=x.textContent.replace(/([{;\\s])color\\s*:[^;}]*/gi,'$1');
m.replaceChildren(...d.querySelectorAll('head style'),...d.body.childNodes);
const q=m.querySelector('.gmail_quote,blockquote[type=cite]');if(q){const r=document.createRange();r.setStart(m,0);r.setEndBefore(q);if(r.toString().trim()){const f=document.createElement('details'),s=document.createElement('summary');s.textContent='Show what it answers';s.className='ifl-q';q.replaceWith(f);f.append(s,q)}}
size()});
let was=0;new ResizeObserver(()=>{const h=m.offsetHeight+innerWidth;if(h!==was){was=h;size()}}).observe(m);addEventListener('resize',size);addEventListener('load',size,true);tell({t:'ready'});`;
export async function mailFrame(images: boolean): Promise<Response> {
  const html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Message</title><style>:root{color-scheme:light}:root[data-on=dark]{color-scheme:dark}@media print{:root[data-on=dark]{color-scheme:light}}:root:not([data-on=page]) body{background:none}body{margin:0;color:CanvasText;background:Canvas;font:1rem/1.5 system-ui,sans-serif;overflow-wrap:anywhere}#m{display:flow-root}img{max-width:100%;height:auto}:where(#m>:first-child){margin-top:0}:where(#m>:last-child){margin-bottom:0}.ifl-q{cursor:pointer;padding:12px 0}.ifl-p{opacity:.65;font:.875rem/1.4 system-ui,sans-serif}.ifl-w{box-sizing:border-box!important;max-width:100%!important;min-width:0!important}table.ifl-w{width:100%!important;table-layout:auto!important}.ifl-f :is(td,th,col):not([width$="%"],[style*="%"]){width:auto!important;min-width:0!important}.ifl-f table{overflow-wrap:break-word}.ifl-f [nowrap]{white-space:normal!important}.ifl-b :is(table,td,th){overflow-wrap:anywhere!important}.ifl-b :is(td,th){white-space:normal!important}</style></head><body><div id="m"></div><script>${SHOW}</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'no-referrer',
    'content-security-policy': `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'sha256-${await b64std(SHOW)}'; style-src 'unsafe-inline'; img-src data:${images ? ' https:' : ''}; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'` } });
}
