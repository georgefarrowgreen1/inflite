// node --import ./today-rs/node/swap.mjs --test tests/X.test.cjs
// The tests' imports of today/src/index.js (and of the modules whose handlers they call) answer with the Rust Worker.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
