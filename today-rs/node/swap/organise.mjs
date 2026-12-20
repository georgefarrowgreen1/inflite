// today/src/organise.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/organise.js";
const rust = await load();
export const organisePage = (request, env, ctx) => rust.module("organisePage", request, env, ctx);
export const organiseAPI = (request, env, ctx) => rust.module("organiseAPI", request, env, ctx);
