// today/src/hub.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/hub.js";
const rust = await load();
export const hub = (request, env, ctx) => rust.module("hub", request, env, ctx);
export const forgetProbe = () => rust.forgetProbe();
