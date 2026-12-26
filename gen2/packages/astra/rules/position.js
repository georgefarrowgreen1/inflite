// Where a rider may say they are, what else of them may be shown, and what each road's called. Live checks everything that comes from a ride with these
// before anyone else sees it, so it's all by number: the roads themselves are a whole world to make.
import { validRegroup } from './courses.js';
import { visibleStyle } from './identity.js';
import { raceCalls } from './race-rules.js';

/** Something a ride said that can't be so. Its words can be shown. */
export class NotSo extends Error {}
const no = (words) => { throw new NotSo(words); };

// The island is road 32, and the fourth way out of a junction is the turn to it. An app that hasn't got it can't draw either.
export const VOLCANO = 32, IMPORTED = 24, WIDE = 3.45, LATE = 750;
export const supportsVolcano = (b) => b?.paths === 4 && b.volcano === true;
export const usesVolcano = (edge, dir, pick) => edge === VOLCANO || pick === 3 && (edge + dir) % 8 === 0;
/** Whether an app that says this of itself has the road someone's on, and the way they're about to take. */
export const hasRoad = (b, { edge, dir, pick }) => supportsVolcano(b) || (b?.paths === 4 ? !usesVolcano(edge, dir, pick) : edge <= IMPORTED && pick < 3);

/** Only ever a place on Astra's own roads, or along the one road being ridden (`course`), which is road 24 to everyone on it. */
export function validPosition({ edge, s, dir, speed, pick }, course, volcano = false) {
  return Number.isInteger(edge) && (course ? edge === IMPORTED : edge >= 0 && edge !== IMPORTED && edge <= VOLCANO) && Number.isFinite(s) && s >= 0 && s <= (course ? 550000 : 61000)
    && Number.isFinite(speed) && speed >= 0 && speed <= 35 && [-1, 1].includes(dir) && [0, 1, 2, 3].includes(pick) && !(pick === 3 && course) && (volcano || !usesVolcano(edge, dir, pick));
}
const late = (ms) => Number.isInteger(ms) && ms >= 0 && ms <= LATE, across = (lane) => Number.isFinite(lane) && Math.abs(lane) <= WIDE;

/** A pose, once it's been parsed: null when any of it is wrong, or it isn't newer than `after`. Nothing it doesn't know is passed on. */
export function readPose(p, after, course, volcano) {
  if (!p || typeof p !== 'object') return null;
  const { seq, edge, s, dir, speed, pick, lane, standing, coasting, sampleMs } = p;
  if (!Number.isSafeInteger(seq) || seq <= after || !validPosition(p, course, volcano) || !across(lane) || typeof standing !== 'boolean' || coasting !== undefined && typeof coasting !== 'boolean' || !late(sampleMs)) return null;
  return { seq, pose: { edge, s, dir, speed, pick, lane, standing, ...coasting === undefined ? {} : { coasting }, sampleMs } };
}

const KIT = [10, 6, 8, 7, 10, 6, 3, 3], LIGHT = ['day', 'gold', 'dusk', 'night', 'dawn', 'cycle'], WEATHER = ['live', 'rain', 'snow', 'clear'], SIGNS = ['wave', 'wait', 'nice', 'regroup', 'left', 'right', 'hazard', 'slow'];
const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;
/** Which road it is that's being ridden: '' for the open ones, or a code. */
export function readCourse(b) { if (b.course === null || b.course === undefined || b.course === '') return ''; return typeof b.course === 'string' && /^[0-9a-f]{32}$/.test(b.course) ? b.course : no('That isn’t a road InFlite knows.'); }
/** What a ride says of its rider, as others may see it. How hard they're working, and how far they've been in a race, are never in it. */
export function readRider(b, course, racing = false) {
  const { edge, s, dir, speed, pick } = b, volcano = supportsVolcano(b), out = { edge, s, dir, speed, pick }; if (!validPosition(b, course, volcano)) no('That isn’t a place on Astra’s roads.');
  if (b.kit != null) { if (!Array.isArray(b.kit) || b.kit.length !== KIT.length || !KIT.every((n, i) => whole(b.kit[i], n - 1))) no('That kit isn’t one of Astra’s.'); out.outfit = [...b.kit]; }
  if (b.broadcast != null) { const { metres, seconds } = b.broadcast; if (!whole(metres, 3200000) || !whole(seconds, 86401)) no('That ride can’t be shown to others.'); out.broadcast = { metres, seconds }; }
  if (b.scene != null) { const { light, weather } = b.scene; if (!out.broadcast || !LIGHT.includes(light) || !WEATHER.includes(weather)) no('That light or weather isn’t one of Astra’s.'); out.scene = { light, weather }; }
  if (b.lane != null) { if (!across(b.lane)) no('That’s off the road.'); out.lane = b.lane; }
  if (b.standing != null) { if (typeof b.standing !== 'boolean') no('That isn’t a way to sit on a bike.'); out.standing = b.standing; }
  if (b.style != null) out.style = visibleStyle(b.style);
  // (only ever one of the places everyone has: never a label, a position or a road of their own)
  if (b.meet != null) { if (racing || b.meet === VOLCANO && !volcano || !validRegroup(b.meet, course, dir)) no('Choose a café or a summit to meet at.'); out.meet = b.meet; }
  if (b.sampleMs != null) { if (!late(b.sampleMs)) no('That position is too old.'); out.sampleMs = b.sampleMs; }
  // (one that isn't known is a newer app's, and is only left out)
  if (typeof b.gesture === 'string' && (SIGNS.includes(b.gesture) || racing && Object.hasOwn(raceCalls, b.gesture))) out.gesture = b.gesture;
  return out;
}

const PLACES = ['Alba Marina', 'North quay', 'Heron bay', 'Cypress point', 'Glass beach', 'Bell tower', 'Silver cove', 'Old harbour', 'Orchard hills', 'Passo del Cervo', 'Monte Lungo', 'Colle dei Pini', 'Alta Serra', 'Meadow ridge', 'Forca Bianca', 'Falcon crest',
  'Opal Bay', 'Col du Soleil', 'Ben Torran', 'Crown of Skye', 'Copper Mesa', 'Sapphire Bay', 'Cima Stellare', 'Passo Aurora', '', 'Lago di Vela', 'Koppenberg lanes', 'Whispering Pines', 'Corniche d’Azur', 'Cley to Blakeney', 'Col des Neiges', 'Valle dei Salti', 'Monte Fiamma'];
const CLIMBS = ['Monte Astra', 'Col de Lumière', 'Stelara Pass', 'Glacier Ridge', 'Azure Heights', 'Dolomites · Sella Vento', 'Northern Highlands · Cairn Mòr', 'Crystal Pass · Icefall', 'Solara · Ember Mesa'];
/** Where that is, in words. A road of someone's own is only said to be that. */
export function placeOf(edge, course = '') { if (!course) return PLACES[edge] || 'Astra'; return validRegroup(IMPORTED, course, 1) ? CLIMBS[+course.at(-1)] ?? 'A climb' : 'A road of their own'; }
