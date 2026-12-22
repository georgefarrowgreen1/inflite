// A map, once there's one to draw with. The part itself is @inflite/ui/map/map.tsx, fetched only when it's wanted; the engine, and what this
// device has kept, are here. Until those are made it's what's shown instead of a map.
import type { MapProps } from '@inflite/ui/map/map.tsx';

export const MapView = (p: MapProps) => <>{p.instead}</>;
