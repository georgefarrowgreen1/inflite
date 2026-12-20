// today/src/mailroof.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/mailroof.js";
const rust = await load();
export const mailRoof = (request, env, ctx) => rust.module("mailRoof", request, env, ctx);
