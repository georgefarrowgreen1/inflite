// today/src/mailhost.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/mailhost.js";
const rust = await load();
export const mailPage = (request, env, ctx) => rust.module("mailPage", request, env, ctx);
