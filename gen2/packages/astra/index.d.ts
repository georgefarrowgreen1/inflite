// Astra's engine, as the app sees it: one way in, and everything it needs from outside handed to it. The engine itself asks for no address, opens no database and
// knows no server. What it's given back by one is as InFlite's contract has it (packages/contract/src/astra.ts); index.js puts that into the words the engine has always read.
import type { Activity, LiveRide, Sum, Workout, asActivity } from '@inflite/fit';
import type { Setup } from './rules/identity.js';
export type { Activity, Workout, Setup };

/** Which engine this is, to tell whether the page and its files are of one version. */
export const BUILD: string;
/** Opens Astra over the page, in a dialog of its own, and settles once it can be seen. If it can't be opened it's an AstraError, and nothing's left behind.
 *  A ride that was paused on this device comes back by itself, whatever was asked for. */
export function openAstra(host: Host, options?: Options): Promise<Handle>;
/** `elsewhere`: a ride's open in another tab. `gone`: it's no longer the same person. `engine`: it couldn't be loaded, or this device can't draw it. The words can be shown. */
export interface AstraError extends Error { code: 'elsewhere' | 'gone' | 'engine' }

export interface Options {
  /** A route everyone has (publicRoute in rules/identity.js), and which way round. */
  route?: { id: string; dir: 1 | -1 };
  /** Where setup opens. Ride, when it isn't said. */
  area?: 'Ride' | 'Garage' | 'Devices' | 'Display';
  /** As the last ride was, starting by itself once they pedal. */
  quick?: boolean;
  /** One they've joined. */
  event?: RideEvent;
  /** The account of a friend to watch. */
  watch?: string;
  /** The account of a friend to ride beside. */
  join?: string;
  /** With a `route`: the account whose best on it to ride against, theirs or this rider's own. If it can't be had, the road's the same without it. */
  against?: string;
  /** The stage they've got to on the Grand Crossing, or on the High passes. */
  tour?: 'grand' | 'skyline';
}
export interface Handle {
  /** Pauses the ride, eases the trainer off, and settles once it's on this device's disk: false if it couldn't be, and asking again tries again. Nothing starts by itself after it. The screen stays,
   *  unless it's no longer the same person: then it closes, and false says some of the ride wasn't kept. */
  suspend(): Promise<boolean>;
  /** Closes at once, and lets go of the picture, the trainer and the lock. A ride that's going is paused and kept. `done` is called. */
  leave(): void;
  phase(): 'setup' | 'countdown' | 'recording' | 'paused' | 'finished';
  /** Presses the paused ride's own Resume, or its own Finish, for a screen that has the controls and not the ride. False if there's no such button to press now. */
  resume(): boolean;
  finish(): boolean;
}

export interface Host {
  /** Whose ride it is. Only ever a part of a key. */
  owner: string;
  /** Still the same person. Asked before anything's kept, sent or shown, and Astra closes as soon as it's false: so it stays true when a sign-in has only run out, and `net` says that instead. */
  current(): boolean;
  /** ASTRA_FILES's addresses. */
  files: { scene: string; reader: string; css: string; coast: string; pass: string };
  /** This device's, and only this person's. Keys are lists that end with `owner`. A `commit` settles once it's truly on the disk. */
  store: { get(key: Key): Promise<any>; put(key: Key, value: unknown, how?: { commit?: boolean }): Promise<void>; del(key: Key): Promise<void> };
  net: Net;
  /** Only what they've said. What's missing is asked for, or guessed at with a word that it is. `best5` is watts held for five minutes. */
  profile: { weight?: number | null; heightCm?: number | null; ftp?: number | null; lthr?: number | null; best5?: number | null };
  metric: boolean;
  /** Only when they've ticked the box for it. Kilograms, centimetres. */
  saveNumbers(numbers: { weight?: number; heightCm?: number }): void;
  mine: Workout[];
  /** Today's, or the one that was asked for. */
  planned: Workout | null;
  /** From this device: what isn't there in three seconds isn't waited for. */
  rides(): Promise<RideRow[]>;
  /** This and `loadRoute` are waited for as an answer from afar is: eight and a half seconds. */
  loadRide(id: string): Promise<Activity>;
  routes(): Promise<RouteRow[]>;
  loadRoute(id: string): Promise<Way>;
  /** Hands the ride to the one queue every ride goes by, and answers once it's on this device's disk. If it can't be, reject with words: the paused copy is kept. */
  save(ride: Ridden, fit: Uint8Array<ArrayBuffer>): Promise<{ done: { id: string }[] }>;
  /** Puts a FIT file where they keep files. Without it the browser downloads one. */
  download?(name: string, fit: Uint8Array<ArrayBuffer>): Promise<void> | void;
  toast(words: string): void;
  /** The ride's saved: this is it. `done` has been called by then. */
  open(ride: { id: string }): void;
  /** It's closed, by them or by `leave`. Called once. */
  done(): void;
  /** Setup's first visit: walks them through it. */
  first?: boolean;
  /** What stands for the browser's Bluetooth where there's none: `requestDevice` and `getDevices`, as Web Bluetooth has them. `roles` is all it can join, and an error of its own with a `say` is shown as it is. */
  bluetooth?: { readonly roles?: readonly ('trainer' | 'power' | 'heart' | 'cadence')[]; requestDevice(options: { filters?: { services?: (number | string)[] }[] }): Promise<object>; getDevices(): Promise<object[]> };
  /** How warm the device is, from 0 to 3, and whether it's saving power: the picture eases off by it, and nothing else does. Asked at every picture, so it answers at once; null while nobody's said. */
  heat?(): { level: number; low: boolean } | null;
  /** The picture's size has changed: what it covers on the screen, and how much of that is drawn, both across and down in pixels. */
  drew?(size: { canvas: [number, number]; world: [number, number] }): void;
  /** Only in Astra for Mac, whose own Bluetooth, fan and sensors these are. */
  mac?: { bluetooth?: object | null; fan?(percent: number): Promise<void>; connected?: Record<string, unknown> };
}
/** What's kept: 'alpine-kit' (the garage: a Setup, or a part of one, whose `preferences` are what a device with no 'astra-preferences' starts with), 'astra' (the career), 'astra-preferences', 'sensors', 'astra-recent', roads of their own, and 'ride-in-progress' (a Paused). */
export type Key = readonly [what: string, ...rest: string[]];
/** The ride that's waiting, as it's kept under ['ride-in-progress', owner]. `ride.world` is there when it's Astra's. */
export interface Paused { ride: LiveRide & { world?: { name: string; ascent: number; metres: number; seconds: number }; mode?: string }; name: string; workout: string; steps: object[]; ftp: number | null; scale: number; wheelMM: number }
/** A finished ride, as a file's made from. `astraRoute` is the way it went as a small picture, x, y, x, y… from 0 to 100, with no place in it; `astraRidden` is each stretch of it in finer
 *  steps, from 0 to 1,000, and where that is in Astra's own world; and `astraMap` says it was on a road everyone has. */
export type Ridden = Omit<ReturnType<typeof asActivity>, 'astraRoute' | 'astraRidden'> & { astraRoute?: number[]; astraRidden?: { v: 1; paths: number[][]; partial?: true; native?: number[] } };
export interface RideRow { id: string; /** ms */ start: number; name: string; /** 'ride', for one on a bike */ sport: string; indoor?: boolean; sum?: Partial<Sum> | null }
export interface RouteRow { id: string; title: string; /** metres */ distance?: number }
/** A route of their own, as '@inflite/fit/route/route.ts' reads one: points are [lat, lon], and heights are evenly along it. */
export interface Way { title: string; line: readonly (readonly [lat: number, lon: number])[]; heights: readonly number[] | null; /** metres */ distance?: number; by?: string }

/** Every call can fail, and every one is safe to: the ride goes on. Fail with an Error whose message can be shown, and either `status` or the contract's `code`: signed_out and not_allowed
 *  end it, changed_elsewhere says the ride's been taken over or has lapsed, slow_down is waited out, and anything else is tried again. */
export interface Net {
  world: {
    /** `list`: who's out. `join`, then `move` every second or so, then `leave`: being out. `watch`: those who may be watched. Bodies are the engine's own, and go as they are. */
    ask(op: 'join' | 'move' | 'watch' | 'list' | 'leave', body: object, signal?: AbortSignal): Promise<World>;
    /** The faster way, once `ask` has answered with a `relay`: ten times a second in a bunch. */
    connect(): SocketLike;
  };
  ask<Op extends keyof Asks>(op: Op, about: Asks[Op][0], signal?: AbortSignal): Promise<Asks[Op][1]>;
  pair: {
    /** Shows the ride on their phone until what's given back is called. `read` is what to show, asked for as often as it's sent; `receive` does what the phone asks, and says false if it can't be done now; `say` tells the rider. */
    share(read: () => object, receive: (command: Command) => boolean, say: (words: string) => void): () => void;
    /** Whether the way to a phone is there, once it's been asked. */
    ready(): Promise<boolean>;
  };
  /** The next hours, at a place or at home. */
  weather(at?: { lat: number; lon: number }): Promise<{ hours: Hour[] }>;
}
/** `session` and `relay` only for one who's riding. `relay` is 96 hex digits, the same ones every time, and only says that `connect` may be called. */
export interface World { now: number; riders: Rider[]; session?: string; relay?: string }
/** Another rider. `updated` is the server's clock, in ms, and `sampleMs` how old it was when it was sent. The road is `edge`, and `s` metres along it. */
export interface Rider { id: string; name: string; updated: number; sampleMs?: number; edge: number; s: number; dir: 1 | -1; speed: number; pick: number; lane?: number; standing?: boolean; outfit?: number[]; style?: object; gesture?: string; sent?: number; meet?: number; broadcast?: { metres: number; seconds: number }; scene?: { light?: string; weather?: string } }
/** As much of a WebSocket as is used. `protocol` is 'astra-v1'. What's sent and received is text: a pose, `{ id, updated, …pose }`, `{ ack, now }`. */
export interface SocketLike { readonly protocol: string; readonly readyState: number; readonly bufferedAmount?: number; send(text: string): void; close(): void; onopen: ((e?: any) => void) | null; onmessage: ((e: { data: string }) => void) | null; onerror: ((e?: any) => void) | null; onclose: ((e?: any) => void) | null }
export interface Asks {
  board: [{ course: string; week: boolean }, { times: { account: string; name: string; me: boolean; seconds: number }[] }];
  ghost: [{ course: string; account: string }, { name: string; seconds: number; trace: [tenths: number, metres: number][] }];
  /** `now` is the server's clock, in ms: a start is never judged by the device's. `plan` is one of race-rules.js's. */
  results: [{ id: string }, { rows: Entry[]; now: number; plan: string | null; slot?: 'first' | 'waiting' | 'second' | 'full' }];
  /** The café each space meets at. */
  bases: [Record<never, never>, { bases: { space: string; name: string; cafe: number | null }[] }];
  /** On, every 2.4 s while it's on, or off. `id` is this rider's own. */
  voice: [{ session: string; on: boolean }, { id: string; peers: string[]; signals: { id: string; type: 'offer' | 'answer'; sdp: string }[] }];
  signal: [{ session: string; to: string; type: string; sdp: string }, unknown];
}
export interface Entry { account: string; name: string; me: boolean; team: number; metres: number; /** ms from the start */ finish: number | null; sensor: boolean | null; ruling: string | null; captain?: boolean; grid?: number }
/** `starts` is as the contract writes it. */
export interface RideEvent { id: string; title: string; kind: string; course: string; starts: string; mine?: boolean; series?: string; round?: number }
/** From the phone. `edge` and `dir` say which road it was looking at, and `gear` the one it saw. */
export interface Command { kind: 'turn' | 'earth' | 'pause' | 'lap' | 'shift' | 'wave' | 'wait' | 'nice' | 'regroup' | 'left' | 'right' | 'hazard' | 'slow'; edge?: number; dir?: 1 | -1; pick?: number; junction?: number; gear?: number; delta?: 1 | -1 }
/** The contract's own. */
export interface Hour { at: string; temp: number; mm: number; wind: number; dir?: number; sky: string }
