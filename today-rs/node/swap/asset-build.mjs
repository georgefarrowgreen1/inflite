// shared/asset-build.js: Today's own reader, assetBuild("/app.js") (/version's), answered by the Rust Worker; a reader
// of any other file (Mail's, Hive's) is the JS one, as those aren't this Worker's
import { load } from "../adapter.mjs";
import { assetBuild as jsAssetBuild } from "../../../shared/asset-build.js";
export * from "../../../shared/asset-build.js";
const rust = await load();
export const assetBuild = (path) => path === "/app.js" ? (env, request) => rust.module("appBuild", request, env, {}) : jsAssetBuild(path);
