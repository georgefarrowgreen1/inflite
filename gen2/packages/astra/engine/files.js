export const files = {};
// (a worker of the engine’s has no host to tell it, and starts one more like itself)
export const sceneAt = () => files.scene ?? globalThis.location?.href;
