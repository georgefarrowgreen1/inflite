export interface Env {
  /** InFlite's own cycling router, bound straight to it: `inflite-routing`, entrypoint RoutingService. It has no address of its own here. */
  ROUTER?: { fetch(r: Request): Promise<Response> };
}
