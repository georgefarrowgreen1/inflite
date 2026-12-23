// The stand-in for whoever gives prices and rates, in types.
export interface Company { name: string; type: string; ex: string; full: string; cur: string; zone: string; hours?: [number, number]; was: number | null; price: number | null; grows?: number; pays?: [number, number][]; splits?: [number, number][] }
export const COMPANIES: Record<string, Company>, EURO: Record<string, number>;
export interface Market {
  /** null when the address isn't one of theirs */ answer(url: string | URL): { status: number; type: string; text: string } | null; asked: string[];
  moves(symbol: string, percent: number): void; sells(symbol: string, price: number | null): void; /** with nothing, it's put right. `times`: how many of its answers go wrong before it puts itself right */ goes(way?: 429 | 503 | 'half' | 'words' | null, times?: number): void; /** as it was to begin with */ again(): void;
}
export function market(options?: { now?: () => number; open?: boolean }): Market;
