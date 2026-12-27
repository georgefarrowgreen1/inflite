// The few of MapLibre's calls that are used, typed by hand: it comes as a file of its own (the app's parts/map/engine.ts), and has no package here.
export type LngLat = { lng: number; lat: number };
export type Said = { error?: unknown; originalEvent?: Event; lngLat?: LngLat; point?: { x: number; y: number }; sourceId?: string; tile?: unknown; dataType?: string };
export type Layer = { id: string; type: 'background' | 'fill' | 'line' | 'circle' | 'symbol'; source?: string; 'source-layer'?: string; minzoom?: number; maxzoom?: number; filter?: unknown; layout?: Record<string, unknown>; paint?: Record<string, unknown> };
export type Style = { version: 8; name: string; transition: { duration: number; delay: number }; glyphs: string; sources: Record<string, object>; layers: Layer[] };
type Handler = { enable(): void; disable(): void };
type Moving = { center?: [number, number]; zoom?: number; bearing?: number; duration?: number; offset?: [number, number]; easing?: (t: number) => number; essential?: boolean };
export interface GlMap {
  on(what: string, f: (e: Said) => void): unknown; once(what: string, f: (e: Said) => void): unknown; off(what: string, f: (e: Said) => void): unknown;
  addSource(id: string, s: object): unknown; getSource(id: string): { setData(d: object): void } | undefined; addLayer(l: Layer, before?: string): unknown; getLayer(id: string): unknown; setPaintProperty(id: string, k: string, v: unknown): unknown; setLayoutProperty(id: string, k: string, v: unknown): unknown;
  queryRenderedFeatures(at?: unknown, o?: { layers?: string[] }): { layer: { id: string }; source: string; properties: Record<string, unknown> }[]; refreshTiles(source: string): void; isSourceLoaded(id: string): boolean;
  easeTo(o: Moving): unknown; jumpTo(o: Moving): unknown; stop(): unknown; resize(): unknown; remove(): void; triggerRepaint(): void; setMinZoom(z: number): unknown;
  getCenter(): LngLat; getZoom(): number; getBearing(): number; isMoving(): boolean; loaded(): boolean; getCanvas(): HTMLCanvasElement;
  dragPan: Handler; keyboard: { disableRotation(): void }; touchZoomRotate: { disableRotation(): void };
}
/** Where the land comes from. Only whoever loads the engine knows its addresses, and what's kept on this device. */
export interface Land {
  /** an address with {z}, {x} and {y} in it, and one with {fontstack} and {range} */ tiles: string; letters: string;
  /** How many times a piece of the land has come, and how many it hasn't. A piece that doesn't come is refused with `status: 404`: anything else, and the map never says it's ready. */ came(): number; refused(): number;
}
export interface Engine { Map: new (o: Record<string, unknown>) => GlMap; land: Land }
