export interface Lock { url: string; sha256: string; bytes: number; squares: number }
export const lock: Lock; export const at: string;
export function hereIs(o?: { to?: string; lock?: Lock }): boolean;
export function fetchRoads(o?: { say?: (line: string) => void; to?: string; lock?: Lock; get?: typeof fetch }): Promise<string>;
export function unpack(tar: Uint8Array | AsyncIterable<Uint8Array>, to: string): Promise<number>;
