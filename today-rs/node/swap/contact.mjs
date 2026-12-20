// today/src/contact.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/contact.js";
const rust = await load();
export const contact = (request, env, ctx) => rust.module("contact", request, env, ctx);
