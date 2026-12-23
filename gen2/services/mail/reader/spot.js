// Bookings and trips spotted in mail. By rules alone: no AI of any kind, nothing sent anywhere to be read. An email that
// can't be read is left alone, never guessed at. In this order of trust:
//   1. the booking details a sender puts in its email in schema.org's form (the form Gmail and Outlook read): JSON-LD
//      (<script type="application/ld+json">) and microdata (itemscope / itemtype / itemprop), its Reservations
//      (https://developers.google.com/gmail/markup/reference: flights, trains, buses, hotels, cars, tables, events);
//   2. a calendar invite (a text/calendar part, or an .ics file): its VEVENTs;
//   3. nothing else.
// Each booking has a stable id made from what names it (its reference and leg, or the invite's UID), so a later email for
// the same one (a new time, a cancellation) is known for it. A repeating invite is one booking with its rule (repeat.js),
// and one of its dates moved or cancelled is that id and the date. What's found is kept by ../src/found.ts. Parcels are
// parcels.js's, and bills bills.js's.
import { tagEnds } from "./tags.js";
import { parseRule, dayKey } from "./repeat.js";
import { domainOf } from "./parcels.js";

const H = 3600e3, DAY = 864e5;
const KINDS = {
  FlightReservation: "flight", TrainReservation: "train", BusReservation: "bus", LodgingReservation: "hotel",
  RentalCarReservation: "car", FoodEstablishmentReservation: "restaurant", EventReservation: "event",
};
export const TRAVEL = new Set(["flight", "train", "bus"]);
// (a booking's, a parcel's or a bill's; one date of a repeating invite's is its series' and the date: <id>~<yyyymmdd>)
export const ID_RE = /^[A-Za-z0-9_~-]{1,64}$/;

// ---------------------------------------------------------------------------------------------------------------------
// Plain text, bounded
// ---------------------------------------------------------------------------------------------------------------------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rarr: "→", hellip: "…" };
export function entities(s) {
  return String(s).replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : "";
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
// (no markup, no control characters, one line)
export const plain = (s) => entities(String(s ?? "").replace(/<[^<>]*>/g, " ")).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, " ").replace(/\s+/g, " ").trim();
// (of a long one, its first 2000 characters: no more is ever shown)
export const cut = (s, n) => { s = plain(String(s ?? "").slice(0, Math.max(2000, n))); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const one = (v) => (Array.isArray(v) ? v.find((x) => x != null && x !== "") : v);
const obj = (v) => { v = one(v); return v && typeof v === "object" ? v : null; };
// (a value as words: a string or number, or a thing's name)
function str(v) {
  v = one(v);
  if (v && typeof v === "object") v = one(v.name) ?? one(v["@value"]) ?? "";
  if (v && typeof v === "object") v = one(v["@value"]) ?? "";
  return typeof v === "string" || typeof v === "number" ? plain(String(v).slice(0, 2000)) : "";
}
const typesOf = (o) => [].concat(o?.["@type"] ?? []).map((t) => String(t).replace(/^.*[/#:]/, ""));
const kindOf = (o) => KINDS[typesOf(o).find((t) => KINDS[t])] || null;
const num = (v) => { const n = Number(str(v)); return Number.isFinite(n) ? n : null; };
const geoOf = (place) => {
  const g = obj(place?.geo);
  const lat = num(g?.latitude), lon = num(g?.longitude);
  return lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat, lon } : null;
};

// ---------------------------------------------------------------------------------------------------------------------
// Times. A time with its offset is that moment; with none, the zone the booking gives (a calendar invite's TZID); with
// none of that either, the account's zone (schema.org gives an airport or a hotel no zone of its own, so the only zone
// a booking's bare "2026-11-07T07:40:00" can be read in without guessing at one is the account's). The wall
// time as the email wrote it is kept for the words (07:40 at the airport, as the ticket says).
// ---------------------------------------------------------------------------------------------------------------------
export function okZone(z) {
  if (typeof z !== "string" || !z || z.length > 64) return false;
  try { new Intl.DateTimeFormat("en-GB", { timeZone: z }); return true; } catch { return false; }
}
const partsFmt = new Map();
export function zoneParts(t, zone) {
  let f = partsFmt.get(zone);
  if (!f) partsFmt.set(zone, (f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })));
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, mo: p.month, d: p.day, hh: p.hour % 24, mi: p.minute, ss: p.second };
}
// (a wall time in a zone, as a moment)
export function zonedMs(y, mo, d, hh, mi, ss, zone) {
  const wall = Date.UTC(y, mo - 1, d, hh, mi, ss);
  let t = wall;
  for (let i = 0; i < 3; i++) {
    const p = zoneParts(t, zone);
    const off = Date.UTC(p.y, p.mo - 1, p.d, p.hh, p.mi, p.ss) - t;
    const next = wall - off;
    if (next === t) break;
    t = next;
  }
  return t;
}
const validDate = (y, mo, d) => { const x = new Date(Date.UTC(y, mo - 1, d)); return y >= 1990 && y <= 2200 && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d; };
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
// → { ms, wall: { y, mo, d, hh, mi } | null, dateOnly } | null
export function timeOf(v, zone) {
  const s = str(v);
  if (!s) return null;
  const m = ISO.exec(s);
  if (!m) return null;
  const [y, mo, d] = [m[1], m[2], m[3]].map(Number);
  if (!validDate(y, mo, d)) return null;
  const dateOnly = m[4] === undefined;
  const hh = Number(m[4] || 0), mi = Number(m[5] || 0), ss = Number(m[6] || 0);
  if (hh > 23 || mi > 59 || ss > 60) return null;
  const off = m[7];
  if (off && !dateOnly) {
    let mins = 0;
    if (!/^z$/i.test(off)) {
      const o = /^([+-])(\d{2}):?(\d{2})?$/.exec(off);
      mins = (o[1] === "-" ? -1 : 1) * (Number(o[2]) * 60 + Number(o[3] || 0));
      if (Math.abs(mins) > 14 * 60) return null;
    }
    const ms = Date.UTC(y, mo - 1, d, hh, mi, ss) - mins * 60e3;
    return { ms, wall: /^z$/i.test(off) ? null : { y, mo, d, hh, mi }, dateOnly: false };
  }
  // (no offset: the account's zone, as above)
  return { ms: zonedMs(y, mo, d, hh, mi, ss, zone), wall: { y, mo, d, hh, mi }, dateOnly };
}
const pad = (n) => String(n).padStart(2, "0");
const wallOf = (t, zone) => t.wall || zoneParts(t.ms, zone);
export const hm = (t, zone) => { if (!t || t.dateOnly) return ""; const w = wallOf(t, zone); return `${pad(w.hh)}:${pad(w.mi)}`; };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayOf = (t, zone) => { if (!t) return ""; const w = wallOf(t, zone); const x = new Date(Date.UTC(w.y, w.mo - 1, w.d)); return `${DAYS[x.getUTCDay()]} ${w.d} ${MONTHS[w.mo - 1]}`; };
const dayNo = (t, zone) => { const w = wallOf(t, zone); return Date.UTC(w.y, w.mo - 1, w.d) / DAY; };
const at = (t, zone) => [dayOf(t, zone), hm(t, zone)].filter(Boolean).join(" ");
// (a date with no time: the day's first moment, or for the end of a stay, its last)
const startOfDay = (t, zone) => (t.dateOnly ? zonedMs(t.wall.y, t.wall.mo, t.wall.d, 0, 0, 0, zone) : t.ms);
const endOfDay = (t, zone) => (t.dateOnly ? zonedMs(t.wall.y, t.wall.mo, t.wall.d + 1, 0, 0, 0, zone) - 1 : t.ms);

// ---------------------------------------------------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------------------------------------------------
// (the city an airport's code stands for, for the airports most flown to from the UK and the world's largest: a trip's
// name, "Lisbon", where the booking doesn't name the city itself. Any other is named from what the booking says)
const AIRPORTS = Object.fromEntries(
  ("LHR LGW STN LTN LCY SEN:London|MAN:Manchester|EDI:Edinburgh|GLA:Glasgow|BHX:Birmingham|BRS:Bristol|NCL:Newcastle|LPL:Liverpool|" +
    "BFS BHD:Belfast|ABZ:Aberdeen|EMA:East Midlands|LBA:Leeds|SOU:Southampton|EXT:Exeter|CWL:Cardiff|INV:Inverness|JER:Jersey|GCI:Guernsey|" +
    "DUB:Dublin|ORK:Cork|SNN:Shannon|LIS:Lisbon|OPO:Porto|FAO:Faro|FNC:Funchal|PDL:Ponta Delgada|MAD:Madrid|BCN:Barcelona|AGP:Málaga|PMI:Palma|" +
    "ALC:Alicante|IBZ:Ibiza|SVQ:Seville|VLC:Valencia|BIO:Bilbao|TFS TFN:Tenerife|LPA:Gran Canaria|ACE:Lanzarote|FUE:Fuerteventura|MAH:Menorca|" +
    "CDG ORY BVA:Paris|NCE:Nice|LYS:Lyon|MRS:Marseille|BOD:Bordeaux|TLS:Toulouse|NTE:Nantes|GVA:Geneva|ZRH:Zurich|BSL MLH:Basel|AMS:Amsterdam|" +
    "EIN:Eindhoven|RTM:Rotterdam|BRU CRL:Brussels|LUX:Luxembourg|FRA:Frankfurt|MUC:Munich|BER:Berlin|HAM:Hamburg|DUS:Düsseldorf|CGN:Cologne|" +
    "STR:Stuttgart|VIE:Vienna|SZG:Salzburg|INN:Innsbruck|PRG:Prague|BUD:Budapest|WAW WMI:Warsaw|KRK:Kraków|GDN:Gdańsk|CPH:Copenhagen|" +
    "ARN BMA:Stockholm|GOT:Gothenburg|OSL:Oslo|BGO:Bergen|HEL:Helsinki|KEF:Reykjavík|RIX:Riga|TLL:Tallinn|VNO:Vilnius|FCO CIA:Rome|" +
    "MXP LIN BGY:Milan|VCE TSF:Venice|NAP:Naples|FLR:Florence|PSA:Pisa|BLQ:Bologna|TRN:Turin|CTA:Catania|PMO:Palermo|CAG:Cagliari|OLB:Olbia|" +
    "BRI:Bari|ATH:Athens|SKG:Thessaloniki|HER:Heraklion|CHQ:Chania|RHO:Rhodes|CFU:Corfu|JTR:Santorini|JMK:Mykonos|ZTH:Zakynthos|IST SAW:Istanbul|" +
    "AYT:Antalya|DLM:Dalaman|BJV:Bodrum|DBV:Dubrovnik|SPU:Split|ZAG:Zagreb|LJU:Ljubljana|OTP:Bucharest|SOF:Sofia|BEG:Belgrade|TIA:Tirana|" +
    "MLA:Malta|LCA:Larnaca|PFO:Paphos|TLV:Tel Aviv|AMM:Amman|DXB DWC:Dubai|AUH:Abu Dhabi|DOH:Doha|BAH:Bahrain|MCT:Muscat|RUH:Riyadh|JED:Jeddah|" +
    "CAI:Cairo|HRG:Hurghada|SSH:Sharm el-Sheikh|CMN:Casablanca|RAK:Marrakech|TUN:Tunis|NBO:Nairobi|JNB:Johannesburg|CPT:Cape Town|" +
    "JFK EWR LGA:New York|BOS:Boston|IAD DCA BWI:Washington|PHL:Philadelphia|ORD MDW:Chicago|LAX:Los Angeles|SFO:San Francisco|SEA:Seattle|" +
    "MIA:Miami|FLL:Fort Lauderdale|MCO:Orlando|TPA:Tampa|ATL:Atlanta|DFW:Dallas|IAH:Houston|AUS:Austin|DEN:Denver|LAS:Las Vegas|PHX:Phoenix|" +
    "SAN:San Diego|MSP:Minneapolis|DTW:Detroit|MSY:New Orleans|BNA:Nashville|HNL:Honolulu|YYZ:Toronto|YVR:Vancouver|YUL:Montreal|YYC:Calgary|" +
    "MEX:Mexico City|CUN:Cancún|HAV:Havana|NAS:Nassau|MBJ:Montego Bay|BGI:Barbados|ANU:Antigua|GRU:São Paulo|GIG:Rio de Janeiro|" +
    "EZE:Buenos Aires|SCL:Santiago|LIM:Lima|BOG:Bogotá|HND NRT:Tokyo|KIX:Osaka|ICN:Seoul|PEK PKX:Beijing|PVG SHA:Shanghai|HKG:Hong Kong|" +
    "TPE:Taipei|SIN:Singapore|BKK DMK:Bangkok|HKT:Phuket|KUL:Kuala Lumpur|CGK:Jakarta|DPS:Bali|MNL:Manila|SGN:Ho Chi Minh City|HAN:Hanoi|" +
    "DEL:Delhi|BOM:Mumbai|BLR:Bangalore|MAA:Chennai|CMB:Colombo|MLE:Malé|SYD:Sydney|MEL:Melbourne|BNE:Brisbane|PER:Perth|AKL:Auckland|" +
    "MRU:Mauritius|SEZ:Seychelles")
    .split("|")
    .flatMap((x) => { const [codes, city] = x.split(":"); return codes.split(" ").map((c) => [c, city]); })
);
const placeWords = /\b(international|intl\.?|airport|aeroporto|aéroport|aeropuerto|flughafen|luchthaven|lufthavn|flygplats|terminal \w+)\b/gi;
function cityOf(place, code) {
  const a = obj(place?.address);
  return cut(str(a?.addressLocality) || AIRPORTS[code] || str(place?.name).replace(placeWords, " ") || code || "", 60);
}
const codeOf = (place) => { const c = str(place?.iataCode).toUpperCase(); return /^[A-Z]{3}$/.test(c) ? c : ""; };
const localityOf = (place) => cut(str(obj(place?.address)?.addressLocality), 60);

// ---------------------------------------------------------------------------------------------------------------------
// JSON-LD and microdata, as objects. Of an email's HTML, its first 256 KB (where any real one puts its details), and read
// by indexOf and by patterns that never read on to the end again for each tag left open
// ---------------------------------------------------------------------------------------------------------------------
export const MAX_HTML = 256 * 1024;
// (where a block's closing tag, </tag> with only space before its >, is at or after i in the page, lower-cased: [its
// start, just after it], or null)
function closing(low, tag, i) {
  const re = new RegExp(`</${tag}\\s*>`, "y");
  for (let j = low.indexOf(`</${tag}`, i); j !== -1; j = low.indexOf(`</${tag}`, j + 1)) { re.lastIndex = j; if (re.test(low)) return [j, re.lastIndex]; }
  return null;
}
// (the page with its comments out: one left open, and all after it, left as they are)
function dropComments(src) {
  let out = "", from = 0;
  for (let i; (i = src.indexOf("<!--", from)) !== -1; ) {
    const j = src.indexOf("-->", i + 4);
    if (j === -1) break;
    out += src.slice(from, i);
    from = j + 3;
  }
  return out + src.slice(from);
}
// (the page with its scripts', styles' and head's insides out, each put as by; one left open is left as it is, and with
// none closed after it, every later one of its kind too)
export function dropBlocks(html, by = "") {
  const src = String(html);
  if (!src.includes("</")) return src;
  const low = src.toLowerCase(), open = new Set(["script", "style", "head"]);
  let out = "", from = 0;
  for (const m of low.matchAll(/<(script|style|head)\b/g)) {
    if (m.index < from || !open.has(m[1])) continue;
    const c = closing(low, m[1], m.index + m[0].length);
    if (!c) { open.delete(m[1]); continue; }
    out += src.slice(from, m.index) + by;
    from = c[1];
  }
  return out + src.slice(from);
}
// (a block as senders write it, forgiven its HTML comment or CDATA wrapper, its escaped quotes and its trailing commas;
// one that still isn't JSON is left alone)
function looseJson(s) {
  s = String(s).trim().replace(/^<!--/, "").replace(/-->$/, "").replace(/^(\/\/\s*)?<!\[CDATA\[/, "").replace(/(\/\/\s*)?\]\]>$/, "").trim();
  if (!s || s.length > 500000) return undefined;
  for (const t of [s, entities(s)]) {
    for (const u of [t, t.replace(/,(\s*[}\]])/g, "$1")]) {
      try { return JSON.parse(u); } catch {}
    }
  }
  return undefined;
}
export function jsonLd(html) {
  const out = [], src = String(html || "").slice(0, MAX_HTML), low = src.toLowerCase();
  let from = 0;
  for (const m of low.matchAll(/<script\b([^<>]*)>/g)) {
    if (m.index < from || !/^application\/ld\+json(?![\w+.-])/.test((attrsOf(m[1]).type || "").trim())) continue;
    const c = closing(low, "script", m.index + m[0].length);
    if (!c) break;
    from = c[1];
    const v = looseJson(src.slice(m.index + m[0].length, c[0]));
    if (v !== undefined) out.push(v);
    if (out.length >= 20) break;
  }
  return out;
}

const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
function attrsOf(s) {
  const a = {};
  for (const m of s.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    const k = m[1].toLowerCase();
    if (!(k in a)) a[k] = entities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return a;
}
// (the page's elements as a tree, enough to read its microdata: forgiving of what's left open, never a script's or a
// style's insides)
function tree(html) {
  const root = { tag: "", attrs: {}, kids: [] }, stack = [root];
  let n = 0;
  const src = dropBlocks(dropComments(String(html).slice(0, MAX_HTML)));
  const end = tagEnds(src), opens = /<(\/?)([a-zA-Z][\w:-]*)/y;
  for (let at = 0; at < src.length; ) {
    const top = stack[stack.length - 1];
    if (src[at] !== "<") {
      const to = src.indexOf("<", at), stop = to < 0 ? src.length : to;
      if (++n > 40000) break;
      top.kids.push(src.slice(at, stop));
      at = stop;
      continue;
    }
    opens.lastIndex = at;
    const m = opens.exec(src), from = opens.lastIndex, to = m ? end(from) : -1;
    // (a "<" that starts no tag is left out, and what's after it is words)
    if (to < 0) { at++; continue; }
    if (++n > 40000) break;
    at = to + 1;
    const tag = m[2].toLowerCase(), raw = src.slice(from, to);
    if (m[1]) {
      const i = stack.findLastIndex((e) => e.tag === tag);
      if (i > 0) stack.length = i;
      continue;
    }
    const el = { tag, attrs: attrsOf(raw), kids: [] };
    top.kids.push(el);
    if (tag === "br") top.kids.push(" ");
    if (!VOID.has(tag) && !raw.trimEnd().endsWith("/")) {
      // The metadata walkers follow this tree recursively. Ignore excessively nested markup.
      if (stack.length >= 256) break;
      stack.push(el);
    }
  }
  return root;
}
// (the words in an element, its first 20,000 characters: a detail's are one line)
function textOf(n, room = { left: 20000 }) {
  if (room.left <= 0) return "";
  if (typeof n === "string") { n = n.slice(0, room.left); room.left -= n.length; return entities(n); }
  const s = n.kids.map((k) => textOf(k, room)).join("");
  return ["td", "th", "p", "div", "li", "tr"].includes(n.tag) ? ` ${s} ` : s;
}
function propValue(el) {
  const a = el.attrs;
  if (el.tag === "meta") return a.content ?? "";
  if (["a", "area", "link"].includes(el.tag)) return a.href ?? "";
  if (["img", "audio", "video", "source", "iframe", "embed"].includes(el.tag)) return a.src ?? "";
  if (el.tag === "object") return a.data ?? "";
  if (el.tag === "time" && a.datetime) return a.datetime;
  if (["data", "meter"].includes(el.tag) && a.value != null) return a.value;
  if ("content" in a) return a.content;
  return plain(textOf(el));
}
export function microdata(html) {
  html = String(html || "").slice(0, MAX_HTML);
  if (!html.includes(">") || !/\bitemscope\b/i.test(html)) return [];
  const items = [];
  const item = (el, depth) => {
    const o = { "@type": (el.attrs.itemtype || "").trim().split(/\s+/)[0] || "" };
    const props = (n) => {
      for (const k of n.kids) {
        if (typeof k === "string") continue;
        const scope = "itemscope" in k.attrs;
        if (k.attrs.itemprop) {
          const v = scope ? (depth < 10 ? item(k, depth + 1) : null) : propValue(k);
          if (v != null) for (const name of k.attrs.itemprop.trim().split(/\s+/, 20)) {
            // (20 names at most for one detail)
            if (!(name in o)) o[name] = v;
            else if (Array.isArray(o[name])) o[name].push(v);
            else o[name] = [o[name], v];
          }
        }
        if (!scope) props(k);
      }
    };
    props(el);
    return o;
  };
  const walk = (n) => {
    for (const k of n.kids) {
      if (typeof k === "string") continue;
      if ("itemscope" in k.attrs && !k.attrs.itemprop) { items.push(item(k, 0)); if (items.length >= 50) return; }
      else walk(k);
    }
  };
  walk(tree(html));
  return items;
}

// Every reservation in what was read, its references to other nodes (@id) followed
export function reservationsIn(roots) {
  const ids = new Map();
  const index = (v, d) => {
    if (d > 14 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => index(x, d + 1));
    if (typeof v["@id"] === "string" && Object.keys(v).length > 1 && !ids.has(v["@id"])) ids.set(v["@id"], v);
    for (const k in v) index(v[k], d + 1);
  };
  roots.forEach((r) => index(r, 0));
  // (a copy with each bare {"@id"} put in its node's place, cycles cut, ten levels and 20,000 parts at most from one
  // email: nodes that all name each other would otherwise be copied without end)
  let left = 20000;
  const resolve = (v, d, seen) => {
    if (--left < 0) return null;
    if (!v || typeof v !== "object") return v;
    if (d > 10) return null;
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => resolve(x, d + 1, seen));
    if (typeof v["@id"] === "string" && Object.keys(v).length === 1 && ids.has(v["@id"])) v = ids.get(v["@id"]);
    if (seen.has(v)) return null;
    const s2 = new Set(seen).add(v), o = {};
    for (const k in v) o[k] = resolve(v[k], d + 1, s2);
    return o;
  };
  const found = [], seen = new Set();
  const walk = (v, d) => {
    if (d > 14 || found.length >= 20 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, d + 1));
    if (typeof v["@id"] === "string" && Object.keys(v).length === 1 && ids.has(v["@id"])) v = ids.get(v["@id"]);
    if (seen.has(v)) return;
    seen.add(v);
    if (kindOf(v)) return void found.push(resolve(v, 0, new Set()));
    for (const k in v) walk(v[k], d + 1);
  };
  roots.forEach((r) => walk(r, 0));
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------
// A reservation, as the bookings it holds (one per leg)
// ---------------------------------------------------------------------------------------------------------------------
const cancelledIn = (v) => /cancel/i.test([].concat(v ?? []).map((x) => (x && typeof x === "object" ? x["@id"] || x.name || "" : String(x))).join(" "));
const refOf = (r) => cut(str(r.reservationNumber) || str(r.reservationId) || str(r.confirmationNumber), 24);
const people = (n) => (n > 0 && n < 100 ? `${n} ${n === 1 ? "person" : "people"}` : "");
const words = (...xs) => xs.filter(Boolean).join(" · ");

export function bookingsOf(r, { zone, sender = "" }) {
  const kind = kindOf(r);
  const ref = refOf(r);
  const status = cancelledIn(r.reservationStatus) ? "cancelled" : "confirmed";
  const fors = [].concat(r.reservationFor ?? []).filter((x) => x && typeof x === "object").slice(0, 12);
  if (!fors.length) fors.push({});
  const out = [];
  const keyed = (parts, t) => [kind, ref || `${sender}|${t ? dayOf(t, zone) : ""}`, ...parts].map((x) => String(x || "").toLowerCase()).join("|");
  for (const f of fors) {
    let b = null;
    if (TRAVEL.has(kind)) {
      const depKey = kind === "flight" ? "departureAirport" : kind === "train" ? "departureStation" : "departureBusStop";
      const arrKey = depKey.replace("departure", "arrival");
      const dep = obj(f[depKey]) || obj(f.departureStation) || obj(f.departureBusStop), arr = obj(f[arrKey]) || obj(f.arrivalStation) || obj(f.arrivalBusStop);
      const t0 = timeOf(f.departureTime ?? r.departureTime, zone), t1 = timeOf(f.arrivalTime ?? r.arrivalTime, zone);
      const fromCode = codeOf(dep), toCode = codeOf(arr);
      const fromName = cut(str(dep?.name), 60), toName = cut(str(arr?.name), 60);
      const fromCity = kind === "flight" ? cityOf(dep, fromCode) : localityOf(dep) || fromName;
      const city = kind === "flight" ? cityOf(arr, toCode) : localityOf(arr) || toName;
      let no, what;
      if (kind === "flight") {
        const air = obj(f.airline), n = str(f.flightNumber).replace(/\s+/g, "").toUpperCase(), ac = str(air?.iataCode).toUpperCase();
        no = cut(/^[A-Z0-9]{2}\d/.test(n) && (!ac || n.startsWith(ac)) ? n : `${ac}${n}`, 12);
        what = "Flight";
      } else {
        const co = str(f[kind === "train" ? "trainCompany" : "busCompany"]) || str(f.provider) || str(r.provider);
        no = cut([co, str(f[kind === "train" ? "trainNumber" : "busNumber"]) || str(f[kind === "train" ? "trainName" : "busName"])].filter(Boolean).join(" "), 40);
        what = kind === "train" ? "Train" : "Coach";
      }
      const fromL = kind === "flight" ? fromCode || fromName : fromName, toL = kind === "flight" ? toCode || toName : toName;
      const term = (x) => (x ? ` T${String(x).replace(/^terminal\s*/i, "")}` : "");
      const fromWhere = cut(`${fromL}${kind === "flight" ? term(str(f.departureTerminal)) : ""}`, 40), toWhere = cut(toL, 40);
      const plat = kind === "train" && str(f.departurePlatform) ? `Platform ${str(f.departurePlatform)}` : "";
      b = {
        key: keyed([no, fromCode || fromName, toCode || toName], ref ? null : t0),
        title: city || toL ? `${what} to ${city || toL}` : no ? `${what} ${no}` : what,
        sub: words(no, `${fromWhere} ${hm(t0, zone)} → ${toWhere} ${hm(t1, zone)}`.replace(/\s+/g, " ").trim(), plat),
        facts: [["From", words(fromWhere, hm(t0, zone)).replace(" · ", " ")], ["To", words(toWhere, hm(t1, zone)).replace(" · ", " ")]],
        t0, t1,
        place: fromName || fromCode ? { name: fromName || fromCode, ...geoOf(dep) } : null,
        from: cut(fromCode || fromName, 60), to: cut(toCode || toName, 60), fromCity, city,
        dest: geoOf(arr),
      };
    } else if (kind === "hotel") {
      const t0 = timeOf(r.checkinDate ?? r.checkinTime, zone), t1 = timeOf(r.checkoutDate ?? r.checkoutTime, zone);
      const name = cut(str(f.name), 60);
      const nights = t0 && t1 ? Math.round(dayNo(t1, zone) - dayNo(t0, zone)) : 0;
      b = {
        key: keyed([name], ref ? null : t0),
        title: name || "Hotel",
        sub: words(t0 && (t0.dateOnly ? `Check-in ${dayOf(t0, zone)}` : `Check-in from ${hm(t0, zone)}`), nights > 0 && nights < 400 ? `${nights} night${nights === 1 ? "" : "s"}` : ""),
        facts: [["Check-in", at(t0, zone)], ["Check-out", at(t1, zone)]],
        t0, t1, allDay: true,
        place: name ? { name, ...geoOf(f) } : null,
        city: localityOf(f),
      };
    } else if (kind === "car") {
      const t0 = timeOf(r.pickupTime, zone), t1 = timeOf(r.dropoffTime, zone);
      const pick = obj(r.pickupLocation), co = str(r.provider) || str(obj(f)?.rentalCompany) || str(obj(f)?.brand);
      const pickName = cut(str(pick?.name), 60);
      b = {
        key: keyed([pickName], ref ? null : t0),
        title: co ? cut(`Car from ${co}`, 80) : "Hire car",
        sub: words(t0 && `Pick up ${hm(t0, zone)}${pickName ? ` at ${pickName}` : ""}`, t1 && `back ${at(t1, zone)}`),
        facts: [["Pick up", at(t0, zone)], ["Return", at(t1, zone)]],
        t0, t1,
        place: pickName ? { name: pickName, ...geoOf(pick) } : null,
        city: localityOf(pick),
      };
    } else if (kind === "restaurant") {
      const t0 = timeOf(r.startTime ?? f.startDate ?? r.startDate, zone), t1 = timeOf(r.endTime, zone);
      const name = cut(str(f.name), 60), n = num(r.partySize);
      b = {
        key: keyed([name], ref ? null : t0),
        title: name ? cut(`Table at ${name}`, 80) : "Table booked",
        sub: words(people(n), localityOf(f)),
        facts: [["When", at(t0, zone)], ["Table for", n > 0 && n < 100 ? String(n) : ""]],
        t0, t1,
        place: name ? { name, ...geoOf(f) } : null,
        city: localityOf(f),
      };
    } else if (kind === "event") {
      const t0 = timeOf(f.startDate ?? r.startDate ?? r.startTime, zone), t1 = timeOf(f.endDate ?? r.endDate, zone);
      const loc = obj(f.location), name = cut(str(f.name), 80), venue = cut(str(loc?.name), 60);
      const tickets = Array.isArray(r.reservedTicket) ? r.reservedTicket.length : num(r.numSeats);
      b = {
        key: keyed([name], ref ? null : t0),
        title: name || "Event",
        sub: words(venue, tickets > 1 && tickets < 100 ? `${tickets} tickets` : ""),
        facts: [["When", at(t0, zone)], ["Where", venue || localityOf(loc)]],
        t0, t1,
        place: venue ? { name: venue, ...geoOf(loc) } : null,
        city: localityOf(loc),
      };
    }
    if (!b) continue;
    const start = b.t0 ? (b.allDay ? startOfDay(b.t0, zone) : b.t0.ms) : null;
    const end = b.t1 ? (b.allDay ? endOfDay(b.t1, zone) : b.t1.ms) : null;
    out.push({
      key: b.key, kind, title: cut(b.title, 80), sub: cut(b.sub, 120), facts: b.facts.filter(([, v]) => v).map(([k, v]) => [k, cut(v, 40)]),
      start, end: end != null && start != null && end >= start ? end : null, tz: null,
      place: b.place?.name ? { name: cut(b.place.name, 60), ...(b.place.lat != null && { lat: b.place.lat, lon: b.place.lon }) } : null,
      ref, from: b.from || null, to: b.to || null, fromCity: b.fromCity || null, city: b.city || null, dest: b.dest || null,
      status, source: "schema",
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Calendar invites (RFC 5545): lines unfolded, VEVENTs read, their times by Z, by TZID, or (floating, or a TZID that
// isn't a zone this can name) the account's zone
// ---------------------------------------------------------------------------------------------------------------------
const WINDOWS = {
  "GMT Standard Time": "Europe/London", "Greenwich Standard Time": "Atlantic/Reykjavik", "W. Europe Standard Time": "Europe/Berlin",
  "Romance Standard Time": "Europe/Paris", "Central Europe Standard Time": "Europe/Budapest", "Central European Standard Time": "Europe/Warsaw",
  "GTB Standard Time": "Europe/Athens", "E. Europe Standard Time": "Europe/Chisinau", "FLE Standard Time": "Europe/Kiev",
  "Eastern Standard Time": "America/New_York", "Central Standard Time": "America/Chicago", "Mountain Standard Time": "America/Denver",
  "Pacific Standard Time": "America/Los_Angeles", "Tokyo Standard Time": "Asia/Tokyo", "AUS Eastern Standard Time": "Australia/Sydney",
  "India Standard Time": "Asia/Kolkata", "Singapore Standard Time": "Asia/Singapore", "Arabian Standard Time": "Asia/Dubai",
  UTC: "UTC", "Coordinated Universal Time": "UTC",
};
export function zoneOfTzid(tzid) {
  const z = String(tzid || "").replace(/^"|"$/g, "").replace(/^\/+/, "").trim();
  // (no zone's name is longer)
  if (!z || z.length > 200) return null;
  if (WINDOWS[z]) return WINDOWS[z];
  // (as some calendars write it: /mozilla.org/20070129_1/Europe/London)
  const tail = /([A-Za-z]+\/[A-Za-z_+-]+(?:\/[A-Za-z_+-]+)?)$/.exec(z)?.[1];
  for (const c of [z, tail]) if (c && /\//.test(c) && okZone(c)) return c;
  return null;
}
export function icsEvents(text) {
  const lines = String(text || "").slice(0, 300000).replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const stack = [], events = [];
  let method = "", ev = null;
  for (const line of lines) {
    const m = /^([A-Za-z0-9-]+)((?:;(?:[^:";]|"[^"]*")*)*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase(), value = m[3];
    if (name === "BEGIN") {
      stack.push(value.trim().toUpperCase());
      if (stack[stack.length - 1] === "VEVENT") ev = {};
      continue;
    }
    if (name === "END") {
      const was = stack.pop();
      if (was === "VEVENT" && ev) { events.push(ev); ev = null; if (events.length >= 20) break; }
      continue;
    }
    const top = stack[stack.length - 1];
    if (top === "VCALENDAR" && name === "METHOD") method = value.trim().toUpperCase();
    if (top !== "VEVENT" || !ev) continue;
    const params = {};
    for (const p of m[2].matchAll(/;([A-Za-z0-9-]+)=("[^"]*"|[^;]*)/g)) params[p[1].toUpperCase()] = p[2].replace(/^"|"$/g, "");
    // (the dates a repeating one skips or adds may come on more than one line, each with more than one date)
    if (name === "EXDATE" || name === "RDATE") { (ev[`${name}*`] ||= []).length < 200 && ev[`${name}*`].push({ value, params }); continue; }
    if (name in ev) continue;
    ev[name] = { value, params };
  }
  return { method, events };
}
const unescapeIcs = (s) => String(s || "").replace(/\\([\\;,nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));
function icsTime(p, zone) {
  if (!p) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(p.value.trim());
  if (!m) return null;
  const [y, mo, d] = [m[1], m[2], m[3]].map(Number);
  if (!validDate(y, mo, d)) return null;
  const dateOnly = m[4] === undefined || p.params.VALUE === "DATE";
  const hh = Number(m[4] || 0), mi = Number(m[5] || 0), ss = Number(m[6] || 0);
  if (hh > 23 || mi > 59 || ss > 60) return null;
  if (m[7] && !dateOnly) return { ms: Date.UTC(y, mo - 1, d, hh, mi, ss), wall: null, dateOnly: false, tz: null };
  // (TZID, where it names a zone; else, or floating, the account's)
  const tz = p.params.TZID ? zoneOfTzid(p.params.TZID) : null;
  return { ms: zonedMs(y, mo, d, hh, mi, ss, tz || zone), wall: { y, mo, d, hh, mi }, dateOnly, tz };
}
export function icsBookings(text, { method: partMethod = "", zone, sender = "" }) {
  const { method: calMethod, events } = icsEvents(text);
  const method = (partMethod || calMethod || "").toUpperCase();
  // (an answer to an invite, or a calendar asking for one: not an invite)
  if (["REPLY", "COUNTER", "REFRESH", "DECLINECOUNTER"].includes(method)) return [];
  const out = [];
  for (const ev of events) {
    const v = (k) => (ev[k] ? plain(unescapeIcs(ev[k].value.slice(0, 2000))) : "");
    const t0 = icsTime(ev.DTSTART, zone);
    let t1 = icsTime(ev.DTEND, zone);
    const uid = v("UID"), title = cut(v("SUMMARY"), 80), loc = cut(unescapeIcs(ev.LOCATION?.value || "").split("\n")[0], 60);
    if (!t0 && !uid) continue;
    const tz = t0?.tz || null, z = tz || zone;
    // (an all-day event's end is the day after its last)
    let end = t1 ? (t1.dateOnly ? t1.ms - 1 : t1.ms) : null;
    if (t0?.dateOnly && !t1) end = zonedMs(t0.wall.y, t0.wall.mo, t0.wall.d + 1, 0, 0, 0, z) - 1;
    const start = t0 ? t0.ms : null;
    if (end != null && start != null && end < start) end = null;
    const g = /^\s*(-?\d+(?:\.\d+)?)\s*[;,]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(ev.GEO?.value || "");
    const lat = g ? Number(g[1]) : null, lon = g ? Number(g[2]) : null;
    const days = t0?.dateOnly && end ? Math.round((end + 1 - start) / DAY) : 0;
    const when = t0 ? (t0.dateOnly ? (days > 1 ? `${days} days` : "All day") : `${hm(t0, z)}${t1 && !t1.dateOnly ? `–${hm({ ...t1, wall: t1.wall && t1.tz === tz ? t1.wall : null }, z)}` : ""}`) : "";
    // (one date of a repeating one, moved or cancelled by a later email: kept beside the series, by the date it was)
    const rid = uid && ev["RECURRENCE-ID"] ? icsTime(ev["RECURRENCE-ID"], zone) : null;
    // (a repeating one: its rule, the dates it skips and adds, and the wall clock it's worked out on)
    let rule = null;
    if (t0 && !rid) {
      const r = ev.RRULE ? parseRule(ev.RRULE.value) : null;
      // (200 of each are kept, so no more are read)
      const dates = (k) => (ev[`${k}*`] || []).flatMap((p) => p.value.split(",", 200).map((x) => ({ value: x.trim(), params: p.params }))).slice(0, 200);
      const rd = dates("RDATE").map((p) => icsTime(p, zone)).filter(Boolean).map((t) => (t.dateOnly ? zonedMs(t.wall.y, t.wall.mo, t.wall.d, t0.wall?.hh || 0, t0.wall?.mi || 0, 0, z) : t.ms));
      const ex = dates("EXDATE").map((p) => { const t = icsTime(p, zone); return !t ? null : t.dateOnly ? `${t.wall.y}${pad(t.wall.mo)}${pad(t.wall.d)}` : t.ms; }).filter((x) => x != null);
      if (r || rd.length) {
        const wall = t0.wall || (({ y, mo, d, hh, mi, ss }) => ({ y, mo, d, hh, mi, ss }))(zoneParts(t0.ms, "UTC"));
        rule = { r, w: { ...wall, ss: 0 }, z: t0.wall ? z : "UTC", ad: !!t0.dateOnly, dur: end != null && start != null ? end - start : null, ex: ex.slice(0, 200), rd: rd.slice(0, 200) };
      }
    }
    out.push({
      key: ["ics", uid ? `${uid}|${rid ? "" : v("RECURRENCE-ID") || ev["RECURRENCE-ID"]?.value || ""}` : `${sender}|${title}|${t0?.ms}`].join("|").toLowerCase(),
      ...(rule && { rule }),
      ...(rid && { override: { rid: rid.ms, day: rid.wall ? `${rid.wall.y}${pad(rid.wall.mo)}${pad(rid.wall.d)}` : null } }),
      kind: "booking", title: title || loc || "Calendar invite", sub: cut(words(when, loc), 120),
      facts: [["When", t0 ? at(t0, z) : ""], ["Where", loc]].filter(([, x]) => x).map(([k, x]) => [k, cut(x, 40)]),
      start, end, tz,
      place: loc ? { name: loc, ...(g && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && { lat, lon }) } : null,
      ref: "", from: null, to: null, fromCity: null, city: null, dest: null,
      status: method === "CANCEL" || /^cancel/i.test(v("STATUS")) ? "cancelled" : "confirmed", source: "ics",
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// An email, read: { html, attachments: [{ mimeType|type, filename, content, method }] } → its bookings, each with its id
// ---------------------------------------------------------------------------------------------------------------------
const isCalendar = (a) => /^(text\/calendar|application\/ics)\b/i.test(a?.mimeType || a?.type || "") || /\.ics$/i.test(a?.filename || "");
const dec = new TextDecoder();
const asText = (c) => (typeof c === "string" ? c : c ? dec.decode(c instanceof ArrayBuffer ? new Uint8Array(c) : c) : "");
export async function spotEmail({ html = "", attachments = [], sender = "", zone = "Europe/London" }) {
  zone = okZone(zone) ? zone : "Europe/London";
  sender = String(sender || "").toLowerCase();
  let list = [];
  if (/application\/ld\+json|itemscope/i.test(html)) {
    const roots = [...jsonLd(html), ...microdata(html)];
    for (const r of reservationsIn(roots)) list.push(...bookingsOf(r, { zone, sender }));
  }
  // (the booking details first: an invite beside them is the same booking again)
  if (!list.length)
    for (const a of attachments.filter(isCalendar).slice(0, 3)) {
      const text = asText(a.content);
      if (text.length < 300000 && /BEGIN:VEVENT/i.test(text)) list.push(...icsBookings(text, { method: a.method, zone, sender }));
    }
  // (20 at most from one email: no real one holds more)
  const seen = new Set(), out = [];
  for (const b of list) {
    if (out.length >= 20) break;
    let id = `${b.kind}-${await hashOf(b.key)}`;
    // (one date of a repeating one: the series' id, and the date it was)
    if (b.override) id = `${id}~${b.override.day || dayKey(Math.floor(b.override.rid / DAY))}`;
    // (the same leg twice, once for each passenger, say: once)
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ...b, id });
  }
  return out;
}
export async function hashOf(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return btoa(String.fromCharCode(...d.slice(0, 15))).replace(/\+/g, "-").replace(/\//g, "_");
}

// ---------------------------------------------------------------------------------------------------------------------
// Trips: a run of bookings away, anchored by an outbound leg (a flight, train or coach) or a hotel stay, to the way back
// or the hotel's checkout; what falls between joins it, where it's known to be in the same place (or isn't known)
// ---------------------------------------------------------------------------------------------------------------------
const fold = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const sameCity = (a, b) => !!a && !!b && fold(a) === fold(b);
// (a leg's side (from or to) at a stop: its code or name, or its city)
const meets = (r, side, stop) => !!stop && ((!!r[`${side}_place`] && fold(r[`${side}_place`]) === fold(stop.code)) || sameCity(side === "from" ? r.from_city : r.city, stop.city));
const stopTo = (r) => ({ code: r.to_place, city: r.city });
const stopFrom = (r) => ({ code: r.from_place, city: r.from_city });
const endOf = (r) => r.end_at ?? r.start_at;
export function tripsOf(rows) {
  const list = rows.filter((r) => r.status !== "cancelled" && !r.hidden && Number.isFinite(r.start_at)).sort((a, b) => a.start_at - b.start_at || (a.id < b.id ? -1 : 1));
  const used = new Set(), trips = [];
  const take = (r, items) => (used.add(r.id), items.push(r));
  const free = (r) => !used.has(r.id);
  for (const a of list) {
    if (!free(a) || !(TRAVEL.has(a.kind) || a.kind === "hotel")) continue;
    const items = [];
    take(a, items);
    const start = a.start_at;
    let end = endOf(a), dest, there;
    const geo = (r, lat, lon) => (Number.isFinite(r[lat]) && Number.isFinite(r[lon]) ? { lat: r[lat], lon: r[lon] } : {});
    if (TRAVEL.has(a.kind)) {
      const home = stopFrom(a);
      there = stopTo(a);
      dest = { name: a.city || a.to_place, ...geo(a, "dest_lat", "dest_lon") };
      // (on from where it lands, within a day: a connection, and the trip's where that one lands)
      for (let c; (c = list.find((b) => free(b) && TRAVEL.has(b.kind) && b.start_at >= end - H && b.start_at <= end + 24 * H && meets(b, "from", there) && !meets(b, "to", home))); ) {
        take(c, items);
        end = endOf(c);
        there = stopTo(c);
        dest = { name: c.city || c.to_place, ...geo(c, "dest_lat", "dest_lon") };
      }
      // (the way back: the first leg from there, or home, within 30 days)
      const back = list.find((b) => free(b) && TRAVEL.has(b.kind) && b.start_at > end && b.start_at <= start + 30 * DAY && (meets(b, "from", there) || meets(b, "to", home)));
      const until = back ? back.start_at : end + 2 * DAY;
      for (const s of list)
        if (free(s) && s.kind === "hotel" && s.start_at >= start - 12 * H && s.start_at <= until && (!s.city || !dest.name || sameCity(s.city, dest.name))) {
          take(s, items);
          if (!back) end = Math.max(end, endOf(s));
          if (Number.isFinite(s.lat)) dest = { ...dest, lat: s.lat, lon: s.lon };
        }
      if (back) {
        take(back, items);
        end = endOf(back);
        // (and its connections on, home)
        for (let at2 = stopTo(back), c; !meets(back, "to", home) && (c = list.find((b) => free(b) && TRAVEL.has(b.kind) && b.start_at >= end - H && b.start_at <= end + 24 * H && meets(b, "from", at2))); ) {
          take(c, items);
          end = endOf(c);
          if (meets(c, "to", home)) break;
          at2 = stopTo(c);
        }
      }
    } else {
      dest = { name: a.city || a.place, ...geo(a, "lat", "lon") };
      // (another stay there, following on)
      for (let s; (s = list.find((b) => free(b) && b.kind === "hotel" && b.start_at >= end - DAY && b.start_at <= end + DAY && (!b.city || !a.city || sameCity(b.city, a.city)))); ) {
        take(s, items);
        end = Math.max(end, endOf(s));
      }
    }
    // (what's between, there or somewhere not known)
    for (const r of list)
      if (free(r) && r.start_at >= start && r.start_at <= end && (TRAVEL.has(r.kind) ? r.start_at > start && endOf(r) <= end : !r.city || !dest.name || sameCity(r.city, dest.name))) take(r, items);
    const name = cut(dest.name || "Trip", 60);
    trips.push({
      id: `trip-${a.id}`.slice(0, 64), name, start, end,
      destination: { name, ...(Number.isFinite(dest.lat) && Number.isFinite(dest.lon) && { lat: dest.lat, lon: dest.lon }) },
      items: items.sort((x, y) => x.start_at - y.start_at).map((r) => r.id),
    });
  }
  return trips.sort((x, y) => x.start - y.start);
}

// (DMARC passed for the domain of the address it's from, by the receiving end's own check: the topmost
// Authentication-Results, which it adds above any the sender wrote itself; one that names another domain doesn't count.
// Parcels and bills are read from nothing less: a parcel or a bill is what scams look like)
export function dmarcPass(headers, from) {
  const ar = (headers || []).filter((h) => h.key === "authentication-results").map((h) => String(h.value || ""));
  if (!ar.length || ar.some((v) => /\bdmarc\s*=\s*fail\b/i.test(v))) return false;
  const m = /\bdmarc\s*=\s*pass\b([^;]*)/i.exec(ar[0]);
  if (!m) return false;
  const named = /\bheader\.from\s*=\s*([^\s;()]+)/i.exec(m[1])?.[1]?.toLowerCase();
  const d = domainOf(from);
  return !!d && (!named || d === named || d.endsWith(`.${named}`));
}
