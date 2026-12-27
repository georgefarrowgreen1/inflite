// A place given by its numbers, or by a link to a map: what someone pastes when it has no name. Read here, and never sent anywhere to find out.

export interface Given { lat: number; lon: number; label?: string }
const N = String.raw`([-−–]?\d{1,3}(?:\.\d+)?)`, PAIR = new RegExp(`^\\s*${N}\\s*(?:,|%2C)\\s*${N}\\s*$`, 'i');
const num = (s: string) => Number(s.replace(/[−–]/, '-')), sure = (lat: number, lon: number, label?: string): Given | null => Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat: +lat.toFixed(6), lon: +lon.toFixed(6), ...(label ? { label } : {}) } : null;
const pair = (s: string | null | undefined, label?: string) => { const m = PAIR.exec(s ?? ''); return m ? sure(num(m[1]!), num(m[2]!), label) : null; };
/** Typed: "51.45, -0.29", "51.45° N, 0.29° W" or 51°27′0″N 0°17′24″W. Two numbers with no decimals are the start of an address as often as not. */
function typed(s: string): Given | null {
  const t = s.replace(/^\s*geo:([^;?]+).*$/i, '$1').replace(/[°º]/g, '° ').trim(), turn = String.raw`(\d{1,3}(?:\.\d+)?)(?:\s*°)?(?:\s*(\d{1,2}(?:\.\d+)?)\s*['’′])?(?:\s*(\d{1,2}(?:\.\d+)?)\s*(?:["”″]|''))?\s*`, m = new RegExp(`^${turn}([NS])[\\s,]*${turn}([EW])$`, 'i').exec(t);
  if (m) { const one = (i: number) => (Number(m[i]) + Number(m[i + 1] ?? 0) / 60 + Number(m[i + 2] ?? 0) / 3600) * (/[SW]/i.test(m[i + 3]!) ? -1 : 1); return sure(one(1), one(5)); }
  const p = new RegExp(`^${N}\\s*°?(?:\\s*,\\s*|\\s+)${N}\\s*°?$`).exec(t.replace(/\s+/g, ' ')); return p && p[1]!.includes('.') && p[2]!.includes('.') ? sure(num(p[1]!), num(p[2]!)) : null;
}
const MAPS = /(^|\.)(google\.[a-z.]{2,6}|goo\.gl|maps\.apple(\.com)?|openstreetmap\.org)$/;
/** The place in it. 'nowhere': it's a link to a map that doesn't say where, as the short ones don't. Null: it's neither, so it's a name to look for. */
export function spotIn(text: string): Given | 'nowhere' | null {
  const link = /(?:https?:\/\/|\b(?:www\.|maps\.)?(?:google\.[a-z.]{2,6}\/maps|goo\.gl\/maps|maps\.apple(?:\.com)?\/|openstreetmap\.org\/))\S*/i.exec(text)?.[0]; if (!link) return typed(text);
  let u: URL; try { u = new URL(/^https?:/i.test(link) ? link : `https://${link}`); } catch { return null; }
  if (!MAPS.test(u.hostname) || /(^|\.)google\./.test(u.hostname) && !/^maps\./.test(u.hostname) && !u.pathname.startsWith('/maps')) return null;
  const q = u.searchParams, whole = u.pathname + u.search + u.hash, named = /\/place\/([^/@]+)/.exec(u.pathname)?.[1], said = q.get('q') ?? q.get('name'); let name = ''; try { name = named ? decodeURIComponent(named.replace(/\+/g, ' ')) : said ?? ''; } catch { /* a name that can't be read is no name */ }
  const label = name && !typed(name) && !pair(name) ? name.trim().slice(0, 100) : undefined;
  // (the pin itself first: the middle of the picture is only near it)
  const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(whole); if (pin) return sure(num(pin[1]!), num(pin[2]!), label);
  if (q.has('mlat')) return pair(`${q.get('mlat')},${q.get('mlon')}`, label) ?? 'nowhere';
  for (const k of ['coordinate', 'll', 'query', 'q', 'destination', 'daddr', 'center', 'sll']) { const p = pair(q.get(k), label); if (p) return p; }
  const seen = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(whole) ?? /#map=[\d.]+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/.exec(u.hash); return seen ? sure(num(seen[1]!), num(seen[2]!), label) : 'nowhere';
}
