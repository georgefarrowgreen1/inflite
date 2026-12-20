// tools/fuzz.mjs's worker: reads each input it's sent with the JS reader (email/src/read.js) and the Wasm build
// (email/src/read-rs.js), and says how each went. In a worker so that an input that never finishes can be stopped.
import { parentPort, workerData } from "node:worker_threads";
import { readMessage } from "../../../src/read.js";
import { readMessage as readRs, readNow } from "../../../src/read-rs.js";

const OPTS = { envelopeFrom: "envelope@sender.example", id: "MSGID", domain: "inflite.ai", now: Date.UTC(2026, 11, 20) };
const failure = (err) => `${err?.name || "Error"}${err?.code ? ` [${err.code}]` : ""}: ${err?.message ?? err}`;
if (workerData.wasm) await readRs(new Uint8Array(0), OPTS).catch(() => {}); // (starts the reader)

parentPort.on("message", async ({ i, bytes }) => {
  const out = { i };
  parentPort.postMessage({ i, start: "js" });
  let t = performance.now();
  try {
    await readMessage(bytes, OPTS);
  } catch (err) {
    out.js = failure(err);
  }
  out.jsMs = performance.now() - t;
  if (workerData.wasm) {
    parentPort.postMessage({ i, start: "wasm" });
    t = performance.now();
    try {
      readNow(bytes, OPTS);
    } catch (err) {
      out.wasm = failure(err);
      out.trap = err instanceof WebAssembly.RuntimeError;
    }
    out.wasmMs = performance.now() - t;
  }
  parentPort.postMessage(out);
});
