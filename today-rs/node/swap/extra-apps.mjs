// today/src/extra-apps.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/extra-apps.js";
const rust = await load();
export const extraApp = (request, env, ctx) => rust.module("extraApp", request, env, ctx);
