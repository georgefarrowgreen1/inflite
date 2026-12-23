export interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }
export interface Env {
  /** InFlite's own cycling router, bound straight to it: `inflite-routing`, entrypoint RoutingService. It has no address of its own here. */
  ROUTER?: { fetch(r: Request): Promise<Response> };
  /** Whose roads they are, when they aren't the map's: staging's are made up, and say so. */
  CREDIT?: string;
  /** How many times a minute the router may be called: by one account, and by everyone. Without them, as in a test, as often as it's wanted. */
  MINE?: Limiter; CALLS?: Limiter;
}
