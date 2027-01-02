// The app's own side of a ride in Astra within a test's reach: whether its own page says what the engine's putting over its world. It never ships.
import './hands.ts';
import { taken } from '../../app/src/native/ride-studio.ts';
const rideworld = { taken }; export type Rideworld = typeof rideworld;
declare global { var rideworld: Rideworld }
globalThis.rideworld = rideworld;
