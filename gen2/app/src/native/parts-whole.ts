// What's over the whole screen, in a frame of its own, or only ever shown once: pictures and films, a map, the part of a picture to keep, a code for a camera, a key, and a letter as it was sent. Only for an app at 14 (deep14 in ./here.ts).
// The same in ios/Native/Sums/WholeBits.swift, and held together by the made-up ones in ios/Fixtures/papers (`whole-…`). What's big (a picture, a film, a letter) is never in a paper: it's handed over by its key (./whole-send.ts).

/** One of those that are looked at. With neither `pic` nor `film` it's on its way, or `state` says why it isn't there. */
export interface Seen { id: string; title: string; /** how large, whose */ text?: string; /** its key, as `native.big` gives it */ pic?: string; /** the key of one that's handed over, or an address of InFlite's own, which the app asks for as this page would */ film?: string; state?: 'lost' | 'away'; /** how many times as wide as it's tall */ shape?: number; /** it says nothing until it's asked to */ quiet?: true }
/** Over the whole screen. What's pressed: the part's id with an item's id as another's come to, and `<id>:again` with one that's wanted again. What else can be done is the paper's own corner. `once`: seen this once, so nothing of it is kept, and it's covered as the app's left. */
export interface View { items: Seen[]; at: string; once?: true }
/** A line on a map, over the whole screen. `runs`: how hard it was up to each point, 1 to 7, and the point it goes up to. `stops`: what was so at a point, in order along the line, for a finger on it. */
export interface Ground { label: string; lines: { line: [lat: number, lon: number][]; runs?: [upTo: number, level: number][] }[]; ends?: { at: [lat: number, lon: number]; is: 'start' | 'end' | 'place'; label: string }[]; key?: { level: number; name: string }[]; stops?: { i: number; title: string; text?: string }[] }
/** What's kept is told by the part's own id, as “x,y,size,turn”, each but the last a share of the picture (Kept in @inflite/ui). */
export interface CropPart { label: string; pic: string }
export interface Code { label: string; value: string }
/** Shown once. It's in this paper and nowhere else: never kept, never written down, and covered as the app's left. */
export interface Secret { label: string; value: string; text?: string }
/** A letter as it was sent: `key` is its clean copy's. A link in it is told by the part's own id, with where it goes, and `<id>:again` asks for the letter over again. `own`: it's only somebody's writing, so it's on the app's own page, dark or light. `pictures`: they've asked for them. */
export interface Framed { label: string; key: string; own?: true; /** its colours are said for day and for night, so it stands on the page */ night?: true; pictures?: true }

type Of<K extends string, T> = { k: K } & T;
export type WholeParts = { id: string } & (Of<'view', View> | Of<'ground', Ground> | Of<'crop', CropPart> | Of<'qr', Code> | Of<'secret', Secret> | Of<'framed', Framed>);
export const WHOLE_KINDS: readonly WholeParts['k'][] = ['view', 'ground', 'crop', 'qr', 'secret', 'framed'];
