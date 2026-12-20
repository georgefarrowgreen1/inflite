// today/src/workspaces.js: its handlers answered by the Rust Worker; everything else is the JS module's own
import { load } from "../adapter.mjs";
export * from "../../../today/src/workspaces.js";
const rust = await load();
export const workspacesAPI = (request, env, ctx) => rust.module("workspacesAPI", request, env, ctx);
