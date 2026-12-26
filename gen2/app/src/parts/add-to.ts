// Adding InFlite to an assistant.
/** Claude's own page for adding a connector, with InFlite's name and address already in it. */
export const toClaude = (origin: string) => `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=InFlite&connectorUrl=${encodeURIComponent(`${origin}/mcp`)}`;
/** What to give any other one. */
export const addressOf = (origin: string) => `${origin}/mcp`;
/** Three things to say to one that's just been connected: something it looks up, something it works out, and something it puts forward. */
export const TRY = ['What’s on this weekend?', 'Find me an hour for the bike', 'Put brake pads on my list for Friday'];
