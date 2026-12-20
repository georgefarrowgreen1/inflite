// today/src/files.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/files.js";
const rust = await load();
export const filesAPI = (request, env, ctx) => rust.module("filesAPI", request, env, ctx);
