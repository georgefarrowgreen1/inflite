// today/src/identity.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/identity.js";
const rust = await load();
export const identity = (request, env, ctx) => rust.module("identity", request, env, ctx);
