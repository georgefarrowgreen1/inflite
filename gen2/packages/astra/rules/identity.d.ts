// What identity.js gives: a rider's look, bike and settings, and what may be kept or shown of them. Never a measurement, a device or a road of their own.
/** Numbers are one of three looks; colours are #rrggbb. */
export type Style = Partial<Record<'build' | 'stature' | 'face' | 'ageLook' | 'beard' | 'glasses' | 'hair' | 'hairTint' | 'finish' | 'bars' | 'geometry' | 'saddle' | 'decals' | 'tyres' | 'tape' | 'number', number> & Record<'primary' | 'secondary' | 'framePaint' | 'helmetPaint', string>>;
export interface Parts { size: number; stem: number; crank: number; ring: number; material: number; large: number; small: number; /** absent: whatever suits the frame */ width?: number }
/** `kit` is eight choices, and its fourth is the frame. `psi` 0 is whatever suits. */
export interface Build { kit: number[]; style: Style; psi: number; parts?: Parts }
export interface Display { quality: 'auto' | 'cinematic' | 'ultra' | 'high' | 'balanced' | 'performance'; rate: number; season: string; lighting: string; sky: string; density: string; fps: boolean; distance: number; height: number; comfort: boolean; hud: [string, string] }
export interface Preferences { display: Display; sensors: { wheelMM: number; terrainScale: number }; favorites: { route: string; dir: 1 | -1 }[] }
/** A garage, whole. */
export interface Setup extends Build { /** kg */ bike: number; position: 'hoods' | 'tops' | 'drops'; slots: [Build | null, Build | null, Build | null]; preferences?: Preferences }
export const pressures: readonly number[];
export const favoriteLimit: number;
/** Only what may be shown of a look: anything else is left out. */
export function visibleStyle(value: unknown): Style;
/** A garage that may be kept. Null is one that's been emptied. */
export function validSetup(setup: unknown): setup is Setup | null;
export function validPreferences(value: unknown): value is Preferences;
/** Whether it's a route everyone has: only these are kept, sent or shown. */
export function publicRoute(id: unknown): id is string;
export interface Favourite { route: string; dir: 1 | -1; name: string }
export interface Last extends Favourite { at: number; auto?: boolean; workout?: unknown }
export function ridePreferences(storage: { get(key: unknown[]): Promise<any> }, owner: string): Promise<{ last: Last | null; favorites: Favourite[]; onboarded: boolean; display: Display | null; sensors: Preferences['sensors'] | null }>;
/** Whether a ride may start without being asked: one like the last, and only while they're really pedalling. */
export function quickReady(last: unknown, devices: Map<string, { values?: { pwr?: { n: number; now: number } } }>, now: number, wall?: number): boolean;
