import { packFor } from "../roof/local-model.js";
import { installWeights } from "../roof/local-weights.js";

// This worker receives a fixed capability ID only. It never accepts a URL,
// task, document or prompt, including when a transfer resumes.
self.onmessage = async ({ data }) => {
  self.onmessage = null;
  try {
    await installWeights(packFor(data), percent => self.postMessage({ type: "progress", percent }));
    self.postMessage({ type: "installed" });
  } catch (error) {
    const code = error.name === "QuotaExceededError" ? "storage" : error.message === "integrity" ? "integrity" : "download";
    self.postMessage({ type: "error", code });
  }
};
