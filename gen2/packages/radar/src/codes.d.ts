// What point.ts gives out of codes.js, which is the map's own and has no types.
type Code = number | null | undefined;
export const isWetCode: (code: Code) => boolean;
export const isSnowCode: (code: Code) => boolean;
export const heaviness: (mmh: number) => 1 | 2 | 3;
