// What position.js gives: where a rider may say they are, and what else of them may be shown to those around them.
import type { Style } from './identity.js';

/** Something a ride said that can't be so. Its words can be shown. */
export class NotSo extends Error {}
/** The island's road; the one a course of its own is ridden on; how far from the middle of a road a rider may be, in metres; and how old a position may be, in ms. */
export const VOLCANO: 32; export const IMPORTED: 24; export const WIDE: number; export const LATE: number;
/** `s` is metres along the road, `speed` metres a second, and `pick` the way out of the next junction. */
export interface Position { edge: number; s: number; dir: 1 | -1; speed: number; pick: number }
export interface Pose extends Position { lane: number; standing: boolean; coasting?: boolean; /** how long before it was sent */ sampleMs: number }
/** What may be shown of a rider. `meet` is where they'd wait, a road or, less than 0, its café. */
export interface Shown extends Position {
  outfit?: number[]; style?: Style; lane?: number; standing?: boolean; sampleMs?: number; meet?: number; gesture?: string;
  /** how far they've ridden and for how long: only when they've said that they may be watched */ broadcast?: { metres: number; seconds: number }; scene?: { light: string; weather: string };
}
/** What an app says it can draw. */
export interface Draws { paths?: unknown; volcano?: unknown }
export function supportsVolcano(app: Draws | null | undefined): boolean;
export function usesVolcano(edge: number, dir: number, pick: number): boolean;
/** Whether that app has the road someone's on, and the way they're about to take. */
export function hasRoad(app: Draws | null | undefined, at: Pick<Position, 'edge' | 'dir' | 'pick'>): boolean;
/** `course` is the code of the one road being ridden, and empty in the open world. */
export function validPosition(at: { [K in keyof Position]?: unknown }, course: string, volcano?: boolean): at is Position;
/** Null when any of it is wrong, or it isn't newer than `after`. */
export function readPose(said: unknown, after: number, course: string, volcano: boolean): { seq: number; pose: Pose } | null;
/** The code of the road being ridden, or ''. Throws NotSo. */
export function readCourse(body: Record<string, unknown>): string;
/** Throws NotSo. How far they've got in a race is never in it. */
export function readRider(body: Record<string, unknown>, course: string, racing?: boolean): Shown;
export function placeOf(edge: number, course?: string): string;
