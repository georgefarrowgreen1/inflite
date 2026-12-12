import { installWeights } from "../roof/local-weights.js";

// This worker never receives text. Only its script policy permits the fixed
// model download, including the host's redirect to its CDN.
self.onmessage = async ({ data }) => {
  if (data !== "install") return;
  self.onmessage = null;
  try {
    await installWeights(percent => self.postMessage({ type: "progress", percent }));
    self.postMessage({ type: "installed" });
  } catch (error) {
    self.postMessage({ type: "error", code: error.name === "QuotaExceededError" ? "storage" : "download" });
  }
};
