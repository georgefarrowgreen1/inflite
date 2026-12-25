// The lake, in each light and weather it's drawn in: tools/build.mjs puts the pictures' addresses here. Only the one there is now is ever asked for.
import type { Light } from './today.ts';
declare const LAKE_FILES: /** as JSON */ string | null | undefined;
const files = typeof LAKE_FILES === 'string' ? JSON.parse(LAKE_FILES) as Partial<Record<Light, string>> : {};
export const lakeOf = (light: Light): string | undefined => files[light];
