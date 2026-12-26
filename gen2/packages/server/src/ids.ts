const A = '0123456789abcdefghjkmnpqrstvwxyz';
/** An id: a prefix saying what it is, then 100 random bits. */
export function newId(prefix: string) { const b = crypto.getRandomValues(new Uint8Array(20)); let s = ''; for (const x of b) s += A[x & 31]; return `${prefix}_${s}`; }
export const b64u = (b: ArrayBuffer | Uint8Array) => { let s = ''; for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); };
export const unb64u = (s: string): Uint8Array<ArrayBuffer> => { const b = atob(s.replaceAll('-', '+').replaceAll('_', '/')), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; };
export const secret = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
