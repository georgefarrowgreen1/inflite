// today/src/security.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/security.js";
const rust = await load();
export const securityAPI = (request, env, ctx) => rust.module("securityAPI", request, env, ctx);
