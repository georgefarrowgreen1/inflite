// What every answer says about how a browser may use it.
import { b64std } from './hash.ts';

/** Where Gen 1's screens fetch from by themselves: route weather, maps and prices. Nothing else leaves this origin. */
const OUT = {
  connect: ['https://api.open-meteo.com', 'https://air-quality-api.open-meteo.com', 'https://geocoding-api.open-meteo.com', 'https://nominatim.openstreetmap.org', 'https://tiles.openfreemap.org', 'https://api.rainviewer.com', 'wss://streamer.finance.yahoo.com', 'wss://fitness.inflite.ai/api/fitness/ride-stream'],
  img: ['https://tilecache.rainviewer.com', 'https://tiles.openfreemap.org'],
};
export function pagePolicy(own: string, inline: { scripts: string[]; styles: string[] }) {
  const hashes = (l: string[]) => l.map((h) => ` 'sha256-${h}'`).join('');
  // (the stream's own address is written out: older Safari doesn't count it as 'self')
  return `default-src 'none'; script-src 'self'${hashes(inline.scripts)}; style-src 'self'${hashes(inline.styles)}; img-src 'self' data: blob: ${OUT.img.join(' ')}; font-src 'self'; connect-src 'self' ${own.replace(/^http/, 'ws')} ${OUT.connect.join(' ')}; media-src 'self' blob:; frame-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'${own.startsWith('https:') ? '; upgrade-insecure-requests' : ''}`;
}
/** A worker is held to its own file's policy, not the page's: so only Hive's engine and Chat's client (whose sums for a password are WebAssembly) may compile, and only Hive's downloader may fetch a model. */
export const workerPolicy = {
  module: "default-src 'none'; frame-ancestors 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:",
  engine: "default-src 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'",
  download: "default-src 'none'; frame-ancestors 'none'; script-src 'self'; worker-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co",
};
export const policyOf = (path: string) => /^\/(hive\/local\/engine|chats\/roof\/core)\.js$/.test(path) ? workerPolicy.engine : path === '/hive/local/download.js' ? workerPolicy.download : /\.m?js$/.test(path) ? workerPolicy.module : undefined;

const ONLY_DATA = "default-src 'none'; frame-ancestors 'none'";
const MAY = 'publickey-credentials-get=(self), publickey-credentials-create=(self), microphone=(self), geolocation=(self), camera=(self), accelerometer=(), bluetooth=(), browsing-topics=(), display-capture=(), gyroscope=(), hid=(), magnetometer=(), midi=(), payment=(), serial=(), usb=(), xr-spatial-tracking=()';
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

/* ---- the mail frame ---- */
// A message is somebody else's HTML. Mail has already made it safe; here it's also shown in a document of its own with
// no origin, no cookies, no scripts but this one, and no pictures from anywhere unless the person asked for them.
// The app: <iframe sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" src="/frame/mail">, waits for
// { t: 'ready' }, posts { t: 'mail', html } with '*' (it has no origin to name), and gets { t: 'height', px } as it settles.
const SHOW = `const m=document.getElementById('m'),tell=(x)=>parent.postMessage(x,location.origin),size=()=>tell({t:'height',px:Math.ceil(document.documentElement.getBoundingClientRect().height)});
addEventListener('message',(e)=>{if(e.source!==parent||e.origin!==location.origin||!e.data||e.data.t!=='mail')return;
const d=new DOMParser().parseFromString(String(e.data.html),'text/html');
for(const x of d.querySelectorAll('script,iframe,frame,object,embed,form,base,meta,link'))x.remove();
for(const a of d.querySelectorAll('a[href],area[href]')){a.target='_blank';a.rel='noopener noreferrer';if(!/^(https?|mailto|tel):/i.test(a.getAttribute('href').trim()))a.removeAttribute('href')}
m.replaceChildren(...d.querySelectorAll('head style'),...d.body.childNodes);size()});
new ResizeObserver(size).observe(m);tell({t:'ready'});`;
export async function mailFrame(images: boolean): Promise<Response> {
  const html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Message</title><style>:root{color-scheme:light}body{margin:0;color:CanvasText;background:Canvas;font:1rem/1.5 system-ui,sans-serif;overflow-wrap:anywhere}#m{display:flow-root}img{max-width:100%;height:auto}</style></head><body><div id="m"></div><script>${SHOW}</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'no-referrer',
    'content-security-policy': `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'sha256-${await b64std(SHOW)}'; style-src 'unsafe-inline'; img-src data:${images ? ' https:' : ''}; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'` } });
}
