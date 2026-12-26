// Adding InFlite to an assistant.
/** Claude's own page for adding a connector, with InFlite's name and address already in it. */
export const toClaude = (origin: string) => `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=InFlite&connectorUrl=${encodeURIComponent(`${origin}/mcp`)}`;
/** What to give any other one. */
export const addressOf = (origin: string) => `${origin}/mcp`;
/** Where Google's help says it's added in Gemini: on the web (support.google.com/gemini/answer/17209137). It then works in the phone app too. */
export const GEMINI = 'On a computer, open Gemini’s settings, then Connected Apps, and add a custom app with this address. It opens InFlite, which asks what it may do. After that it’s in Gemini on your phone too.';
/** Three things to say to one that's just been connected: something it looks up, something it works out, and something it puts forward. */
export const TRY = ['What’s on this weekend?', 'Find me an hour for the bike', 'Put brake pads on my list for Friday'];
