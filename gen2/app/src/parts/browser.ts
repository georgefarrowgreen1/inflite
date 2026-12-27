// What this browser is called, and bytes as it wants them and as InFlite sends them. Small, so that what's loaded on opening can use it.
/** What this device is called in the list of what can get in. */
export function deviceName(ua = navigator.userAgent, touch = navigator.maxTouchPoints): string {
  const on = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux computer' : 'Browser';
  const by = /InFliteApp\//.test(ua) ? 'InFlite app' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''; return by ? `${on}, ${by}` : on;
}

export type Bytes = Uint8Array<ArrayBuffer>;
/** base64url, to bytes and back. */
export const un = (s: string): Bytes => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export const en = (b: ArrayBuffer | null | undefined) => { if (!b) return undefined; let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
