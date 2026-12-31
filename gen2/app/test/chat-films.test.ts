// A film sent in a chat is the same film, as long as it was, and says nothing of where, when or on what it was taken.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { bareFilm } from '../src/chat/film.ts'; import { isFilm } from '../src/chat/body.ts';
import { FILM, PLACED, SEEN, START, WHEN, box, film, joined, long, raw, track, u32, udta } from './chat-film.ts';

const has = (b: Uint8Array, s: string | number[]) => Buffer.from(b).includes(typeof s === 'string' ? Buffer.from(s, 'latin1') : Buffer.from(s)), bare = (b: Uint8Array) => { const c = new Uint8Array(b), ok = bareFilm(c); assert.equal(c.length, b.length); return ok ? c : null; };
const clean = (b: Uint8Array | null) => { assert.ok(b); assert.deepEqual([PLACED, 'A phone', 'ISO6709', 'udta', 'meta', WHEN].filter((s) => has(b, s)), []); return b; };
/** The boxes at the top, and in what's a box of boxes, by name and where they begin. */
const tree = (b: Uint8Array, from = 0, to = b.length): string[] => { const v = new DataView(b.buffer, b.byteOffset), out: string[] = []; for (let at = from; at + 8 <= to;) { const n = v.getUint32(at), is = Buffer.from(b.subarray(at + 4, at + 8)).toString('latin1'); out.push(`${is} ${at}`); if (['moov', 'trak', 'mdia'].includes(is)) out.push(...tree(b, at + 8, at + n)); at += n; } return out; };

test('what’s said about it goes, and no box moves', () => {
  assert.ok(has(FILM, PLACED) && has(FILM, WHEN)); const b = clean(bare(FILM)); for (const s of [SEEN, 'keep-how', 'keep-name', 'keep']) assert.ok(has(b, s), s); assert.deepEqual(tree(b), tree(FILM).map((x) => x.replace(/^(udta|meta)/, 'free'))); assert.deepEqual(bare(b), b, 'and again it’s the same');
});
test('wherever it’s said, however its length is written, and what an editor left behind', () => {
  clean(bare(joined(START, long('mdat', SEEN), long('udta', udta), box('uuid', PLACED), box('free', PLACED), box('XMP_', PLACED), box('moov', track('vide', [], 1, []), box('\xa9xyz', PLACED), box('skip', PLACED), udta, u32(0)))));
  // (begun again before it was over, or to be sent as it's made)
  clean(bare(joined(START, box('moov', track('vide', [], 1, []), udta), box('moof', box('traf', udta), box('meta', PLACED)), box('mdat', SEEN))));
  // (the film's lost its end, or goes on to the end of the file)
  for (const n of [0, 900]) { const b = joined(START, box('moov', udta, track('vide', [], 1, [])), u32(n), 'mdat', SEEN); assert.ok(has(clean(bare(b)), SEEN)); }
});
test('a camera’s own path all through it goes too, out of the film itself', () => {
  const at = START.length + 8 + 8, path = ['54.48', '-0.62', '54.49', '-0.63', '54.50'], from = [0, 1].map((i) => at + SEEN.length + i * 20);
  for (const far of [false, true]) for (const same of [false, true]) {
    const held = joined(SEEN, `${path[0]}${path[1]}`, SEEN.slice(0, 10), `${path[2]}${path[3]}`, SEEN.slice(0, 10), path[4]!, 'the end'), way = track('meta', [...from, from[1]! + 20], 2, path.map((s) => s.length), { far });
    // (a table of lengths, or one length for all of them)
    if (same) { const i = Buffer.from(way).indexOf('stsz'); way.set(u32(0, 5, 5), i + 4); } const b = bare(joined(START, box('wide'), box('mdat', held), box('moov', track('vide', [at], 1, [SEEN.length]), way))); assert.ok(b);
    const gone = path.filter((s) => has(b, s)); assert.deepEqual([gone, has(b, 'the end'), has(b, `${SEEN}\0\0\0\0\0\0\0\0\0\0${SEEN.slice(0, 10)}`), has(b, 'meta'), has(b, 'vide')], [[], true, true, false, true], `${far} ${same}`);
  }
  // (one that says it's somewhere else touches nothing but what was filmed)
  const b = bare(film(track('meta', [0, 2 ** 31], 1, [2 ** 31, 2 ** 31]))); assert.ok(b && has(b, 'ftyp') && has(b, 'vide')); assert.equal(has(b, SEEN), false);
});
test('nothing’s left beside the pictures and the sound: captions, a clock, and whatever else a camera writes as it goes', () => {
  const at = START.length + 8, line = 'GPS 54.4858,-0.6206', of = (kind: string) => joined(START, box('mdat', SEEN, line, SEEN), box('moov', track('vide', [at], 1, [SEEN.length]), track('soun', [at + SEEN.length + line.length], 1, [SEEN.length]), track(kind, [at + SEEN.length], 1, [line.length])));
  for (const kind of ['text', 'sbtl', 'subt', 'clcp', 'tmcd', 'camm', 'odd ']) { const b = bare(of(kind)); assert.ok(b, kind); assert.deepEqual([has(b, line), has(b, '54.4858'), has(b, kind), has(b, 'vide'), has(b, 'soun'), has(b, `${SEEN}${'\0'.repeat(line.length)}${SEEN}`)], [false, false, false, true, true, true], kind); }
  // (and one that doesn't say what it is isn't taken to be either)
  const b = of('text'); b.set(raw('none'), Buffer.from(b).indexOf('mhlrtext') - 8); const c = bare(b); assert.ok(!c || !has(c, line));
});
test('a WebM goes as it is, unless it has a place written in it, or words beside the pictures', () => {
  const webm = (...more: string[]) => joined([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84], 'webm', new Array<number>(3e6).fill(7), ...more), was = webm('V_VP8'); assert.deepEqual(bare(was), was);
  for (const says of ['LOCATION', 'COM.APPLE.QUICKTIME.LOCATION.ISO6709', 'location-eng', 'S_TEXT/WEBVTT', 'D_WEBVTT/SUBTITLES']) assert.equal(bare(webm(says)), null, says);
  // (the same sort of file, and not a WebM; and no film at all)
  for (const b of [joined([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x88], 'matroska', 'V_VP8'), raw('RIFF....AVI LIST'), joined([0x47], new Array<number>(500).fill(0)), raw('a film?')]) assert.equal(bare(b), null);
});
test('one that can’t be followed to its end may still say, so it’s no', () => {
  const whole = (...x: Uint8Array[]) => joined(START, box('mdat', SEEN), ...x), meta = track('meta', [40], 1, [4]), lost = (is: string) => { const b = new Uint8Array(meta), i = Buffer.from(b).indexOf(is); b.set(raw('none'), i); return b; };
  for (const [why, b] of Object.entries({ nothing: whole(), short: raw('ftyp'), cut: FILM.subarray(0, FILM.length - 9), squeezed: whole(box('moov', box('cmov', 'xxxx'))), odd: whole(box('moov', u32(4), 'trak')), over: whole(box('moov', u32(900), 'trak')), junk: joined(FILM, 'something else after it'),
    path: whole(box('moov', lost('stco'))), sizes: whole(box('moov', lost('stsz'))), pieces: whole(box('moov', meta), box('moof', box('traf'))) })) assert.equal(bare(b), null, why);
  // (an empty one has nothing to lose)
  assert.ok(bare(whole(box('moov', track('meta', [], 1, []))))); const t = performance.now(); for (let i = 0; i < FILM.length; i++) for (const v of [0, 1, 0x7f, 0xff]) { const b = new Uint8Array(FILM); b[i] = v; bareFilm(b); } assert.ok(performance.now() - t < 3000);
});
test('which are sent as films: those that where they were taken can be told from, by what they’re called', () => {
  assert.deepEqual(['video/mp4', 'video/quicktime;codecs="hvc1"', ' Video/MP4 ', 'video/webm', 'video/3gpp', 'video/x-m4v', 'video/x-matroska', 'video/x-msvideo', 'video/mp2t', 'image/jpeg', '', undefined].map(isFilm), [true, true, true, true, true, true, false, false, false, false, false, false]);
});
