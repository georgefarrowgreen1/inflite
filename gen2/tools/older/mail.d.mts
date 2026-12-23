export interface Letter { from: string; to: string; subject: string; at: number; raw: Uint8Array }
interface How { now?: number; /** its domain */ home?: string; /** with the 20 MB of files */ big?: boolean }
export interface Reach extends How { come(from: string, to: string, raw: Uint8Array): Promise<unknown>; ask(path: string, body?: unknown, method?: string): Promise<any>; run(sql: string, ...values: (string | number)[]): Promise<unknown>; /** their id there */ owner: string }
export function letters(how?: How): Letter[]; export function fill(reach: Reach): Promise<{ messages: number; words: string }>;
export function written(how?: How): Promise<{ sql: string; objects: { key: string; type: string; bytes: Uint8Array }[] }>; export function noise(size: number, seed?: number): Uint8Array;
export interface Kept { bytes: Uint8Array; type?: string; at: Date } export interface Storage { all: Map<string, Kept>; put(key: string, value: unknown, options?: object): Promise<unknown>; delete(key: string | string[]): Promise<void> }
export interface Running extends Pick<Reach, 'come' | 'run'> { DB: D1Database; MAIL: Storage; /** what it sent */ sent: any[]; cookie: string; settled(): Promise<void>; fetch(request: Request): Promise<Response>; read(): Promise<void>; card(now: number): Promise<object | null>; ask<T = any>(path: string, body?: unknown, method?: string): Promise<T> }
export function running(how?: { home?: string; owner?: string }): Promise<Running>;
