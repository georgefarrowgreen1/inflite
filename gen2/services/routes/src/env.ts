export interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
export interface Env {
  /** InFlite's own road map, a file for each square of it. */
  ROADS?: { fetch(r: Request): Promise<Response> };
  /** Whose roads they are, when they aren't the map's: practice's are made up, and say so. */
  CREDIT?: string;
  /** How many searches one account may make in a minute. Without it, as in a test, as many as are wanted. */
  MINE?: Limiter;
}
