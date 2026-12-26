// The apps InFlite knows for what they are. An app says its own name, and having a website shows nothing either, as anyone can have one and call their
// app what they like. What can't be made up is where it's sent back to: that address, and nowhere else, is given the code that lets it in (the OAuth
// library holds it to the one that was asked with, letter for letter). So whoever set it up, only whoever answers at that address can use it.

/** Each exact address an app is sent back to once it's let in, and InFlite's own name for what's there. To add one: find the address in that app's own
 *  documentation, over https, and see that a connection really comes back to it. It's all or nothing, with no patterns, and only a release adds one. One that's
 *  taken out has to be unmarked as well, where it was let in: a migration of identity's, `UPDATE apps SET known = 0 WHERE known = 1 AND name = …`, as the name of one that's known is always the one here. */
export const KNOWN: ReadonlyMap<string, string> = new Map([
  // Claude, wherever it's Anthropic's own that's asking: the web, the desktop and phone apps
  ['https://claude.ai/api/mcp/auth_callback', 'Claude'],
]);
/** What's there, by the address this very request is sent back to, and never by others the app may have as well. One on the person's own computer is never known, since any program there could be answering. */
export const knownAs = (back: string, local: boolean, all = KNOWN): string | null => local ? null : all.get(back) ?? null;
