// today/src/london-weather.js: londonWeather answered by the Rust Worker (the forecast, or null)
import { load } from "../adapter.mjs";
export * from "../../../today/src/london-weather.js";
const rust = await load();
export const londonWeather = (request, ctx) => rust.module("londonWeather", request, {}, ctx);
