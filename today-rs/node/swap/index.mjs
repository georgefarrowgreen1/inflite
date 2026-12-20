// today/src/index.js, answered by the Rust Worker
import { load } from "../adapter.mjs";
const rust = await load();
export default {
  fetch: (request, env, ctx) => rust.fetch(request, env, ctx),
  scheduled: (controller, env, ctx) => rust.scheduled(controller, env, ctx),
};
